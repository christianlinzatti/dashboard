import { klatschTempo } from "./menge-tempo";
import { halbzeitMenge } from "./halbzeit";
import { anschlussWeight } from "@/lib/show/anschluss";
import { uebergabeMenge } from "./uebergabe";
import { exitAt, phraseIndexAt } from "@/lib/dance/zeit";
import { countdownAt, type PauseState } from "@/lib/dance/pauses";
import { curtainRaiseAt } from "@/lib/dance/gestures";
import { clapInviteAt } from "@/lib/dance/reactions";
import type { CrowdStyle } from "./band";
import { singAlongAt } from "@/lib/show/singalong";
import { buildAt } from "./staging";
import { vorspannAt, type VorspannState } from "./vorspann";
import { stromausfallRest } from "./stromausfall";
import { crowdMitBild, type BildPublikum } from "./bild-publikum";
import { badHandsAt } from "./publikumsbad";
import { akustikAt, akustikCrowd } from "./akustik";
import { rufAt } from "./rufe";
import { armInArmAt } from "./arminarm";
import { rudernMenge } from "./rudern";
import { geldregenAt } from "./geldregen";
import { gruppenAt } from "./gruppen";
import { liveWindowAt } from "@/lib/show/live-wissen";
import { kostuemCrowd, kostuemDarkAt } from "./kostuem";
import { leuchtCrowd, leuchtDarkAt } from "./leuchtanzug";
import { refrainArtOf, refrainCrowd } from "./refrain-gesicht";
import { showArcAt } from "./show-arc";
import { rapMenge, technoMenge } from "./crowd-stile";
import { pitAt } from "./pits";
import { raveAt } from "./rave";
import { rufeCrowd } from "./menge-rufe";
import { doubletimeCrowd } from "./doubletime";
import type { CrowdFrame } from "@/lib/stage/typen";
import type { Choreography, Phrase, Anschluss } from "@/lib/dance/typen";
import { stilleMenge } from "./stille";

/**
 * Publikums-Regie: was die Menge vor der Bühne gerade tut – zustandslos aus Songzeit und Choreografie.
 *
 * - ruhige Teile (Intro, Bridge, Outro, Balladen): Handylichter-Meer, alle wiegen sich
 * - Strophen: einzelne Hände, LED-Armbänder funkeln; mit mehr Energie klatschen viele über dem Kopf im Takt
 * - Refrain / hohe Energie: Hände oben, Springen im Takt, Armbänder pulsieren gemeinsam
 * - Instrumentalteile mit Energie: La-Ola-Welle läuft im Takt von links nach rechts durch die Menge
 * - Spannungsaufbau vor einem großen Einsatz: nach und nach gehen alle Hände hoch, die Armbänder funkeln immer dichter
 * - Rock: Moshpit und Crowdsurfer im Refrain, Circle-Pit im Instrumentalteil; fröhliche Songs: Wasserbälle im Refrain
 * - Rap und Techno haben ihre eigene Art (crowd-stile.ts); Moshkreis und Wall of Death vor dem Refrain: pits.ts
 * - Drop: alles auf Anschlag
 * - Songende (Band winkt, verbeugt sich): Applaus und Jubel
 */

type CrowdInput = {
  dropMs?: number | null;
  pause?: PauseState | null;
  /** die Crew klatscht zur Hintergrundstimme (0..1, schon um einen Schlag versetzt) – das Publikum klatscht mit */
  crewClap?: number;
  /** die Menge singt eine Hintergrundstimme mit (0..1) – ein Teil hebt dabei die Handys */
  backing?: number;
  /** was das Wandbild in der Menge auslöst (lib/stage/bild-publikum.ts) */
  bild?: BildPublikum;
};

/** Anteil der Menge mit erhobenem Handy beim Mitsingen (knapp unter der Schwelle, ab der sie als „handys“ gilt) */
export const SING_PHONES = 0.5;
/** … und beim Mitsingen einer Hintergrundstimme */
export const BACKING_PHONES = 0.35;

const QUIET: CrowdFrame = {
  hands: 0.05,
  jump: 0,
  phones: 0.8,
  bands: 0.15,
  bandMode: 0,
  sway: 1,
  mosh: 0,
  lighter: 0,
  clap: 0,
  wave: 0,
  circle: 0,
  balls: 0,
  surf: 0,
};

const DIRECTED: Record<NonNullable<Phrase["crowd"]>, CrowdFrame> = {
  handys: { ...QUIET, phones: 0.9 },
  wiegen: {
    hands: 0.1,
    jump: 0,
    phones: 0.15,
    bands: 0.45,
    bandMode: 0,
    sway: 1,
    mosh: 0,
    lighter: 0,
    clap: 0,
    wave: 0,
    circle: 0,
    balls: 0,
    surf: 0,
  },
  haende: {
    hands: 0.85,
    jump: 0.2,
    phones: 0,
    bands: 0.9,
    bandMode: 2,
    sway: 0.4,
    mosh: 0,
    lighter: 0,
    clap: 0,
    wave: 0,
    circle: 0,
    balls: 0,
    surf: 0,
  },
  springen: {
    hands: 0.85,
    jump: 1,
    phones: 0,
    bands: 1,
    bandMode: 1,
    sway: 0.2,
    mosh: 0,
    lighter: 0,
    clap: 0,
    wave: 0,
    circle: 0,
    balls: 0,
    surf: 0,
  },
  moshpit: {
    hands: 0.6,
    jump: 1,
    phones: 0,
    bands: 0.8,
    bandMode: 1,
    sway: 0,
    mosh: 1,
    lighter: 0,
    clap: 0,
    wave: 0,
    circle: 0,
    balls: 0,
    surf: 0,
  },
  feuerzeuge: { ...QUIET, phones: 0.85, lighter: 1 },
  klatschen: {
    hands: 0.1,
    jump: 0,
    phones: 0,
    bands: 0.7,
    bandMode: 1,
    sway: 0.3,
    mosh: 0,
    lighter: 0,
    clap: 0.75,
    wave: 0,
    circle: 0,
    balls: 0,
    surf: 0,
  },
  welle: {
    hands: 0.1,
    jump: 0,
    phones: 0,
    bands: 0.8,
    bandMode: 2,
    sway: 0.2,
    mosh: 0,
    lighter: 0,
    clap: 0,
    wave: 1,
    circle: 0,
    balls: 0,
    surf: 0,
  },
};

