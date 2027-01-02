import { aufsGesicht } from "@/lib/stage/kopf";
import type { LyricLine, SongStatic } from "@/lib/song-context/schema";
import { lastStartedIndex } from "@/lib/song-context/derive";
import { easeInOut, lerp2, mix3, type Vec2 } from "./formations";
import { abschiedsFahrt, halbzeitFahrt, openingFlight } from "./eroeffnungsflug";
import { showTime } from "@/lib/stage/vorspann";
import { stromausfallRest } from "@/lib/stage/stromausfall";
import { clipBeatAt, lastPart } from "@/lib/dance/bewegung";
import { bildTakte, CUT_BARS, cutBarsFor, cutShotAt, letzteEinstellung, ohneReste, ruhigeFahrtAt } from "./schnitt";
import { szeneAt, szenenPlaetze, szenenShotAt } from "@/lib/stage/dj-modus";
import { GRUPPEN_BARS, GRUPPEN_ENDE_BARS, GRUPPEN_SHOT_BARS } from "@/lib/stage/gruppen";
import { eigenheitAt } from "@/lib/dance/eigenheiten";
import { gruppentanzSchritte, gruppentanzShotAt } from "@/lib/stage/gruppentaenze";
import { bengaloShotAt } from "@/lib/stage/fankurve";
import { refrainLaserShotAt } from "@/lib/stage/refrain-laser";
import { raveShotAt } from "@/lib/stage/rave";
import { mitStampfen, stilleShotAt } from "@/lib/stage/stille";
import { ohohoShotAt } from "@/lib/stage/menge-rufe";
import { geldregenShotAt } from "@/lib/stage/geldregen";
import { pitShotAt, runterSchritte } from "@/lib/stage/pits";
import { mitGesten } from "@/lib/stage/rollen";
import { frozenTime, type PauseState } from "./pauses";
import { climaxAt, danceTime, SLOWMO_BARS } from "@/lib/stage/climax";
import { bremsZeit } from "@/lib/stage/uebergabe";
import { FAREWELL_CLIP, IDLE_CLIP } from "./clips";
import { poseDistance } from "./poses";
import {
  B_STAGE_Z,
  buildAt,
  droneShotAt,
  liftHeightAt,
  runwayAt,
  runwayDistance,
  runwayPlanAt,
  runwayPoint,
} from "@/lib/stage/staging";
import { signatureShotAt } from "@/lib/stage/signature";
import { carriedAt, publikumsbadAt } from "@/lib/stage/publikumsbad";
import { akustikAt } from "@/lib/stage/akustik";
import { doubletimeShotAt, lauschtAt } from "@/lib/stage/doubletime";
import { gehoertShotAt } from "@/lib/stage/dynamik";
import { blocksOf, showArcAt } from "@/lib/stage/show-arc";
import type { Cam, CameraPreset, Choreography, Move, Phrase } from "@/lib/dance/typen";
import { taktZeit } from "@/lib/dance/taktuhr";
import { phraseIndexAt, EXIT_BARS, exitAt } from "@/lib/dance/zeit";

/** Clip-Ebene; `mirror`: seitenverkehrt (Paare, lib/dance/mirror.ts) */
export type Layer = { clip: string; time: number; weight: number; mirror?: true };

/** derselbe Clip auf derselben Seite (ein Wechsel nur ins Spiegelbild wird übergeblendet wie ein Clipwechsel) */
const sameDance = (a: { clip: string; mirror?: true }, b: { clip: string; mirror?: true }) =>
  a.clip === b.clip && !!a.mirror === !!b.mirror;
const side = (m: { mirror?: true }) => (m.mirror ? { mirror: true as const } : {});

function clipTime(
  c: Choreography,
  m: { clipStartMs: number; offsetBeats: number; lagMs?: number; half?: true },
  t: number,
  versatzAb?: (clipStartMs: number) => number,
) {
  const versatzMs = versatzAb?.(m.clipStartMs) ?? 0;
  // Clips sind auf 120 BPM gebaut: 1 Schlag = 0,5 s Clip-Zeit.
  // Gezählt wird auf der Takt-Uhr (lib/dance/taktuhr.ts): läuft ein Clip in den nächsten Teil weiter, bleibt er im Takt.
  // Mit Mikrofon kommt der gehörte Schlag etwas später oder früher als geplant – der Einstieg des Clips bleibt derselbe.
  const seit = taktZeit(c, t) - (taktZeit(c, m.clipStartMs) + (m.lagMs ?? 0)) - versatzMs;
  const v = (seit / 1000) * c.timeScale * (m.half ? 0.5 : 1) + m.offsetBeats * 0.5;
  // vor dem ersten gehörten Schlag: das Ende der Schleife (Clips loopen über ganze Schläge)
  return v >= 0 ? v : versatzMs > 0 ? v + 96 : 0;
}

type Part = Omit<Move, "then">;

/**
 * Welcher Teil einer Bewegung zur Songzeit t läuft (mit Wechseln in der Phrase, `Move.then`, der letzte vor t),
 * welcher davor lief und ab wann übergeblendet wird
 */
export function partAt(c: Choreography, avatarId: string, t: number): { m: Part; prev?: Part; fromMs: number } | null {
  const i = phraseIndexAt(c, t);
  const p = c.phrases[i];
  const move = p?.moves[avatarId];
  if (!p || !move) return null;
  const steps = move.then ?? [];
  for (let k = steps.length - 1; k >= 0; k--) {
    const step = steps[k]!;
    if (t >= step.atMs) return { m: step, prev: k ? steps[k - 1] : move, fromMs: step.atMs };
  }
  const before = c.phrases[i - 1]?.moves[avatarId];
  return { m: move, prev: before && lastPart(before), fromMs: p.startMs };
}

/** Ab diesem Posenabstand (Hüfthöhen, Summe über Hände und Füße) wird über zwei Schläge überblendet */
const WIDE_BLEND = 1.6;

/** Überblendung in Schlägen beim Clipwechsel: 1, bei weit auseinanderliegenden Posen 2 */
export function blendBeats(
  c: Pick<Choreography, "timeScale">,
  from: { clip: string; clipStartMs: number; offsetBeats: number; half?: true; mirror?: true },
  to: { clip: string; offsetBeats: number; mirror?: true },
  atMs: number,
): number {
  // ins Spiegelbild: die Arme und Beine wechseln die Seite – weich über zwei Schläge
  if (!!from.mirror !== !!to.mirror) return 2;
  const beatOld = clipBeatAt(from, atMs, c.timeScale);
  const d = poseDistance(from.clip, beatOld, to.clip, to.offsetBeats);
  return Number.isFinite(d) && d > WIDE_BLEND ? 2 : 1;
}

/** Gehen beim Auftritt, Winken zum Abschied (Mixamo, siehe mixamo-loader) */
export const WALK_CLIP = "Mixamo_StandardWalk";
export const STAGE_CLIPS = [WALK_CLIP, FAREWELL_CLIP];
export { FAREWELL_CLIP };
/** Geste des Abgangs dieses Songs (`Choreography.farewell`, sonst Winken) */
export const farewellOf = (c: Choreography) => c.farewell ?? FAREWELL_CLIP;
/** Auftritt: so viele Takte vom Songstart (Abgang: `EXIT_BARS` in zeit.ts) */
export const ENTRANCE_BARS = 3;

