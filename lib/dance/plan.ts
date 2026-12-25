import { avatarById, timeScaleFor } from "@/lib/avatars/catalog";
import type { CastMember, Section, SectionKind, SongStatic } from "@/lib/song-context/schema";
import { contiguous } from "@/lib/song-context/sections";

export { contiguous };
import {
  ENERGY_CLIPS,
  ENTRANCE_CLIPS,
  FAREWELL_CLIP,
  FAREWELL_CLIPS,
  IDLE_CLIP,
  WAVE_CLIP,
  genreBias,
  type Energy,
} from "./clips";
import {
  mixamoById,
  mixamoClips,
  mixamoForEnergy,
  mixamoGenreBias,
  mixamoOffStyle,
  NUR_STIL_GEWICHT,
  nurStilClips,
} from "./mixamo";
import { briefFor, type CrowdMode, type ShowMoment } from "@/lib/show/brief";
import { energyFor, sectionEnergy } from "@/lib/show/energie";
import type { EffectKind } from "@/lib/stage/themes";
import { slots, type Formation, type Vec2 } from "./formations";
import { planVorspann, type Vorspann } from "@/lib/stage/vorspann";
import { planEinrichten, type Einrichten } from "@/lib/stage/einrichten";
import type { Anschluss } from "@/lib/show/anschluss";
import type { SeltenerMoment } from "@/lib/show/momente";
import type { Dunkel } from "@/lib/show/regie-notiz";
import { planStromausfall, type Stromausfall } from "@/lib/stage/stromausfall";
import { planKostuem, type Kostuem } from "@/lib/stage/kostuem";
import { planPublikumsbad, type Publikumsbad } from "@/lib/stage/publikumsbad";
import { planRufe, type Ruf } from "@/lib/stage/rufe";
import { planLive, type LivePlan, type LiveWissen } from "@/lib/show/live-wissen";
import { planLeuchtanzug, type Leuchtanzug } from "@/lib/stage/leuchtanzug";
import { planDuell, type Duell } from "@/lib/stage/duell";
import type { Gehoert } from "@/lib/stage/dynamik";
import { djModus, planKarussell, type Karussell } from "@/lib/stage/dj-modus";
import { planGruppen, type Gruppen } from "@/lib/stage/gruppen";
import { mitChor, planChor, type Chor } from "@/lib/stage/rollen";
import { planGast, type Gast } from "@/lib/stage/gastauftritt";
import { planFanBuehne, type FanBuehne, type FanStory } from "@/lib/show/fan-geschichte";
import { planClimaxes, QUIET_CUES, type Climax, type QuietCue } from "@/lib/stage/climax";
import { songtypOf, TYP } from "@/lib/song-context/charakter";
import { djRemix, REMIX_GENRES } from "@/lib/song-context/remix";
import { bandKindOf, besetzungOf, crowdStyleFor, solistenOf, songGenres, type BandRole, type CrowdStyle } from "@/lib/stage/band";
import { rng } from "./rng";
import { CLIP_TRAITS } from "./traits";
import { bestEntry } from "./poses";
import { lifeSeed } from "./life";
import type { Staging } from "@/lib/stage/staging";
import { crowdProfile } from "@/lib/stage/crowd";
import { planSingAlong, type SingAlong } from "@/lib/show/singalong";
import { countdownPhase, type EveningPhase } from "@/lib/show/evening";
import { trustedDrops, trustedPauses } from "@/lib/song-memory/memory";
import type { KnownPause } from "./pauses";
import { abschnitteOf } from "@/lib/song-context/abschnitte";
import { sectionsFromEnergy } from "@/lib/song-memory/energy-sections";
import {
  CUT_FROM_ENERGY,
  FAN_CHANCE,
  HANDSCHRIFT_CAMERAS,
  HANDSCHRIFTEN,
  UEBERKOPF_CHANCE,
  chooseHandschrift,
  type Handschrift,
} from "@/lib/stage/handschrift";
import { handschriftPasst } from "@/lib/stage/licht-stil";
import type { Ritual } from "@/lib/show/ritual";
import { crowdShots, ohneStillstand } from "./schnitt";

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
  | "panorama"
  /** Publikumsbad: Handkamera in der Menge, folgt dem getragenen Sänger (lib/stage/publikumsbad.ts) */
  | "handkamera"
  /** Handy eines Fans: mitten in der Menge über die Köpfe gehalten, wackelt, zoomt langsam heran */
  | "handy"
  /** vom Rand der Halle: weit seitlich hinten, Tele über die Menge auf die Bühne */
  | "rand";

/**
 * Choreografie-Moment: synchron, Kanon (gleicher Tanz als Welle), Solo (Lead im Spot), frei – und Frage–Antwort: die
 * linke Seite tanzt zwei Takte, die rechte antwortet mit einer ähnlichen Figur, die Mitte tanzt durch; Kontrast: der Lead
 * tanzt seine größte Figur in vollem Tempo, die Crew dieselbe Phrase auf halber Geschwindigkeit; Paare: je zwei Figuren
 * gleich weit links und rechts der Mitte tanzen dieselbe Figur spiegelbildlich (alle drei nur aus den Regeln, nicht von
 * der KI-Regie)
 */
export type Moment = ShowMoment | "frage" | "kontrast" | "paare";

/** Gleichtakt höchstens so viele Takte am Stück – danach läuft die Bewegung als Welle (Kanon) durch die Reihe */
export const UNISON_MAX_BARS = 8;
/** … außer der Rest der Phrase ist kürzer als das (Takte): angehängte kurze Reste lösen keinen Wechsel aus */
export const UNISON_SLACK_BARS = 2;

/** Paare: so weit (m) dürfen zwei Figuren vom genauen Spiegelplatz abweichen */
export const PAIR_TOLERANCE = 0.3;