/** Stil des Songs (Rock → Moshpit im Refrain, Ballade → Feuerzeuge statt Handys) */
function styled(f: CrowdFrame, p: Pick<Phrase, "section" | "energy">, style: CrowdStyle | undefined): CrowdFrame {
  if (style === "rock" && p.section === "instrumental" && p.energy >= 2) return { ...f, wave: 0, circle: 1, mosh: 0.4 };
  if (style === "rock" && (p.section === "chorus" || p.energy >= 3))
    return { ...f, mosh: 1, surf: p.section === "chorus" ? 1 : 0, jump: Math.max(f.jump, 0.9) };
  if (style === "ballade" && f.phones > 0.5) return { ...f, lighter: 1, clap: 0, wave: 0 };
  // fröhlich (weder Rock noch Ballade): im Refrain fliegen Wasserbälle
  if (!style && p.section === "chorus" && p.energy >= 2) return { ...f, balls: 1 };
  return f;
}

/** Zielzustand für eine Phrase – eine Regieanweisung (KI) geht vor */
export function crowdProfile(p: Pick<Phrase, "section" | "energy" | "crowd">, style?: CrowdStyle): CrowdFrame {
  if (style === "rap") return rapMenge(p.crowd ? DIRECTED[p.crowd] : baseProfile(p), p);
  if (style === "techno") return technoMenge(p.crowd ? DIRECTED[p.crowd] : baseProfile(p), p);
  if (p.crowd) return DIRECTED[p.crowd];
  return styled(baseProfile(p), p, style);
}

function baseProfile(p: Pick<Phrase, "section" | "energy">): CrowdFrame {
  if (p.section === "bridge" && p.energy <= 2) return { ...QUIET, phones: 0.9 };
  // Instrumentalteil mit Schwung (Solo, Zwischenspiel): La-Ola statt Springen
  if (p.section === "instrumental" && p.energy >= 2) return DIRECTED.welle;
  if (p.energy <= 0) return QUIET;
  if (p.section === "chorus" || p.energy >= 3)
    return {
      hands: 0.85,
      jump: p.energy >= 3 ? 1 : 0.6,
      phones: 0,
      bands: 1,
      // Refrain: Ringe laufen auf jedem Schlag von der Bühne durch die Halle
      bandMode: p.section === "chorus" ? 4 : 1,
      sway: 0.2,
      mosh: 0,
      lighter: 0,
      clap: 0,
      wave: 0,
      circle: 0,
      balls: 0,
      surf: 0,
    };
  if (p.energy === 2)
    return {
      hands: 0.25,
      jump: 0.3,
      phones: 0.05,
      bands: 0.7,
      bandMode: 2,
      sway: 0.5,
      mosh: 0,
      lighter: 0,
      clap: 0.5,
      wave: 0,
      circle: 0,
      balls: 0,
      surf: 0,
    };
  return {
    hands: 0.12,
    jump: 0,
    phones: 0.2,
    bands: 0.4,
    bandMode: 0,
    sway: 0.7,
    mosh: 0,
    lighter: 0,
    clap: 0,
    wave: 0,
    circle: 0,
    balls: 0,
    surf: 0,
  };
}

/**
 * Mitsing-Moment: alle Hände hoch, die ganze Menge schwenkt gemeinsam die Arme, Armbänder in Farbfeldern; jeder
 * Zweite hebt das Handy und filmt
 */
const SINGALONG: CrowdFrame = {
  hands: 0.95,
  jump: 0,
  phones: SING_PHONES,
  bands: 1,
  bandMode: 3,
  sway: 1,
  mosh: 0,
  lighter: 0,
  clap: 0,
  wave: 0,
  circle: 0,
  balls: 0,
  surf: 0,
};

/** Stromausfall (lib/stage/stromausfall.ts): alle singen weiter, Arme oben und schwenkend, fast jeder hebt das Handy */
const POWER_OUT: CrowdFrame = { ...SINGALONG, phones: 0.9, bands: 0, hands: 0.85 };

/** Applaus am Songende (Band winkt und verbeugt sich): Jubel mit erhobenen Armen, Klatschen, ein paar Handys filmen */
export const APPLAUSE: CrowdFrame = {
  hands: 0.9,
  jump: 0.35,
  phones: 0.35,
  bands: 1,
  bandMode: 1,
  sway: 0.2,
  mosh: 0,
  lighter: 0,
  clap: 0.6,
  wave: 0,
  circle: 0,
  balls: 0,
  surf: 0,
};

/** Jubel zum letzten Schlag: alle Hände oben, springen, Armbänder voll – geklatscht wird nicht mehr */
export const CHEER: CrowdFrame = { ...APPLAUSE, hands: 1, jump: 1, clap: 0, sway: 0 };

/** Am Rand des offenen Kreises: alle warten auf den Sprung, einige filmen */
const KREIS_OFFEN = {
  hands: 0.3,
  jump: 0.15,
  phones: 0.25,
  clap: 0,
  sway: 0.2,
  mosh: 0,
  wave: 0,
  circle: 0,
} satisfies Partial<CrowdFrame>;

const DROP: CrowdFrame = {
  hands: 1,
  jump: 1,
  phones: 0,
  bands: 1,
  bandMode: 1,
  sway: 0,
  mosh: 0,
  lighter: 0,
  clap: 0,
  wave: 0,
  circle: 0,
  balls: 0,
  surf: 0,
};

const mix = (a: CrowdFrame, b: CrowdFrame, w: number): CrowdFrame => ({
  hands: a.hands + (b.hands - a.hands) * w,
  jump: a.jump + (b.jump - a.jump) * w,
  phones: a.phones + (b.phones - a.phones) * w,
  bands: a.bands + (b.bands - a.bands) * w,
  bandMode: w < 0.5 ? a.bandMode : b.bandMode,
  sway: a.sway + (b.sway - a.sway) * w,
  mosh: a.mosh + (b.mosh - a.mosh) * w,
  lighter: a.lighter + (b.lighter - a.lighter) * w,
  clap: a.clap + (b.clap - a.clap) * w,
  wave: a.wave + (b.wave - a.wave) * w,
  circle: a.circle + (b.circle - a.circle) * w,
  balls: a.balls + (b.balls - a.balls) * w,
  surf: a.surf + (b.surf - a.surf) * w,
});

