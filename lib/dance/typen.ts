import type { Tanzstil } from "@/lib/song-context/tanzstil";
import type { ShowMoment, CrowdMode } from "@/lib/show/brief";
import type { SectionKind } from "@/lib/song-context/basis";
import type { Energy } from "@/lib/dance/clips";
import type { Formation, Vec2 } from "@/lib/dance/formations";
import { uebergaben, type Abgang, type EffectKind, type Uebergabe } from "@/lib/show/auswahl";
import type { BandRole, CrowdStyle } from "@/lib/stage/band";
import type { KnownPause } from "@/lib/dance/pauses";
import type { Einrichten } from "@/lib/stage/einrichten";
import type { Stromausfall } from "@/lib/stage/stromausfall";
import type { Kostuem } from "@/lib/stage/kostuem";
import type { Publikumsbad } from "@/lib/stage/publikumsbad";
import type { Ruf } from "@/lib/stage/rufe";
import type { Gast } from "@/lib/stage/gastauftritt";
import type { LivePlan } from "@/lib/show/live-wissen";
import type { Leuchtanzug } from "@/lib/stage/leuchtanzug";
import type { Duell } from "@/lib/stage/duell";
import type { FanBuehne } from "@/lib/show/fan-geschichte";
import type { Gruppen } from "@/lib/stage/gruppen";
import type { Pit } from "@/lib/stage/pits";
import type { Kreistanz } from "@/lib/stage/kreistanz";
import type { Polonaise } from "@/lib/stage/polonaise";
import type { ArmInArm } from "@/lib/stage/arminarm";
import type { Cypher } from "@/lib/stage/cypher";
import type { Rudern } from "@/lib/stage/rudern";
import type { Geldregen } from "@/lib/stage/geldregen";
import type { Fankurve } from "@/lib/stage/fankurve";
import type { Rave } from "@/lib/stage/rave";
import type { LineDance } from "@/lib/stage/linedance";
import type { Paartanz } from "@/lib/stage/paartanz";
import type { EigenMoment } from "@/lib/dance/eigenheiten";
import type { SignatureKind } from "@/lib/stage/typen";

/**
 * Die Choreografie als Daten: Phrasen, Bewegungen, Kamera und die Momente des Songs. Geplant wird sie in plan.ts,
 * abgespielt in evaluate.ts. Die Pläne der Momente, die selbst in die Choreografie schauen, stehen auch hier – sonst
 * brauchen sich Plan und Moment gegenseitig.
 */

export type CameraPreset =
  | "totale"
  | "halbnah"
  | "untersicht"
  | "seite"
  /** Nahaufnahme des aktiven Sängers */
  | "nah"
  /** eine Figur ganz im Bild, mit Platz für das, was sie zeigt (lib/dance/eigenheiten.ts) */
  | "figur"
  /** Band-Solo: von schräg oben über die Köpfe der Tänzer auf den Musiker hinten auf dem Podest */
  | "solo"
  /** 360°-Fahrt einmal um die Bühne (über die ganze Phrase) */
  | "kreisfahrt"
  /** hoch von oben */
  | "vogel"
  /** hoch hinter der Menge auf Moshkreis, Wall of Death und Circle Pit, dahinter die Bühne (lib/stage/pits.ts) */
  | "pit"
  /** von hoch oben hinter der Menge auf alle Reihen, dahinter die Bühne: Rudern (lib/stage/rudern.ts) */
  | "reihen"
  /** seitlich hinter der Menge, knapp über den Köpfen: Fahnen und Bengalos, dahinter die Bühne (lib/stage/fankurve.ts) */
  | "kurve"
  /** mitten hinter der Menge, zwischen den Köpfen: Laserdecke und Lichttunnel, am Ende die Bühne (lib/stage/rave.ts) */
  | "tunnel"
  /** über die Köpfe der Tänzer aufs Pult (lib/stage/stille.ts) */
  | "pult"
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
  /**
   * Halbes Tempo: ein Clip-Schlag je zwei Song-Schläge, im Raster – in der Bridge (Halftime), für die Crew im Kontrast und bei Aufnahmen, die
   * zu diesem Song sonst gehetzt liefen (`gehetzt` in lib/dance/clip-wahl.ts)
   */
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

