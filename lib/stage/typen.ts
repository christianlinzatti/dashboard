import type { Himmel } from "./songbild-worte";
import type { Gobo } from "@/lib/stage/head-motion";
import type { EffectKind } from "@/lib/show/auswahl";

/**
 * Was die Bühne je Bild beschreibt: Licht, Publikum, Effekt-Einsätze. Nur Typen – die Rechnung dazu steht in lights.ts,
 * crowd.ts und effects.ts; die einzelnen Momente (Kostümwechsel, Duell …) verändern diese Bilder, ohne jene Dateien zu
 * brauchen.
 */

/** Schritt im Spannungsbogen des Songs (show-arc.ts) */
export type ArcStep = "auftritt" | "strophe" | "anlauf" | "refrain" | "kontrast" | "instrumental" | "finale" | "ausklang";

/** Signature-Momente der Bühnen (signature.ts) */
export type SignatureKind =
  "lichtwelle" | "traverse" | "brise" | "buntglas" | "lichtstrahlen" | "portal" | "fensterlicht" | "abstich";

export type SignatureState = {
  kind: SignatureKind;
  /** Hüllkurve 0..1: über einen Takt ein- und ausgeblendet */
  level: number;
  /** Fortschritt über den ganzen Moment 0..1 */
  u: number;
  /** Fortschritt bis zur Zündung 0..1 (1 ab der Zündung) */
  rise: number;
  /** Zeit seit der Zündung (ms, negativ davor) */
  sincePeakMs: number;
};

export type LightScene =
  | "intro"
  | "strophe"
  | "refrain"
  | "bridge"
  | "instrumental"
  | "drop"
  | "outro"
  | "applaus"
  /** Spannungsaufbau vor einem großen Einsatz: alles zieht sich zusammen und wird schneller */
  | "aufbau";

export type HeadState = {
  /** Schwenk (Rad, um Y) und Neigung (Rad, 0 = senkrecht nach unten) */
  pan: number;
  tilt: number;
  color: string;
  /** 0..1 */
  intensity: number;
  /**
   * Höhe der Lampe an ihrer Hängung (m, 0 = oben an der Traverse, negativ = abgesenkt): in ruhigen Teilen hängen die
   * Lampen tief und wogen als Welle, im Refrain und Drop schießen sie nach oben
   */
  y: number;
  /** Gobo vor der Linse (0 offen) und seine Drehung (Rad) – siehe goboAt in head-motion.ts */
  gobo?: Gobo;
  goboSpin?: number;
  /** mit Gobo 4 (Leitmotiv): welche Form (leitmotivIndex) */
  goboForm?: number;
};