/** Break: niemand springt, wiegt oder klatscht mehr – gespanntes Warten */
const FROZEN = { jump: 0, sway: 0, mosh: 0, clap: 0, wave: 0, circle: 0 } satisfies Partial<CrowdFrame>;

/** Spannungsaufbau: die Hände gehen nach und nach hoch, viele klatschen, die Armbänder funkeln immer dichter */
const BUILD: CrowdFrame = {
  hands: 0.9,
  jump: 0,
  phones: 0,
  bands: 1,
  bandMode: 0,
  sway: 0.1,
  mosh: 0,
  lighter: 0,
  clap: 0.5,
  wave: 0,
  circle: 0,
  balls: 0,
  surf: 0,
};

/** Countdown: Anteil erhobener Arme bei „Drei“, „Zwei“, „Eins“ – zu jeder Zahl gehen mehr hoch */
export const COUNTDOWN_HANDS = [0.85, 0.95, 1] as const;
/** Countdown: so stark federt die Menge auf jede Zahl */
export const COUNTDOWN_JUMP = 0.35;

/** Anlauf vor dem Refrain: so viele (Anteil) klatschen zu Beginn mit, zum Refrain alle; in so vielen Takten setzt es ein */
export const ANLAUF_CLAP_FROM = 0.45;
const ANLAUF_CLAP_IN_BARS = 1;

/**
 * Im Anlauf (letzte Takte des Vorrefrains, `Phrase.anlauf`) klatscht das Publikum im Takt mit: `weight` 0..1 (setzt
 * über ANLAUF_CLAP_IN_BARS ein), `clap` Anteil der Klatscher – immer mehr steigen ein, bis zum Refrain alle. Sonst null.
 */
export function anlaufClapAt(c: Choreography, t: number): { weight: number; clap: number } | null {
  const p = c.phrases[phraseIndexAt(c, t)];
  if (!p?.anlauf || t < p.startMs || t >= p.endMs) return null;
  const k = (t - p.startMs) / (p.endMs - p.startMs);
  return {
    weight: Math.min(1, (t - p.startMs) / (ANLAUF_CLAP_IN_BARS * c.barMs)),
    clap: ANLAUF_CLAP_FROM + (1 - ANLAUF_CLAP_FROM) * k,
  };
}

/**
 * Klatsch-Tempo des Publikums (Schläge je Takt-Schlag): im letzten Takt des Anlaufs doppelt so schnell (Achtel) – die
 * Spannung kurz vor dem Refrain; sonst 1, in schnellen Songs jeweils die Hälfte (`klatschTempo`). Der Shader klatscht damit (Crowd.tsx, uClapRate).
 */
export function clapRateAt(c: Choreography, t: number): number {
  const je = klatschTempo(c);
  // Vorspann: im letzten Takt des Wartens klatscht die ungeduldige Menge doppelt so schnell
  if (vorspannAt(c, t)?.hurry) return 2 * je;
  const p = c.phrases[phraseIndexAt(c, t)];
  return p?.anlauf && t >= p.endMs - c.barMs && t < p.endMs ? 2 * je : je;
}

/** Refrain-Einsatz nach dem Anlauf: so viele Schläge lang reißen die Klatscher die Arme hoch (in diesem Anteil oben, bis
 * zu diesem Anteil gehalten, dann wieder herunter) */
export const CLAP_THROW_BEATS = 3;
const CLAP_THROW_RISE = 0.12;
const CLAP_THROW_HOLD = 0.45;

/**
 * Zum Refrain-Einsatz nach einem Anlauf (`Phrase.anlauf` der Phrase davor) reißen die Klatscher – zuletzt alle – die
 * Arme hoch zum V: 0..1 (rasch oben, kurz gehalten, dann wieder herunter in die Refrain-Bewegung); sonst 0.
 */
export function clapThrowAt(c: Choreography, t: number): number {
  const i = phraseIndexAt(c, t);
  const p = c.phrases[i];
  if (!p || !c.phrases[i - 1]?.anlauf) return 0;
  const u = (t - p.startMs) / (CLAP_THROW_BEATS * c.beatMs);
  if (u < 0 || u >= 1) return 0;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  return ease(u / CLAP_THROW_RISE) * (1 - ease((u - CLAP_THROW_HOLD) / (1 - CLAP_THROW_HOLD)));
}

/** … dabei springen die vorderen Reihen (bis so weit, m, von der Bühnenmitte, nach hinten auslaufend) so hoch (m), in so
 * vielen Schlägen hoch und wieder unten */
export const CHORUS_LEAP_ROWS = 8.5;
export const CHORUS_LEAP_HEIGHT = 0.3;
export const CHORUS_LEAP_BEATS = 0.8;
/** … abgesprungen wird erst so viele Schläge nach dem Einsatz, wenn die Arme fast oben sind (`clapThrowAt`) */
export const CHORUS_LEAP_FROM_BEATS = 0.2;

/**
 * Zum Refrain-Einsatz nach dem Anlauf (`clapThrowAt`) springen die vorderen Reihen mit hochgerissenen Armen einmal hoch:
 * Höhe als Anteil von CHORUS_LEAP_HEIGHT (Wurfparabel, 0 am Absprung und bei der Landung); sonst 0.
 */
export function chorusLeapAt(c: Choreography, t: number): number {
  const i = phraseIndexAt(c, t);
  const p = c.phrases[i];
  if (!p || !c.phrases[i - 1]?.anlauf) return 0;
  const u = (t - p.startMs - CHORUS_LEAP_FROM_BEATS * c.beatMs) / (CHORUS_LEAP_BEATS * c.beatMs);
  return u <= 0 || u >= 1 ? 0 : 4 * u * (1 - u);
}