/** Rufe der Menge während des Songs (lib/live/mitruf.ts) */
export type Silbe = { startMs: number; durMs: number; vowel: "a" | "e" | "o" | "u" };
export type Mitruf =
  /** `triller`: dazu eine lange Trillerpfeife */
  | { art: "jubel"; startMs: number; triller?: true }
  /** ein Takt „Hey!“ – auf jeden Schlag, nur auf Zwei und Vier oder nur auf die Eins (4); braucht den gehörten Schlag */
  | { art: "hey"; startMs: number; endMs: number; jeden: 1 | 2 | 4 }
  /** zwei Takte „O-ho-ho“ bzw. ein Takt Trillerpfeife; brauchen den gehörten Schlag */
  | { art: "oho"; startMs: number; endMs: number }
  | { art: "pfeife"; startMs: number; endMs: number }
  /** schwillt an und bricht am Ende (Drop) ab */
  | { art: "spannung"; startMs: number; endMs: number }
  /** kurze Reaktion einzelner Leute auf eine Zeile, in Lyrics-Zeit */
  | { art: "reaktion"; startMs: number; endMs: number; vowel: Silbe["vowel"] }
  /** Worte aus dem Songtext, in Lyrics-Zeit (`playback.offsetMs` kommt beim Abspielen dazu) */
  | { art: "ruf" | "chor"; startMs: number; endMs: number; silben: Silbe[] };

/** Jemand rappt doppelt so schnell (lib/show/doubletime.ts), in Songzeit; `wer` rappt, `ohhMs` = Ende der letzten Zeile in Lyrics-Zeit */
export type Doubletime = { startMs: number; endMs: number; wer?: string; ohhMs?: number };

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
  /** Walzer, Tango oder Flamenco: eigene Tänze (lib/song-context/tanzstil.ts) */
  stil?: Tanzstil;
  /** Mitsing-Moment im letzten Refrain (lib/show/singalong.ts) */
  singAlong?: SingAlong | null;
  /** aus dem Song-Gedächtnis bekannte Drops (Songzeit) – wirken wie live gemessene, nur punktgenau */
  knownDrops?: number[];
  /** aus dem Song-Gedächtnis bekannte Breaks (lib/dance/pauses.ts) – alle frieren punktgenau ein */
  knownPauses?: KnownPause[];
  /** Hardtekk und Hard Techno: reißt die Bassdrum ab, leuchtet nur noch das Pult, danach stampfen alle (lib/stage/stille.ts) */
  stille?: true;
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
  /** Übergang vom vorigen Song (lib/show/anschluss.ts): fließend, runter, hoch oder im Mix des DJs – ohne Angabe Umbau bzw. Vorspann */
  anschluss?: Anschluss;
  /** DJ-Set: geht ohne Abgang in den nächsten Song über (lib/show/dj-set.ts) – setzt `useStagePlan`, nicht der Planer */
  nahtlos?: boolean;
  /** … und wie: `rein` bis zum Einsatz des neuen Songs, `raus` am Ende (lib/stage/uebergabe.ts) */
  uebergabe?: { rein?: { art: Exclude<Uebergabe, "mix">; einsatzMs: number }; raus?: Abgang };
  /** seltener Moment: die Bühne fällt in der zweiten Strophe aus, bis zum Refrain (lib/stage/stromausfall.ts) */
  stromausfall?: Stromausfall;
  /** seltener Moment: Kostümwechsel im Dunkel zu Beginn der Bridge (lib/stage/kostuem.ts) */
  kostuem?: Kostuem;
  /** seltener Moment: der Sänger lässt sich in der letzten Bridge ins Publikum fallen (lib/stage/publikumsbad.ts) */
  publikumsbad?: Publikumsbad;
  /** was die Menge ruft, singt und pfeift – zu hören (lib/live/mitruf.ts) und zu sehen (lib/stage/menge-rufe.ts) */
  mitrufe?: Mitruf[];
  /** schnelle Rap-Passagen: alle hören zu (lib/stage/doubletime.ts) */
  doubletime?: Doubletime[];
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
  /** Rap und Rock: Moshkreis, Wall of Death, „Alle runter“ und Circle Pit in der Menge (lib/stage/pits.ts) */
  pits?: Pit[];
  /** Kreistanz der Crew in Folk-Songs (lib/stage/kreistanz.ts) */
  kreistanz?: Kreistanz;
  /** Polonaise der Crew in Schlagern (lib/stage/polonaise.ts), nie im selben Song wie der Kreistanz */
  polonaise?: Polonaise;
  /** Line Dance der Crew in Countrysongs (lib/stage/linedance.ts), nur ohne Kreistanz und Polonaise */
  linedance?: LineDance;
  /** Paartanz der Crew in Walzer, Tango, Schlager, Rock’n’Roll, Salsa, Bachata und Latin-Pop (lib/stage/paartanz.ts) */
  paartanz?: Paartanz;
  /** Deutschrock: die Crew singt einen Refrain Arm in Arm (lib/stage/arminarm.ts) */
  arminarm?: ArmInArm;
  /** Rap: einer nach dem anderen tanzt in der Mitte des Kreises (lib/stage/cypher.ts) */
  cypher?: Cypher;
  /** Deutschrock: die Menge sitzt in langen Reihen und rudert, die Crew mit ihr (lib/stage/rudern.ts) */
  rudern?: Rudern;
  /** Rap: Scheine regnen über die Menge (lib/stage/geldregen.ts) */
  geldregen?: Geldregen;
  /** Deutschrock: Fahnen und Bengalos in der Menge (lib/stage/fankurve.ts) */
  fankurve?: Fankurve;
  /** Techno: Laserdecke vor und Lichttunnel nach dem Drop (lib/stage/rave.ts); leer, wenn der Plan keinen kennt */
  rave?: Rave[];
  /** Hardtekk und Hard Techno in der Fabrikhalle: Boxen links und rechts vom Pult (lib/stage/boxenwand.ts) */
  boxenwand?: true;
  /** auffällige Figuren zeigen einmal im Song, was nur sie können (lib/dance/eigenheiten.ts) */
  eigenheiten?: EigenMoment[];
  /** DJ-Modus: Karussell aus Szenen bei elektronischen Songs ohne Liedstruktur (lib/stage/dj-modus.ts) */
  karussell?: Karussell;
  /** Hintergrundsänger am Rand (lib/stage/rollen.ts) */
  chor?: Chor;
  /** gerade Gehörtes, das der Plan nicht kannte (lib/stage/dynamik.ts) – setzt der Director je Bild, nur mit Mikrofon */
  gehoert?: Gehoert;
  /** Regie-Notizen „dunkel“ (lib/show/regie-notiz.ts) – setzt `useStagePlan`, nicht der Planer */
  notizDunkel?: Dunkel[];
};