/**
 * Gehen ohne Rutschen: der Geh-Clip läuft nach dem zurückgelegten Weg statt nach der Uhr – jeder Schritt deckt sich so
 * mit der Strecke, die die Figur tatsächlich zurücklegt (Füße bleiben beim Aufsetzen stehen). Der Mixamo-Clip
 * (Mixamo_StandardWalk) macht in 70 Bildern bei 30 Bildern/s vier Schritte zu je ~0,85 m.
 */
export const WALK_CLIP_SECONDS = 70 / 30;
export const WALK_CLIP_METERS = 3.4;
export const walkTime = (meters: number) => (Math.max(0, meters) / WALK_CLIP_METERS) * WALK_CLIP_SECONDS;

/** von wie weit seitlich die Crew auf die Bühne kommt */
export const OFFSTAGE_X = 6.5;

/**
 * Auftritt eines Tänzers zur Zeit t: 0 = noch hinter der Bühne, 1 = am Platz. Die Crew kommt nacheinander
 * (je zwei Schläge versetzt), der Lead zuletzt. Außerhalb des Auftritts 1.
 */
export function entranceAt(c: Choreography, avatarId: string, songT: number): number {
  // Vorspann: der Auftritt beginnt erst mit dem Einsatz
  const t = showTime(c, songT);
  const total = ENTRANCE_BARS * c.barMs;
  if (t >= total) return 1;
  // Hubpodest: der Lead kommt von unten, nicht von der Seite
  if (c.staging?.lift === "hoch" && avatarId === c.order[0]) return 1;
  const n = c.order.length;
  const rank = (c.order.indexOf(avatarId) + n - 1) % n; // Crew zuerst, Lead (Index 0) zuletzt
  const delay = rank * 2 * c.beatMs;
  const walk = total - (n - 1) * 2 * c.beatMs;
  return Math.min(Math.max((t - delay) / Math.max(walk, 1), 0), 1);
}

/** Welle: jeder beugt sich über diesen Anteil des Takts, der Letzte in der Reihe um WAVE_SHIFT später */
const BOW_WAVE_SPAN = 0.6;
const BOW_WAVE_SHIFT = 0.35;
/** „Nur der Lead“: so tief (Anteil) verbeugen sich die anderen */
const BOW_LEAD_OTHERS = 0.25;

/** Sprung zum Schluss (Fassung „sprung“ statt Verbeugung): Absprung vorbereiten (Anteil des letzten Takts) … */
const BOW_JUMP_CROUCH = [0.12, 0.38] as const;
/** … so weit beugt sich der Oberkörper dabei vor (Rad) … */
const BOW_JUMP_LEAN = 0.3;
/** … in der Luft (Anteil des Takts; danach reißt die Reihe die Hände hoch, `curtainRaiseAt`) und so hoch (m) */
const BOW_JUMP_AIR = [0.36, 0.72] as const;
export const BOW_JUMP_HEIGHT = 0.32;

/** Sprung zum Schluss: Höhe über dem Boden (m) im letzten Takt bei der Fassung „sprung“, sonst 0 */
export function bowJumpAt(c: Choreography, t: number): number {
  if (c.bow !== "sprung") return 0;
  const e = exitAt(c, t);
  if (e?.phase !== "verbeugen") return 0;
  const u = (e.u - BOW_JUMP_AIR[0]) / (BOW_JUMP_AIR[1] - BOW_JUMP_AIR[0]);
  return u > 0 && u < 1 ? 4 * BOW_JUMP_HEIGHT * u * (1 - u) : 0;
}

/**
 * Verbeugung: Vorbeugen des Oberkörpers (Rad) – hin und zurück über den letzten Takt. `who`: wer sich verbeugt und wo
 * er in der Reihe steht (`rank` 0 = links … 1 = rechts, ohne Reihe die Mitte); ohne `who` alle gemeinsam. Jede Fassung
 * ist vor dem Hochreißen der Hände (`curtainRaiseAt`) fast wieder aufgerichtet.
 */
export function bowAngleAt(c: Choreography, t: number, who?: { id: string; rank?: number }): number {
  const e = exitAt(c, t);
  if (e?.phase !== "verbeugen") return 0;
  const style = who ? (c.bow ?? "gemeinsam") : "gemeinsam";
  // Sprung statt Verbeugung: nur kurz in die Knie (Oberkörper leicht vor) zum Absprung
  if (style === "sprung") {
    const u = (e.u - BOW_JUMP_CROUCH[0]) / (BOW_JUMP_CROUCH[1] - BOW_JUMP_CROUCH[0]);
    return u > 0 && u < 1 ? BOW_JUMP_LEAN * Math.sin(Math.PI * u) : 0;
  }
  const u = style === "welle" ? (e.u - BOW_WAVE_SHIFT * (who?.rank ?? 0.5)) / BOW_WAVE_SPAN : e.u;
  if (u <= 0) return 0;
  const depth = style === "lead" && who?.id !== c.order[0] ? BOW_LEAD_OTHERS : 1;
  return depth * 0.75 * Math.sin(Math.PI * Math.min(u * 1.15, 1));
}

/** Clips für Drop-Momente (der erste, den der Avatar hat, wird genommen) */
const DROP_CLIPS = ["Dance_FestivalBounce", "Dance_PowerHit", "Dance_Shuffle", "Dance_Techno"];

type LiveSync = {
  /** so viel später (ms) als geplant kommt der gehörte Schlag für einen Clip, der zu dieser Songzeit begann (lib/dance/taktuhr.ts) */
  versatzAb?: (clipStartMs: number) => number;
  dropMs?: number | null;
  /** Break (lib/dance/pauses.ts): der Tanz steht auf dem Moment, in dem die Musik wegbrach */
  pause?: PauseState | null;
  clipsOf?: (avatarId: string) => ReadonlySet<string>;
};

/**
 * Animations-Ebenen eines Tänzers zur Songzeit t: Überblendung über einen Schlag beim Phrasenwechsel,
 * bei einem Drop für zwei Takte ein Höhepunkt-Clip (alle gemeinsam).
 */