/** Landung nach dem Refrain-Sprung: der Boden bebt – die Kamera wackelt so weit (m) senkrecht, so schnell (Hz), und
 * klingt in so vielen ms ab */
export const CHORUS_QUAKE_DEPTH = 0.05;
const CHORUS_QUAKE_HZ = 9;
const CHORUS_QUAKE_DECAY_MS = 160;

/**
 * Wenn die vorderen Reihen nach dem Refrain-Sprung (`chorusLeapAt`) landen, bebt der Boden: senkrechter Kamera-Versatz
 * in m (aus der Songzeit, abklingend, nach 5 Abklingzeiten vorbei); sonst 0.
 */
export function chorusQuakeAt(c: Choreography, t: number): number {
  const i = phraseIndexAt(c, t);
  const p = c.phrases[i];
  if (!p || !c.phrases[i - 1]?.anlauf) return 0;
  const land = p.startMs + (CHORUS_LEAP_FROM_BEATS + CHORUS_LEAP_BEATS) * c.beatMs;
  const dt = t - land;
  if (dt < 0 || dt > 5 * CHORUS_QUAKE_DECAY_MS) return 0;
  return -CHORUS_QUAKE_DEPTH * Math.exp(-dt / CHORUS_QUAKE_DECAY_MS) * Math.cos((2 * Math.PI * CHORUS_QUAKE_HZ * dt) / 1000);
}

/** … und es staubt kurz über den vorderen Reihen: so lange (ms) steigt der Hauch auf und verweht, in so viel davon ist er
 * am dichtesten – lang genug, dass der Funkenregen am Ende des Höhepunkt-Takts (`DUST_RAIN_*`) und die Glut danach
 * (`DUST_EMBER_MS`) noch im Staub liegen (bei 124 BPM endet der Takt ≈ 1,45 s nach der Landung) */
export const CHORUS_DUST_MS = 2600;
const CHORUS_DUST_RISE = 0.12;
/** … und fängt das Refrain-Licht: Anteil der Lichtfarbe am Staub (Nebel sonst 0,7, Rest grau) */
export const CHORUS_DUST_TINT = 0.95;
/**
 * … und darin zeichnen sich die Strahlen der Scheinwerfer ab: helle Bahnen, die von der Traverse über der Bühne
 * ausgehen – so hell (Anteil) mitten in einer Bahn, Bahnen je Radiant (um die Traverse gesehen) und wie
 * schmal sie sind (Exponent)
 */
export const CHORUS_DUST_BEAM = 2.4;
/** … zwischen den Bahnen bleibt so viel vom Staub (Anteil): erst der Unterschied lässt die Strahlen hervortreten */
export const CHORUS_DUST_RAY_FLOOR = 0.3;
export const CHORUS_DUST_RAYS = 30;
export const CHORUS_DUST_RAY_SHARP = 10;
/** … die Bahnen schwenken mit den Köpfen der Scheinwerfer: so viel ihres mittleren Schwenks (rad) dreht den Fächer */
export const CHORUS_DUST_RAY_FOLLOW = 0.8;
/** … und blitzen auf den Schlag kurz heller: so viel heller (Anteil) direkt auf dem Schlag */
export const CHORUS_DUST_RAY_FLASH = 0.8;

/** Helligkeit der Bahnen im Staub zum Schlag: 1 + CHORUS_DUST_RAY_FLASH mal Licht-Puls (0..1, fällt nach jedem Schlag ab) */
/**
 * Im Drop färben sich die Bahnen im Staub abwechselnd in den beiden Lichtfarben und tauschen sie auf jedem Schlag:
 * 0 = erste, 1 = zweite Farbe für die Bahn `ray` (ganzzahlig, um die Traverse gezählt) beim Schlag `beats`.
 */
export function dustRayHue(ray: number, beats: number): 0 | 1 {
  return (((ray + Math.floor(beats)) % 2) + 2) % 2 === 0 ? 0 : 1;
}

/** Lauflicht der Bahnen im Drop: jede wievielte Bahn leuchtet gerade, Schritte je Schlag, wie hell die übrigen bleiben */
export const DUST_CHASE_GROUP = 4;
export const DUST_CHASE_STEPS = 2;
export const DUST_CHASE_DIM = 0.35;

/**
 * Im Drop laufen die Bahnen nacheinander an: Helligkeit der Bahn `ray` (ganzzahlig) beim Schlag `beats` – 1 für die
 * gerade leuchtende jeder DUST_CHASE_GROUP-ten, sonst DUST_CHASE_DIM; DUST_CHASE_STEPS Schritte je Schlag.
 */
export function dustRayChase(ray: number, beats: number): number {
  const step = Math.floor(beats * DUST_CHASE_STEPS);
  return (((ray - step) % DUST_CHASE_GROUP) + DUST_CHASE_GROUP) % DUST_CHASE_GROUP === 0 ? 1 : DUST_CHASE_DIM;
}

/** … und zum Ende des Drops leuchten alle Bahnen zugleich auf: so viele Schläge vor dem Ende, so viel heller */
export const DUST_FINALE_BEATS = 1;
export const DUST_FINALE_GAIN = 0.6;

/**
 * Schlussakzent im Drop: 0..1 im letzten DUST_FINALE_BEATS-Schlag vor dem Ende (`dropLeftMs`, ms) – setzt schlagartig
 * ein und klingt zum Ende hin ab; dann ist das Lauflicht aus und alle Bahnen leuchten voll.
 */
export function dustRayFinale(dropLeftMs: number | undefined, beatMs: number): number {
  if (dropLeftMs === undefined || dropLeftMs <= 0) return 0;
  const u = dropLeftMs / (DUST_FINALE_BEATS * beatMs);
  return u >= 1 ? 0 : Math.sqrt(u);
}

/**
 * … und verlöschen danach von außen nach innen: ab diesem Anteil des Schlussakzents (Rest des letzten Schlags) geht der
 * Fächer zu; DUST_FADE_SPAN = halbe Breite des Fächers (rad, von der Traverse aus gesehen, 0 = senkrecht nach unten)
 */
export const DUST_FADE_FROM = 0.5;
export const DUST_FADE_SPAN = 0.9;