export type Vorspann = {
  /** Songzeit, ab der das Saallicht ausgeht (Beginn des dunklen Takts) */
  dunkelMs: number;
  /** Songzeit des Einsatzes: Licht und Band */
  einsatzMs: number;
};

export const anschluesse = ["fliessend", "runter", "hoch", ...uebergaben] as const;

export type Anschluss = (typeof anschluesse)[number];

export type Dunkel = { startMs: number; endMs: number };

/** Was der Plan nicht kannte: gehörtes Solo und A-cappella-Stelle – Kamera, Verfolger und Figuren lesen es wie den Plan */
type Gehoert = {
  solo?: { role: BandRole; seitMs: number; w: number };
  /** nur die Stimme: seit wann */
  stimmeMs?: number;
  /** die Bassdrum ist abgerissen: seit wann, und bis wann */
  stille?: { vonMs: number; bisMs: number | null };
};

export const SZENEN = ["pult", "tanz", "menge", "licht", "lead"] as const;

export type SzenenArt = (typeof SZENEN)[number];

export type Szene = {
  art: SzenenArt;
  startMs: number;
  endMs: number;
  /** wild gefilmt (geplant nach der Energie) */
  laut: boolean;
  /** mit Mikrofon beim Beginn der Szene gehört – geht vor (`hoereKarussell`) */
  gehoert?: boolean;
  /** Szene am Pult: hier steht der Schlagzeuger im Bild statt des DJs (lib/stage/uebergabe.ts) */
  wer?: "schlagzeug";
};

export type Karussell = {
  szenen: Szene[];
  ohr?: Ohr;
};

type Ohr = { szene: number; kurz: number | null; lang: number; lastMs: number; dropMs: number | null };

export type Chor = { ids: string[]; clip: string | null };

export type Climax = {
  atMs: number;
  /** letzter Refrain: Zeitlupe und Kameraflug */
  finale: boolean;
  /** Blackout + Countdown einen Takt vorher */
  countdown: boolean;
  /**
   * Fassung des Einsatzes ohne Countdown (Abend-Budget): stummer Blackout, Licht von hinten oder Stille-Takt – auch
   * einen Takt vorher. Fehlt sie und `countdown` ist aus, kommt der Refrain ohne Vorbereitung.
   */
  cue?: QuietCue;
  /** Schläge je Takt, nur im Walzer (sonst 4) */
  takt?: 3;
};

