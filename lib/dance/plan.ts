import { avatarById, timeScaleFor } from "@/lib/avatars/catalog";
import type { CastMember, Section, SectionKind, SongStatic } from "@/lib/song-context/schema";
import { contiguous } from "@/lib/song-context/sections";

export { contiguous };
import { ENERGY_CLIPS, IDLE_CLIP, WAVE_CLIP, genreBias, type Energy } from "./clips";
import { mixamoClips, mixamoForEnergy, mixamoGenreBias, mixamoOffStyle } from "./mixamo";
import { briefFor, energyLevel, type CrowdMode, type ShowMoment } from "@/lib/show/brief";
import type { EffectKind } from "@/lib/stage/themes";
import { slots, type Formation, type Vec2 } from "./formations";
import { planClimaxes, type Climax } from "@/lib/stage/climax";
import { bandKind, crowdStyleFor, songGenres, type BandKind, type BandRole, type CrowdStyle } from "@/lib/stage/band";
import { rng } from "./rng";
import { CLIP_TRAITS } from "./traits";
import { bestEntry } from "./poses";
import { lifeSeed } from "./life";
import type { Staging } from "@/lib/stage/staging";
import { crowdProfile } from "@/lib/stage/crowd";
import { planSingAlong, type SingAlong } from "@/lib/show/singalong";
import { trustedDrops, trustedPauses } from "@/lib/song-memory/memory";
import type { KnownPause } from "./pauses";
import { sectionsFromEnergy } from "@/lib/song-memory/energy-sections";

export type CameraPreset =
  | "totale"
  | "halbnah"
  | "untersicht"
  | "seite"
  /** Nahaufnahme des aktiven Sängers */
  | "nah"
  /** Band-Solo: von schräg oben über die Köpfe der Tänzer auf den Musiker hinten auf dem Podest */
  | "solo"
  /** 360°-Fahrt einmal um die Bühne (über die ganze Phrase) */
  | "kreisfahrt"
  /** hoch von oben */
  | "vogel"
  /** langsame Fahrt von der Totale auf die Tänzer zu */
  | "zoom"
  /** aus dem Publikum: über die Köpfe auf die Bühne */
  | "ueberkopf"
  /** Kamerakran: steigt über die Phrase vom Publikum hoch über die Bühne (im Outro: zieht sich zurück) */
  | "kran"
  /** Laufsteg: von der B-Bühne auf den Lead, der zur Hauptbühne zurückgeht (lib/stage/staging.ts) */
  | "laufsteg"
  /** B-Bühne: von der Bühnenkante über den Lead hinweg in die Menge */
  | "bbuehne"
  /** Handkamera aus der ersten Reihe: tief, leicht wackelig, zwischen erhobenen Armen */
  | "fan"
  /** Drohnen-Show: flach über der Bühne in den Nachthimmel */
  | "himmel"
  /** Spannungsaufbau vor dem Einsatz: langsame Fahrt auf den Sänger zu */
  | "aufbau"
  /** Refrain-Einsatz: von der Bühnenkante über die Menge – man sieht das Publikum reagieren */
  | "publikum"
  /** Stadion-Lichtwelle: von hinten über die Band in die Ränge */
  | "tribuene"
  /** von unten nach oben: Traverse, Portal, Lichtstrahlen aus der Rosette */
  | "aufblick"
  /** weit über die Bühne hinaus (Strand: das Meer dahinter) */
  | "panorama";

/** Choreografie-Moment: synchron, Kanon (gleicher Tanz als Welle), Solo (Lead im Spot), frei */
export type Moment = ShowMoment;

export type Move = {
  clip: string;
  /** Songzeit, ab der dieser Clip läuft (bleibt über Phrasen gleich, wenn der Clip weiterläuft) */
  clipStartMs: number;
  /** Kanon-Versatz bzw. Einstiegsphase in Schlägen */
  offsetBeats: number;
  /** kleiner, fester Zeitversatz dieser Figur (ms) – im Gleichtakt tanzt nicht jede auf die Millisekunde gleich */
  lagMs?: number;
  /** Gruppe folgt dem Lead: beim Wechsel in eine gemeinsame Bewegung steigt diese Figur so viele Schläge später ein */
  followBeats?: number;
  /** Variation in der Phrase (Refrain als Thema mit Variation): ab `atMs` tanzt die Figur diesen Clip weiter */
  then?: MoveStep;
};

/** Zweiter Teil einer Bewegung in derselben Phrase (`clipStartMs` = `atMs`) */
export type MoveStep = Omit<Move, "then"> & { atMs: number };