/**
 * Wie weit die Bahnen zum Ende des Drops noch reichen: 1 = alle (sonst immer), fällt in der zweiten Hälfte des letzten
 * Schlags auf 0 – Bahnen weiter außen als `reach` mal DUST_FADE_SPAN sind dann aus.
 */
export function dustRayReach(dropLeftMs: number | undefined, beatMs: number): number {
  if (dropLeftMs === undefined || dropLeftMs <= 0) return 1;
  const u = dropLeftMs / (DUST_FINALE_BEATS * beatMs);
  return u >= DUST_FADE_FROM ? 1 : u / DUST_FADE_FROM;
}

/** … bevor die letzte Bahn in der Mitte verlischt, blitzt sie noch einmal auf: ab dieser Reichweite, so viel heller */
export const DUST_LAST_FROM = 0.35;
export const DUST_LAST_FLASH = 1.5;

/**
 * Letztes Aufblitzen (0..1) beim Schließen des Fächers (`dustRayReach`): steigt, sobald nur noch die Mitte leuchtet
 * (Reichweite unter DUST_LAST_FROM), und ist erloschen, wenn der Fächer zu ist; sonst 0.
 */
export function dustRayLastFlash(reach: number): number {
  if (reach >= DUST_LAST_FROM || reach <= 0) return 0;
  return Math.sin(Math.PI * (1 - reach / DUST_LAST_FROM));
}

/**
 * … und durch die letzte Bahn fällt dabei ein Funkenregen (im Staub-Shader, nur solange sie aufblitzt): Funken je m,
 * Fallgeschwindigkeit (m/s), Anteil der Plätze mit Funke, Bahnen nebeneinander je rad, halbe Breite des Regens (rad,
 * von der Traverse aus), Helligkeit und Farbe
 */
export const DUST_RAIN_DENSITY = 8;
export const DUST_RAIN_FALL = 2;
export const DUST_RAIN_SHARE = 0.35;
export const DUST_RAIN_LANES = 60;
export const DUST_RAIN_WIDTH = 0.06;
export const DUST_RAIN_GAIN = 3;
export const DUST_RAIN_COLOR = "#ffc070";

/**
 * … nach dem Drop glühen die Funken unten im Staub kurz nach (Glutpunkte, wo der Regen beim Ende stand): so lange (ms),
 * nur unterhalb dieser Höhe (m), mit diesem Flackern (Hz, Songzeit) und dieser Helligkeit
 */
export const DUST_EMBER_MS = 450;
export const DUST_EMBER_Y = 1.3;
export const DUST_EMBER_HZ = 9;
export const DUST_EMBER_GAIN = 1.6;

/**
 * Ende (ms) des Drops, nach dem die Funken gerade nachglühen: Ende des Einsatzes eines Höhepunkts (ein Takt nach
 * `atMs`) oder des Mikrofon-Drops (`dropMs`, zwei Takte); null, wenn keines in den letzten DUST_EMBER_MS liegt.
 */
export function dustEmberFrom(c: Choreography, t: number, dropMs: number | null): number | null {
  const ends = (c.climaxes ?? []).map((x) => x.atMs + c.barMs);
  if (dropMs !== null) ends.push(dropMs + 2 * c.barMs);
  let best: number | null = null;
  for (const e of ends) if (t >= e && t < e + DUST_EMBER_MS && (best === null || e > best)) best = e;
  return best;
}

/** Glut nach dem Drop (0..1): voll beim Ende des Regens, verlischt über DUST_EMBER_MS (schneller am Ende) */
export function dustEmber(sinceEndMs: number): number {
  if (sinceEndMs < 0 || sinceEndMs >= DUST_EMBER_MS) return 0;
  return (1 - sinceEndMs / DUST_EMBER_MS) ** 1.5;
}

export function dustRayGain(pulse: number): number {
  return 1 + CHORUS_DUST_RAY_FLASH * Math.min(1, Math.max(0, pulse));
}

/** Drehung des Bahnen-Fächers im Staub (rad, um die Traverse): mittlerer Schwenk der Köpfe mal CHORUS_DUST_RAY_FOLLOW */
export function dustRayTurn(pans: readonly number[]): number {
  if (!pans.length) return 0;
  return (CHORUS_DUST_RAY_FOLLOW * pans.reduce((a, b) => a + b, 0)) / pans.length;
}

/**
 * Nebelhauch nach der Landung vom Refrain-Sprung (zur selben Zeit wie `chorusQuakeAt`): `amount` 0..1 (rasch dicht, dann
 * verweht), `ageMs` seit der Landung (der Hauch steigt damit auf); sonst null.
 */
export function chorusDustAt(c: Choreography, t: number): { amount: number; ageMs: number } | null {
  const i = phraseIndexAt(c, t);
  const p = c.phrases[i];
  if (!p || !c.phrases[i - 1]?.anlauf) return null;
  const land = p.startMs + (CHORUS_LEAP_FROM_BEATS + CHORUS_LEAP_BEATS) * c.beatMs;
  const u = (t - land) / CHORUS_DUST_MS;
  if (u <= 0 || u >= 1) return null;
  const amount = u < CHORUS_DUST_RISE ? u / CHORUS_DUST_RISE : ((1 - u) / (1 - CHORUS_DUST_RISE)) ** 1.5;
  return { amount, ageMs: t - land };
}

/** Flamenco: statt Armen in der Luft und Moshpit klatscht die Menge Palmas – je lauter der Teil, desto mehr */
const SCHUNKELN = { hands: 0, clap: 0, jump: 0, mosh: 0, circle: 0, wave: 0, phones: 0.08, sway: 1 };
const palmasCrowd = (f: CrowdFrame): CrowdFrame => ({
  ...f,
  clap: Math.max(f.clap, 0.3 + 0.6 * f.hands),
  hands: Math.min(f.hands, 0.2),
  mosh: 0,
  circle: 0,
  wave: 0,
  surf: 0,
});