/** Frage–Antwort: so viele Takte tanzt eine Seite, bevor die andere antwortet */
export const CALL_BARS = 2;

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
  /** Halftime (Bridge): der Clip läuft auf halber Geschwindigkeit – ein Clip-Schlag je zwei Song-Schläge, im Raster */
  half?: true;
  /**
   * Seitenverkehrt (lib/dance/mirror.ts): bei Paaren das Spiegelbild der Partnerin bzw. des Partners, im zweiten Refrain
   * die ganze Routine (MIRRORED_CHORUS)
   */
  mirror?: true;
  /**
   * Wechsel in der Phrase, nach Zeit geordnet: ab `atMs` tanzt die Figur den Clip des Schritts – Antwort in der zweiten
   * Hälfte des Refrains (Refrain als Thema mit Variation) bzw. verwandter Clip nach vier Wiederholungen (Schleifen brechen)
   */
  then?: MoveStep[];
};

/** Teil einer Bewegung in derselben Phrase (`clipStartMs` = `atMs`) */
export type MoveStep = Omit<Move, "then"> & { atMs: number; why: "antwort" | "schleife" | "frage" | "welle" };

/** Schlag im Clip (gerundet), den eine Bewegung zur Songzeit `atMs` erreicht hat – mit Halftime halb so schnell */
export function clipBeatAt(m: Pick<Move, "clipStartMs" | "offsetBeats" | "half">, atMs: number, timeScale: number): number {
  return Math.round(((atMs - m.clipStartMs) / 1000) * timeScale * 2 * (m.half ? 0.5 : 1) + m.offsetBeats);
}

/** Halftime-Phrase: die ganze Gruppe tanzt ihre Clips auf halber Geschwindigkeit (im Kontrast nur die Crew) */
export const isHalftime = (p: Pick<Phrase, "moves">) => Object.values(p.moves).every((m) => m.half);

/** Bewegung bzw. Schritt seitenverkehrt oder normal */
function withSide<T extends { mirror?: true }>(m: T, mirror: boolean): T {
  const { mirror: _old, ...rest } = m;
  void _old;
  return (mirror ? { ...rest, mirror: true } : rest) as T;
}

/** Der Teil einer Bewegung, der am Ende ihrer Phrase läuft (mit Wechseln der letzte) */
export function lastPart(m: Move): Omit<Move, "then"> {
  const last = m.then?.at(-1);
  if (!last) return m;
  const { atMs, why, ...step } = last;
  void atMs;
  void why;
  return step;
}

/** Alle Clips einer Bewegung (mit Wechseln mehrere) */
export function moveClips(m: Move): string[] {
  return [...new Set([m.clip, ...(m.then ?? []).map((s) => s.clip)])];
}

/** Teile einer Bewegung in ihrer Phrase mit Zeitraum (Songzeit) */
export function moveParts(m: Move, startMs: number, endMs: number): { part: Omit<Move, "then">; from: number; to: number }[] {
  const steps = m.then ?? [];
  return [m, ...steps].map((part, k) => ({ part, from: k ? steps[k - 1]!.atMs : startMs, to: steps[k]?.atMs ?? endMs }));
}

/**
 * Thema mit Variation: der wievielte Refrain (ab 0) die Routine seitenverkehrt tanzt – nur, wenn danach noch ein
 * Schlussrefrain kommt (der hat seine eigene Steigerung)
 */
export const MIRRORED_CHORUS = 1;

/** Refrain-Variation: jede Hälfte der Refrain-Phrase mindestens so viele Takte */
export const THEME_MIN_BARS = 3;

/** Schleifen brechen: so oft läuft derselbe Clip höchstens am Stück, dann kommt ein verwandter (auf ganze Takte) */
export const LOOP_MAX_REPEATS = 4;

/**
 * Fassungen der Verbeugung (KONZEPT Stufe 19): alle gemeinsam, als Welle durch die Reihe (von links nach rechts), nur
 * der Lead tief – die anderen nicken mit (`bowAngleAt` in lib/dance/evaluate.ts) – oder statt der Verbeugung ein
 * gemeinsamer Sprung, an den Händen gefasst (`bowJumpAt`).
 */