export function layersAt(c: Choreography, avatarId: string, t: number, live: LiveSync = {}): Layer[] {
  const part = partAt(c, avatarId, t);
  if (!part) return [];
  const { m, prev, fromMs } = part;
  // Überblendung: ein Schlag; liegen die Posen weit auseinander (gemessen, lib/dance/poses.ts), zwei Schläge und weich
  const blend = prev && !sameDance(prev, m) ? blendBeats(c, prev, m, fromMs) : 1;
  // Gruppe folgt dem Lead: der Wechsel beginnt für diese Figur erst ein, zwei Schläge später
  const start = fromMs + (m.followBeats ?? 0) * c.beatMs;
  const raw = Math.min(Math.max((t - start) / (c.beatMs * blend), 0), 1);
  const w = blend > 1 ? easeInOut(raw) : raw;
  // Finale: Zeitlupe – die Tanz-Zeit läuft erst langsamer und holt dann auf (Phrasenwahl bleibt bei der Songzeit)
  // Innehalten vor dem großen Einsatz: im Blackout-Takt friert der Tanz nach einem halben Schlag ein
  const k = climaxAt(c.climaxes ?? [], t, c.barMs);
  // Break: der Tanz steht auf dem Moment, in dem die Musik wegbrach
  const tc = frozenTime(
    k?.phase === "blackout" ? Math.min(t, t - (k.beats - 0.5) * c.beatMs) : danceTime(c.climaxes ?? [], bremsZeit(c, t), c.barMs),
    live.pause ?? null,
  );
  let layers: Layer[] =
    !prev || sameDance(prev, m) || w >= 1
      ? [{ clip: m.clip, time: clipTime(c, m, tc, live.versatzAb), weight: 1, ...side(m) }]
      : w <= 0
        ? // folgt dem Lead: noch ganz im alten Clip
          [{ clip: prev.clip, time: clipTime(c, prev, tc, live.versatzAb), weight: 1, ...side(prev) }]
        : [
            { clip: prev.clip, time: clipTime(c, prev, tc, live.versatzAb), weight: 1 - w, ...side(prev) },
            { clip: m.clip, time: clipTime(c, m, tc, live.versatzAb), weight: w, ...side(m) },
          ];

  // Auftritt: gehen, kurz vor dem Ziel in den Tanz überblenden
  const arrive = entranceAt(c, avatarId, t);
  if (arrive < 1) {
    const walk = { clip: WALK_CLIP, time: walkTime(entranceDistance(c, avatarId, t)), weight: 1 };
    const wDance = Math.max(0, (arrive - 0.8) / 0.2);
    return wDance > 0 ? [{ ...walk, weight: 1 - wDance }, ...layers.map((l) => ({ ...l, weight: l.weight * wDance }))] : [walk];
  }
  // Laufsteg: der Lead geht hinaus bzw. zurück (am Ziel in den Tanz überblenden)
  const run = avatarId === c.order[0] ? runwayAt(runwayPlanAt(c.staging, t), t) : null;
  if (run && run.phase !== "draussen") {
    const ramp = run.phase === "hin" ? run.u : 1 - run.u; // Weg geschafft 0..1
    const wDance = Math.max(0, (ramp - 0.85) / 0.15);
    const from = c.phrases[phraseIndexAt(c, t)]?.positions[avatarId] ?? [0, 0];
    // hin: Weg bis u; zurück: der ganze Hinweg plus das schon wieder Zurückgelegte
    const meters = run.phase === "hin" ? runwayDistance(from, run.u) : 2 * runwayDistance(from, 1) - runwayDistance(from, run.u);
    const walk = { clip: WALK_CLIP, time: walkTime(meters), weight: 1 - wDance };
    return wDance > 0 ? [walk, ...layers.map((l) => ({ ...l, weight: l.weight * wDance }))] : [walk];
  }
  // Publikumsbad: der Lead geht an die Kante, liegt auf den Händen der Menge, geht zurück (am Platz in den Tanz)
  const bad =
    avatarId === c.order[0] && c.publikumsbad
      ? publikumsbadAt(c.publikumsbad, t, c.phrases[phraseIndexAt(c, t)]?.positions[avatarId] ?? [0, 0])
      : null;
  if (bad) {
    if (bad.walked === null) return [{ clip: IDLE_CLIP, time: t / 1000, weight: 1 }];
    const b = c.publikumsbad!;
    const back = t >= b.upMs ? (t - b.upMs) / (b.endMs - b.upMs) : 0;
    const wDance = Math.max(0, (back - 0.85) / 0.15);
    const walk = { clip: WALK_CLIP, time: walkTime(bad.walked), weight: 1 - wDance };
    return wDance > 0 ? [walk, ...layers.map((l) => ({ ...l, weight: l.weight * wDance }))] : [walk];
  }
  // Abgang: alle winken gemeinsam, dann Verbeugung (Grundhaltung; das Vorbeugen setzt der Avatar)
  const exit = exitAt(c, t);
  if (exit) {
    const into = exit.phase === "winken" ? Math.min(exit.u * 4, 1) : 1;
    const target =
      exit.phase === "winken"
        ? { clip: farewellOf(c), time: (t - (c.durationMs - EXIT_BARS * c.barMs)) / 1000, weight: into }
        : { clip: IDLE_CLIP, time: t / 1000, weight: 1 };
    return into < 1 ? [...layers.map((l) => ({ ...l, weight: l.weight * (1 - into) })), target] : [target];
  }

  // Stromausfall: die Tänzer hören auf zu tanzen und warten (zum Refrain-Einsatz sofort wieder im Tanz)
  // Akustik-Moment: die Crew auf der Hauptbühne hält inne und schaut dem Sänger auf der B-Bühne zu
  // … ebenso, wenn jemand doppelt so schnell rappt
  const rest = Math.max(stromausfallRest(c, t), avatarId === c.order[0] ? 0 : akustikAt(c, t), lauschtAt(c, avatarId, t));
  if (rest > 0)
    layers = [...layers.map((l) => ({ ...l, weight: l.weight * (1 - rest) })), { clip: IDLE_CLIP, time: t / 1000, weight: rest }];

  const drop = live.dropMs;
  if (drop != null && t >= drop && t < drop + 2 * c.barMs + c.beatMs) {
    const clips = live.clipsOf?.(avatarId);
    const peak = DROP_CLIPS.find((x) => !clips || clips.has(x));
    if (peak && peak !== m.clip) {
      const wIn = Math.min((t - drop) / c.beatMs, 1);
      const wOut = Math.min((drop + 2 * c.barMs + c.beatMs - t) / c.beatMs, 1);
      const pw = Math.max(0, Math.min(wIn, wOut));
      layers = [
        ...layers.map((l) => ({ ...l, weight: l.weight * (1 - pw) })),
        { clip: peak, time: clipTime(c, { clipStartMs: drop, offsetBeats: 0 }, t), weight: pw },
      ];
    }
  }
  layers = mitStampfen(c, layers, t, (ab) => clipTime(c, { clipStartMs: ab, offsetBeats: 0 }, t), live.clipsOf?.(avatarId));
  // Kreistanz, Polonaise, Line Dance: alle tanzen dieselben Schritte; „Alle runter!“: die Crew macht es vor
  const runter = runterSchritte(c, t);
  const schritte = gruppentanzSchritte(c, avatarId, t) ?? (runter && [runter]);
  if (!schritte) return layers;
  const sonst = 1 - schritte.reduce((s, l) => s + l.weight, 0);
  return [...layers.map((l) => ({ ...l, weight: l.weight * sonst })).filter((l) => l.weight > 1e-6), ...schritte];
}

/** Zeitstrahl, wer gerade singt (aufeinanderfolgende Zeilen desselben Sängers zusammengefasst). */
type FocusSegment = { startMs: number; artistId: string | undefined };

export function focusTimeline(song: SongStatic): FocusSegment[] {
  const lines: LyricLine[] = song.lyrics?.lines ?? [];
  const singers = song.lyrics?.singers ?? {};
  const out: FocusSegment[] = [];
  for (const l of lines) {
    const artistId = l.agent ? singers[l.agent] : undefined;
    if (out.at(-1)?.artistId !== artistId) out.push({ startMs: l.startMs, artistId });
  }
  return out;
}

const FOCUS_MS = 800;