export type LightFrame = {
  scene: LightScene;
  /** im Drop: ms bis zu seinem Ende (Mikrofon-Drop zwei Takte, Höhepunkt ein Takt), sonst fehlt es */
  dropLeftMs?: number;
  heads: HeadState[];
  lasers: {
    on: boolean;
    spread: number;
    rotation: number;
    color: string;
    intensity: number;
    /** Countdown im Break: die Laser zeichnen die Ziffer auf die Rückwand (`draw` 0..1 = wie weit gezeichnet) */
    figure?: LaserFigureState | null;
    /** Einsatz nach dem Break: die Laser schreiben den Songtitel auf die Rückwand (`draw` 0..1, `level` Helligkeit) */
    title?: LaserWriting | null;
  };
  /** 0..1 Blitz-Helligkeit (nur bei Drops, höchstens ein Blitz pro Schlag) */
  strobe: number;
  wall: { colorA: string; colorB: string; level: number; mode: 0 | 1 | 2 };
  fog: number;
  /** Blinder (warme Fluter ins Publikum) 0..1: blitzen beim Einsatz eines Höhepunkts und bei Drops auf und klingen ab */
  blinders: number;
  /** Höhepunkt: 0..1 wie dunkel die Bühne ist (Blackout vor dem Einsatz) */
  blackout: number;
  /** Abdunklung über dem ganzen Bild (0..1), wenn sie nicht `blackout` folgt: in der Stille vor dem Kick bleibt das Pult hell */
  schleier?: number;
  /** Countdown auf der Wand (4, 3, 2, 1) oder null */
  countdown: number | null;
  /** Gegenlicht im letzten Schlag vor dem Einsatz (0..1): die Abdunklung über dem Bild weicht der hellen Wand */
  backlight?: number;
  /**
   * Geräteunabhängiges Lichtsignal (z. B. für Govee). `chase` 0..1 = Lauflicht über die Lampen (Position),
   * −1 = aus.
   */
  signal: { base: string; accent: string; brightness: number; pulse: number; chase: number };
  /** Spannungsbogen des Songs (lib/stage/show-arc.ts): Schritt und Größe des Moments */
  arc: { step: ArcStep; level: number };
  /** Signature-Moment der Bühne (lib/stage/signature.ts) oder null */
  signature: SignatureState | null;
  /** Höhe der ganzen Lampen-Traverse (m, 0 = oben; Lagerhalle: senkt sich und fährt hoch) */
  rig: number;
  /** Saallicht 0..1 (Vorspann beim ersten Song: warmes Licht über der Halle, die Bühne dunkel) */
  house?: number;
  /** Umbaupause (lib/stage/umbaupause.ts): Licht von vorn und oben an, damit man das Treiben auf der Bühne sieht 0..1 */
  arbeitslicht?: number;
  /** Akustik-Moment (lib/stage/akustik.ts): warmer Spot von oben auf die B-Bühne 0..1 */
  akustikSpot?: number;
  /** Wiedereinsatz nach einer leisen Stelle: Blitz 0..1 (withSurgeFlash) – auch Signal für den Jubel der Menge */
  surge?: number;
  /** die LED-Wand malt ein Bild zum Songthema (lib/stage/bild-licht.ts) und beleuchtet damit Crew und Publikum */
  bild?: BildSchein;
  /** in der Menge brennen Bengalos (lib/stage/fankurve.ts): Helligkeit 0..1 */
  bengalo?: number;
};

export type BildSchein = {
  himmel: Himmel;
  farbe: string;
  /** Helligkeit (0 = nichts, um 0,3 = warmer Schein, ein Blitz bis 2,6) und Seite, von der das Licht kommt (−1 links … 1 rechts) */
  level: number;
  x: number;
  /** Gewitter: Stelle auf der Wand (0..1), Helligkeit 0..1, Form */
  blitz?: { nr: number; x: number; hell: number };
  raketen?: Rakete[];
  /**
   * Lampen im Raum (lib/stage/raumlicht.ts): `hell` 0..1 leuchten sie in `farbe` auf, `grund` ist ihre Helligkeit dazwischen (1 = wie sonst)
   */
  raum: { hell: number; grund: number };
  /** Freiluftbühnen: Deckkraft am Himmel 0..1 (components/stage/HimmelBild.tsx) */
  amHimmel: number;
};

/** Rakete auf der Wand: Mitte, Weite der Funken, Alter 0..1 */
export type Rakete = { x: number; y: number; weite: number; ab: number; nr: number; farbe: "akzent" | "gold" | "blau" };

/** Was die Laser auf die Wand zeichnen: eine Countdown-Ziffer, das Herz, der Blitz, der Stern oder das Ausrufezeichen */
export type LaserFigure = 1 | 2 | 3 | "herz" | "blitz" | "stern" | "ausruf";

/**
 * Gezeichnete Figur: wie weit (`draw` 0..1), wie hell (`level`, ohne Angabe voll) und wie weit seitlich (`x` in
 * Metern, ohne Angabe mittig)
 */
export type LaserFigureState = { digit: LaserFigure; draw: number; level?: number; x?: number };