/** Der Teil einer Bewegung, der am Ende ihrer Phrase läuft (mit Variation der zweite) */
export function lastPart(m: Move): Omit<Move, "then"> {
  if (!m.then) return m;
  const { atMs, ...step } = m.then;
  void atMs;
  return step;
}

/** Alle Clips einer Bewegung (mit Variation zwei) */
export function moveClips(m: Move): string[] {
  return m.then ? [m.clip, m.then.clip] : [m.clip];
}

/** Refrain-Variation: jede Hälfte der Refrain-Phrase mindestens so viele Takte */
export const THEME_MIN_BARS = 3;

export type Phrase = {
  startMs: number;
  endMs: number;
  section: SectionKind;
  energy: Energy;
  /** alle tanzen denselben Clip synchron (moment „synchron“) */
  sync: boolean;
  /** wie die Tänzer zusammen tanzen */
  moment: Moment;
  formation: Formation;
  camera: CameraPreset;
  /** zweite Einstellung für Schnitte (bei hoher Energie alle 4 Takte hart zwischen beiden wechseln) */
  cut?: CameraPreset;
  /** Regieanweisung (KI): was das Publikum tut und welche Effekte beim Einsatz zünden */
  crowd?: CrowdMode;
  effects?: EffectKind[];
  /** Drehbühne: Podest mit Tänzern dreht sich während der Phrase einmal um 360° */
  turn: boolean;
  /** Band-Solo (Instrumentalteil mit Schwung): Kamera und Spot auf diesen Musiker, er tritt nach vorn */
  solo?: BandRole;
  moves: Record<string, Move>;
  positions: Record<string, Vec2>;
  /** Anlauf: letzte Takte des Vorrefrains – gleiche Aufstellung, aber größere Tänze (siehe ANLAUF_BARS) */
  anlauf?: true;
};

export type Choreography = {
  trackKey: string;
  bpm: number;
  beatMs: number;
  barMs: number;
  timeScale: number;
  phrases: Phrase[];
  /** Avatar-IDs in Rangfolge (Lead zuerst) */
  order: string[];
  /** Höhepunkte (Refrain-Einsätze, Finale) – siehe lib/stage/climax.ts */
  climaxes: Climax[];
  /** Songlänge (Abgang: Winken und Verbeugung in den letzten Takten) */
  durationMs: number;
  /** Publikum: Moshpit bei Rock, Feuerzeuge bei Balladen */
  crowdStyle: CrowdStyle;
  /** Mitsing-Moment im letzten Refrain (lib/show/singalong.ts) */
  singAlong?: SingAlong | null;
  /** aus dem Song-Gedächtnis bekannte Drops (Songzeit) – wirken wie live gemessene, nur punktgenau */
  knownDrops?: number[];
  /** aus dem Song-Gedächtnis bekannte Breaks (lib/dance/pauses.ts) – alle frieren punktgenau ein */
  knownPauses?: KnownPause[];
  /** Bühnenbau und Auftritte je Bühne und Abend (Laufsteg, Hubpodest, Aufbau, Drohnen) – lib/stage/staging.ts */
  staging?: Staging;
};

export type { CrowdStyle } from "@/lib/stage/band";

/** Einstellungen, die stehen (kein Fahrt) – nur zwischen diesen wird geschnitten */
export const STATIC_SHOTS: CameraPreset[] = ["totale", "halbnah", "untersicht", "seite", "vogel", "ueberkopf"];

const BASE_ENERGY: Record<SectionKind, Energy> = {
  intro: 0,
  verse: 1,
  prechorus: 2,
  chorus: 2,
  bridge: 1,
  instrumental: 2,
  outro: 0,
};

const FORMATIONS: Record<SectionKind, Formation[]> = {
  intro: ["halbkreis", "linie"],
  verse: ["v", "spotlight", "v"],
  prechorus: ["v", "linie"],
  chorus: ["linie", "halbkreis"],
  bridge: ["spotlight", "halbkreis"],
  instrumental: ["halbkreis", "linie", "v"],
  outro: ["linie"],
};

const CAMERAS: Record<SectionKind, CameraPreset[]> = {
  intro: ["zoom", "totale"],
  verse: ["halbnah", "nah", "totale", "seite", "nah"],
  prechorus: ["halbnah", "seite", "zoom"],
  chorus: ["untersicht", "totale", "kreisfahrt", "vogel", "kran"],
  bridge: ["nah", "seite", "kreisfahrt"],
  instrumental: ["totale", "seite", "untersicht", "kreisfahrt", "vogel", "kran"],
  outro: ["totale"],
};

