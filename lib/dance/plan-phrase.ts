import type { SongStatic } from "@/lib/song-context/schema";
import { type Energy, IDLE_CLIP, WAVE_CLIP } from "@/lib/dance/clips";
import type { SectionKind } from "@/lib/song-context/basis";
import { rng } from "@/lib/dance/rng";
import { energyFor } from "@/lib/show/energie";
import type { Phrase, MoveStep, Move } from "@/lib/dance/typen";
import { clipSize, gehetzt, rampFit } from "@/lib/dance/clip-wahl";
import { lastPart, clipBeatAt, moveParts, withSide } from "@/lib/dance/bewegung";
import { CLIP_TRAITS } from "@/lib/dance/traits";
import type { Takt } from "@/lib/song-context/takt";
import { lifeSeed } from "@/lib/dance/life";
import { mixamoById } from "@/lib/dance/mixamo";

/**
 * Was der Planer an einer fertigen Phrase noch ändert: Anlauf zum Refrain, Antwort, Frage–Antwort, Paare, Schleifen
 * brechen und Gleichtakt begrenzen.
 */

/** Gleichtakt höchstens so viele Takte am Stück – danach läuft die Bewegung als Welle (Kanon) durch die Reihe */
export const UNISON_MAX_BARS = 8;

/** … außer der Rest der Phrase ist kürzer als das (Takte): angehängte kurze Reste lösen keinen Wechsel aus */
export const UNISON_SLACK_BARS = 2;

/** Paare: so weit (m) dürfen zwei Figuren vom genauen Spiegelplatz abweichen */
const PAIR_TOLERANCE = 0.3;

/** Frage–Antwort: so viele Takte tanzt eine Seite, bevor die andere antwortet */
export const CALL_BARS = 2;

/** Schleifen brechen: so oft läuft derselbe Clip höchstens am Stück, dann kommt ein verwandter (auf ganze Takte) */
export const LOOP_MAX_REPEATS = 4;

/** Kanon: so viele Schläge setzt der nächste Platz später ein – im Walzer einen ganzen Takt, sonst stünde seine Eins quer */
export const kanonSchritt = (takt: Takt) => (takt === 3 ? 3 : 1);

/** Vorgaben des Songs für alle Phrasen (planChoreography in lib/dance/plan.ts) */
type PhrasenVorgabe = {
  song: SongStatic;
  cast: SongStatic["cast"];
  order: string[];
  available: Record<string, Set<string>>;
  genres: string[];
  /** Tagesform im Zufalls-Seed */
  variant: string;
  beatMs: number;
  barMs: number;
  timeScale: number;
  takt: Takt;
  /** Phase im neuen Clip beim Wechsel (lib/dance/poses.ts, im Raster der Taktart) */
  einstieg: (alt: string, beatOld: number, neu: string) => number;
  /** treibt: im Refrain und im Anlauf dorthin nur Tänze, die das volle Tempo schaffen */
  clipsFor: (e: Energy, treibt?: boolean) => string[];
  weightOf: (clip: string, kind?: SectionKind) => number;
  /** eigener Zufall für den Anlauf */
  rRamp: ReturnType<typeof rng>;
};