/** Publikum zur Songzeit t: weicher Übergang über zwei Takte, Drops (Mikrofon) überlagern für zwei Takte. */
export function crowdAt(c: Choreography, t: number, input: CrowdInput = {}): CrowdFrame {
  const v = vorspannAt(c, t);
  if (v) return vorspannCrowd(v, c.crowdStyle);
  const i = phraseIndexAt(c, t);
  const p = c.phrases[i];
  if (!p) return QUIET;
  const prev = c.phrases[i - 1];
  const w = Math.min(Math.max((t - p.startMs) / (2 * c.barMs), 0), 1);
  const style = c.crowdStyle;
  let frame = prev ? mix(crowdProfile(prev, style), crowdProfile(p, style), w) : crowdProfile(p, style);
  // Gesicht des Refrains (lib/stage/refrain-gesicht.ts): erster zögernd, letzter alle, Zugabe singt mit – über zwei Takte
  const encore = !!c.staging?.encore;
  const art = refrainArtOf(showArcAt(c, t), encore);
  const prevArt = prev ? refrainArtOf(showArcAt(c, prev.startMs), encore) : null;
  if (art || prevArt) {
    const was = refrainCrowd(prev ? crowdProfile(prev, style) : frame, prevArt);
    frame = mix(was, refrainCrowd(crowdProfile(p, style), art), prevArt === art ? 1 : w);
  }
  if (c.stil === "flamenco") frame = palmasCrowd(frame);
  // Wandbild: Handylichter unter Sternen, Jubel beim Feuerwerk – alle besonderen Momente darunter gehen vor
  if (input.bild) frame = crowdMitBild(frame, input.bild);
  // Übergang vom vorigen Song (lib/show/anschluss.ts): die Menge feiert weiter, beruhigt sich oder wird ungeduldig
  const an = c.anschluss ? anschlussWeight(c, t) : 0;
  if (an > 0) frame = mix(frame, anschlussCrowd(c.anschluss!, frame), an);
  const sing = singAlongAt(c.singAlong, t, c.beatMs);
  if (sing > 0) frame = mix(frame, SINGALONG, sing);
  // Stromausfall: die Menge singt im Schein der Handys weiter (Armbänder ohne Steuerung aus)
  const dark = stromausfallRest(c, t);
  if (dark > 0) frame = mix(frame, POWER_OUT, dark);
  // Kostümwechsel: gespannte Menge im Dunkel
  const kd = kostuemDarkAt(c, t);
  if (kd !== null) frame = kostuemCrowd(frame, kd);
  // Leuchtanzug: die Menge staunt im Dunkel über die Neon-Tänzer
  const ld = leuchtDarkAt(c, t);
  if (ld !== null) frame = leuchtCrowd(frame, ld);
  // Akustik-Moment auf der B-Bühne: die Menge rückt zusammen, Handys und Feuerzeuge hoch, alle wiegen sich
  const ak = akustikAt(c, t);
  if (ak > 0) frame = mix(frame, akustikCrowd(frame), ak);
  // Publikumsbad: alle Hände hoch, um den Sänger aufzufangen und zu tragen (kein Springen, kein Moshpit darunter)
  const carry = badHandsAt(c, t);
  if (carry > 0) frame = mix(frame, { ...frame, hands: 1, jump: 0, mosh: 0, wave: 0, circle: 0 }, carry);
  // unter der Laserdecke steht die Menge und wiegt sich; je höher die Decke, desto mehr Hände greifen danach
  const decke = raveAt(c, t);
  if (decke?.decke)
    frame = mix(frame, { ...frame, hands: 0.15 + 0.7 * decke.hoehe, jump: 0, phones: 0.12, sway: 0.7 }, decke.decke);
  const build = buildAt(c, t);
  if (build > 0) frame = mix(frame, style === "techno" ? { ...BUILD, clap: 0 } : BUILD, Math.min(1, build * 1.4));
  // Anlauf zum Refrain: das Publikum klatscht im Takt mit, immer mehr steigen ein (die Hände dafür unten)
  const ramp = anlaufClapAt(c, t);
  if (ramp && style !== "techno")
    frame = mix(
      frame,
      { ...frame, clap: Math.max(frame.clap, ramp.clap), hands: Math.min(frame.hands, 0.3), jump: 0 },
      ramp.weight,
    );
  // Moshkreis, Wall of Death, Hocke: vor dem Refrain macht die Menge Platz bzw. geht herunter, mit dem ersten Schlag geht es los
  const kreis = pitAt(c, t);
  if (kreis) {
    const runter = kreis.art === "runter";
    frame = mix(frame, { ...frame, ...KREIS_OFFEN, ...(runter && { hands: 0, phones: 0.08, jump: 0 }) }, kreis.offen);
    frame = mix(frame, { ...DROP, mosh: runter ? 0 : 0.6 }, kreis.mosh);
  }
  // Geldregen: die Handys weg, alle greifen nach den Scheinen (uRap in components/stage/crowd/shared.ts)
  const regen = geldregenAt(c, t);
  if (regen > 0) frame = mix(frame, { ...frame, phones: 0.06, mosh: 0, circle: 0 }, regen);
  // „Ohoho“ und das Johlen vor dem Drop (lib/stage/menge-rufe.ts)
  frame = doubletimeCrowd(c, t, rufeCrowd(c, t, frame));
  // Halbzeit des Konzerts: hochklatschen (Techno: Hände hoch) bis zum Knall, dann springen alle
  const mitte = halbzeitMenge(c, t);
  if (mitte)
    frame = mix(
      mix(
        frame,
        style === "techno" ? { ...BUILD, clap: 0 } : { ...frame, clap: 1, hands: Math.min(frame.hands, 0.3) },
        mitte.klatschen,
      ),
      DROP,
      mitte.jubel,
    );
  // Übergabe von Song zu Song: Hände hoch, klatschen, stampfen oder mit der Platte stehen bleiben, zum Einsatz springen alle
  const wechsel = uebergabeMenge(c, t);
  if (wechsel) {
    const warten = wechsel.steht
      ? { ...frame, ...FROZEN, hands: Math.min(frame.hands, 0.2) }
      : wechsel.stampft
        ? { ...frame, clap: 0, jump: Math.max(frame.jump, 0.5) }
        : wechsel.haende
          ? { ...BUILD, clap: 0 }
          : { ...frame, clap: 1, hands: Math.min(frame.hands, 0.3) };
    frame = mix(mix(frame, warten, wechsel.klatschen), DROP, wechsel.jubel);
  }
  // Abgang: Applaus setzt mit dem Winken ein (über einen Schlag)
  const exit = exitAt(c, t);
  if (exit) {
    const into = exit.phase === "verbeugen" ? 1 : Math.min(1, (exit.u * c.barMs) / c.beatMs);
    frame = mix(frame, APPLAUSE, into);
    // letzter Schlag: die Reihe reißt die Hände hoch – der Applaus schwillt zum Jubel an (alle Hände oben, springen)
    const cheer = curtainRaiseAt(c, t);
    if (cheer > 0) frame = mix(frame, CHEER, cheer);
  }
  // Der Lead fordert zum Klatschen auf: das Publikum steigt zwei Schläge später ein
  const invite = clapInviteAt(c, t - 2 * c.beatMs);
  if (invite > 0) frame = mix(frame, { ...frame, clap: 1, hands: Math.min(frame.hands, 0.3), jump: 0 }, invite);
  // Die Crew klatscht im Refrain zur Hintergrundstimme: das Publikum klatscht mit (die Hände bleiben dabei oben)
  const crew = input.crewClap ?? 0;
  if (crew > 0) frame = mix(frame, { ...frame, clap: Math.max(frame.clap, 0.9) }, crew);
  // Hintergrundstimme: wer mitsingt, hebt das Handy und schwenkt mit
  const backing = input.backing ?? 0;
  if (backing > 0)
    frame = mix(frame, { ...frame, phones: Math.max(frame.phones, BACKING_PHONES), sway: Math.max(frame.sway, 0.6) }, backing);
  // Zuschauergruppen: alle Hände und Handys unten – wer klatscht, bestimmt die Seite im Shader (uTeam)
  const team = gruppenAt(c, t);
  if (team)
    frame = mix(
      frame,
      { ...frame, hands: 0, phones: 0, clap: 0, jump: 0, wave: 0, mosh: 0, circle: 0, sway: 0.2, bands: 1, bandMode: 1 },
      team.amount,
    );
  // Arm in Arm (lib/stage/arminarm.ts): alle schunkeln, kaum einer hält noch ein Handy
  const arm = armInArmAt(c, t);
  if (arm) frame = mix(frame, { ...frame, ...SCHUNKELN }, arm.tanz);
  frame = rudernMenge(c, t, frame);
  // Call-and-Response: zur Antwort reißt die Menge die Arme hoch – auch wer gerade klatscht (Aufforderung, Anlauf)
  const ruf = rufAt(c.rufe, t);
  if (ruf > 0) frame = mix(frame, { ...frame, hands: 1 }, ruf);
  // Live-Wissen (lib/show/live-wissen.ts): beim Fan-Liebling singt die Menge ab der ersten Zeile mit, Handys hoch;
  // bei einer Rarität jubelt sie überrascht los, sobald sie den Song erkennt
  const fav = lieblingSingAt(c, t);
  if (fav > 0)
    frame = mix(frame, { ...frame, phones: Math.max(frame.phones, BACKING_PHONES), sway: Math.max(frame.sway, 0.6) }, fav);
  const rare = raritaetCheerAt(c, t);
  if (rare > 0) frame = mix(frame, CHEER, rare);
  // Break: alle erstarren mit gereckten Händen; kehrt die Musik zurück (bekannter Break), jubeln sie einen Takt lang
  const back = (c.knownPauses ?? []).find((p) => t >= p.endMs && t < p.endMs + c.barMs);
  if (back) frame = mix(frame, DROP, Math.min(1, (t - back.endMs) / (c.beatMs / 4)) * (1 - (t - back.endMs) / c.barMs));
  if (input.pause) frame = mix(frame, { ...frame, ...FROZEN, hands: Math.max(frame.hands, 0.8) }, input.pause.hold);
  frame = stilleMenge(c, t, input.pause?.hold ?? 0, frame);
  // Countdown vor dem Einsatz (bekannter Break): zu jeder Zahl reißen mehr Leute die Arme hoch und federn auf den Schlag
  const count = countdownAt(c.knownPauses, t, c.beatMs);
  if (count) {
    const hit = Math.exp(-count.phase * 4);
    frame = { ...frame, hands: COUNTDOWN_HANDS[3 - count.count]!, jump: Math.max(frame.jump, COUNTDOWN_JUMP * hit) };
  }
  const drop = input.dropMs;
  if (drop != null && t >= drop && t < drop + 2 * c.barMs) {
    const out = Math.min((drop + 2 * c.barMs - t) / c.beatMs, 1);
    frame = mix(frame, DROP, Math.min((t - drop) / (c.beatMs / 2), 1) * out);
  }
  return frame;
}