/**
 * Vorrefrain: die letzten so vielen Takte werden zum Anlauf – Aufstellung, Kamera und Moment bleiben, die Tänzer
 * wechseln aber in größere Bewegungen (rampFit). Nur wenn die letzte Phrase des Vorrefrains mindestens doppelt so lang ist.
 */
export const ANLAUF_BARS = 4;

/** Abschnitte, in denen sich die Drehbühne drehen darf (Anteil der Phrasen) */
const TURN_CHANCE: Partial<Record<SectionKind, number>> = { chorus: 0.4, instrumental: 0.5, bridge: 0.35 };

/** Ohne Lyrics: Abschnitte aus der Songdauer schätzen (Intro, Wechsel mittel/hoch, Outro). */
export function fallbackSections(durationMs: number, barMs: number): Section[] {
  const out: Section[] = [];
  const intro = Math.min(8 * barMs, durationMs * 0.15);
  const outro = Math.max(durationMs - 16 * barMs, intro);
  out.push({ kind: "intro", startMs: 0, endMs: intro });
  let t = intro;
  let i = 0;
  while (t < outro) {
    const end = Math.min(t + 16 * barMs, outro);
    out.push({ kind: i++ % 2 === 0 ? "verse" : "instrumental", startMs: t, endMs: end });
    t = end;
  }
  if (outro < durationMs) out.push({ kind: "outro", startMs: outro, endMs: durationMs });
  return out;
}

function energyFor(kind: SectionKind, song: SongStatic): Energy {
  // die Regie (KI) kennt den Song: ihre Energie je Abschnitt geht vor
  const directed = briefFor(song.show, kind);
  if (directed) return energyLevel(directed.energy);
  let e = BASE_ENERGY[kind] as number;
  if (song.music.mood === "energetisch" && kind !== "intro" && kind !== "outro") e++;
  if (song.music.mood === "ruhig") e--;
  return Math.min(Math.max(e, 0), 3) as Energy;
}

/**
 * Plant die Choreografie eines Songs: Phrasen von 8/16 Takten (und an jedem Abschnittswechsel),
 * Clip pro Tänzer mit Wiederholungssperre, Refrains synchron, sonst Varianten mit Kanon,
 * wechselnde Formationen und Kameraeinstellungen. Deterministisch pro Track.
 */