/** Werkzeuge für die Phrasen eines Songs – merken sich, welche Schleifen laufen, darum je Song einmal anlegen */
export function phrasenWerkzeug({
  song,
  cast,
  order,
  available,
  genres,
  variant,
  beatMs,
  barMs,
  timeScale,
  takt,
  einstieg,
  clipsFor,
  weightOf,
  rRamp,
}: PhrasenVorgabe) {
  /** Tanzt die Figur diesen Clip in halbem Tempo? In der Halftime alle, im Kontrast die Crew – und was sonst gehetzt liefe */
  const halbOf = (p: Pick<Phrase, "section" | "moment">, id: string, clip: string) =>
    takt === 4 &&
    ((p.section === "bridge" && p.moment !== "solo") ||
      (p.moment === "kontrast" && id !== order[0]) ||
      gehetzt(clip, timeScale, takt));
  // Anlauf: gleiche Aufstellung wie die Phrase davor, größere Tänze, Energie höchstens bis zum Refrain
  const chorusEnergy = energyFor("chorus", song);
  const rampPhrase = (base: Phrase, from: number, to: number): Phrase => {
    const energy = Math.max(base.energy, Math.min(base.energy + 1, chorusEnergy)) as Energy;
    const together = base.moment === "synchron" || base.moment === "kanon";
    const picks: Record<string, string> = {};
    // nur Clips, die größer sind als der bisherige; ist der schon ganz groß, mindestens gleich große
    const options = (list: string[], current: string) => {
      const from = clipSize(current);
      const bigger = list.filter((c) => clipSize(c) > from);
      const asBig = bigger.length ? bigger : list.filter((c) => clipSize(c) >= from);
      return (asBig.length ? asBig : list).map((c) => [c, weightOf(c) * rampFit(c, from, genres)] as const);
    };
    if (together) {
      const lead = lastPart(base.moves[order[0]!]!).clip;
      const common = clipsFor(energy, true).filter(
        (c) => order.every((id) => available[id]!.has(c)) && !CLIP_TRAITS[c]?.tags.floor,
      );
      const clip = common.length ? rRamp.weighted(options(common, lead)) : lead;
      order.forEach((id) => (picks[id] = clip));
    } else {
      const used = new Set<string>();
      order.forEach((id, i) => {
        // im Solo tanzt nur der Lead größer, die Crew hält weiter still
        const current = lastPart(base.moves[id]!).clip;
        if (base.moment === "solo" && i > 0) return (picks[id] = current);
        const all = clipsFor(energy, true).filter((c) => available[id]!.has(c));
        const fresh = all.filter((c) => !used.has(c));
        const opts = options(fresh.length ? fresh : all, current);
        picks[id] = opts.length ? rRamp.weighted(opts) : current;
        used.add(picks[id]!);
      });
    }
    const leftToRight = order.map((_, i) => i).sort((a, b) => base.positions[order[a]!]![0] - base.positions[order[b]!]![0]);
    const entryOf = (who: string) => {
      const m = lastPart(base.moves[who]!);
      const beatOld = clipBeatAt(m, from, timeScale);
      return einstieg(m.clip, beatOld, picks[who]!);
    };
    return {
      ...base,
      startMs: from,
      endMs: to,
      energy,
      turn: false,
      cut: undefined,
      anlauf: true,
      // nach einem Kontrast zieht im Anlauf die Crew mit (alle wieder im vollen Tempo), Paare lösen sich auf
      moment: base.moment === "kontrast" || base.moment === "paare" ? "frei" : base.moment,
      moves: Object.fromEntries(
        order.map((id, i) => {
          const before = lastPart(base.moves[id]!);
          const clip = picks[id]!;
          if (before.clip === clip && !before.half && !before.mirror) return [id, { ...before }];
          const entry = together ? entryOf(order[0]!) : entryOf(id);
          const offsetBeats = entry + (base.moment === "kanon" ? leftToRight.indexOf(i) * kanonSchritt(takt) : 0);
          const followBeats = base.sync && i > 0 ? 1 + Math.round(lifeSeed(id)) : 0;
          return [
            id,
            {
              clip,
              offsetBeats,
              clipStartMs: from,
              ...(before.lagMs ? { lagMs: before.lagMs } : {}),
              ...(followBeats ? { followBeats } : {}),
            },
          ];
        }),
      ),
    };
  };

  // Variation: ab `atMs` tanzen alle den Antwort-Clip; Einstieg nach der Pose des Leads, im Kanon je Platz versetzt, die
  // Gruppe folgt dem Lead im Gleichtakt einen oder zwei Schläge später (wie beim Wechsel an einer Phrasengrenze)
  const addAnswer = (p: Phrase, a: { clip: string; atMs: number }, kanonBeats: (i: number) => number) => {
    const lead = p.moves[order[0]!]!;
    const beatOld = clipBeatAt(lead, a.atMs, timeScale);
    const entry = einstieg(lead.clip, beatOld, a.clip);
    order.forEach((id, i) => {
      const m = p.moves[id]!;
      const followBeats = p.sync && i > 0 ? 1 + Math.round(lifeSeed(id)) : 0;
      m.then = [
        {
          clip: a.clip,
          atMs: a.atMs,
          why: "antwort",
          clipStartMs: a.atMs,
          offsetBeats: entry + (p.moment === "kanon" ? kanonBeats(i) : 0),
          ...(m.lagMs ? { lagMs: m.lagMs } : {}),
          ...(followBeats ? { followBeats } : {}),
        },
      ];
    });
  };

  // Schleifen brechen (KONZEPT Stufe 19): läuft derselbe Clip LOOP_MAX_REPEATS-mal am Stück, tanzt die Figur eine Weile
  // einen verwandten Clip und kehrt zurück – A-A-B-A, im nächsten Durchgang auf der anderen Seite A-A-Ā-A (derselbe Clip
  // seitenverkehrt, lib/dance/mirror.ts; ohne verwandten Clip immer so). Kurze Clips wechseln so öfter,
  // lange (ab zwei Takten) laufen weiter durch. Im Gleichtakt und Kanon wechseln alle zugleich (der Lead bestimmt
  // Zeitpunkt und Einstieg), sonst jede Figur für sich. Derselbe Clip bekommt im Song immer dieselben Partner, damit der
  // Refrain bei jeder Wiederkehr gleich aussieht; eigener Zufall, die übrige Choreografie bleibt.
  const rLoop = rng(`${song.trackKey}:schleife${variant}`);
  const partners = new Map<string, string | null>();
  const loopLimitMs = (clip: string) => {
    const beats = mixamoById.get(clip)?.beats;
    if (!beats || clip === IDLE_CLIP || clip === WAVE_CLIP) return Infinity;
    return Math.max(1, Math.floor((LOOP_MAX_REPEATS * beats * beatMs) / barMs + 1e-6)) * barMs;
  };
  const partnerFor = (a: string, p: Phrase, members: string[], n: number, together: boolean) => {
    const alle = clipsFor(p.energy);
    const pool = clipsFor(p.energy, p.section === "chorus" || p.anlauf);
    const key = (k: number) => `${a}|${p.energy}|${members.join(",")}|${k % 2}${pool.length < alle.length ? "|voll" : ""}`;
    if (partners.has(key(n))) return partners.get(key(n)) ?? undefined;
    const other = partners.get(key(n + 1));
    const from = clipSize(a);
    const options = pool.filter(
      (c) =>
        c !== a &&
        c !== other &&
        c !== IDLE_CLIP &&
        members.every((id) => available[id]!.has(c)) &&
        !(together && CLIP_TRAITS[c]?.tags.floor),
    );
    // verwandt: ähnlich groß, passend zum Abschnitt
    const picked = options.length
      ? rLoop.weighted(options.map((c) => [c, weightOf(c, p.section) / (1 + 4 * Math.abs(clipSize(c) - from))] as const))
      : undefined;
    partners.set(key(n), picked ?? null);
    return picked;
  };
  /**
   * Frage–Antwort: links tanzt die gemeinsame Figur zwei Takte (von vorn), rechts atmet; dann antwortet rechts mit
   * einer eigenen Figur, während links ruht – im Wechsel bis zum Phrasenende. Wer in der Mitte steht, tanzt durch. Steht
   * niemand auf einer Seite, teilt sich die Reihe von links nach rechts in zwei Hälften.
   */
  const callAndResponse = (p: Phrase) => {
    const span = CALL_BARS * barMs;
    const turns = Math.floor((p.endMs - p.startMs) / span + 1e-6);
    const byX = [...order].sort((a, b) => p.positions[a]![0] - p.positions[b]![0]);
    let left = byX.filter((id) => p.positions[id]![0] < -0.1);
    let right = byX.filter((id) => p.positions[id]![0] > 0.1);
    if (!left.length || !right.length) {
      left = byX.slice(0, Math.floor(byX.length / 2));
      right = byX.slice(left.length);
    }
    if (!left.length || turns < 2) return;
    // Frage und Antwort: die Figur, die der Erste jeder Seite gewählt hat (wie im freien Tanz, darum verschieden)
    const ask = p.moves[left[0]!]!.clip;
    const reply = p.moves[right[0]!]!.clip;
    for (const id of [...left, ...right]) {
      const side = right.includes(id) ? reply : ask;
      const dance = available[id]!.has(side) ? side : p.moves[id]!.clip;
      const rest = available[id]!.has(IDLE_CLIP) ? IDLE_CLIP : dance;
      const clipAt = (k: number) => ((k % 2 === 0) === left.includes(id) ? dance : rest);
      const halb = (clip: string) => (halbOf(p, id, clip) ? { half: true as const } : {});
      p.moves[id] = {
        clip: clipAt(0),
        clipStartMs: p.startMs,
        offsetBeats: 0,
        ...halb(clipAt(0)),
        then: Array.from({ length: turns - 1 }, (_, i) => {
          const atMs = p.startMs + (i + 1) * span;
          return { clip: clipAt(i + 1), atMs, why: "frage" as const, clipStartMs: atMs, offsetBeats: 0, ...halb(clipAt(i + 1)) };
        }),
      };
    }
  };

  /**
   * Paare: je zwei Figuren, gleich weit links und rechts der Mitte (die äußersten zusammen, dann nach innen), tanzen
   * dieselbe Figur – die linke wie im Clip, die rechte spiegelbildlich. Die Figur des Paars ist die, die die linke im
   * freien Tanz gewählt hat (Zufall wie dort); wer allein in der Mitte steht, tanzt seine eigene. Singende Gäste nicht:
   * sie tauschen beim Singen den Platz mit dem Lead (lib/dance/evaluate.ts, applyFocus) und halten das Mikrofon.
   */
  const guests = new Set(Object.values(song.lyrics?.singers ?? {}));
  const pairsOf = (p: Phrase): [string, string][] => {
    const byX = order
      .filter((id, i) => i === 0 || !guests.has(cast[i]?.artistId ?? ""))
      .sort((a, b) => p.positions[a]![0] - p.positions[b]![0]);
    const out: [string, string][] = [];
    for (let i = 0; i < Math.floor(byX.length / 2); i++) {
      const [l, r] = [p.positions[byX[i]!]!, p.positions[byX[byX.length - 1 - i]!]!];
      // nur wer wirklich spiegelbildlich steht (gleich weit von der Mitte, gleich weit vorn)
      if (Math.abs(l[0] + r[0]) < PAIR_TOLERANCE && Math.abs(l[1] - r[1]) < PAIR_TOLERANCE && r[0] - l[0] > 0.5)
        out.push([byX[i]!, byX[byX.length - 1 - i]!]);
    }
    return out;
  };
  const pairUp = (p: Phrase) => {
    for (const [left, right] of pairsOf(p)) {
      const { then, ...lead } = p.moves[left]!;
      void then;
      if (lead.clip === IDLE_CLIP || !available[right]!.has(lead.clip)) continue;
      p.moves[right] = { ...lead, mirror: true };
    }
  };

  const run: Record<string, { clip: string; startMs: number }> = {};
  const breakLoops = (p: Phrase) => {
    // Frage–Antwort: die Seiten wechseln ohnehin alle zwei Takte – nur merken, was am Ende läuft; wer in der Mitte
    // durchtanzt, bricht seine Schleifen wie im freien Tanz
    const calls = order.filter((id) => p.moves[id]!.then?.some((x) => x.why === "frage"));
    for (const id of calls) {
      const last = moveParts(p.moves[id]!, p.startMs, p.endMs).at(-1)!;
      run[id] = { clip: last.part.clip, startMs: last.from };
    }
    const together = p.moment === "synchron" || p.moment === "kanon";
    const free = order.filter((id) => !calls.includes(id));
    // Paare wechseln gemeinsam (die gespiegelte Figur folgt der anderen), wer allein in der Mitte steht, für sich
    const pairs = p.moment === "paare" ? pairsOf(p).filter(([, r]) => p.moves[r]!.mirror) : [];
    const groups = together ? [order] : [...pairs, ...free.filter((id) => !pairs.some((x) => x.includes(id))).map((id) => [id])];
    for (const members of groups) {
      const lead = members[0]!;
      const base = p.moves[lead]!;
      // Wechsel des Leads (Zeit, Clip, Grund): bestehende Antworten im Refrain plus neue Schleifen-Brüche
      // flip: seitenverkehrt zur eigenen Bewegung (Wiederholung auf der anderen Seite)
      const plan: { atMs: number; clip: string; why: MoveStep["why"]; flip?: true }[] = [];
      let r = run[lead];
      for (const [k, seg] of moveParts(base, p.startMs, p.endMs).entries()) {
        const clip = seg.part.clip;
        if (k > 0) plan.push({ atMs: seg.from, clip, why: base.then![k - 1]!.why });
        let startMs = r?.clip === clip ? r.startMs : seg.from;
        let current = clip;
        const limit = loopLimitMs(clip);
        for (let n = 0; limit < Infinity; n++) {
          const due = p.startMs + Math.floor((startMs + limit - p.startMs) / barMs + 1e-6) * barMs;
          const at = Math.max(due, seg.from + barMs);
          const pause = Math.max(barMs, Math.round(limit / 2 / barMs) * barMs);
          // endet der Teil ohnehin bald (Antwort im Refrain, Phrasenende), lieber etwas länger als ein Partner für einen Takt
          if (seg.to - at < Math.min(pause, 2 * barMs) - 1e-6) break;
          // Zufall wie bisher verbrauchen; jeder zweite Bruch (und ohne Partner jeder) spiegelt die Figur stattdessen
          const partner = partnerFor(clip, p, members, n, together);
          const flip = n % 2 === 1 || !partner;
          const b = flip ? clip : partner!;
          const back = at + Math.min(pause, loopLimitMs(b));
          plan.push({ atMs: at, clip: b, why: "schleife", ...(flip ? { flip: true as const } : {}) });
          // reicht der Rest nicht mehr für einen Takt zurück, tanzt der Partner bis zum Ende des Teils
          if (back + barMs > seg.to + 1e-6) {
            [current, startMs] = [b, at];
            break;
          }
          plan.push({ atMs: back, clip, why: "schleife" });
          startMs = back;
        }
        r = { clip: current, startMs };
      }
      for (const id of members) run[id] = r!;
      if (!plan.some((x) => x.why === "schleife")) continue;
      // Einstieg nach der Pose des Leads; im Kanon behält jede Figur ihren Versatz zum Lead
      const leadSteps: MoveStep[] = [];
      for (const x of plan) {
        if (x.why === "antwort") {
          leadSteps.push(base.then!.find((s) => s.atMs === x.atMs)!);
          continue;
        }
        const before: Omit<Move, "then"> = leadSteps.at(-1) ?? base;
        const beatOld = clipBeatAt(before, x.atMs, timeScale);
        leadSteps.push({
          clip: x.clip,
          atMs: x.atMs,
          why: x.why,
          ...(x.flip ? { mirror: true as const } : {}),
          clipStartMs: x.atMs,
          offsetBeats: einstieg(before.clip, beatOld, x.clip),
          ...(halbOf(p, lead, x.clip) ? { half: true as const } : {}),
        });
      }
      for (const id of members) {
        const m = p.moves[id]!;
        const shift = p.moment === "kanon" ? m.offsetBeats - base.offsetBeats : 0;
        const followBeats = p.sync && id !== order[0] ? 1 + Math.round(lifeSeed(id)) : 0;
        m.then = leadSteps.map((step) =>
          step.why === "antwort"
            ? m.then!.find((s) => s.atMs === step.atMs)!
            : {
                ...withSide(step, !!m.mirror !== !!step.mirror),
                offsetBeats: step.offsetBeats + shift,
                ...(m.lagMs ? { lagMs: m.lagMs } : {}),
                ...(followBeats ? { followBeats } : {}),
              },
        );
      }
    }
  };

  /**
   * Gleichtakt höchstens UNISON_MAX_BARS am Stück: ist die Phrase länger, steigt die Crew beim letzten Wechsel davor
   * (Antwort im Refrain, Schleifen-Bruch) als Welle ein – je Platz von links nach rechts einen Schlag später. Gibt es
   * keinen Wechsel, kommt auf dem letzten ganzen Takt davor ein verwandter Clip als Welle. true, wenn sie sich löst.
   */
  const limitUnison = (p: Phrase, kanonBeats: (i: number) => number): boolean => {
    const limit = p.startMs + UNISON_MAX_BARS * barMs;
    if (!p.sync || p.endMs < limit + UNISON_SLACK_BARS * barMs - 1e-6) return false;
    const lead = p.moves[order[0]!]!;
    let cut = (lead.then ?? []).filter((x) => x.atMs > p.startMs && x.atMs <= limit + 1e-6).at(-1)?.atMs;
    if (cut === undefined) {
      // letzter ganzer Takt bis zur Grenze, der vorn und hinten mindestens einen Takt Platz lässt
      const changes = [p.startMs, ...(lead.then ?? []).map((x) => x.atMs), p.endMs];
      let at = p.startMs + Math.floor((limit - p.startMs) / barMs + 1e-6) * barMs;
      const room = (a: number) => changes.every((x) => Math.abs(x - a) >= barMs - 1e-6);
      while (at > p.startMs && !room(at)) at -= barMs;
      if (at <= p.startMs) return false;
      const before = moveParts(lead, p.startMs, p.endMs).findLast((x) => x.from < at)!.part;
      const clip = partnerFor(before.clip, p, order, 0, true);
      if (!clip) return false;
      const step: MoveStep = {
        clip,
        atMs: at,
        why: "welle",
        clipStartMs: at,
        offsetBeats: einstieg(before.clip, clipBeatAt(before, at, timeScale), clip),
        ...(halbOf(p, order[0]!, clip) ? { half: true as const } : {}),
      };
      for (const id of order) {
        const m = p.moves[id]!;
        m.then = [...(m.then ?? []).filter((x) => x.atMs < at), { ...step }, ...(m.then ?? []).filter((x) => x.atMs > at)];
      }
      cut = at;
    }
    // ab dem Wechsel: Einstieg wie beim Lead, je Platz versetzt; ohne Nachzügler und Verzögerung des Gleichtakts
    const leadSteps = p.moves[order[0]!]!.then!.map((x) => ({ ...x }));
    order.forEach((id, i) => {
      const m = p.moves[id]!;
      m.then = m.then!.map((x, k) => {
        if (x.atMs < cut! - 1e-6) return x;
        const { followBeats, lagMs, ...rest } = x;
        void followBeats;
        void lagMs;
        return { ...rest, offsetBeats: leadSteps[k]!.offsetBeats + kanonBeats(i) };
      });
    });
    return true;
  };

  return { halbOf, rampPhrase, addAnswer, callAndResponse, pairUp, breakLoops, limitUnison };
}