/**
 * Einsatz ohne Countdown (KONZEPT Stufe 19): „stumm“ – Blackout ohne Zahlen; „gegenlicht“ – Blackout, im letzten Schlag
 * schlägt die Wand hinter der Band weiß ein (Silhouetten); „stille“ – kein Dunkel, aber alles hält an: Licht erstarrt
 * mitten in der Bewegung, ohne Puls und Laser, die Band hält inne.
 */
export const QUIET_CUES = ["stumm", "gegenlicht", "stille"] as const;

export type QuietCue = (typeof QUIET_CUES)[number];

export type RunwayPlan = { outStartMs: number; outEndMs: number; backStartMs: number; backEndMs: number };

export type Lift = "hoch" | "runter";

export type BuildUp = { startMs: number; endMs: number };

export type DroneShow = { startMs: number; endMs: number };

export type Wandfigur = "zacken" | "etagen" | "fenster";
export type Zechenfigur = "schlaegel" | "korb" | "rad";
export type RefrainLaser<F extends string = string> = { startMs: number; endMs: number; figur: F };

export type Staging = {
  /** Laufsteg im Finale (Kameraflug, Mitsingen draußen) */
  runway: RunwayPlan | null;
  /** Laufsteg im Instrumental: der Lead geht hinaus, während die Band spielt (ohne Band-Solo) */
  instrumentalRunway?: RunwayPlan | null;
  /** Akustik-Moment: bei Balladen singt der Lead im ersten ruhigen Teil nach dem Refrain auf der B-Bühne (akustik.ts) */
  akustik?: RunwayPlan | null;
  lift: Lift | null;
  builds: BuildUp[];
  drones: DroneShow | null;
  /** Signature-Momente der Bühne (lib/stage/signature.ts) */
  signatures?: Signature[];
  /** Hinterhof: Laser auf den Hauswänden im Refrain (lib/stage/hauswand-laser.ts) */
  wandlaser?: RefrainLaser<Wandfigur>[];
  /** Zeche: rote und orange Laser durch den Rauch im Refrain (lib/stage/zechen-laser.ts) */
  zechenlaser?: RefrainLaser<Zechenfigur>[];
  /** Zugabe: die Band kommt zum Songbeginn von der Seite zurück an ihre Instrumente */
  encore?: boolean;
  /** erster Song eines Abends in einer Musikrichtung (lib/stage/eroeffnung.ts) */
  eroeffnung?: Eroeffnung;
  /** … und der letzte (lib/stage/abendfinale.ts) */
  finale?: Eroeffnung;
  /** Halbzeit eines Konzerts (lib/stage/halbzeit.ts) */
  halbzeit?: Halbzeit;
};

/** Kamera: Ort, Blickpunkt (m) und Öffnungswinkel (Grad) */
export type Cam = { pos: readonly [number, number, number]; target: readonly [number, number, number]; fov: number };

/** Der Name des Abends auf der Rückwand: entsteht ab `startMs`, ist zu `fertigMs` (dem Einsatz) fertig, steht bis `endMs` */
export type Eroeffnung = {
  art: "laser" | "graffiti" | "stahl";
  zeilen: readonly [string, string];
  startMs: number;
  fertigMs: number;
  endMs: number;
};

/**
 * Halbzeit: Schriftzug wie zur Eröffnung (`art` null: ohne), ab `listeMs` Stand (`nr` von `von` Songs) und nächste Songs; `wand`: auf der
 * LED-Wand, sonst schreiben die Laser den Stand
 */
export type Halbzeit = Omit<Eroeffnung, "art"> & {
  art: Eroeffnung["art"] | null;
  nr: number;
  von: number;
  listeMs: number;
  wand: boolean;
};

export type SingAlong = { startMs: number; endMs: number };

export const HANDSCHRIFTEN = ["ruhig", "dokumentarisch", "wild"] as const;

export type Handschrift = (typeof HANDSCHRIFTEN)[number];

/** Kamera-Einstellungen, die einen Moment zeigen (siehe lib/dance/evaluate.ts) */
export type SignatureShot = "tribuene" | "aufblick" | "panorama" | "vogel";

export type Signature = {
  kind: SignatureKind;
  startMs: number;
  /** Zündung (Einsatz, Drop) – davor baut sich der Moment auf */
  peakMs: number;
  endMs: number;
  /** Kamera, die den Moment zeigt, und wann */
  shot: { preset: SignatureShot; startMs: number; endMs: number };
  /** Traverse: oben angekommen (vor einem Countdown schon zum Blackout, sonst zur Zündung) */
  topMs?: number;
};