export const BOW_STYLES = ["gemeinsam", "welle", "lead", "sprung"] as const;
/** Fassungen des Finales am Ende des letzten Refrains (lib/dance/gestures.ts): Rücken an Rücken, Umarmung, Reihe Arm in Arm */
export const FINALE_KINDS = ["ruecken", "umarmen", "reihe"] as const;
export type FinaleKind = (typeof FINALE_KINDS)[number];
export type BowStyle = (typeof BOW_STYLES)[number];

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
  /** dritte Einstellung aus der Menge: jeder zweite Schnitt geht auf sie (lib/dance/schnitt.ts) */
  third?: CameraPreset;
  /** ruhige Teile: weiche Wechsel der Einstellung in dieser Phrase, damit kein Bild zu lange steht (`ohneStillstand`) */
  wechsel?: { atMs: number; shot: CameraPreset }[];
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
  /** Fassung des Auftritts (ENTRANCE_CLIPS) – fürs Abend-Gedächtnis */
  entrance?: string;
  /** Fassung des Abgangs (FAREWELL_CLIPS): Geste im vorletzten Takt vor der Verbeugung */
  farewell?: string;
  /** Fassung der Verbeugung (BOW_STYLES); ohne Angabe alle gemeinsam */
  bow?: BowStyle;
  /** Fassung des Einsatzes ohne Countdown (QUIET_CUES) – fürs Abend-Gedächtnis; fehlt bei Songs mit Countdown */
  cue?: QuietCue;
  /** Fassung des Finales (FINALE_KINDS); ohne Angabe nach Energie Rücken an Rücken oder Umarmung (`finaleKind`) */
  finale?: FinaleKind;
  /** Handschrift des Songs für Kamera und Licht (lib/stage/handschrift.ts); ohne: wie bisher (erster Song, Demos) */
  handschrift?: Handschrift;
  /** Vorspann beim ersten Song des Abends: Saallicht, Warten, Dunkel, dann erst der Einsatz (lib/stage/vorspann.ts) */
  vorspann?: Vorspann;
  /** Bühnenbild im Intro späterer Songs: Traverse senkt sich, Lampen gehen nacheinander an (lib/stage/einrichten.ts) */
  einrichten?: Einrichten;
  /** Übergang vom vorigen Song (lib/show/anschluss.ts): fließend, runter oder hoch – ohne Angabe Umbau bzw. Vorspann */
  anschluss?: Anschluss;
  /** seltener Moment: die Bühne fällt in der zweiten Strophe aus, bis zum Refrain (lib/stage/stromausfall.ts) */
  stromausfall?: Stromausfall;
  /** seltener Moment: Kostümwechsel im Dunkel zu Beginn der Bridge (lib/stage/kostuem.ts) */
  kostuem?: Kostuem;
  /** seltener Moment: der Sänger lässt sich in der letzten Bridge ins Publikum fallen (lib/stage/publikumsbad.ts) */
  publikumsbad?: Publikumsbad;
  /** Call-and-Response im Refrain: Antworten der Menge aus den Lyrics (lib/stage/rufe.ts) */
  rufe?: Ruf[];
  /** seltener Moment: Gast im letzten Refrain (lib/stage/gastauftritt.ts) */
  gast?: Gast;
  /** Live-Wissen aus setlist.fm: Finale-Song, Fan-Liebling oder Rarität (lib/show/live-wissen.ts) */
  live?: LivePlan;
  /** seltener Moment: im zweiten Refrain tanzen die Figuren im Dunkeln als Neon-Strichfiguren (lib/stage/leuchtanzug.ts) */
  leuchtanzug?: Leuchtanzug;
  /** Duell im Instrumentalteil: Gitarrist und Bassist im Wechsel, zum Schluss zusammen (lib/stage/duell.ts) */
  duell?: Duell;
  /** Geschichte im Publikum: der Fan mit Schild rückt vor, zur Zugabe tanzt er auf der Bühne (lib/show/fan-geschichte.ts) */
  fan?: { step: number; buehne?: FanBuehne };
  /** Zuschauergruppen: die Hälften der Menge klatschen im Wechsel (lib/stage/gruppen.ts) */
  gruppen?: Gruppen;
  /** DJ-Modus: Karussell aus Szenen bei elektronischen Songs ohne Liedstruktur (lib/stage/dj-modus.ts) */
  karussell?: Karussell;
  /** Hintergrundsänger am Rand (lib/stage/rollen.ts) */
  chor?: Chor;
  /** gerade Gehörtes, das der Plan nicht kannte (lib/stage/dynamik.ts) – setzt der Director je Bild, nur mit Mikrofon */
  gehoert?: Gehoert;
  /** Regie-Notizen „dunkel“ (lib/show/regie-notiz.ts) – setzt `useStagePlan`, nicht der Planer */
  notizDunkel?: Dunkel[];
};

export type { CrowdStyle } from "@/lib/stage/band";