function applyFocus(base: Record<string, Vec2>, order: string[], focusAvatar: string | undefined): Record<string, Vec2> {
  if (!focusAvatar || focusAvatar === order[0] || !base[focusAvatar]) return base;
  const lead = order[0]!;
  return { ...base, [focusAvatar]: base[lead]!, [lead]: base[focusAvatar]! };
}

/**
 * Positionen aller Tänzer zur Zeit t: Formationswechsel weich über einen Takt (max. 2 s),
 * der aktive Sänger tritt nach vorn (Platz des Leads).
 */
export function positionsAt(
  c: Choreography,
  t: number,
  focus: { timeline: FocusSegment[]; avatarOf: (artistId: string | undefined) => string | undefined },
): Record<string, Vec2> {
  const i = phraseIndexAt(c, t);
  const p = c.phrases[i]!;
  const prev = c.phrases[i - 1];
  const moveMs = Math.min(c.barMs, 2000);
  const w = easeInOut((t - p.startMs) / moveMs);
  const base: Record<string, Vec2> = {};
  for (const id of c.order) base[id] = prev ? lerp2(prev.positions[id]!, p.positions[id]!, w) : p.positions[id]!;
  // DJ-Modus: jede Szene hat ihre Aufstellung (Hintergrundsänger bleiben an ihrem Platz)
  Object.assign(base, szenenPlaetze(c, t, mitGesten(c.order, c.chor), base));

  // Auftritt: von der Seite auf den Platz gehen (Seite nach Platz; Lead von links)
  if (showTime(c, t) < ENTRANCE_BARS * c.barMs)
    for (const id of c.order) {
      const u = entranceAt(c, id, t);
      if (u >= 1) continue;
      const [x, z] = base[id]!;
      const from = (x > 0.01 ? 1 : -1) * OFFSTAGE_X;
      base[id] = [from + (x - from) * easeOutWalk(u), z];
    }

  const fi = lastStartedIndex(focus.timeline, t);
  if (fi < 0) return onRunway(c, t, base);
  const cur = applyFocus(base, c.order, focus.avatarOf(focus.timeline[fi]!.artistId));
  const before = applyFocus(base, c.order, focus.avatarOf(focus.timeline[fi - 1]?.artistId));
  const fw = easeInOut((t - focus.timeline[fi]!.startMs) / FOCUS_MS);
  return onRunway(c, t, Object.fromEntries(c.order.map((id) => [id, lerp2(before[id]!, cur[id]!, fw)])));
}

/** Laufsteg: der Lead verlässt seinen Platz über die Bühnenmitte bis auf die B-Bühne */
function onRunway(c: Choreography, t: number, pos: Record<string, Vec2>): Record<string, Vec2> {
  const run = runwayAt(runwayPlanAt(c.staging, t), t);
  const lead = c.order[0];
  if (!run || !lead || !pos[lead]) return pos;
  return { ...pos, [lead]: runwayPoint(pos[lead]!, run.u) };
}

/** Höhe eines Tänzers über dem Bühnenboden (Hubpodest: der Lead startet bzw. endet unter der Bühne) */
export function heightAt(c: Choreography, avatarId: string, t: number): number {
  return avatarId === c.order[0] ? liftHeightAt(c, c.staging?.lift, t) : 0;
}

/** Gehen: fast gleichmäßig, am Ende abbremsen */
/** Zurückgelegter Weg (m) beim Auftritt: von der Seite bis zum Platz (gleiche Kurve wie in positionsAt) */
function entranceDistance(c: Choreography, avatarId: string, t: number): number {
  const x = c.phrases[phraseIndexAt(c, t)]?.positions[avatarId]?.[0] ?? 0;
  const from = (x > 0.01 ? 1 : -1) * OFFSTAGE_X;
  return Math.abs(x - from) * easeOutWalk(entranceAt(c, avatarId, t));
}

const easeOutWalk = (u: number) => (u < 0.8 ? u * 1.05 : 0.84 + 0.16 * Math.sin(((u - 0.8) / 0.2) * (Math.PI / 2)));

/**
 * Blickrichtung (Rad um die Hochachse) beim Auftritt: in Gehrichtung zur Bühnenmitte, kurz vor dem Ziel zum
 * Publikum drehen. Sonst 0 (nach vorn).
 */
export function headingAt(c: Choreography, avatarId: string, t: number, x: number): number {
  // Laufsteg zurück: zur Bühne umdrehen, am Ziel wieder zum Publikum
  const run = avatarId === c.order[0] ? runwayAt(runwayPlanAt(c.staging, t), t) : null;
  if (run?.phase === "zurueck") return Math.PI * Math.min((1 - run.u) / 0.12, run.u / 0.15, 1);
  const u = entranceAt(c, avatarId, t);
  if (u >= 1) return 0;
  const walkDir = x > 0.01 ? -Math.PI / 2 : Math.PI / 2; // von rechts nach links bzw. umgekehrt
  const turn = Math.max(0, (u - 0.8) / 0.2);
  return walkDir * (1 - easeInOut(turn));
}

/** Kamera: Position, Blickziel und Bildwinkel (vertikal, Grad) */
const FOV = 36;
/** Brennweite der Schlagzeug-Nahaufnahme im Solo (Grad, zieht bis zum Ende des Solos um 4° enger) */
export const DRUM_FOV = 27;
/** … und auf ein Becken */
export const CYMBAL_FOV = 14;
type V3 = readonly [number, number, number];

/** Publikumskamera (Bühnenkante, seitlich) – Gäste im Publikum stehen nicht direkt vor ihr (lib/show/gaeste-lichter.ts) */
export const PUBLIKUM_CAM: Cam = { pos: [2.4, 2.3, 3.2], target: [-1.2, 0.6, 11], fov: 46 };

const CAMERA: Record<
  | "totale"
  | "halbnah"
  | "untersicht"
  | "seite"
  | "vogel"
  | "ueberkopf"
  | "publikum"
  | "tribuene"
  | "aufblick"
  | "panorama"
  | "rand"
  | "pit"
  | "reihen"
  | "kurve"
  | "pult"
  | "tunnel",
  Cam