export function planChoreography(
  song: SongStatic,
  bpm: number,
  opts: {
    /** Tänze der letzten Songs des Abends – werden seltener gewählt (Abwechslung über die Setlist) */
    avoidClips?: ReadonlySet<string>;
  } = {},
): Choreography {
  const timeScale = timeScaleFor(bpm);
  const beatMs = 500 / timeScale; // ein Tanz-Schlag (Clips: 1 Schlag = 0,5 s bei 120 BPM)
  const barMs = beatMs * 4;
  // Tagesform (variant): gleicher Song, an einem anderen Tag andere Auswahl
  const variant = song.variant ? `:${song.variant}` : "";
  const r = rng(`${song.trackKey}:${Math.round(bpm)}${variant}`);
  // eigener Zufall für die Drehbühne – ändert die übrige Choreografie nicht
  const rTurn = rng(`${song.trackKey}:drehbuehne${variant}`);
  // eigener Zufall für die Momente (synchron/Kanon/Solo/frei)
  const rMoment = rng(`${song.trackKey}:moment${variant}`);
  // eigener Zufall für Schnitte und Publikumsperspektive (ändert sonst nichts)
  const rCam = rng(`${song.trackKey}:schnitt${variant}`);
  // eigener Zufall für den Anlauf im Vorrefrain (ändert die übrige Choreografie nicht)
  const rRamp = rng(`${song.trackKey}:anlauf${variant}`);
  // eigener Zufall für die Variation der Refrain-Routine (ändert die übrige Choreografie nicht)
  const rTheme = rng(`${song.trackKey}:thema${variant}`);
  const avoid = opts.avoidClips;
  const genres = songGenres(song);
  const bias = genreBias(genres);
  mixamoGenreBias(genres).forEach((c) => bias.add(c));
  // passender Stil doppelt so oft, fremder Stil (z. B. Breakdance bei Swing) seltener
  const offStyle = mixamoOffStyle(genres);
  const weightOf = (c: string, kind?: SectionKind) =>
    (bias.has(c) ? 2 : offStyle.has(c) ? 0.35 : 1) * (avoid?.has(c) ? 0.25 : 1) * (kind ? sectionFit(c, kind, genres) : 1);
  // Mixamo-Tänze passen auf alle Avatare (gemeinsames Skelett) und kommen zu den eingebauten Clips dazu
  const clipsFor = (e: Energy) => [...ENERGY_CLIPS[e], ...mixamoForEnergy(e)];

  const cast = [...song.cast].sort((a, b) => rankOf(a) - rankOf(b) || Math.abs(a.position) - Math.abs(b.position));
  const order = cast.map((c) => c.avatarId);
  const clipsOf = (id: string) => new Set([...(avatarById.get(id)?.clips ?? []), ...mixamoClips.map((c) => c.id)]);
  const available = Object.fromEntries(order.map((id) => [id, clipsOf(id)]));
  const recent: Record<string, string[]> = Object.fromEntries(order.map((id) => [id, []]));

  const sections = song.lyrics?.sections.length
    ? contiguous(song.lyrics.sections, song.track.durationMs)
    : // ohne Lyrics-Abschnitte: aus dem gemessenen Energieverlauf (Song-Gedächtnis), sonst nach der Songlänge geschätzt
      (song.memory?.energy && sectionsFromEnergy(song.memory.energy, song.track.durationMs, barMs)) ||
      fallbackSections(song.track.durationMs, barMs);

  const phrases: Phrase[] = [];
  let prevFormation: Formation | undefined;
  // Band (nach Genre): Instrumentalteile mit Schwung werden zum Solo eines Musikers
  const band = bandKind(genres);
  let solos = 0;

  // Anlauf: gleiche Aufstellung wie die Phrase davor, größere Tänze, Energie höchstens bis zum Refrain
  const chorusEnergy = energyFor("chorus", song);
  const rampPhrase = (base: Phrase, from: number, to: number): Phrase => {
    const energy = Math.max(base.energy, Math.min(base.energy + 1, chorusEnergy)) as Energy;
    const together = base.moment === "synchron" || base.moment === "kanon";
    const picks: Record<string, string> = {};
    // nur Clips, die größer sind als der bisherige (gibt es keinen, bleibt die Auswahl offen)
    const options = (list: string[], current: string) => {
      const from = clipSize(current);
      const bigger = list.filter((c) => clipSize(c) > from);
      return (bigger.length ? bigger : list).map((c) => [c, weightOf(c) * rampFit(c, from, genres)] as const);
    };
    if (together) {
      const lead = base.moves[order[0]!]!.clip;
      const common = clipsFor(energy).filter((c) => order.every((id) => available[id]!.has(c)) && !CLIP_TRAITS[c]?.tags.floor);
      const clip = common.length ? rRamp.weighted(options(common, lead)) : lead;
      order.forEach((id) => (picks[id] = clip));
    } else {
      const used = new Set<string>();
      order.forEach((id, i) => {
        // im Solo tanzt nur der Lead größer, die Crew hält weiter still
        if (base.moment === "solo" && i > 0) return (picks[id] = base.moves[id]!.clip);
        const all = clipsFor(energy).filter((c) => available[id]!.has(c));
        const fresh = all.filter((c) => !used.has(c));
        const opts = options(fresh.length ? fresh : all, base.moves[id]!.clip);
        picks[id] = opts.length ? rRamp.weighted(opts) : base.moves[id]!.clip;
        used.add(picks[id]!);
      });
    }
    const leftToRight = order.map((_, i) => i).sort((a, b) => base.positions[order[a]!]![0] - base.positions[order[b]!]![0]);
    const entryOf = (who: string) => {
      const m = base.moves[who]!;
      const beatOld = Math.round(((from - m.clipStartMs) / 1000) * timeScale * 2 + m.offsetBeats);
      return bestEntry(m.clip, beatOld, picks[who]!);
    };
    return {
      ...base,
      startMs: from,
      endMs: to,
      energy,
      turn: false,
      cut: undefined,
      anlauf: true,
      moves: Object.fromEntries(
        order.map((id, i) => {
          const before = base.moves[id]!;
          const clip = picks[id]!;
          if (before.clip === clip) return [id, { ...before }];
          const entry = together ? entryOf(order[0]!) : entryOf(id);
          const offsetBeats = entry + (base.moment === "kanon" ? leftToRight.indexOf(i) : 0);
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
    const beatOld = Math.round(((a.atMs - lead.clipStartMs) / 1000) * timeScale * 2 + lead.offsetBeats);
    const entry = bestEntry(lead.clip, beatOld, a.clip);
    order.forEach((id, i) => {
      const m = p.moves[id]!;
      const followBeats = p.sync && i > 0 ? 1 + Math.round(lifeSeed(id)) : 0;
      m.then = {
        clip: a.clip,
        atMs: a.atMs,
        clipStartMs: a.atMs,
        offsetBeats: entry + (p.moment === "kanon" ? kanonBeats(i) : 0),
        ...(m.lagMs ? { lagMs: m.lagMs } : {}),
        ...(followBeats ? { followBeats } : {}),
      };
    });
  };

  // Schlussrefrain als Höhepunkt; der Refrain hat eine feste Routine (Wiedererkennung wie bei echten Shows)
  const lastChorus = sections.map((x) => x.kind).lastIndexOf("chorus");
  const finalChorus = (i: number) => i === lastChorus && sections.filter((x) => x.kind === "chorus").length > 1;
  let chorusRoutine: string | undefined;
  // Thema mit Variation: die zweite Hälfte jeder Refrain-Phrase antwortet mit einem verwandten Clip (fest je Song, damit
  // der Refrain erkennbar bleibt); im Schlussrefrain mit einem größeren als die Antwort davor (die Routine ist oft schon
  // der größte Clip)
  let chorusAnswer: string | undefined;
  const answerFor = (routine: string, common: string[], final: boolean) => {
    const from = clipSize(routine);
    const others = common.filter((c) => c !== routine);
    if (final) {
      const base = chorusAnswer ? clipSize(chorusAnswer) : from;
      const fresh = others.filter((c) => c !== chorusAnswer);
      // größer – ist die Antwort schon ganz groß, mindestens gleich groß, aber eine andere
      const larger = fresh.filter((c) => clipSize(c) > base);
      const bigger = larger.length ? larger : fresh.filter((c) => clipSize(c) >= base);
      if (bigger.length) return rTheme.weighted(bigger.map((c) => [c, weightOf(c) * rampFit(c, base, genres)] as const));
    }
    if (chorusAnswer && others.includes(chorusAnswer)) return chorusAnswer;
    if (!others.length) return undefined;
    // verwandt: ähnlich groß wie die Routine, passend zum Refrain
    const picked = rTheme.weighted(
      others.map((c) => [c, weightOf(c, "chorus") / (1 + 4 * Math.abs(clipSize(c) - from))] as const),
    );
    if (!final) chorusAnswer = picked;
    return picked;
  };
  for (const [secIndex, sec] of sections.entries()) {
    let t = sec.startMs;
    let inSection = 0;
    while (t < sec.endMs - 1) {
      const bars = r.weighted([
        [8, 2],
        [16, 1],
      ] as const);
      let end = Math.min(t + bars * barMs, sec.endMs);
      if (sec.endMs - end < 4 * barMs) end = sec.endMs; // kurze Reste anhängen
      // Vorrefrain: die letzten Takte als Anlauf abtrennen (alle Entscheidungen dieser Phrase bleiben wie ohne)
      const rampFrom =
        sec.kind === "prechorus" && end === sec.endMs && end - t >= 2 * ANLAUF_BARS * barMs
          ? end - ANLAUF_BARS * barMs
          : undefined;
      // Schlussrefrain eine Stufe höher – außer die Regie (KI) gibt die Energie vor
      const energy = (
        secIndex === lastChorus && sections.filter((x) => x.kind === "chorus").length > 1 && !briefFor(song.show, sec.kind)
          ? Math.min(3, energyFor(sec.kind, song) + 1)
          : energyFor(sec.kind, song)
      ) as Energy;
      const isFirst = phrases.length === 0;
      const moment =
        isFirst && sec.kind === "intro"
          ? "frei"
          : momentFor(sec.kind, energy, inSection, rMoment, briefFor(song.show, sec.kind)?.moment);
      inSection++;
      const sync = moment === "synchron";
      const formationOptions = FORMATIONS[sec.kind].filter((f) => f !== prevFormation || FORMATIONS[sec.kind].length === 1);
      let formation = r.pick(formationOptions);
      let camera = r.pick(CAMERAS[sec.kind]);
      if (moment === "solo") {
        // Solo: Lead vorne im Spot, Kamera bleibt nah dran
        formation = "spotlight";
        if (!["nah", "halbnah", "zoom"].includes(camera)) camera = rMoment.pick(["nah", "halbnah"] as const);
      }
      prevFormation = formation;
      const solo = sec.kind === "instrumental" && energy >= 2 && band ? soloRole(band, solos++) : undefined;
      if (solo) camera = "solo"; // auf den Solisten (Director richtet sie auf ihn aus)
      // Aus dem Publikum: manchmal statt der Totale über die Köpfe filmen
      if (camera === "totale" && (sec.kind === "chorus" || sec.kind === "instrumental") && rCam.next() < 0.4)
        camera = "ueberkopf";
      // nicht zusammen mit Kreisfahrt (hebt sich auf) oder Nahaufnahme (Sänger dreht sich weg)
      const turn =
        moment !== "solo" &&
        rTurn.next() < (TURN_CHANCE[sec.kind] ?? 0) &&
        camera !== "kreisfahrt" &&
        camera !== "kran" &&
        camera !== "nah" &&
        camera !== "solo" &&
        end - t >= 4 * barMs;

      const pool = (id: string, avoid: string[]) => {
        const all = clipsFor(energy).filter((c) => available[id]!.has(c));
        const fresh = all.filter((c) => !avoid.includes(c));
        return (fresh.length ? fresh : all).map((c) => [c, weightOf(c, sec.kind)] as const);
      };

      const moves: Record<string, string> = {};
      let answer: { clip: string; atMs: number } | undefined;
      if (moment === "synchron" || moment === "kanon") {
        // gemeinsam getanzt: keine Bodenakrobatik (die Gruppe läge sonst am Boden)
        const common = clipsFor(energy).filter((c) => order.every((id) => available[id]!.has(c)) && !CLIP_TRAITS[c]?.tags.floor);
        const lead = order[0]!;
        const fresh = common.filter((c) => !recent[lead]!.includes(c));
        const picked = r.weighted((fresh.length ? fresh : common).map((c) => [c, weightOf(c, sec.kind)] as const));
        // Refrain: dieselbe Routine in jedem Refrain (solange alle sie haben)
        const clip =
          sec.kind === "chorus" && chorusRoutine && order.every((id) => available[id]!.has(chorusRoutine!))
            ? chorusRoutine
            : picked;
        if (sec.kind === "chorus" && !chorusRoutine) chorusRoutine = clip;
        order.forEach((id) => (moves[id] = clip));
        const phraseBars = Math.round(((rampFrom ?? end) - t) / barMs);
        const half = Math.floor(phraseBars / 2);
        if (sec.kind === "chorus" && clip === chorusRoutine && half >= THEME_MIN_BARS) {
          const b = answerFor(clip, common, finalChorus(secIndex));
          if (b) answer = { clip: b, atMs: t + (phraseBars - half) * barMs };
        }
      } else if (moment === "solo") {
        // Lead tanzt, die Crew hält still (atmet nur)
        order.forEach((id, i) => {
          if (i > 0) return (moves[id] = available[id]!.has(IDLE_CLIP) ? IDLE_CLIP : (pool(id, [])[0]?.[0] ?? IDLE_CLIP));
          const opts = pool(id, recent[id]!);
          moves[id] = opts.length ? r.weighted(opts) : IDLE_CLIP;
        });
      } else {
        const used = new Set<string>();
        order.forEach((id, i) => {
          // Beim Songstart winken der Lead und alle Artists, denen du folgst
          const followed = !!song.user?.artists[cast[i]?.artistId ?? ""]?.following;
          if ((i === 0 || followed) && phrases.length === 0 && sec.kind === "intro" && available[id]!.has(WAVE_CLIP))
            return (moves[id] = WAVE_CLIP);
          // Nebenfiguren möglichst andere Variante als die anderen
          const opts = pool(id, [...recent[id]!, ...used]);
          const clip = opts.length ? r.weighted(opts) : IDLE_CLIP;
          used.add(clip);
          moves[id] = clip;
        });
      }

      const prev = phrases.at(-1);
      const s = slots(formation, order.length);
      // Kanon: Welle von links nach rechts – je Platz einen Schlag später
      const leftToRight = order.map((_, i) => i).sort((a, b) => s[a]![0] - s[b]![0]);
      const kanonBeats = (i: number) => leftToRight.indexOf(i);
      phrases.push({
        startMs: t,
        endMs: rampFrom ?? end,
        section: sec.kind,
        energy,
        sync,
        moment,
        formation,
        camera,
        // Schnitte: bei hoher Energie, stehender Einstellung und ohne Drehbühne eine zweite Einstellung
        ...(energy >= 2 && !turn && moment !== "solo" && STATIC_SHOTS.includes(camera) && end - t >= 8 * barMs
          ? { cut: rCam.pick(STATIC_SHOTS.filter((x) => x !== camera && x !== "vogel")) }
          : {}),
        turn,
        ...(solo ? { solo } : {}),
        ...directives(song, sec.kind),
        moves: Object.fromEntries(
          order.map((id, i) => {
            const clip = moves[id]!;
            // Zufallsfolge wie bisher verbrauchen (früher: zufälliger Versatz 0/2/4) – sonst verschieben sich alle
            // späteren Entscheidungen (Formation, Kamera) jedes Songs
            if (!(moment === "kanon" || sync || moment === "solo" || i === 0)) r.pick([0, 2, 4]);
            const beforeMove = prev?.moves[id];
            const before = beforeMove && lastPart(beforeMove);
            // läuft der Clip weiter, bleibt alles, wie es ist
            if (before?.clip === clip && (moment !== "kanon" || before.offsetBeats === kanonBeats(i))) return [id, { ...before }];
            // Einstieg: die Phase des neuen Clips, deren Pose an die des alten in diesem Moment anschließt; im Gleichtakt
            // und Kanon bestimmt der Lead die Phase für alle (sonst liefen sie auseinander)
            const entryOf = (who: string) => {
              const pm = prev?.moves[who];
              const m = pm && lastPart(pm);
              if (!m) return 0;
              const beatOld = Math.round(((t - m.clipStartMs) / 1000) * timeScale * 2 + m.offsetBeats);
              return bestEntry(m.clip, beatOld, moves[who]!);
            };
            const together = sync || moment === "kanon";
            const entry = together ? entryOf(order[0]!) : entryOf(id);
            const offsetBeats = entry + (moment === "kanon" ? kanonBeats(i) : 0);
            // im Gleichtakt: jede Figur ein wenig anders spät (fest je Figur, 0–80 ms), der Lead genau auf dem Schlag
            const lagMs = sync && i > 0 ? Math.round(lifeSeed(id) * 80) : 0;
            // Lead beginnt die neue gemeinsame Bewegung, die Gruppe folgt einen oder zwei Schläge später (fest je Figur)
            const followBeats = sync && i > 0 && before && before.clip !== clip ? 1 + Math.round(lifeSeed(id)) : 0;
            return [
              id,
              { clip, offsetBeats, clipStartMs: t, ...(lagMs ? { lagMs } : {}), ...(followBeats ? { followBeats } : {}) },
            ];
          }),
        ),
        positions: Object.fromEntries(order.map((id, i) => [id, s[i]!])),
      });

      if (answer) addAnswer(phrases.at(-1)!, answer, kanonBeats);

      order.forEach((id) => {
        const list = recent[id]!;
        for (const c of moveClips(phrases.at(-1)!.moves[id]!)) if (list.at(-1) !== c) list.push(c);
        while (list.length > 4) list.shift();
      });
      if (rampFrom !== undefined) phrases.push(rampPhrase(phrases.at(-1)!, rampFrom, end));
      t = end;
    }
  }

  const climaxes = planClimaxes(phrases, barMs);
  // eigene Zufallsfolge: die Handkamera ändert nichts an den übrigen Entscheidungen
  const rFan = rng(`${song.trackKey}:fan`);
  const crowdStyle = crowdStyleFor(song);
  return {
    trackKey: song.trackKey,
    bpm,
    beatMs,
    barMs,
    timeScale,
    phrases: phrases.map((p, i) => farewell(fanShots(waveShots(p, crowdStyle), barMs, rFan), i === phrases.length - 1)),
    order,
    climaxes,
    durationMs: song.track.durationMs,
    crowdStyle,
    singAlong: planSingAlong(phrases, climaxes, barMs, song.lyrics),
    knownDrops: trustedDrops(song.memory),
    knownPauses: trustedPauses(song.memory),
  };
}

/** Letzte Phrase im Outro: der Kran zieht sich nach hinten oben zurück – Abschied von der Bühne */
function farewell(p: Phrase, last: boolean): Phrase {
  if (!last || p.section !== "outro" || p.turn) return p;
  return { ...p, camera: "kran", cut: undefined };
}

/** Handkamera: in Strophen (ohne Kamerafahrt, lang genug) jede zweite Schnittfolge aus der ersten Reihe */
function fanShots(p: Phrase, barMs: number, r: { next(): number }): Phrase {
  const fits =
    p.section === "verse" &&
    !p.cut &&
    !p.turn &&
    p.moment !== "solo" &&
    !["kreisfahrt", "zoom", "kran", "solo"].includes(p.camera) &&
    p.endMs - p.startMs >= 8 * barMs;
  return fits && r.next() < 0.6 ? { ...p, cut: "fan" } : p;
}

/** La-Ola: im Wechsel mit der Bühnen-Einstellung eine weite Einstellung, damit man die Welle durch die Menge sieht */
function waveShots(p: Phrase, style: CrowdStyle): Phrase {
  if (crowdProfile(p, style).wave < 0.5 || p.turn) return p;
  return { ...p, cut: p.camera === "totale" ? "ueberkopf" : "totale" };
}

/**
 * Moment einer Phrase. Regie (KI) gilt für die erste Phrase des Abschnitts; spätere Phrasen variieren
 * (synchron ↔ Kanon, nach einem Solo frei), damit lange Abschnitte nicht erstarren.
 */
export function momentFor(
  kind: SectionKind,
  energy: Energy,
  inSection: number,
  r: { next(): number },
  directed?: Moment,
): Moment {
  const roll = r.next();
  if (directed) {
    if (inSection === 0) return directed;
    if (directed === "synchron") return roll < 0.5 ? "kanon" : "synchron";
    if (directed === "solo") return "frei";
    return directed;
  }
  switch (kind) {
    case "chorus":
      return inSection === 0 ? "synchron" : roll < 0.5 ? "kanon" : "synchron";
    case "instrumental":
      if (energy >= 3) return inSection === 0 ? "synchron" : roll < 0.5 ? "kanon" : "synchron";
      return roll < 0.35 ? "kanon" : "frei";
    case "bridge":
      return inSection === 0 ? (roll < 0.6 ? "solo" : "kanon") : "frei";
    case "verse":
      return inSection === 0 && roll < 0.2 ? "solo" : roll > 0.85 ? "kanon" : "frei";
    case "prechorus":
      return roll < 0.35 ? "kanon" : "frei";
    default:
      return "frei";
  }
}

function directives(song: SongStatic, kind: SectionKind): Pick<Phrase, "crowd" | "effects"> {
  const d = briefFor(song.show, kind);
  return d ? { crowd: d.crowd, effects: d.effects } : {};
}

/** Wer das Solo spielt: Rock abwechselnd Gitarre und Schlagzeug, sonst Keyboard bzw. DJ */
function soloRole(kind: BandKind, n: number): BandRole {
  if (kind === "rock") return n % 2 === 0 ? "gitarre" : "schlagzeug";
  return kind === "keys" ? "keyboard" : "dj";
}

function rankOf(c: CastMember) {
  return c.role === "lead" ? 0 : c.role === "feature" ? 1 : 2;
}

/**
 * Wie gut ein Clip zum Songabschnitt passt (Faktor für die Auswahl), aus der gemessenen Bewegungsart
 * (lib/dance/traits.ts): Strophe zurückhaltend, Vorrefrain mittel, Refrain groß (Arme hoch, Sprünge), Bridge ruhig oder
 * mit Drehung. Bodenakrobatik nur zu Hip-Hop/Breakbeat; weit wandernde Clips sprengen die Formation. Nicht gemessene
 * (eingebaute) Clips: neutral.
 */
export function sectionFit(clip: string, kind: SectionKind, genres: readonly string[] = []): number {
  const t = CLIP_TRAITS[clip]?.tags;
  if (!t) return 1;
  const size = clipSize(clip);
  let f = 1;
  if (kind === "verse" || kind === "intro" || kind === "outro") f = 1.4 - size;
  else if (kind === "prechorus") f = 1.2 - Math.abs(size - 0.5);
  else if (kind === "chorus") f = 0.6 + size + t.armsUp * 0.4;
  else if (kind === "bridge") f = 1.1 - size * 0.6 + Math.min(t.turn, 3) * 0.15;
  return fitPenalties(clip, f, genres);
}

/** Größe der Bewegung 0..~1,2: Weite der Hände, Arme oben, Sprünge, Wippen (nicht gemessen: mittel) */
export function clipSize(clip: string): number {
  const t = CLIP_TRAITS[clip]?.tags;
  if (!t) return 0.5;
  return Math.min(1.2, t.reach / 4 + t.armsUp * 0.5 + t.jump * 0.6 + t.bounce * 2);
}

/** Anlauf am Ende des Vorrefrains: eine Stufe größer als der Vorrefrain (0,5), noch nicht ganz Refrain */
export const ANLAUF_SIZE = 0.8;

/** Anlauf: mindestens so viel größer als der Tanz davor */
export const ANLAUF_STEP = 0.2;

/**
 * Wie gut ein Clip zum Anlauf passt, wenn bisher ein Clip der Größe from lief: nahe an ANLAUF_SIZE bzw. eine Stufe über
 * dem bisherigen, Arme gehen schon hoch
 */
export function rampFit(clip: string, from = 0.5, genres: readonly string[] = []): number {
  const t = CLIP_TRAITS[clip]?.tags;
  if (!t) return 1;
  const target = Math.max(ANLAUF_SIZE, from + ANLAUF_STEP);
  return fitPenalties(clip, 1.2 - Math.abs(clipSize(clip) - target) + t.armsUp * 0.2, genres);
}

function fitPenalties(clip: string, f: number, genres: readonly string[]): number {
  const t = CLIP_TRAITS[clip]?.tags;
  if (t?.floor && !genres.some((g) => /hip ?hop|break|rap/i.test(g))) f *= 0.1;
  if (t && t.travel > 0.9) f *= 0.5;
  return Math.max(0.05, f);
}