/** Feste Plätze der Menge: Ringsegment vor der Bühne (x, z, Größe, vier Zufallswerte). Reihenfolge zufällig → jeder Anfangsteil ist gleichmäßig verteilt. */
export function crowdSpots(count: number, next: () => number): Float32Array {
  const out = new Float32Array(count * 7);
  const [r1, r2] = [4.9, 13];
  for (let i = 0; i < count; i++) {
    // dicht gedrängt an der Bühnenkante und vor der Mitte, nach hinten und zu den Seiten lockerer
    const r = r1 + (r2 - r1) * Math.pow(next(), 1.6);
    const v = next() * 2 - 1;
    const a = Math.sign(v) * Math.pow(Math.abs(v), 1.25) * ((115 * Math.PI) / 180); // Winkel um die Blickrichtung zur Bühne (+z)
    out.set([Math.sin(a) * r, Math.cos(a) * r, 0.9 + next() * 0.18, next(), next(), next(), next()], i * 7);
  }
  return out;
}

/**
 * Publikum mit mehr Repertoire (KONZEPT Stufe 19): je Song und Abschnittsart eine Fassung derselben Handlung – fest im
 * Song, damit jeder Refrain gleich mitgeht, aber von Song zu Song anders.
 *
 * - **Klatschen:** über dem Kopf, vor der Brust oder doppelt auf 2 und 4 (zwei kurze Klatscher)
 * - **Springen:** Hüpfen im Takt, Pogo (höher, mehr Leute – Rock immer) oder Wippen in den Knien (Balladen immer;
 *   sonst nur in ruhigen Teilen)
 * - **Hände:** hoch im Takt, Faust pumpen (rechte Faust, links hängt), Wellen (beide Arme schwenken zusammen) oder
 *   Herz (beide Hände vor dem Gesicht, wie die Antwort an den Fontänen)
 *
 * Dazu die feste Art von zwei Stilen: Rap federt in den Knien, ein Arm geht im Takt auf und ab (Armwippen), im Refrain Pogo;
 * Techno stampft von Bein zu Bein, einzelne Fäuste.
 *
 * Dazu Grüppchen (CROWD_GROUP_SHARE der Zellen im Publikums-Shader), die jeweils die nächste Fassung tanzen.
 */