> = {
  // Bühnenkante, seitlich: über die Menge hinweg (sie steht tiefer), die Bühnenlichter im Rücken
  publikum: PUBLIKUM_CAM,
  // hinter der Crew, erhöht: über die Köpfe auf das Publikum und die Ränge
  tribuene: { pos: [0.8, 3.0, -1.2], target: [0, 2.2, 18], fov: 52 },
  // knapp über dem Boden, steil nach oben: Tänzer, darüber Traverse, Rückwand, Portal
  aufblick: { pos: [0, 0.35, 6.2], target: [0, 3.2, -1.5], fov: 46 },
  // schräg von vorn, weit: die Bühne vor ihrer Umgebung
  panorama: { pos: [-3.4, 2.0, 8.6], target: [0.6, 1.6, -8], fov: 40 },
  // vom Rand der Halle: weit seitlich hinten, Tele über die Menge
  rand: { pos: [-7.6, 2.1, 11.5], target: [0.3, 1.15, -0.4], fov: 26 },
  // hoch hinter der Menge: hinunter auf Moshkreis, Wall of Death oder Circle Pit, dahinter die Bühne
  pit: { pos: [-4.8, 5, 14.6], target: [-2.1, -0.6, 6.2], fov: 48 },
  reihen: { pos: [3.4, 6, 13.6], target: [0.2, -0.9, 4.6], fov: 48 },
  // seitlich hinter der Menge: Fahnen und Bengalos vor der Bühne
  kurve: { pos: [5.4, 1.9, 14.4], target: [-0.9, 0.35, 3], fov: 40 },
  // über die Köpfe der Tänzer hinweg aufs Pult, auch wenn sie in der Mitte stehen
  pult: { pos: [2.1, 3.3, 5.6], target: [0, 1.35, -1.8], fov: 34 },
  tunnel: { pos: [0.5, 1.3, 12.2], target: [0, 1.8, 0], fov: 50 },
  // aus dem Publikum: zwischen den Köpfen der Menge, Blick auf die Bühne
  ueberkopf: { pos: [0.5, 0.95, 9.2], target: [0, 1.1, 0], fov: 30 },
  // Totale vom Mischpult-Turm: weit hinten, leicht erhöht, Tele – die ersten Reihen des Publikums stehen unten im Bild
  totale: { pos: [0, 2.2, 10.2], target: [0, 0.62, 0], fov: 24 },
  halbnah: { pos: [0, 1.45, 5.3], target: [0, 0.95, 0], fov: FOV },
  untersicht: { pos: [0, 0.55, 5.4], target: [0, 1.0, 0], fov: FOV },
  seite: { pos: [2.6, 1.3, 5.6], target: [0, 0.6, 0], fov: FOV },
  vogel: { pos: [0, 7.6, 3.4], target: [0, 0.3, -0.3], fov: FOV },
};
const ZOOM_END: Cam = { pos: [0, 1.35, 3.9], target: [0, 1.0, 0], fov: FOV };
/** Kamerakran: von schräg über den Köpfen links hinten hoch auf die rechte Seite über der Bühne */
const CRANE_START: Cam = { pos: [-4.2, 1.1, 9.4], target: [0, 1.1, 0], fov: 32 };
const CRANE_END: Cam = { pos: [3.2, 5.2, 5.6], target: [0, 0.6, -0.2], fov: FOV };
/** Outro: der Kran zieht sich nach hinten oben zurück – Abschied von der Bühne */
const CRANE_OUT_START: Cam = { pos: [0, 1.5, 5.2], target: [0, 1.0, 0], fov: FOV };
const CRANE_OUT_END: Cam = { pos: [0, 5.8, 13], target: [0, 0.8, 0], fov: 30 };

/** Anteil der Phrase zur Zeit t (0..1, geglättet) */
const phraseProgress = (p: Phrase, t: number) => easeInOut((t - p.startMs) / Math.max(p.endMs - p.startMs, 1));

/** Becken des Schlagzeugs in Weltkoordinaten – die Schnitte im Schlagzeug-Solo zielen darauf */
type DrumCymbals = {
  crash: V3;
  ride: V3;
  /** Snare-Fell – im Wirbel geht die Kamera darauf */
  snare?: V3;
  /** mit Mikrofon: Songzeit (ms) des zuletzt gehörten Crash-Schlags */
  crashHeardMs?: number | null;
  /** mit Mikrofon: letzter Snare-Schlag und Beginn des laufenden Wirbels (Songzeit, ms) */
  snareHeardMs?: number | null;
  snareRollMs?: number | null;
};

/** So lange (ms) nach dem letzten Schlag eines Wirbels bleibt die Kamera auf der Snare */
export const ROLL_HOLD_MS = 400;

/** Läuft gerade ein gehörter Snare-Wirbel (mit kurzem Nachhalten)? */
export function snareRollAt(d: Pick<DrumCymbals, "snareHeardMs" | "snareRollMs">, t: number): boolean {
  const { snareHeardMs: last, snareRollMs: start } = d;
  return start != null && last != null && last >= start && t >= start && t - last < ROLL_HOLD_MS;
}

/** Ein Crash so kurz (ms) nach dem letzten Wirbelschlag gilt als Ende des Wirbels (er endet auf dem Becken) */
export const ROLL_CRASH_MS = 300;

/** Endete der gehörte Wirbel auf dem Becken? Songzeit des Crashs, der ihn beendet hat, sonst null */
export function rollEndCrash(d: Pick<DrumCymbals, "snareHeardMs" | "snareRollMs" | "crashHeardMs">): number | null {
  const { snareRollMs: roll, snareHeardMs: last, crashHeardMs: crash } = d;
  if (roll == null || last == null || crash == null || last < roll) return null;
  return crash >= last && crash - last <= ROLL_CRASH_MS ? crash : null;
}

/** Endet ein Wirbel auf dem Becken, bleibt die Kamera so viele Takte auf dem Crash */
export const ROLL_CRASH_HOLD_BARS = 2;

/** So lange (Takte) bleibt die Kamera nach einem gehörten Crash darauf */
const CYMBAL_HOLD_BARS = 1;
/** Kam in so vielen Takten ein Crash, schneidet das Raster nicht mehr selbst aufs Crash */
const CYMBAL_FRESH_BARS = 4;

/**
 * Becken, auf das die Kamera im Schlagzeug-Solo gerade geht, sonst null (Kit). Raster: Takt 2 Crash, Takt 4 Ride.
 * Mit Mikrofon schneidet ein gehörter Crash sofort aufs Crash (einen Takt lang) und ersetzt den Raster-Crash; das Ride
 * bleibt im Raster – es läuft als Zeitgeber durch und würde die Kamera sonst festhalten. Ein gehörter Snare-Wirbel geht
 * allem vor: die Kamera bleibt auf dem Snare-Fell, bis er verklingt – endet er auf dem Becken, schneidet sie direkt aufs
 * Crash und bleibt zwei Takte dort.
 */
export function drumCymbalAt(c: Choreography, p: Phrase, t: number, d: DrumCymbals): V3 | null {
  // Wirbel endet auf dem Becken: von der Snare direkt aufs Crash, und dort etwas länger als bei einem einzelnen Crash
  const end = rollEndCrash(d);
  if (end !== null && t >= end && t - end < ROLL_CRASH_HOLD_BARS * c.barMs) return d.crash;
  // Snare-Wirbel (mit Mikrofon) geht vor: ganz nah aufs Fell, solange er läuft
  if (d.snare && snareRollAt(d, t)) return d.snare;
  const crash = d.crashHeardMs != null && d.crashHeardMs <= t ? t - d.crashHeardMs : Infinity;
  if (crash < CYMBAL_HOLD_BARS * c.barMs) return d.crash;
  const bar = Math.floor((t - p.startMs) / c.barMs) % 4;
  if (bar === 3) return d.ride;
  return bar === 1 && crash >= CYMBAL_FRESH_BARS * c.barMs ? d.crash : null;
}