/** Was die Laser auf die Rückwand schreiben: `text` Songtitel, Name des Leads, des Abends …, `draw` 0..1, `level` Helligkeit */
export type LaserWriting = {
  text: "titel" | "lead" | "gast" | "sieger" | "abend" | "stand";
  draw: number;
  level: number;
  /** Rahmen um den Namen des Leads: wie weit gezeichnet (0..1) */
  frame?: number;
  /** Rahmen blitzt auf, sobald er sich schließt (0..1, klingt ab) */
  flash?: number;
  /** danach fächern die Strahlen zum Applaus weit übers Publikum (0..1, `LASER_FAN`) */
  fan?: number;
  /** … und der Fächer schwenkt langsam von links (−1) nach rechts (1) über die Menge */
  sweep?: number;
  /** zum letzten Ton fallen alle Strahlen auf einen Punkt im Publikum zusammen (0..1, `LASER_POINT`) … */
  collapse?: number;
  /** … und erlöschen (0..1 = wie weit aus) */
  out?: number;
  /** wo sie zusammenfallen, glimmt kurz ein heller Lichtfleck über den Händen (0..1) */
  spot?: number;
  /** ms seit Beginn des Zusammenfallens (vorher null): ab da steigen Funken aus den Händen (`spotSpark`) */
  collapseMs?: number | null;
  /** so lange (ms) dauert es vom Zusammenfallen bis zum Songende (Funken-Herz, `spotSpark`) */
  windowMs?: number;
  /** Herzschlag der Funken 0..1: der Lichtfleck blitzt dabei weiß (`sparkPulseAt`) */
  pulse?: number;
};

export type CrowdFrame = {
  /** Anteil der Leute mit erhobenen Händen 0..1 */
  hands: number;
  /** Springen im Takt 0..1 */
  jump: number;
  /** Anteil mit leuchtendem Handy 0..1 */
  phones: number;
  /** Helligkeit der LED-Armbänder 0..1 */
  bands: number;
  /**
   * Armband-Muster: 0 Funkeln, 1 gemeinsamer Puls, 2 Welle durch die Menge, 3 Farbfelder in den Songfarben (wandern
   * jeden Takt weiter), 4 Ringe, die auf jedem Schlag von der Bühne durch die Halle laufen
   */
  bandMode: 0 | 1 | 2 | 3 | 4;
  /** Wiegen 0..1 */
  sway: number;
  /** Moshpit vor der Bühnenmitte: schubsen und springen 0..1 (Rock) */
  mosh: number;
  /** Feuerzeuge statt Handys: warmes, flackerndes Licht 0..1 (Balladen) */
  lighter: number;
  /** Anteil der Leute, die über dem Kopf im Takt klatschen 0..1 */
  clap: number;
  /** La-Ola-Welle 0..1: wer gerade an der Reihe ist, springt mit gestreckten Armen auf */
  wave: number;
  /** Circle-Pit 0..1: links vor der Bühne rennt ein Kreis der Menge im Kreis (Rock, Instrumentalteil) */
  circle: number;
  /** Wasserbälle 0..1: riesige Bälle hüpfen über die Köpfe (Refrain fröhlicher Songs) */
  balls: number;
  /** Crowdsurfer 0..1: einzelne werden über die Köpfe zur Bühne getragen (Rock-Refrain) */
  surf: number;
};

/** Ein Spezialeffekt-Einsatz: Art, Start, Dauer der Auslösung, Stärke 0..1, Zufallssaat für die Partikel. */
export type Cue = {
  kind: EffectKind;
  startMs: number;
  durationMs: number;
  intensity: number;
  seed: number;
  /** Schuss zum letzten Schlag: darf im Abgang noch starten */
  lastBeat?: boolean;
  /** eigene Farben (Konfetti zum Sprung: die des Leads) statt der Bühnenpalette */
  colors?: readonly string[];
};

export type ActiveCue = Cue & { ageMs: number };