export const CLAP_KINDS = ["ueberkopf", "brust", "doppelt"] as const;
export const JUMP_KINDS = ["huepfen", "pogo", "wippen", "stampfen"] as const;
export const HANDS_KINDS = ["hoch", "faust", "wellen", "herz", "armwippen"] as const;
type CrowdKinds = { clap: 0 | 1 | 2; jump: 0 | 1 | 2 | 3; hands: 0 | 1 | 2 | 3 | 4 };
/** so viele Fassungen der Hände wechseln von Song zu Song (ohne die feste des Rap) */
const HANDS_WECHSEL = 4;
/** Anteil der Grüppchen (Zellen von 2,2 m), die eine andere Fassung tanzen als der Rest */
export const CROWD_GROUP_SHARE = 0.18;

const kindHash = (s: string, n = 3) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % n) as 0 | 1 | 2;
};

/** Fassungen zur Songzeit t (aus Song und Abschnittsart der Phrase) */
export function crowdKindsAt(
  c: Pick<Choreography, "trackKey" | "phrases" | "crowdStyle" | "stil" | "bpm" | "barMs" | "beatMs">,
  t: number,
): CrowdKinds {
  const p = c.phrases.findLast((x) => x.startMs <= t) ?? c.phrases[0];
  const key = `${c.trackKey}:${p?.section ?? "intro"}`;
  // Wippen nur in ruhigen Teilen – wo es hoch hergeht (Refrain, ab Energie 2), wird gehüpft oder gepogt
  const jumpRoll = kindHash(`${key}:springen`);
  if (!c.stil && c.crowdStyle === "techno") return { clap: 0, jump: 3, hands: 1 };
  if (!c.stil && c.crowdStyle === "rap")
    return { clap: 0, jump: p && (p.section === "chorus" || p.energy >= 3) ? 1 : 2, hands: 4 };
  // Walzer, Tango und Flamenco: niemand hüpft, alle wippen
  const jump = c.stil
    ? 2
    : c.crowdStyle === "rock"
      ? 1
      : c.crowdStyle === "ballade"
        ? 2
        : (p?.energy ?? 0) >= 2
          ? ((jumpRoll % 2) as 0 | 1)
          : jumpRoll;
  const klatschen = kindHash(`${key}:klatschen`);
  return {
    // in schnellen Songs kein doppelter Klatscher (kind 2): die beiden lägen nur 80 ms auseinander. Palmas klatscht man vor der Brust
    clap: c.stil === "flamenco" ? 1 : klatschen === 2 && klatschTempo(c) < 1 ? 0 : klatschen,
    jump,
    hands: kindHash(`${key}:haende`, HANDS_WECHSEL) as CrowdKinds["hands"],
  };
}

/**
 * Publikum im Vorspann (lib/stage/vorspann.ts): beim Warten klatschen erst wenige, dann immer mehr, die Hände unten;
 * im dunklen Takt kreischen alle – Hände hoch, Handys (bei Balladen Feuerzeuge) leuchten auf.
 */
function vorspannCrowd(v: VorspannState, style: CrowdStyle): CrowdFrame {
  if (v.phase === "warten") return { ...QUIET, phones: 0.1, sway: 0.3, clap: v.ungeduld, hands: 0.05 };
  const k = v.kreischen;
  return {
    ...QUIET,
    sway: 0,
    hands: 0.15 + 0.6 * k,
    jump: 0.35 * k,
    phones: 0.1 + 0.75 * k,
    lighter: style === "ballade" ? 1 : 0,
    bands: 0.15 + 0.5 * k,
  };
}

/**
 * Menge im Intro nach einem Übergang: fließend feiert sie weiter (wiegen, klatschen, ein paar Hände oben), runter
 * beruhigt sie sich (wiegen, Handys hoch, niemand springt), hoch wird sie ungeduldig (klatscht im Takt, federt).
 */
function anschlussCrowd(a: Anschluss, f: CrowdFrame): CrowdFrame {
  if (a === "fliessend")
    return {
      ...f,
      sway: Math.max(f.sway, 0.6),
      clap: Math.max(f.clap, 0.5),
      hands: Math.max(f.hands, 0.4),
      jump: Math.max(f.jump, 0.2),
    };
  // im Mix wird durchgetanzt, niemand klatscht auf den nächsten Song
  if (a === "cut" || a === "anzaehler" || a === "drop") return f;
  if (a === "mix") return { ...f, clap: 0, hands: Math.max(f.hands, 0.45), jump: Math.max(f.jump, 0.3) };
  if (a === "runter")
    return { ...f, jump: 0, mosh: 0, clap: 0, circle: 0, sway: Math.max(f.sway, 0.75), phones: Math.max(f.phones, 0.5) };
  return { ...f, clap: 1, hands: Math.min(f.hands, 0.3), jump: Math.max(f.jump, 0.35), sway: 0 };
}

/** Fan-Liebling (Live-Wissen): wie stark die Menge gerade mitsingt (0..1, über einen Schlag ein- und ausgeblendet) */
export const lieblingSingAt = (c: Choreography, t: number) => liveWindowAt(c.live?.sing, t, c.beatMs);
/** Rarität (Live-Wissen): überraschter Jubel nach dem Einsatz (0..1) */
export const raritaetCheerAt = (c: Choreography, t: number) => liveWindowAt(c.live?.cheer, t, c.beatMs / 2);