/** Kamera einer Einstellung innerhalb ihrer Phrase; `focus` = Bodenposition des aktiven Sängers. */
function presetAt(
  c: Choreography,
  preset: CameraPreset,
  p: Phrase,
  t: number,
  focus: Vec2 | undefined,
  drums?: DrumCymbals,
  chibi?: boolean,
): Cam {
  switch (preset) {
    case "nah": {
      const [x, z] = focus ?? [0, 0];
      return aufsGesicht({ pos: [x * 0.6, 1.55, z + 2.3], target: [x, 1.42, z], fov: FOV }, chibi);
    }
    case "figur": {
      const [x, z] = focus ?? [0, 0];
      return { pos: [x * 0.75, 1.5, z + 4.1], target: [x, 1.2, z], fov: FOV };
    }
    case "solo": {
      // der Musiker steht hinten auf dem Podest: von schräg oben über die Köpfe der Tänzer, die davor stehen
      const [x, z] = focus ?? [0, -2.2];
      // Schlagzeug-Solo: Tele-Nahaufnahme aufs Kit (von weiter vorn, damit keine Tänzer im Weg stehen) –
      // Felle, Becken und Stöcke füllen das Bild, sie zieht über das Solo langsam enger. Im Takt geschnitten:
      // jeder zweite Takt geht ganz nah auf ein Becken, erst das Crash, dann das Ride
      if (drums) {
        const cym = drumCymbalAt(c, p, t, drums);
        if (cym) return { pos: [x * 0.8 - 0.4 + (cym[0] - x) * 0.8, 2.6, z + 3.6], target: cym, fov: CYMBAL_FOV };
        const w = phraseProgress(p, t);
        return { pos: [x * 0.8 - 0.4, 2.75, z + 3.6], target: [x, 1.3, z + 0.3], fov: DRUM_FOV - 4 * w };
      }
      return { pos: [x * 0.8, 2.75, z + 3.4], target: [x, 1.45, z], fov: FOV };
    }
    case "laufsteg": {
      // hinter der B-Bühne, Blick über den Steg auf den zurückgehenden Lead und die Bühne
      const [x, z] = focus ?? [0, B_STAGE_Z];
      return { pos: [1.3, 1.55, B_STAGE_Z + 2.6], target: [x * 0.5, 1.2, z - 1.2], fov: 34 };
    }
    case "bbuehne":
      // von der Bühnenkante schräg über den Lead auf der B-Bühne hinweg: er vorn, dahinter das Meer aus Händen
      return { pos: [1.3, 2.8, B_STAGE_Z - 2.7], target: [-0.2, 1.05, B_STAGE_Z + 2.2], fov: 40 };
    case "fan": {
      // erste Reihe, auf Augenhöhe der Menge (sie steht tiefer als die Bühne), neben dem Laufsteg
      const [x, z] = focus ?? [0, 0];
      return { pos: [1.35, 0.55, 5.7], target: [x, 1.45, z], fov: 32 };
    }
    case "handy": {
      // Handy eines Fans links in der Menge, über die Köpfe gehalten: auf den Sänger, zoomt über die Phrase langsam heran
      const [x, z] = focus ?? [0, 0];
      return { pos: [-3, 1.85, 10.6], target: [x * 0.7, 1.05, z], fov: 30 - 5 * phraseProgress(p, t) };
    }
    case "handkamera": {
      // in der Menge, schräg hinter dem Getragenen (zur Mitte hin, vor den Masten): er über den Händen, dahinter die Bühne
      const [x, z] = publikumsbadAt(c.publikumsbad, t, [0, 0])?.pos ?? [0, 5];
      return { pos: [x - 1.7, 2.6, z + 4.0], target: [x + 0.2, 0.9, z + 0.2], fov: 42 };
    }
    case "himmel":
      // flach über die Bühne in den Himmel: Traverse und Dach unten im Bild, darüber die Drohnen
      return { pos: [0, 1.0, 9.5], target: [0, 9.2, -8], fov: 46 };
    case "aufbau": {
      // langsame Fahrt auf den Sänger zu, die über den Aufbau enger wird
      const [x, z] = focus ?? [0, 0];
      const w = easeInOut(buildAt(c, t));
      const pos = [x * 0.5 + (x * 0.62 - x * 0.5) * w, 1.95 - 0.35 * w, z + 6.8 - 3.4 * w] as const;
      return aufsGesicht({ pos, target: [x, 1.35 + 0.1 * w, z], fov: 30 - 6 * w }, chibi, w);
    }
    case "kreisfahrt": {
      const a = 2 * Math.PI * phraseProgress(p, t);
      return { pos: [Math.sin(a) * 6.2, 1.7, Math.cos(a) * 6.2], target: [0, 0.8, 0], fov: FOV };
    }
    case "zoom": {
      const w = phraseProgress(p, t);
      return {
        pos: mix3(CAMERA.totale.pos, ZOOM_END.pos, w),
        target: mix3(CAMERA.totale.target, ZOOM_END.target, w),
        fov: CAMERA.totale.fov + (ZOOM_END.fov - CAMERA.totale.fov) * w,
      };
    }
    case "kran": {
      const w = easeInOut(phraseProgress(p, t));
      const [from, to] = p.section === "outro" ? [CRANE_OUT_START, CRANE_OUT_END] : [CRANE_START, CRANE_END];
      // im Bogen: der Ausleger schwenkt seitlich und steigt dabei
      const arc = Math.sin(Math.PI * w) * 0.8;
      const pos = mix3(from.pos, to.pos, w);
      return {
        pos: [pos[0], pos[1] + arc, pos[2]],
        target: mix3(from.target, to.target, w),
        fov: from.fov + (to.fov - from.fov) * w,
      };
    }
    default:
      return CAMERA[preset];
  }
}

/**
 * Kamera zur Zeit t: weicher Wechsel zwischen Einstellungen (1,5 Takte, max. 3 s), dazu leichtes Schweben.
 * Kreisfahrt und Zoom bewegen sich über die ganze Phrase; die Nahaufnahme folgt dem aktiven Sänger.
 */