/** Einstellungen, die stehen (kein Fahrt) – nur zwischen diesen wird geschnitten */
export const STATIC_SHOTS: CameraPreset[] = ["totale", "halbnah", "untersicht", "seite", "vogel", "ueberkopf"];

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
    /**
     * Abendphase (lib/show/evening.ts): der Countdown vor dem Refrain ist ein Abend-Moment – nur beim Opener, auf dem
     * Höhepunkt und bei der Zugabe (`countdownPhase`); ohne Angabe wie beim ersten Song
     */
    phase?: EveningPhase;
    /** Mitsing-Moment erlaubt (Abend-Budget, `singAlongDue` in lib/show/evening.ts); ohne Angabe ja */
    singAlong?: boolean;
    /** Übergang vom vorigen Song (lib/show/anschluss.ts) – nur angehängt, verbraucht keinen Zufall */
    anschluss?: Anschluss;
    /** Auftritte der letzten Songs (ENTRANCE_CLIPS) – dieser Song beginnt mit einer anderen Fassung */
    avoidEntrances?: ReadonlySet<string>;
    /** Abgänge der letzten Songs (FAREWELL_CLIPS) – dieser Song endet mit einer anderen Geste */
    avoidFarewells?: ReadonlySet<string>;
    /** Verbeugungen der letzten Songs – dieser Song verbeugt sich anders (bei drei Fassungen: reihum) */
    avoidBows?: ReadonlySet<string>;
    /** Einsätze ohne Countdown der letzten Songs (QUIET_CUES) – dieser Song bereitet seinen Refrain anders vor */
    avoidCues?: ReadonlySet<string>;
    /** Handschriften der letzten Songs (lib/stage/handschrift.ts) – dieser Song filmt und leuchtet anders */
    avoidHandschriften?: ReadonlySet<string>;
    /** seltene Momente, die an diesem Abend schon liefen (lib/show/momente.ts) */
    gelaufen?: readonly SeltenerMoment[];
    /** Faktor je Handschrift nach dem gelernten Geschmack */
    handschriftGewicht?: Record<Handschrift, number>;
    /** Handschrift vorgeben (Demos: ?handschrift=wild) */
    handschrift?: Handschrift;
    /** Stromausfall erzwingen (Demos: ?stromausfall=1), sonst selten in Steigerung und Höhepunkt */
    stromausfall?: boolean;
    /** Kostümwechsel erzwingen (Demos: ?kostuem=1), sonst selten in Steigerung und Höhepunkt */
    kostuem?: boolean;
    /** Publikumsbad erzwingen (Demos: ?publikumsbad=1), sonst selten in Steigerung und Höhepunkt */
    publikumsbad?: boolean;
    /** Gastauftritt erzwingen (Demos: ?gast=1), sonst selten in Steigerung und Höhepunkt */
    gast?: boolean;
    /** Finale der letzten Songs (FINALE_KINDS) – dieser Song kommt anders zusammen */
    avoidFinales?: ReadonlySet<string>;
    /** Live-Wissen aus setlist.fm (lib/show/live-wissen.ts) – ohne Zufall, nur angehängt */
    live?: LiveWissen | null;
    /** Leuchtanzug erzwingen (Demos: ?leuchtanzug=1), sonst selten in Steigerung und Höhepunkt */
    leuchtanzug?: boolean;
    /** Duell erzwingen (Demos: ?duell=1), sonst oft ab dem zweiten Song, wenn eine Rock-Band ein Solo hat */
    duell?: boolean;
    /** Geschichte im Publikum aus dem Abend-Gedächtnis (lib/show/fan-geschichte.ts) – ohne Zufall, nur angehängt */
    fan?: FanStory | null;
    /** Zuschauergruppen erzwingen (Demos: ?gruppen=1), sonst in gut der Hälfte der Songs */
    gruppen?: boolean;
    /** Tour-Ritual eines vertrauten Künstlers (lib/show/ritual.ts): feste Gesten statt Abwechslung – ohne Zufall */
    ritual?: Ritual | null;
    /** Hintergrundsänger erzwingen (Demos: ?chor=1), sonst bei Songs mit Hintergrundstimmen */
    chor?: boolean;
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
  // Handschrift je Song (lib/stage/handschrift.ts): eigener Zufall, ohne Handschrift bleibt alles wie bisher
  const fit = handschriftPasst(song);
  // gelernter Geschmack (lib/show/geschmack.ts): was gefiel, kommt öfter
  if (opts.handschriftGewicht) for (const h of HANDSCHRIFTEN) fit[h] *= opts.handschriftGewicht[h];
  const handschrift =
    opts.handschrift ??
    chooseHandschrift(
      (opts.phase ?? "auftakt") === "auftakt",
      opts.avoidHandschriften,
      rng(`${song.trackKey}:handschrift${variant}`),
      fit,
    );
  const rHand = rng(`${song.trackKey}:handschrift-kamera${variant}`);
  // eigener Zufall für den Anlauf im Vorrefrain (ändert die übrige Choreografie nicht)
  const rRamp = rng(`${song.trackKey}:anlauf${variant}`);
  // eigener Zufall für die Variation der Refrain-Routine (ändert die übrige Choreografie nicht)
  const rTheme = rng(`${song.trackKey}:thema${variant}`);
  const avoid = opts.avoidClips;
  // Auftritt: der Opener (und Demos ohne Gedächtnis) winkt, später eine Fassung, die die letzten Songs nicht hatten
  const entranceOptions = ENTRANCE_CLIPS.filter((c) => !opts.avoidEntrances?.has(c));
  const entrance: string =
    opts.ritual?.entrance ??
    ((opts.phase ?? "auftakt") === "auftakt" && !opts.avoidEntrances?.size
      ? WAVE_CLIP
      : rng(`${song.trackKey}:auftritt${variant}`).pick(entranceOptions.length ? entranceOptions : ENTRANCE_CLIPS));
  // Abgang: Winken ohne Gedächtnis, beim Opener und bei der Zugabe (Abschied vom Abend); sonst eine andere Geste als
  // die letzten Songs und als der eigene Auftritt
  const exitOptions = FAREWELL_CLIPS.filter((c) => c !== entrance && !opts.avoidFarewells?.has(c));
  const exitGesture: string =
    opts.ritual?.farewell ??
    (((opts.phase ?? "auftakt") === "auftakt" && !opts.avoidFarewells?.size) || opts.phase === "zugabe"
      ? FAREWELL_CLIP
      : rng(`${song.trackKey}:abgang${variant}`).pick(exitOptions.length ? exitOptions : [FAREWELL_CLIP]));
  // Verbeugung: gemeinsam ohne Gedächtnis, beim Opener und bei der Zugabe; sonst anders als die letzten Songs
  const bowOptions = BOW_STYLES.filter((b) => !opts.avoidBows?.has(b));
  const bow: BowStyle =
    opts.ritual?.bow ??
    (((opts.phase ?? "auftakt") === "auftakt" && !opts.avoidBows?.size) || opts.phase === "zugabe"
      ? "gemeinsam"
      : rng(`${song.trackKey}:verbeugung${variant}`).pick(bowOptions.length ? bowOptions : BOW_STYLES));
  // der Songtyp zählt bei der Wahl der Tänze wie ein Genre; zum Remix tanzt die Crew House statt des Originals
  const typ = songtypOf(song);
  const genres = djRemix(song) ? REMIX_GENRES : [...(typ ? [TYP[typ].genre] : []), ...songGenres(song)];
  const bias = genreBias(genres);
  mixamoGenreBias(genres).forEach((c) => bias.add(c));
  // passender Stil doppelt so oft, fremder Stil (z. B. Breakdance bei Swing) seltener
  const offStyle = mixamoOffStyle(genres);
  const eigene = nurStilClips(genres);
  const weightOf = (c: string, kind?: SectionKind) =>
    (eigene.has(c) ? NUR_STIL_GEWICHT : bias.has(c) ? 2 : offStyle.has(c) ? 0.35 : 1) *
    (avoid?.has(c) ? 0.25 : 1) *
    (kind ? sectionFit(c, kind, genres) : 1);
  // Mixamo-Tänze passen auf alle Avatare (gemeinsames Skelett) und kommen zu den eingebauten Clips dazu
  const clipsFor = (e: Energy) => [...ENERGY_CLIPS[e], ...mixamoForEnergy(e, genres)];

  const cast = [...song.cast].sort((a, b) => rankOf(a) - rankOf(b) || Math.abs(a.position) - Math.abs(b.position));
  const order = cast.map((c) => c.avatarId);
  const clipsOf = (id: string) => new Set([...(avatarById.get(id)?.clips ?? []), ...mixamoClips.map((c) => c.id)]);
  const available = Object.fromEntries(order.map((id) => [id, clipsOf(id)]));
  const recent: Record<string, string[]> = Object.fromEntries(order.map((id) => [id, []]));

  const bekannt = abschnitteOf(song);
  const sections = bekannt.length
    ? contiguous(bekannt, song.track.durationMs)
    : // weder Lyrics noch Wiederholungen im Klang: aus dem Energieverlauf (Song-Gedächtnis), sonst nach der Länge geschätzt
      (song.memory?.energy && sectionsFromEnergy(song.memory.energy, song.track.durationMs, barMs)) ||
      fallbackSections(song.track.durationMs, barMs);

  const phrases: Phrase[] = [];
  let prevFormation: Formation | undefined;
  // endete die letzte Phrase im Gleichtakt (alle dieselbe Bewegung auf denselben Schlag)?
  let inUnison = false;
  // Band (nach Genre und Credits): Instrumentalteile mit Schwung werden zum Solo eines Musikers
  const rollen = besetzungOf(song);
  const solisten = solistenOf(rollen, bandKindOf(song));
  // wer das erste Solo bekommt, gehört zum Ritual
  let solos = opts.ritual?.solo ?? 0;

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
      const lead = lastPart(base.moves[order[0]!]!).clip;
      const common = clipsFor(energy).filter((c) => order.every((id) => available[id]!.has(c)) && !CLIP_TRAITS[c]?.tags.floor);
      const clip = common.length ? rRamp.weighted(options(common, lead)) : lead;
      order.forEach((id) => (picks[id] = clip));
    } else {
      const used = new Set<string>();
      order.forEach((id, i) => {
        // im Solo tanzt nur der Lead größer, die Crew hält weiter still
        const current = lastPart(base.moves[id]!).clip;
        if (base.moment === "solo" && i > 0) return (picks[id] = current);
        const all = clipsFor(energy).filter((c) => available[id]!.has(c));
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
      // nach einem Kontrast zieht im Anlauf die Crew mit (alle wieder im vollen Tempo), Paare lösen sich auf
      moment: base.moment === "kontrast" || base.moment === "paare" ? "frei" : base.moment,
      moves: Object.fromEntries(
        order.map((id, i) => {
          const before = lastPart(base.moves[id]!);
          const clip = picks[id]!;
          if (before.clip === clip && !before.half && !before.mirror) return [id, { ...before }];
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
    const beatOld = clipBeatAt(lead, a.atMs, timeScale);
    const entry = bestEntry(lead.clip, beatOld, a.clip);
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
    const key = (k: number) => `${a}|${p.energy}|${members.join(",")}|${k % 2}`;
    if (partners.has(key(n))) return partners.get(key(n)) ?? undefined;
    const other = partners.get(key(n + 1));
    const from = clipSize(a);
    const options = clipsFor(p.energy).filter(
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
      p.moves[id] = {
        clip: clipAt(0),
        clipStartMs: p.startMs,
        offsetBeats: 0,
        then: Array.from({ length: turns - 1 }, (_, i) => {
          const atMs = p.startMs + (i + 1) * span;
          return { clip: clipAt(i + 1), atMs, why: "frage" as const, clipStartMs: atMs, offsetBeats: 0 };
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
          offsetBeats: bestEntry(before.clip, beatOld, x.clip),
          ...(base.half ? { half: true as const } : {}),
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
        offsetBeats: bestEntry(before.clip, clipBeatAt(before, at, timeScale), clip),
        ...(before.half ? { half: true as const } : {}),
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
    const chorusNo = sections.slice(0, secIndex).filter((x) => x.kind === "chorus").length;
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
      const energy = sectionEnergy(sections, secIndex, song);
      const isFirst = phrases.length === 0;
      const planned =
        isFirst && sec.kind === "intro"
          ? "frei"
          : momentFor(sec.kind, energy, inSection, rMoment, briefFor(song.show, sec.kind)?.moment);
      // Gleichtakt höchstens UNISON_MAX_BARS am Stück: endete die Phrase davor im selben Abschnitt im Gleichtakt, beginnt
      // diese als Kanon (ein neuer Abschnitt – z. B. der Refrain-Einsatz – steigt wieder gemeinsam ein)
      const moment: Moment = planned === "synchron" && inUnison && inSection > 0 ? "kanon" : planned;
      inSection++;
      const sync: boolean = moment === "synchron";
      // Halftime: in der Bridge tanzt die Gruppe ihre Clips auf halber Geschwindigkeit (nicht im Solo – die Crew hält still)
      const halftime = sec.kind === "bridge" && moment !== "solo";
      // Thema mit Variation: im zweiten Refrain tanzt die Gruppe die Routine (samt Antwort) seitenverkehrt
      const mirrored =
        sec.kind === "chorus" && chorusNo === MIRRORED_CHORUS && !finalChorus(secIndex) && (sync || moment === "kanon");
      const formationOptions = FORMATIONS[sec.kind].filter((f) => f !== prevFormation || FORMATIONS[sec.kind].length === 1);
      let formation = r.pick(formationOptions);
      let camera = r.pick(CAMERAS[sec.kind]);
      // Handschrift: aus denselben Einstellungen des Abschnitts, aber nach dem Stil des Songs gewichtet
      if (handschrift) {
        const w = HANDSCHRIFT_CAMERAS[handschrift];
        camera = rHand.weighted(CAMERAS[sec.kind].map((c) => [c, w[c] ?? 1] as const));
      }
      if (moment === "solo") {
        // Solo: Lead vorne im Spot, Kamera bleibt nah dran
        formation = "spotlight";
        if (!["nah", "halbnah", "zoom"].includes(camera)) camera = rMoment.pick(["nah", "halbnah"] as const);
      }
      prevFormation = formation;
      const solo =
        sec.kind === "instrumental" && energy >= 2 && solisten.length ? solisten[solos++ % solisten.length] : undefined;
      if (solo) camera = "solo"; // auf den Solisten (Director richtet sie auf ihn aus)
      // Aus dem Publikum: manchmal statt der Totale über die Köpfe filmen
      if (
        camera === "totale" &&
        (sec.kind === "chorus" || sec.kind === "instrumental") &&
        rCam.next() < (handschrift ? UEBERKOPF_CHANCE[handschrift] : 0.4)
      )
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
          // Beim Songstart grüßen der Lead und alle Artists, denen du folgst (Auftritt in einer Fassung des Abends)
          const followed = !!song.user?.artists[cast[i]?.artistId ?? ""]?.following;
          if ((i === 0 || followed) && phrases.length === 0 && sec.kind === "intro") {
            const greet = [entrance, WAVE_CLIP].find((c) => available[id]!.has(c));
            if (greet) return (moves[id] = greet);
          }
          // Nebenfiguren möglichst andere Variante als die anderen
          const opts = pool(id, [...recent[id]!, ...used]);
          const drawn = opts.length ? r.weighted(opts) : IDLE_CLIP;
          // Kontrast: der Lead nimmt die größte Figur aus seiner Auswahl (Zufall verbraucht wie im freien Tanz)
          const clip = moment === "kontrast" && i === 0 && opts.length ? biggest(opts.map(([c]) => c)) : drawn;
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
        ...(energy >= (handschrift ? CUT_FROM_ENERGY[handschrift] : 2) &&
        !turn &&
        moment !== "solo" &&
        STATIC_SHOTS.includes(camera) &&
        end - t >= 8 * barMs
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
            // Kontrast: die Crew tanzt auf halber Geschwindigkeit, der Lead in vollem Tempo
            const half = halftime || (moment === "kontrast" && i > 0);
            // läuft der Clip weiter, bleibt alles, wie es ist
            if (
              before?.clip === clip &&
              !!before.mirror === mirrored &&
              !!before.half === half &&
              (moment !== "kanon" || before.offsetBeats === kanonBeats(i))
            )
              return [id, { ...before }];
            // Einstieg: die Phase des neuen Clips, deren Pose an die des alten in diesem Moment anschließt; im Gleichtakt
            // und Kanon bestimmt der Lead die Phase für alle (sonst liefen sie auseinander)
            const entryOf = (who: string) => {
              const pm = prev?.moves[who];
              const m = pm && lastPart(pm);
              if (!m) return 0;
              const beatOld = clipBeatAt(m, t, timeScale);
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
              {
                clip,
                offsetBeats,
                clipStartMs: t,
                ...(lagMs ? { lagMs } : {}),
                ...(followBeats ? { followBeats } : {}),
                ...(half ? { half: true as const } : {}),
              },
            ];
          }),
        ),
        positions: Object.fromEntries(order.map((id, i) => [id, s[i]!])),
      });

      if (answer) addAnswer(phrases.at(-1)!, answer, kanonBeats);
      if (moment === "frage") callAndResponse(phrases.at(-1)!);
      if (moment === "paare") pairUp(phrases.at(-1)!);
      // ohne Paar (z. B. nur singende Gäste am Rand): die Phrase tanzt frei – so heißt sie dann auch
      if (moment === "paare" && !Object.values(phrases.at(-1)!.moves).some((m) => m.mirror)) phrases.at(-1)!.moment = "frei";
      breakLoops(phrases.at(-1)!);
      inUnison = sync && !limitUnison(phrases.at(-1)!, kanonBeats);
      // die ganze Bewegung kippt: was schon gespiegelt war (Wiederholung auf der anderen Seite), läuft wieder normal
      if (mirrored)
        for (const m of Object.values(phrases.at(-1)!.moves)) {
          m.mirror = true;
          m.then = m.then?.map((x) => withSide(x, !x.mirror));
        }

      order.forEach((id) => {
        const list = recent[id]!;
        for (const c of moveClips(phrases.at(-1)!.moves[id]!)) if (list.at(-1) !== c) list.push(c);
        while (list.length > 4) list.shift();
      });
      if (rampFrom !== undefined) {
        phrases.push(rampPhrase(phrases.at(-1)!, rampFrom, end));
        breakLoops(phrases.at(-1)!);
      }
      t = end;
    }
  }

  // Einsatz: der Countdown gehört dem Opener, dem Höhepunkt und der Zugabe; sonst eine stille Fassung, reihum
  const countdowns = countdownPhase(opts.phase ?? "auftakt");
  const cueOptions = QUIET_CUES.filter((q) => !opts.avoidCues?.has(q));
  const cue = countdowns
    ? undefined
    : rng(`${song.trackKey}:einsatz${variant}`).pick(cueOptions.length ? cueOptions : QUIET_CUES);
  const climaxes = planClimaxes(phrases, barMs, countdowns, cue);
  // Finale: ohne Gedächtnis, beim Opener und bei der Zugabe nach Energie (Rücken an Rücken oder Umarmung); sonst die
  // Reihe Arm in Arm oder die zur Energie passende Fassung des Paars – nie wie in den letzten zwei Songs
  const calm = (phrases.findLast((p) => p.section === "chorus")?.energy ?? 2) <= 1;
  const finaleOptions = (["reihe", calm ? "umarmen" : "ruecken"] satisfies FinaleKind[]).filter(
    (k) => !opts.avoidFinales?.has(k),
  );
  const finale =
    ((opts.phase ?? "auftakt") === "auftakt" && !opts.avoidFinales?.size) || opts.phase === "zugabe"
      ? undefined
      : rng(`${song.trackKey}:finale${variant}`).pick<FinaleKind>(finaleOptions.length ? finaleOptions : ["reihe"]);
  // eigene Zufallsfolge: die Handkamera ändert nichts an den übrigen Entscheidungen
  const rFan = rng(`${song.trackKey}:fan`);
  const crowdStyle = crowdStyleFor(song);
  // Vorspann (erster Song des Abends): das Intro beginnt mit Saallicht und Warten – die Band ruht bis zum Einsatz
  const intro = sections[0]?.kind === "intro" ? sections[0] : undefined;
  const vorspann = (opts.phase ?? "auftakt") === "auftakt" && intro ? planVorspann(intro.endMs, barMs) : null;
  // Handkamera und Abschied wie ohne Vorspann (gleiche Zufallsfolge), die Ruhe-Phrase kommt erst danach dazu
  // Winkel aus der Menge zuletzt, mit eigener Zufallsfolge; bei der La-Ola bleibt die weite Einstellung
  const rCrowd = rng(`${song.trackKey}:publikumswinkel`);
  // Rollen: bei Songs mit Hintergrundstimmen stehen Hintergrundsänger am Rand statt zu tanzen
  const chor = planChor(song, order, available, opts.chor);
  const shown = phrases.map((p, i) => {
    const wave = waveShots(p, crowdStyle);
    const cut = farewell(fanShots(wave, barMs, rFan, handschrift), i === phrases.length - 1);
    const p2 = wave === p ? crowdShots(cut, rCrowd, handschrift) : cut;
    return chor ? mitChor(p2, chor, order) : p2;
  });
  if (vorspann) withVorspann(shown, vorspann.einsatzMs, available);
  // fließender Übergang: die Traverse bleibt unten (kein Aufbau im Intro)
  const einrichten = opts.anschluss === "fliessend" ? null : planEinrichten(opts.phase, intro?.endMs, barMs);
  // eigene Zufallsfolge: ändert nichts an den übrigen Entscheidungen
  // … und was heute schon in einem anderen Song lief, kommt an diesem Abend nicht noch einmal (Zufall auf 1 = nie)
  const heute = (art: SeltenerMoment, roll: number) => (opts.gelaufen?.includes(art) ? 1 : roll);
  const stromausfall = planStromausfall(phrases, barMs, song.lyrics, {
    phase: opts.phase,
    roll: heute("stromausfall", rng(`${song.trackKey}:stromausfall`).next()),
    force: opts.stromausfall,
  });
  const rKostuem = rng(`${song.trackKey}:kostuem`);
  const kostuem = planKostuem(phrases, barMs, (song.cast.find((c) => c.role === "lead") ?? song.cast[0])?.outfit, {
    phase: opts.phase,
    roll: heute("kostuem", rKostuem.next()),
    pick: rKostuem.next(),
    force: opts.kostuem,
  });
  const gast = planGast(phrases, barMs, song.track.durationMs, {
    phase: opts.phase,
    roll: heute("gast", rng(`${song.trackKey}:gast`).next()),
    feature: song.track.isFeature || song.cast.some((c) => c.role === "feature"),
    force: opts.gast,
  });
  const singAlong = opts.singAlong === false ? null : planSingAlong(phrases, climaxes, barMs, song.lyrics);
  const publikumsbad = planPublikumsbad(phrases, barMs, beatMs, {
    phase: opts.phase,
    roll: heute("publikumsbad", rng(`${song.trackKey}:publikumsbad`).next()),
    feature: song.track.isFeature || song.cast.some((c) => c.role === "feature"),
    busy: [singAlong, kostuem],
    force: opts.publikumsbad,
  });
  // Leuchtanzug im zweiten Refrain: eigene Zufallsfolge, nie zugleich mit einem anderen Moment
  const leuchtanzug = planLeuchtanzug(phrases, barMs, {
    phase: opts.phase,
    roll: heute("leuchtanzug", rng(`${song.trackKey}:leuchtanzug`).next()),
    force: opts.leuchtanzug,
    busy: [stromausfall, kostuem, singAlong, publikumsbad, gast && { startMs: gast.inMs, endMs: gast.outMs }],
  });
  // Duell im ersten Band-Solo: eigene Zufallsfolge, nie zugleich mit einem anderen Moment
  const duell = planDuell(phrases, barMs, {
    band: rollen.includes("gitarre") && rollen.includes("bass") ? "rock" : null,
    phase: opts.phase,
    roll: heute("duell", rng(`${song.trackKey}:duell`).next()),
    force: opts.duell,
    busy: [stromausfall, kostuem, publikumsbad, gast && { startMs: gast.inMs, endMs: gast.outMs }],
  });
  // DJ-Modus: Karussell aus Szenen, wenn der Song keine Liedstruktur hat (eigene Zufallsfolge)
  const karussell = djModus(song) ? planKarussell(phrases, barMs, rng(`${song.trackKey}:karussell${variant}`)) : null;
  // Zuschauergruppen: eigene Zufallsfolge, nie zugleich mit einem anderen Moment
  // beim Durchatmen holt die Menge die Feuerzeuge raus – dort nicht
  const gruppen = planGruppen(phrases, barMs, {
    style: opts.phase === "durchatmen" ? "ballade" : crowdStyle,
    ohneStruktur: !!karussell,
    roll: rng(`${song.trackKey}:gruppen`).next(),
    force: opts.gruppen,
    busy: [
      vorspann && { startMs: 0, endMs: vorspann.einsatzMs },
      stromausfall,
      kostuem,
      singAlong,
      publikumsbad,
      leuchtanzug,
      duell,
      gast && { startMs: gast.inMs, endMs: gast.outMs },
    ],
  });
  // Fan mit Schild: zur Zugabe im letzten Refrain auf der Bühne (nicht neben einem Gast)
  const fanBuehne = opts.fan?.buehne && !gast ? planFanBuehne(phrases, barMs, song.track.durationMs) : null;
  const fan = opts.fan ? { step: opts.fan.step, ...(fanBuehne && { buehne: fanBuehne }) } : null;
  // Call-and-Response: aus den Lyrics (ohne Zufall)
  const chorusSecs = sections.filter((s) => s.kind === "chorus");
  const rufe =
    song.lyrics && song.lyrics.quality !== "plain"
      ? planRufe(song.lyrics.lines, (ms) => chorusSecs.some((s) => s.startMs <= ms && ms < s.endMs))
      : [];
  const live = planLive(opts.live, {
    lines: song.lyrics && song.lyrics.quality !== "plain" ? song.lyrics.lines : undefined,
    firstChorusMs: chorusSecs[0]?.startMs,
    einsatzMs: vorspann?.einsatzMs ?? 0,
    barMs,
  });
  return {
    trackKey: song.trackKey,
    entrance,
    farewell: exitGesture,
    bow,
    ...(cue && { cue }),
    ...(finale && { finale }),
    ...(handschrift && { handschrift }),
    ...(vorspann && { vorspann }),
    ...(einrichten && { einrichten }),
    ...(opts.anschluss && { anschluss: opts.anschluss }),
    ...(stromausfall && { stromausfall }),
    ...(kostuem && { kostuem }),
    ...(gast && { gast }),
    ...(publikumsbad && { publikumsbad }),
    ...(rufe.length && { rufe }),
    ...(live && { live }),
    ...(leuchtanzug && { leuchtanzug }),
    ...(duell && { duell }),
    ...(gruppen && { gruppen }),
    ...(karussell && { karussell }),
    ...(chor && { chor }),
    ...(fan && { fan }),
    bpm,
    beatMs,
    barMs,
    timeScale,
    phrases: ohneStillstand(shown, barMs, handschrift),
    order,
    climaxes,
    durationMs: song.track.durationMs,
    crowdStyle,
    singAlong,
    knownDrops: trustedDrops(song.memory),
    knownPauses: trustedPauses(song.memory),
  };
}

/**
 * Vorspann: vor dem Einsatz eine eigene Phrase, in der alle ruhen (die Crew steht noch hinter der Bühne, der Lead im
 * Hubpodest). Die Clips der Intro-Phrase laufen ab Songbeginn weiter (Anschlüsse an spätere Phrasen bleiben, wie sie
 * geplant sind). Ändert keine Zufallsfolge des Planers.
 */
function withVorspann(phrases: Phrase[], einsatzMs: number, available: Record<string, Set<string>>) {
  const first = phrases[0];
  if (!first || first.endMs <= einsatzMs) return;
  const rest = (id: string, m: Move): Move => ({
    clip: available[id]?.has(IDLE_CLIP) ? IDLE_CLIP : m.clip,
    clipStartMs: 0,
    offsetBeats: 0,
  });
  const idle: Phrase = {
    ...first,
    endMs: einsatzMs,
    moment: "frei",
    sync: false,
    camera: "totale",
    cut: undefined,
    turn: false,
    moves: Object.fromEntries(Object.entries(first.moves).map(([id, m]) => [id, rest(id, m)])),
  };
  first.startMs = einsatzMs;
  phrases.unshift(idle);
}

/** Letzte Phrase im Outro: der Kran zieht sich nach hinten oben zurück – Abschied von der Bühne */
function farewell(p: Phrase, last: boolean): Phrase {
  if (!last || p.section !== "outro" || p.turn) return p;
  return { ...p, camera: "kran", cut: undefined };
}

/** Handkamera: in Strophen (ohne Kamerafahrt, lang genug) jede zweite Schnittfolge aus der ersten Reihe */
function fanShots(p: Phrase, barMs: number, r: { next(): number }, h?: Handschrift): Phrase {
  const fits =
    p.section === "verse" &&
    !p.cut &&
    !p.turn &&
    p.moment !== "solo" &&
    !["kreisfahrt", "zoom", "kran", "solo"].includes(p.camera) &&
    p.endMs - p.startMs >= 8 * barMs;
  return fits && r.next() < (h ? FAN_CHANCE[h] : 0.6) ? { ...p, cut: "fan" } : p;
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
      return roll < 0.35 ? "kanon" : roll > 0.8 ? "kontrast" : roll > 0.65 ? "paare" : "frei";
    case "bridge":
      return inSection === 0 ? (roll < 0.6 ? "solo" : "kanon") : "frei";
    case "verse":
      if (inSection === 0 && roll < 0.2) return "solo";
      return roll > 0.85 ? "kanon" : roll > 0.75 ? "frage" : roll > 0.65 ? "kontrast" : roll > 0.55 ? "paare" : "frei";
    case "prechorus":
      return roll < 0.35 ? "kanon" : roll > 0.8 ? "kontrast" : roll > 0.65 ? "paare" : "frei";
    default:
      return "frei";
  }
}

function directives(song: SongStatic, kind: SectionKind): Pick<Phrase, "crowd" | "effects"> {
  const d = briefFor(song.show, kind);
  return d ? { crowd: d.crowd, effects: d.effects } : {};
}

/** Größte Figur einer Auswahl (Weite, Arme oben, Sprünge – `clipSize`), bei Gleichstand die erste */
function biggest(clips: readonly string[]): string {
  return clips.reduce((a, b) => (clipSize(b) > clipSize(a) ? b : a));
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