export function cameraAt(
  c: Choreography,
  t: number,
  focus?: Vec2,
  opts: { drums?: DrumCymbals; crowdCut?: boolean; chibi?: boolean } = {},
): Cam {
  const { drums, chibi } = opts;
  const i = phraseIndexAt(c, t);
  const p: Phrase | undefined = c.phrases[i];
  if (!p) return CAMERA.totale;
  const prev = c.phrases[i - 1];
  // Wiedereinsatz nach der leisen Stelle (Mikrofon): harter Schnitt auf die Menge, die die Hände hochreißt
  const now = opts.crowdCut ? "publikum" : shotAt(c, t);
  // hohe Energie: harter Schnitt (wie ein Konzertmitschnitt), sonst weiche Fahrt in die neue Einstellung
  const bars = cutBarsFor(p, c);
  const cutStart = Number.isFinite(bars)
    ? Math.max(p.startMs, p.startMs + Math.floor((t - p.startMs) / (bars * c.barMs)) * bars * c.barMs)
    : p.startMs;
  // … ebenso zurück aus der Menge auf die Bühne (die weiche Fahrt gilt nur dem Beginn der Phrase)
  const hard =
    !!szeneAt(c, t) ||
    !!gehoertShotAt(c, t) ||
    !!doubletimeShotAt(c, t) ||
    p.energy >= 2 ||
    HARD_SHOTS.includes(now) ||
    (!!p.cut && cutStart > p.startMs);
  // ruhige Teile: langsame Fahrt von Einstellung zu Einstellung (`ohneStillstand`)
  const fahrt = ruhigeFahrtAt(p, prev, t, c.barMs);
  const before = fahrt ? fahrt.von : prev ? letzteEinstellung(prev) : p.camera;
  const a = hard ? presetAt(c, now, p, t, focus, drums, chibi) : presetAt(c, before, prev ?? p, t, focus, drums, chibi);
  const b = presetAt(c, now, p, t, focus, drums, chibi);
  const w = hard
    ? 1
    : fahrt
      ? easeInOut((t - fahrt.atMs) / fahrt.dauerMs)
      : easeInOut((t - Math.max(p.startMs, cutStart)) / Math.min(c.barMs * 1.5, 3000));
  // Signature-Moment und Bridge-Kontrast: ruhige Kamera – der Moment soll wirken, nicht die Kamera
  const calm = signatureShotAt(c.staging?.signatures, t) !== null || showArcAt(c, t).step === "kontrast";
  const sway = Math.sin(t / 4000) * (now === "nah" || calm ? 0.08 : 0.25);
  const pos = mix3(a.pos, b.pos, w);
  // Handkamera: leichtes Wackeln bei hoher Energie (deterministisch aus der Songzeit)
  // aus der ersten Reihe deutlich unruhiger (Handy über dem Kopf)
  const shake = calm
    ? 0
    : now === "fan" || now === "handkamera" || now === "handy"
      ? 0.035
      : p.energy >= 2 && now !== "vogel" && now !== "himmel"
        ? 0.012 * (p.energy - 1)
        : 0;
  const n = (k: number) => Math.sin(t / 211 + k) * 0.6 + Math.sin(t / 97 + 2 * k) * 0.4;
  const cam: Cam = {
    pos: [pos[0] + sway + shake * n(1), pos[1] + shake * n(2), pos[2]],
    target: ((tg) => [tg[0] + shake * n(3) * 0.6, tg[1] + shake * n(4) * 0.6, tg[2]] as const)(mix3(a.target, b.target, w)),
    fov: a.fov + (b.fov - a.fov) * w,
  };
  // springt die Menge mit dem Finale in den Pit, sieht man erst das (einen Takt lang)
  return openingFlight(c, t, abschiedsFahrt(c, t, halbzeitFahrt(c, t, pitShotAt(c, t) ? cam : finaleFlight(c, t, cam))));
}

/** Live-Wissen: so viele Takte zeigt die Kamera die mitsingende Menge beim Fan-Liebling */
export const LIVE_SHOT_BARS = 2;

/** Einstellung zur Zeit t: die des Moments, sonst die geplante mit ihren Schnitten – ohne Reste dazwischen, die nur kurz aufblitzen */
export function shotAt(c: Choreography, t: number): CameraPreset {
  return ohneReste(c, t, (x) => {
    const moment = momentShotAt(c, x);
    return { shot: moment ?? grundShotAt(c, x), moment: moment !== null };
  });
}

/** geplante Einstellung ohne Momente: mit zweiter Einstellung (`cut`) im Schnitt-Raster abwechselnd */
function grundShotAt(c: Choreography, t: number): CameraPreset {
  const p = c.phrases[phraseIndexAt(c, t)];
  if (!p) return "totale";
  // Bridge als Kontrast: ruhige Nahaufnahme statt Kreisfahrt, keine Schnitte
  if (showArcAt(c, t).step === "kontrast") return p.camera === "kreisfahrt" || p.camera === "kran" ? "nah" : p.camera;
  return cutShotAt(p, t, c);
}

/** Einstellung, die ein Moment des Songs verlangt, sonst null */
function momentShotAt(c: Choreography, t: number): CameraPreset | null {
  if (!c.phrases.length) return null;
  const still = stilleShotAt(c, t);
  if (still) return still;
  // Lead draußen auf der B-Bühne: über ihn hinweg in die Menge, im Wechsel mit der Nahaufnahme
  const walk = runwayPlanAt(c.staging, t);
  const run = runwayAt(walk, t);
  if (walk && run?.phase === "draussen")
    return Math.floor((t - walk.outEndMs) / (CUT_BARS * c.barMs)) % 2 === 0 ? "bbuehne" : "nah";
  // Publikumsbad: vom Fallen bis zum Hochhelfen folgt die Handkamera dem Sänger durch die Menge
  if (carriedAt(c, t)) return "handkamera";
  // Moshkreis, Wall of Death, Circle Pit: auf die Menge
  if (pitShotAt(c, t)) return "pit";
  // Bengalos: von hinten über die Menge
  if (bengaloShotAt(c, t)) return "kurve";
  if (raveShotAt(c, t)) return "tunnel";
  // Geldregen: über die Köpfe
  if (geldregenShotAt(c, t)) return "ueberkopf";
  // Mitsing-Moment: aus dem Publikum über die Köpfe – man sieht die Menge singen und den Sänger, der ihr das Mikro hinhält
  if (c.singAlong && t >= c.singAlong.startMs && t < c.singAlong.endMs) return "ueberkopf";
  // Leuchtanzug: von vorn auf die ganze Bühne – die Neon-Figuren tanzen im Dunkel (kein Schnitt aufs Publikum)
  const neon = c.leuchtanzug;
  if (neon && t >= neon.startMs && t < neon.endMs) return "totale";
  // Kreistanz, Polonaise, Line Dance: so, dass man den Weg sieht
  const tanz = gruppentanzShotAt(c, t);
  if (tanz) return tanz;
  // eine Figur zeigt, was nur sie kann
  if (eigenheitAt(c, t)) return "figur";
  // Live-Wissen (lib/show/live-wissen.ts): beim Fan-Liebling zwei Takte über die Köpfe – die Menge singt ab der ersten
  // Zeile mit; bei einer Rarität aufs Publikum, das den Song überrascht erkennt
  const fav = c.live?.sing;
  if (fav && t >= fav[0] && t < Math.min(fav[1], fav[0] + LIVE_SHOT_BARS * c.barMs)) return "ueberkopf";
  const rare = c.live?.cheer;
  if (rare && t >= rare[0] && t < rare[1]) return "publikum";
  // Stromausfall: nach dem ersten dunklen Takt über die Köpfe – die Menge singt im Schein der Handys weiter (bis zur
  // Totale vor dem Refrain-Einsatz)
  const out = c.stromausfall;
  if (out && t >= out.startMs + c.barMs && t < out.endMs && !chorusEntryShotAt(c, t)) return "ueberkopf";
  // Kostümwechsel: im Dunkel aufs Publikum (das Umziehen bleibt verborgen), mit dem Blitz zurück auf die Bühne
  if (c.kostuem && t >= c.kostuem.startMs + c.beatMs && t < c.kostuem.endMs) return "publikum";
  // Signature-Moment der Bühne: die Kamera zeigt ihn (statt mit ihm zu konkurrieren)
  const sig = signatureShotAt(c.staging?.signatures, t);
  if (sig) return sig;
  // großer Einsatz (mit Countdown, nicht das Finale – das hat seinen Kameraflug): einen Takt lang nah auf den Sänger
  if (c.climaxes?.some((k) => k.countdown && !k.finale && t >= k.atMs && t < k.atMs + bildTakte(c.barMs) * c.barMs)) return "nah";
  const special = specialShotAt(c, t);
  if (special) return special;
  const entry = chorusEntryShotAt(c, t);
  if (entry) return entry;
  // Zuschauergruppen: über die Köpfe – man sieht beide Hälften der Menge
  const gr = c.gruppen;
  if (gr && t >= gr.startMs && t < gr.endMs) {
    const bars = (t - gr.startMs) / c.barMs;
    if (bars < GRUPPEN_SHOT_BARS || bars >= GRUPPEN_BARS - GRUPPEN_ENDE_BARS) return "ueberkopf";
  }
  const zug = ohohoShotAt(c, t) ?? doubletimeShotAt(c, t);
  if (zug) return zug;
  if (refrainLaserShotAt(c.staging?.wandlaser, t, c.barMs)) return "panorama";
  if (refrainLaserShotAt(c.staging?.zechenlaser, t, c.barMs)) return "tunnel";
  // DJ-Modus: Einstellung der Szene
  const szene = szenenShotAt(c, t);
  if (szene) return szene;
  // Gehörtes Solo oder nur noch die Stimme (Mikrofon): nah heran, danach im Wechsel mit Abstand
  return gehoertShotAt(c, t);
}

/**
 * Refrain-Einsatz in drei Bildern: zwei Takte vorher die Totale (Bühne im Ganzen), beim Einsatz einen Takt der Sänger
 * im Spot, dann zwei Takte Schnitt aufs Publikum. Nach einem Countdown (Aufbau, Blackout, Sänger) folgt nur noch das
 * Publikum; das Finale hat seinen Kameraflug. Über 150 BPM bleibt auch der Sänger zwei Takte im Bild.
 */
export function chorusEntryShotAt(c: Choreography, t: number): CameraPreset | null {
  const bar = c.barMs;
  for (const b of blocksOf(c)) {
    if (b.section !== "chorus" || b.startMs < 4 * bar) continue;
    if (t < b.startMs - 2 * bar) break;
    const k = c.climaxes?.find((x) => Math.abs(x.atMs - b.startMs) < c.beatMs);
    if (k?.finale) continue;
    const s = b.startMs;
    const nah = s + bildTakte(bar) * bar;
    if (t >= nah && t < Math.min(nah + 2 * bar, b.endMs)) return "publikum";
    if (k?.countdown) continue;
    if (t >= s - 2 * bar && t < s) return "totale";
    if (t >= s && t < nah) return "nah";
  }
  return null;
}

/** Große Auftritte haben ihre eigene Einstellung: Drohnen-Show, Rückweg über den Laufsteg, Spannungsaufbau */
function specialShotAt(c: Choreography, t: number): CameraPreset | null {
  const st = c.staging;
  if (!st) return null;
  // Drohnen: Kamera in den Himmel (mit einem Blick zurück auf die Bühne dazwischen)
  if (droneShotAt(st.drones, t)) return "himmel";
  if (runwayAt(runwayPlanAt(st, t), t)?.phase === "zurueck") return "laufsteg";
  if (buildAt(c, t) > 0) return "aufbau";
  return null;
}

/** Einstellungen, in die hart geschnitten wird (keine Überblendung aus der vorigen Phrase) */
const HARD_SHOTS: CameraPreset[] = [
  "figur",
  "pult",
  "laufsteg",
  "handkamera",
  "bbuehne",
  "himmel",
  "aufbau",
  "fan",
  "handy",
  "rand",
  "publikum",
  "tribuene",
  "aufblick",
  "panorama",
  "pit",
  "reihen",
  "kurve",
  "tunnel",
];

/**
 * Start des Kameraflugs im Finale: hoch hinter dem Publikum, Blick über die Köpfe auf die Bühne – so hoch über dem
 * Mischpult-Turm (FOH, z ≈ 14), dass sein Dach unter dem Bildrand bleibt
 */
export const FLIGHT_START: Cam = { pos: [0, 7.2, 17.5], target: [0, 1.2, 0], fov: 30 };

/** Finale: über die Zeitlupe fliegt die Kamera von hinter dem Publikum auf ihre Einstellung zu. */
function finaleFlight(c: Choreography, t: number, cam: Cam): Cam {
  const f = c.climaxes?.find((x) => x.finale);
  if (!f) return cam;
  const u = (t - f.atMs) / (SLOWMO_BARS * c.barMs);
  if (u < 0 || u >= 1) return cam;
  const w = easeInOut(u);
  return {
    pos: mix3(FLIGHT_START.pos, cam.pos, w),
    target: mix3(FLIGHT_START.target, cam.target, w),
    fov: FLIGHT_START.fov + (cam.fov - FLIGHT_START.fov) * w,
  };
}

/** Drehbühne: Drehwinkel (Rad, um die Hochachse) – eine volle Umdrehung über die Phrase, sonst 0 (auch, wenn die Crew in einer Reihe oder im Cypher steht). */
export function stageAngleAt(c: Choreography, t: number): number {
  const p = c.phrases[phraseIndexAt(c, t)];
  const reihe = c.arminarm ?? c.linedance ?? c.cypher ?? c.rudern;
  if (reihe && p && reihe.startMs < p.endMs && reihe.endMs > p.startMs) return 0;
  return p?.turn ? 2 * Math.PI * phraseProgress(p, t) : 0;
}

/** Bildformat, für das die Kameraeinstellungen gebaut sind (z. B. 1280×800) */
export const REF_ASPECT = 1.6;

/**
 * Kamera an schmale Bildschirme anpassen (Handy hochkant): Bei gleicher Einstellung sähe man dort nur noch den Lead
 * bzw. in der Nahaufnahme nur sein Gesicht. Die Kamera rückt zurück und öffnet etwas, bis dieselbe Bühnenbreite
 * zu sehen ist wie im Querformat – zu ~70 % über Abstand, zu ~30 % über den Bildwinkel (weniger Verzerrung).
 * Liefert dazu den Faktor, um den sich der Abstand vergrößert (für Nebel). Breitere Formate bleiben unverändert.
 */
export function fitAspect(cam: Cam, aspect: number): { cam: Cam; distance: number } {
  const s = REF_ASPECT / Math.max(aspect, 0.2);
  if (s <= 1) return { cam, distance: 1 };
  const distance = Math.pow(s, 0.7);
  const tanK = s / distance; // Abstand × Bildwinkel ergibt zusammen genau s
  const [tx, ty, tz] = cam.target;
  const pos: [number, number, number] = [
    tx + (cam.pos[0] - tx) * distance,
    ty + (cam.pos[1] - ty) * distance,
    tz + (cam.pos[2] - tz) * distance,
  ];
  const fov = (2 * Math.atan(Math.tan((cam.fov * Math.PI) / 360) * tanK) * 180) / Math.PI;
  return { cam: { pos, target: cam.target, fov }, distance };
}

/**
 * Gewichtsverlagerung beim Clipwechsel: während der Überblendung geht die Figur kurz in die Knie (0..1, Sinusbogen) –
 * wie ein Tänzer, der das Gewicht verlagert, bevor die neue Bewegung beginnt. 0 außerhalb eines Wechsels.
 */
export function weightShiftAt(c: Choreography, avatarId: string, t: number): number {
  const part = partAt(c, avatarId, t);
  if (!part) return 0;
  const { m, prev, fromMs } = part;
  if (!prev || sameDance(prev, m)) return 0;
  const blend = blendBeats(c, prev, m, fromMs);
  const start = fromMs + (m.followBeats ?? 0) * c.beatMs;
  const u = (t - start) / (c.beatMs * blend);
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}
