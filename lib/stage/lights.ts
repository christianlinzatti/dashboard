import { djRemix } from "@/lib/song-context/remix";
import { duellAt, duellLights, duellTogetherSinceMs } from "./duell";
import { HANDSCHRIFT_GOBOS, monochrome } from "./handschrift";
import { ersteFarbe, FAMILIE, lichtFarben, lichtStilOf, type LichtStil } from "./licht-stil";
import { COUNTDOWN_MIN_BEATS, countdownAt } from "@/lib/dance/pauses";
import type { Choreography } from "@/lib/dance/plan";
import { EXIT_BARS, exitAt, phraseIndexAt } from "@/lib/dance/evaluate";
import type { SectionKind, SongStatic } from "@/lib/song-context/schema";
import { climaxAt } from "./climax";
import { crowdProfile } from "./crowd";
import { showArcAt, type ArcStep } from "./show-arc";
import { signatureAt, trussOffsetAt, type SignatureState } from "./signature";
import { RUHE_GLEITEN, RUHE_KEIN_STROBE } from "./zurueckhaltung";
import { buildAt } from "./staging";
import type { DayPhase } from "./daylight";
import { daytimeTint, mixHex } from "./time-of-day";
import { lightsThrough, transitionAt } from "./transition";
import { vorspannAt, vorspannLights } from "./vorspann";
import { einrichtenAt, einrichtenLights } from "./einrichten";
import { stromausfallBackMs, stromausfallLights } from "./stromausfall";
import { kostuemBackMs, kostuemDarkAt, kostuemLights } from "./kostuem";
import { leuchtBackMs, leuchtDarkAt, leuchtLights } from "./leuchtanzug";
import { gastArrivedMs } from "./gastauftritt";
import { fanArrivedMs } from "@/lib/show/fan-geschichte";
import { notizDunkelAt } from "@/lib/show/regie-notiz";
import { badLandedMs } from "./publikumsbad";
import { akustikAt, akustikLights } from "./akustik";
import { leitmotivAt, leitmotivIndex } from "./leitmotiv";
import { ruheLicht } from "./ruhelicht";
import {
  AUSKLANG_GLUT,
  AUSKLANG_SPOT,
  ausklangOf,
  FINALE_WHITE,
  finaleWhite,
  refrainArtOf,
  ZUGABE_GOLD,
  ZUGABE_GOLD_MIX,
} from "./refrain-gesicht";
import {
  aimAt,
  ease,
  goboAt,
  isElectronic,
  pulseDepth,
  temperatureTint,
  WARM_WHITE,
  type Gobo,
  type Motion,
} from "./head-motion";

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

/** Danke-Licht beim Applaus am Songende: warmes Weiß-Orange auf Bühne, Publikum und Lampen im Raum */
export const APPLAUSE_WARM = "#ffb066";
export const APPLAUSE_BASE = "#ff7a2e";
/** Feuerzeug-Glut für die Lampen im Raum (Balladen) */
const LIGHTER_GLOW = "#ffa040";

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
};

export type LightInput = {
  t: number;
  anchorMs: number | null;
  dropMs: number | null;
  energy: number;
  micActive: boolean;
  singerColor?: string;
  strobeAllowed: boolean;
  /** Bühnen-Thema: Helligkeit der Moving Heads (Jazz gedämpft) und ob Laser erlaubt sind */
  headLevel?: number;
  lasers?: boolean;
  /** Songzeit des letzten gehörten Hi-Hat-Schlags (Mikrofon): die Laser flackern darauf */
  hatMs?: number | null;
  /**
   * Zurückhaltung bei unsicherem Schlag 0..1 (lib/stage/zurueckhaltung.ts): weniger Puls, die Köpfe gleiten statt auf
   * dem Schlag zu springen, kein Stroboskop
   */
  ruhe?: number;
  /** Licht-Stil vorgeben (Demos: ?licht=rock&aera=neon), sonst nach Künstler und Album (lib/stage/licht-stil.ts) */
  licht?: Partial<LichtStil>;
};

/** Anstieg des Lichtpulses (Anteil eines Schlags) – echte Lampen springen nicht in null Zeit auf voll */
const PULSE_ATTACK = 0.06;
/** Farbwechsel über diesen Anteil eines Takts überblenden */
const COLOR_FADE = 0.08;

/** Puls auf dem Schlag mit kurzem Anstieg statt hartem Einschalten, dann Abklingen (Nachleuchten) */
const pulseAt = (beatPhase: number) =>
  beatPhase < PULSE_ATTACK ? beatPhase / PULSE_ATTACK : Math.pow(1 - (beatPhase - PULSE_ATTACK) / (1 - PULSE_ATTACK), 2);

/** Hi-Hat-Impuls: kurz und spitz (ein Laserblitz je Schlag) */
const HAT_DECAY_MS = 70;

const SCENE_OF: Record<SectionKind, LightScene> = {
  intro: "intro",
  verse: "strophe",
  prechorus: "strophe",
  chorus: "refrain",
  bridge: "bridge",
  instrumental: "instrumental",
  outro: "outro",
};

/** Bewegungsprofil je Szene: aktive Köpfe (Anteil), Schwenk-Amplitude, Periode in Schlägen, Helligkeit. */
const PROFILE: Record<
  LightScene,
  { share: number; amp: number; period: number; base: number; lasers: boolean; fog: number; wall: 0 | 1 | 2 }
> = {
  intro: { share: 0.25, amp: 0.15, period: 32, base: 0.45, lasers: false, fog: 0.9, wall: 0 },
  strophe: { share: 0.5, amp: 0.35, period: 16, base: 0.55, lasers: false, fog: 0.5, wall: 0 },
  refrain: { share: 1, amp: 0.7, period: 4, base: 0.85, lasers: true, fog: 0.6, wall: 1 },
  bridge: { share: 0.5, amp: 0.1, period: 32, base: 0.4, lasers: false, fog: 0.8, wall: 2 },
  instrumental: { share: 1, amp: 0.55, period: 8, base: 0.75, lasers: true, fog: 0.6, wall: 1 },
  drop: { share: 1, amp: 0.9, period: 2, base: 1, lasers: true, fog: 0.4, wall: 1 },
  outro: { share: 0.25, amp: 0.15, period: 32, base: 0.4, lasers: false, fog: 0.9, wall: 0 },
  applaus: { share: 1, amp: 0.2, period: 16, base: 0.8, lasers: false, fog: 0.5, wall: 0 },
  aufbau: { share: 1, amp: 0.25, period: 8, base: 0.7, lasers: false, fog: 0.9, wall: 1 },
};

/** Hängehöhe je Szene (m unter der Traverse) und Wogen der Lampenreihe (Amplitude) */
const RIG: Record<LightScene, { y: number; wave: number }> = {
  intro: { y: -1.05, wave: 0.22 },
  outro: { y: -1.05, wave: 0.22 },
  bridge: { y: -0.9, wave: 0.28 },
  strophe: { y: -0.55, wave: 0.12 },
  refrain: { y: 0, wave: 0 },
  instrumental: { y: -0.2, wave: 0.15 },
  drop: { y: 0, wave: 0 },
  applaus: { y: -0.4, wave: 0.08 },
  aufbau: { y: -1.05, wave: 0 },
};

/** Szene zur Zeit `t` (Abschnitt, Einsatz, Aufbau, Applaus) – auch für den Moment davor (Überblendung) */
function sceneAt(c: Choreography, input: LightInput, t: number) {
  const phrase = c.phrases[phraseIndexAt(c, t)];
  // Höhepunkt (geplant): Blackout mit Countdown vor dem Einsatz, danach ein Takt wie ein Drop
  const climax = climaxAt(c.climaxes ?? [], t, c.barMs);
  const micDrop = input.dropMs !== null && t >= input.dropMs && t < input.dropMs + 2 * c.barMs;
  const inDrop = micDrop || climax?.phase === "hit";
  // Blackout blendet über den ersten Schlag ab (der Stille-Takt bleibt hell, er hält nur an)
  const blackout = climax?.phase === "blackout" && climax.cue !== "stille" ? Math.min(1, climax.beats) : 0;
  // Abgang (Winken, Verbeugung): Danke-Licht, warm über alles
  const applause = !inDrop && exitAt(c, t) !== null;
  // Aufbau: vier Takte vor einem großen Einsatz (Countdown) bzw. einem bekannten Drop
  const build = inDrop || applause || blackout > 0 ? 0 : buildAt(c, t);
  let scene: LightScene = inDrop ? "drop" : applause ? "applaus" : build > 0 ? "aufbau" : SCENE_OF[phrase?.section ?? "verse"];
  // Energie aus dem Plan (+ Mikro) kann Strophen anheben / Refrains dämpfen
  const energy = input.micActive ? input.energy : ((phrase?.energy ?? 1) + 0.5) / 4;
  if (scene === "refrain" && energy < 0.3) scene = "strophe";
  const dropLeftMs = micDrop
    ? input.dropMs! + 2 * c.barMs - t
    : climax?.phase === "hit"
      ? (1 - climax.progress) * c.barMs
      : undefined;
  return { phrase, climax, micDrop, inDrop, blackout, applause, build, scene, energy, dropLeftMs };
}

/** Szenen, die ein Operator weich überblendet; Einsatz (Drop), Aufbau und Blackout kommen hart – so sind sie gemeint */
const HARD_IN: ReadonlySet<LightScene> = new Set(["drop", "aufbau"]);
/** ruhige Szenen: Überblendung über zwei Takte */
const CALM: ReadonlySet<LightScene> = new Set(["intro", "strophe", "bridge", "outro"]);

/**
 * Wann die aktuelle Szene begonnen hat (innerhalb der letzten `span` ms) und welche davor lief – oder null. Halbierung der
 * Zeitspanne: die Szenenwahl ist billig, acht Schritte reichen auf wenige Millisekunden.
 */
function sceneChange(c: Choreography, input: LightInput, t: number, scene: LightScene, span: number) {
  const back = Math.max(0, t - span);
  const before = sceneAt(c, input, back).scene;
  if (before === scene || t <= 0) return null;
  let lo = back;
  let hi = t;
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    if (sceneAt(c, input, mid).scene === scene) hi = mid;
    else lo = mid;
  }
  // `last`: letzter Zeitpunkt, der sicher noch zur alten Szene gehört (für deren Spannungsbogen)
  return { at: hi, last: lo, from: before };
}

/** zwei Lampenzustände mischen (w = Anteil von b) */
function blendHead(a: HeadState, b: HeadState, w: number): HeadState {
  const l = (x: number, y: number) => x + (y - x) * w;
  return {
    pan: l(a.pan, b.pan),
    tilt: l(a.tilt, b.tilt),
    y: l(a.y, b.y),
    intensity: l(a.intensity, b.intensity),
    color: mixHex(a.color, b.color, w),
    // das Gobo-Rad springt zur Mitte der Überblendung auf das neue Muster
    gobo: w < 0.5 ? a.gobo : b.gobo,
    goboSpin: w < 0.5 ? a.goboSpin : b.goboSpin,
    goboForm: w < 0.5 ? a.goboForm : b.goboForm,
  };
}

/**
 * LightDirector: Lichtszene zur Songzeit. Abschnitt bestimmt die Szene, Bewegungen laufen
 * im Beat-Raster, Farbwechsel auf Taktanfang, Drops mit Strobe und Lasern.
 * Zustandslos und deterministisch (gleiche Songzeit → gleiches Licht).
 * Szenenwechsel werden über einen Takt (in ruhige Teile: zwei) überblendet (lib/stage/head-motion.ts: Bewegung wie ein Lichtoperator).
 */
/** Lichtbild zur Songzeit, mit Ein- und Ausgang des Songs (TransitionDirector, lib/stage/transition.ts) */
export function lightsAt(song: SongStatic, c: Choreography, heads: number, input: LightInput): LightFrame {
  const still = stillAt(c, input.t);
  if (still !== null) {
    // Stille-Takt: das Licht bleibt stehen, wie es auf dem letzten Schlag davor aufleuchtete – ohne Puls, ohne Laser
    const f = leuchtShow(
      showLights(lightsThrough(lightsRaw(song, c, heads, { ...input, t: still }), transitionAt(c, still)), c, still),
      c,
      still,
    );
    return { ...f, lasers: { ...f.lasers, on: false }, strobe: 0, signal: { ...f.signal, pulse: 0, chase: -1 } };
  }
  return leuchtShow(
    showLights(lightsThrough(ruheLicht(lightsRaw(song, c, heads, input), c, input.t), transitionAt(c, input.t)), c, input.t),
    c,
    input.t,
  );
}

/**
 * Beginn des Abends bzw. des Songs: Vorspann (erster Song) oder Aufbau des Bühnenbilds (spätere Songs); seltener
 * Stromausfall in der zweiten Strophe (lib/stage/stromausfall.ts)
 */
const showLights = (lf: LightFrame, c: Choreography, t: number) =>
  // Duell im Instrumentalteil: das Licht wechselt mit die Seite; wenn beide in der Mitte zusammenkommen, ein Blitz
  notizLights(
    withSurgeFlash(duellLights(momentLights(lf, c, t), duellAt(c, t)), duellTogetherSinceMs(c, t), c.beatMs),
    notizDunkelAt(c, t),
  );

/** Schleier bei der Regie-Notiz „dunkel“ (0..1) – man soll den Lead noch sehen */
export const NOTIZ_VEIL = 0.4;

/** Regie-Notiz „dunkel“ (lib/show/regie-notiz.ts): alles fast aus wie im Break, dazu ein leichter Schleier */
function notizLights(lf: LightFrame, dunkel: number): LightFrame {
  if (dunkel <= 0) return lf;
  return { ...withPause(lf, dunkel), blackout: Math.max(lf.blackout, NOTIZ_VEIL * dunkel) };
}

const momentLights = (lf: LightFrame, c: Choreography, t: number) =>
  withSurgeFlash(
    withSurgeFlash(
      withSurgeFlash(
        withSurgeFlash(
          leuchtLights(
            kostuemLights(
              stromausfallLights(
                akustikLights(
                  einrichtenLights(
                    vorspannLights(lf, vorspannAt(c, t)),
                    einrichtenAt(c, t),
                    (c.einrichten?.endMs ?? 0) / c.beatMs,
                  ),
                  akustikAt(c, t),
                ),
                c,
                t,
              ),
              kostuemDarkAt(c, t),
            ),
            leuchtDarkAt(c, t),
          ),
          stromausfallBackMs(c, t),
          c.beatMs,
        ),
        kostuemBackMs(c, t),
        c.beatMs,
      ),
      // Gastauftritt: zum Einsatz blitzen die Strahler, die Menge jubelt
      // … ebenso, wenn der Fan aus dem Publikum zur Zugabe auf der Bühne ankommt
      gastArrivedMs(c, t) ?? fanArrivedMs(c, t),
      c.beatMs,
    ),
    // Publikumsbad: die Menge fängt den Sänger auf und jubelt
    badLandedMs(c, t),
    c.beatMs,
  );

/** Leuchtanzug (lib/stage/leuchtanzug.ts): Licht aus, die Neon-Figuren tanzen; zurück mit einem Blitz */
const leuchtShow = (lf: LightFrame, c: Choreography, t: number) => withSurgeFlash(lf, leuchtBackMs(c, t), c.beatMs);

/**
 * Im Stille-Takt vor einem Einsatz (Fassung „stille“): die Songzeit, bei der das Licht stehen bleibt – der Höhepunkt
 * des Pulses auf dem letzten Schlag davor –, sonst null
 */
export function stillAt(c: Pick<Choreography, "climaxes" | "barMs" | "beatMs">, t: number): number | null {
  const k = climaxAt(c.climaxes ?? [], t, c.barMs);
  if (k?.phase !== "blackout" || k.cue !== "stille") return null;
  return t - k.beats * c.beatMs - (1 - PULSE_ATTACK) * c.beatMs;
}

/** Licht von hinten (Fassung „gegenlicht“): warmes Weiß der Wand, damit die Band als Silhouette davor steht */
export const BACKLIGHT = "#ffe2b8";

/**
 * Helligkeit der Wand im Gegenlicht: über dem üblichen Höchstwert 1 – im ruhigen Wandmodus leuchtet sie sonst nur halb
 * (StageSet), das Gegenlicht soll die Band aber als Silhouette vor eine helle Fläche stellen
 */
export const BACKLIGHT_LEVEL = 3;
/** so viel der Abdunklung über dem Bild (Blackout-Schleier) weicht im Gegenlicht */
export const BACKLIGHT_VEIL = 0.45;

/** Gegenlicht im Takt vor dem Einsatz: im letzten Schlag schlägt die Wand voll ein und klingt leicht ab (0..1), sonst 0 */
export function backlightAt(c: Pick<Choreography, "climaxes" | "barMs">, t: number): number {
  const k = climaxAt(c.climaxes ?? [], t, c.barMs);
  if (k?.phase !== "blackout" || k.cue !== "gegenlicht" || k.beats < 3) return 0;
  return 1 - 0.25 * (k.beats - 3);
}

/** Szenen, in denen das Leitmotiv-Gobo die Lampen übernimmt (nicht Danke-Licht, Aufbau, ruhige Teile) */
const motifScene = (sc: LightScene) => sc === "refrain" || sc === "drop" || sc === "instrumental" || sc === "outro";

function lightsRaw(song: SongStatic, c: Choreography, heads: number, input: LightInput): LightFrame {
  const { t } = input;
  const { phrase, climax, micDrop, inDrop, blackout, build, scene, energy, dropLeftMs } = sceneAt(c, input, t);
  const prof = PROFILE[scene];
  // Spannungsbogen: wie groß der Moment ist (erster Refrain klar, Finale am größten, Bridge fast dunkel, Outro klingt ab).
  // Einschläge, Aufbau und Applaus behalten ihre volle Wirkung.
  const arc = showArcAt(c, t);
  const sized = scene !== "drop" && scene !== "aufbau" && scene !== "applaus";
  const size = sized ? arc.level : 1;
  const sig = signatureAt(c.staging?.signatures, t, c.barMs);

  const beats = (t - (input.anchorMs ?? 0)) / c.beatMs;
  const beatPhase = ((beats % 1) + 1) % 1;
  const bar = Math.floor(beats / 4);
  // Zurückhaltung: der Puls auf dem (unsicheren) Schlag wird flacher
  const ruhe = input.ruhe ?? 0;
  const pulse = pulseAt(beatPhase) * (1 - ruhe);

  const pal = song.album.palette;
  const artistColors = song.artists.map((a) => a.color);
  // Licht nach Künstler und Album: Farben, Bewegung, Gobos und Verteilung auf die Lampen
  const stil: LichtStil = { ...lichtStilOf(song), ...input.licht };
  const familie = FAMILIE[stil.familie];
  const colors = lichtFarben(stil, pal, artistColors);
  const colorOf = (b: number) => colors[((b % colors.length) + colors.length) % colors.length]!;
  // Farbwechsel auf dem Taktanfang, aber wie echte LED-Mischung in ~ 1/12 Takt herübergeblendet statt umgeschaltet
  const inBar = beats / 4 - bar;
  const fade = ease(inBar / COLOR_FADE);
  const barColor = fade >= 1 ? colorOf(bar) : mixHex(colorOf(bar - 1), colorOf(bar), fade);
  // Handschrift „ruhig“: alle Köpfe in derselben Farbe
  const alt = monochrome(c.handschrift) ? barColor : fade >= 1 ? colorOf(bar + 1) : mixHex(colorOf(bar), colorOf(bar + 1), fade);

  // Aufbau: das Licht flackert immer schneller (Achtel, Sechzehntel, Zweiunddreißigstel) und wird heller
  const sub = build < 0.5 ? 2 : build < 0.8 ? 4 : 8;
  const flick = build > 0 ? Math.pow(1 - ((((beats * sub) % 1) + 1) % 1), 2) : 0;
  const electronic = isElectronic([...(song.show?.genres ?? []), ...song.music.genres]) || djRemix(song);
  /** Lampen für eine Szene zur Zeit t (aktuelle Szene und – beim Überblenden – die vorige) */
  /**
   * Lampen für eine Szene: aktuelle Szene zur Zeit t – oder die vorige beim Überblenden, dann mit ihren eigenen Werten
   * vom Moment des Wechsels (Energie, Spannungsbogen, Schlag): die Lampe startet dort, wo sie war.
   */
  // ab halber Einblendung (das Rad wechselt das Muster nicht stufenlos)
  const lm = leitmotivAt(c, t);
  const motif = lm && lm.stufe > 0 && lm.amount >= 0.5 ? lm : null;
  const headsFor = (sc: LightScene, arc: ReturnType<typeof showArcAt>, energy: number, beats: number): HeadState[] => {
    const pulse = pulseAt(((beats % 1) + 1) % 1);
    const prof = PROFILE[sc];
    const rig = RIG[sc];
    const sized = sc !== "drop" && sc !== "aufbau" && sc !== "applaus";
    const size = sized ? arc.level : 1;
    // im ersten Refrain noch nicht alle Lampen – das ganze Rig gehört dem Finale
    const share = sc === "refrain" && arc.step === "refrain" && arc.chorus === 0 ? Math.min(prof.share, 0.75) : prof.share;
    // Gesicht des Refrains (lib/stage/refrain-gesicht.ts): erster einfarbig, letzter mit Weißblitz, Zugabe in Gold
    const art = sc === "refrain" || sc === "drop" || sc === "instrumental" ? refrainArtOf(arc, !!c.staging?.encore) : null;
    const barBeats = Math.max(1, Math.round(c.barMs / c.beatMs));
    const white = art === "letzter" ? FINALE_WHITE * finaleWhite(((beats % barBeats) + barBeats) % barBeats) : 0;
    // Ausklang in drei Fassungen: Verglimmen (wie bisher), Spot (nur die Mitte, warmweiß), Glut (alle schwach in Orange)
    const ausklang = sc === "outro" && arc.step === "ausklang" ? ausklangOf(c.trackKey) : null;
    const active = ausklang === "spot" ? 2 : ausklang === "glut" ? heads * 2 : Math.max(1, Math.round(heads * share));
    // unsicherer Schlag: gleiten statt auf jedem Schlag in eine neue Position springen, flacherer Puls
    const motion: Motion =
      (sc === "refrain" || sc === "instrumental" || sc === "drop") && ruhe < RUHE_GLEITEN && !familie.gleiten
        ? "positionen"
        : "gleiten";
    const depth = pulseDepth(motion) * (1 - ruhe);
    return Array.from({ length: heads }, (_, i) => {
      const center = i - (heads - 1) / 2;
      // aktive Köpfe von der Mitte nach außen
      const rank = Math.abs(center) * 2;
      const on = rank < active;
      const cNorm = heads > 1 ? center / ((heads - 1) / 2) : 0;
      const { pan, tilt } = aimAt(
        motion,
        beats,
        cNorm,
        prof.amp * (1 - 0.5 * ruhe) * familie.weite,
        prof.period * familie.tempo,
        energy,
      );
      const raw =
        sc === "applaus"
          ? APPLAUSE_WARM
          : sc === "bridge" || sc === "intro"
            ? (input.singerColor ?? pal.accent)
            : ersteFarbe(stil.muster, i, heads) || art === "erster"
              ? barColor
              : alt;
      // Danke-Licht bleibt, wie es ist; sonst Farbtemperatur nach Energie (Ballade warm, Elektronik kühl)
      const tinted = sc === "applaus" ? raw : temperatureTint(raw, energy, electronic);
      const color =
        art === "zugabe"
          ? mixHex(tinted, ZUGABE_GOLD, ZUGABE_GOLD_MIX)
          : white > 0
            ? mixHex(tinted, "#ffffff", white)
            : ausklang === "spot"
              ? AUSKLANG_SPOT
              : ausklang === "glut"
                ? mixHex(tinted, AUSKLANG_GLUT, 0.8)
                : tinted;
      // Spot und Glut halten ihr Licht, statt mit dem Ausklang herunterzugehen (sonst sähe man die Fassung kaum)
      const intensity =
        ausklang === "spot" || ausklang === "glut"
          ? (on ? (input.headLevel ?? 1) : 0) * (1 - blackout) * Math.max(size, ausklang === "spot" ? 0.95 : 0.55)
          : (on ? Math.min(1, prof.base * (1 - depth + depth * pulse) * (0.7 + energy * 0.5)) * (input.headLevel ?? 1) : 0) *
            (1 - blackout) *
            size;
      // kinetische Hängung: Welle über die Reihe; im Aufbau ziehen sie gemeinsam hoch
      const wave = Math.sin((beats / 8) * Math.PI * 2 + center * 0.8) * rig.wave;
      const y = sc === "aufbau" ? -1.05 * (1 - build) + 0.12 * build : rig.y + wave;
      if (sc === "aufbau") {
        // alle Kegel schwenken zur Bühnenmitte und blitzen im immer schnelleren Raster
        return {
          pan: pan * (1 - build),
          tilt: tilt + (0.5 - tilt) * build,
          color,
          intensity: Math.min(1, (0.3 + 0.7 * build) * (0.45 + 0.55 * flick)) * (input.headLevel ?? 1),
          y,
        };
      }
      return {
        // Spot im Ausklang: die beiden mittleren Lampen zielen zusammen auf den Lead
        pan: ausklang === "spot" ? pan * 0.2 : pan,
        tilt,
        color,
        intensity,
        y,
        // das Gobo-Set des Künstlers geht vor dem der Handschrift
        ...goboAt(sc, beats, cNorm, { ...(c.handschrift && HANDSCHRIFT_GOBOS[c.handschrift]), ...familie.gobos }),
        // Leitmotiv (lib/stage/leitmotiv.ts): im Refrain wirft jede zweite Lampe die Form des Songs, im Finale alle
        ...(motif && (motif.stufe === 2 || i % 2 === 0) && motifScene(sc)
          ? {
              gobo: 4 as const,
              goboForm: leitmotivIndex(motif.form),
              // die Form dreht langsam (gegenläufige Paare wie sonst), im Finale noch ruhiger
              goboSpin: beats * (motif.stufe === 2 ? 0.06 : 0.12) * (cNorm < 0 ? -1 : 1),
            }
          : {}),
      };
    });
  };
  let out = headsFor(scene, arc, energy, beats);
  // Szenenwechsel: über einen Takt von der vorigen Szene herüberblenden (Lampen fahren, statt zu springen) – außer in
  // einen Einsatz, Aufbau oder Blackout hinein
  if (!HARD_IN.has(scene) && blackout === 0) {
    // in ruhige Teile hinein langsamer (zwei Takte): das Licht wird zusammengefahren, nicht umgeschaltet
    const span = c.barMs * (CALM.has(scene) ? 2 : 1);
    const change = sceneChange(c, input, t, scene, span);
    if (change) {
      const w = ease((t - change.at) / span);
      // die vorige Szene mit dem Spannungsbogen von vor dem Wechsel (sonst stimmt ihre Helligkeit nicht)
      const then = sceneAt(c, input, change.last);
      const from = headsFor(
        change.from,
        showArcAt(c, change.last),
        then.energy,
        (change.last - (input.anchorMs ?? 0)) / c.beatMs,
      );
      out = out.map((h, i) => blendHead(from[i]!, h, w));
    }
  }

  // Strobe: nur bei Drops, ein Blitz pro Schlag, bei sehr schnellen Songs jeder zweite (Fotosensitivität)
  const fast = 60_000 / c.beatMs > 150;
  const flashBeat = !fast || Math.floor(beats) % 2 === 0;
  // beim geplanten Einsatz zählen die Schläge ab dem Einsatz (Blitz genau auf „1“)
  const flashPhase = climax?.phase === "hit" ? climax.beats % 1 : beatPhase;
  const strobe =
    inDrop && input.strobeAllowed && ruhe < RUHE_KEIN_STROBE && flashBeat && flashPhase < 0.12 ? 1 - flashPhase / 0.12 : 0;

  // Blinder: beim Einsatz voll an, klingen über den Schlag ab; mit Strobe-Erlaubnis auf jedem Schlag des Einsatztakts,
  // sonst nur ein einziges Aufleuchten auf der „1“ (langsamer als ein Blitz, aber trotzdem schonend)
  const sinceHit = climax?.phase === "hit" ? climax.beats : micDrop ? (t - input.dropMs!) / c.beatMs : -1;
  const blinders =
    sinceHit < 0 || sinceHit >= 4
      ? 0
      : input.strobeAllowed
        ? Math.pow(1 - (sinceHit % 1), 1.6) * (1 - sinceHit / 6)
        : Math.max(0, 1 - sinceHit / 1.5);

  // Mit Mikrofon: die Laser blitzen auf jedem gehörten Hi-Hat-Schlag auf und fächern dabei kurz auf
  const hat = input.micActive && input.hatMs != null && t >= input.hatMs ? Math.exp(-(t - input.hatMs) / HAT_DECAY_MS) : null;
  const laserBase = (scene === "drop" ? 1 : 0.6) * (0.6 + 0.4 * pulse);
  const back = backlightAt(c, t);

  return {
    scene,
    ...(dropLeftMs !== undefined && { dropLeftMs }),
    heads: out,
    blinders,
    lasers: {
      on: prof.lasers && energy > 0.45 && input.lasers !== false && blackout === 0,
      // Finale: der Fächer geht weiter auf als in den Refrains davor
      spread:
        (scene === "drop" ? 1.1 : 0.55 + 0.25 * Math.sin(beats / 8)) * (arc.step === "finale" ? 1.15 : 1) + (hat ?? 0) * 0.15,
      rotation: Math.sin(beats / 16) * 0.4,
      color: alt,
      intensity: (hat === null ? laserBase : laserBase * (0.35 + 0.65 * hat)) * size,
    },
    strobe,
    wall:
      back > 0
        ? { colorA: BACKLIGHT, colorB: BACKLIGHT, level: back * BACKLIGHT_LEVEL, mode: 0 }
        : {
            colorA: pal.dominant,
            colorB: barColor,
            level:
              scene === "aufbau"
                ? (0.25 + 0.75 * build) * (0.4 + 0.6 * flick)
                : Math.min(1, energy * 0.8 + pulse * 0.3) * (1 - 0.9 * blackout) * size,
            mode: prof.wall,
          },
    // Lagerhalle: während die Traverse hochfährt, schneiden die Kegel durch dichten Nebel
    fog: sig?.kind === "traverse" && sig.rise < 1 ? 1 : scene === "aufbau" ? 0.6 + 0.4 * build : prof.fog,
    blackout,
    ...(back > 0 && { backlight: back }),
    // Countdown: vor einem geplanten Höhepunkt, sonst vor dem Einsatz eines bekannten Breaks (die Menge zählt mit)
    countdown: climax?.countdown ?? countdownAt(c.knownPauses, t, c.beatMs)?.count ?? null,
    signal: roomSignal(),
    arc: { step: arc.step, level: arc.level },
    signature: sig,
    rig: trussOffsetAt(c.staging?.signatures, t, c.barMs),
  };

  /**
   * Lampen im Raum (Govee) folgen den Show-Momenten: Blackout vor dem Einsatz (fast aus), Einschlag voll mit Lauflicht,
   * Applaus warm-orange und ruhig, Balladen mit Handy-/Feuerzeug-Meer: sanftes, unregelmäßiges Flimmern.
   */
  function roomSignal(): LightFrame["signal"] {
    if (scene === "applaus") return { base: APPLAUSE_BASE, accent: APPLAUSE_WARM, brightness: 0.85, pulse: 0, chase: -1 };
    // Aufbau: Lampen im Raum werden heller und flackern im selben, immer schnelleren Raster
    if (scene === "aufbau")
      return { base: pal.dominant, accent: barColor, brightness: 0.3 + 0.6 * build, pulse: flick, chase: -1 };
    const crowd = phrase && !inDrop && !blackout ? crowdProfile(phrase, c.crowdStyle) : null;
    if (crowd && (crowd.lighter > 0.5 || crowd.phones > 0.7)) {
      // zwei langsame, gegeneinander laufende Schwingungen: wirkt wie viele kleine Lichter, nie im Takt
      const shimmer = 0.5 + 0.5 * Math.sin(t / 730) * Math.sin(t / 1310 + 1.7);
      return {
        base: crowd.lighter > 0.5 ? LIGHTER_GLOW : pal.dominant,
        accent: crowd.lighter > 0.5 ? LIGHTER_GLOW : pal.accent,
        brightness: 0.35 + 0.15 * shimmer,
        pulse: 0.15 + 0.35 * shimmer,
        chase: -1,
      };
    }
    return {
      base: pal.dominant,
      accent: barColor,
      // Blackout: Lampen fast aus; Einschlag: volle Helligkeit
      brightness: climax?.phase === "hit" ? 1 : prof.base * (0.6 + energy * 0.4) * (1 - 0.95 * blackout) * size,
      pulse: blackout ? 0 : scene === "intro" || scene === "outro" ? pulse * 0.2 : pulse,
      // Lauflicht über die Lampen beim großen Einsatz: einmal pro Schlag von links nach rechts
      chase: climax?.phase === "hit" && climax.big ? flashPhase : -1,
    };
  }
}

/**
 * Lichttemperatur nach Tageszeit (Einstellung „Bühne nach Tageszeit“): Scheinwerfer, Laser, LED-Wand und die Lampen
 * im Raum werden leicht in Richtung der Farbtemperatur getönt – kühl am Tag, golden am Abend. Danke-Licht und
 * Blackout bleiben unverändert. Ohne Phase: dasselbe Bild.
 */
export function withDaytime(f: LightFrame, phase: DayPhase | undefined): LightFrame {
  if (!phase || f.scene === "applaus") return f;
  const t = (c: string) => daytimeTint(c, phase);
  return {
    ...f,
    heads: f.heads.map((h) => ({ ...h, color: t(h.color) })),
    lasers: { ...f.lasers, color: t(f.lasers.color) },
    wall: { ...f.wall, colorA: t(f.wall.colorA), colorB: t(f.wall.colorB) },
    signal: { ...f.signal, base: t(f.signal.base), accent: t(f.signal.accent) },
  };
}

/** Im Break bleibt von den Moving Heads, der Wand und den Lampen nur so viel (der Rest dunkel, der Spot trägt) */
export const PAUSE_REST = 0.12;

/**
 * Licht im Break (lib/dance/pauses.ts): die Musik bricht weg, die Bühne mit ihr – Moving Heads, Wand und externe
 * Lampen fast aus, kein Laser, kein Strobe, kein Puls. Nur der Spot bleibt auf dem Lead (siehe `spotInPause`).
 * `hold` 0..1 wie im Tanz.
 */
export function withPause(lf: LightFrame, hold: number): LightFrame {
  if (hold <= 0) return lf;
  const k = 1 - (1 - PAUSE_REST) * Math.min(1, hold);
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: h.intensity * k })),
    lasers: { ...lf.lasers, on: lf.lasers.on && hold < 0.5, intensity: lf.lasers.intensity * k },
    strobe: 0,
    blinders: lf.blinders * k,
    wall: { ...lf.wall, level: lf.wall.level * k },
    signal: { ...lf.signal, brightness: lf.signal.brightness * k, pulse: lf.signal.pulse * k },
  };
}

/** Wiedereinsatz nach einer leisen Stelle: so viele Schläge lang klingt der Blitz der Strahler ab */
export const SURGE_FLASH_BEATS = 1.5;

/**
 * Wiedereinsatz (Mikrofon, s. `quietSurge` in audio-map.ts): Blinder und Moving Heads blitzen `sinceMs` nach dem
 * Einsatz einmal voll auf und klingen über anderthalb Schläge ab – ein einziges Aufleuchten, kein Strobe.
 */
export function withSurgeFlash(lf: LightFrame, sinceMs: number | null, beatMs: number): LightFrame {
  if (sinceMs === null || sinceMs < 0) return lf;
  const k = 1 - sinceMs / (SURGE_FLASH_BEATS * beatMs);
  if (k <= 0) return lf;
  const flash = k * k;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({ ...h, intensity: Math.max(h.intensity, flash) })),
    blinders: Math.max(lf.blinders, flash),
    signal: { ...lf.signal, brightness: Math.max(lf.signal.brightness, flash) },
    surge: flash,
  };
}

const WHITE = "#ffffff";

/** Countdown im Break: so schnell klingt der weiße Blitz der LED-Wand zur „Eins“ ab (Anteil eines Schlags je e-tel) */
const COUNT_FLASH_DECAY = 0.2;

/** Weißer Blitz der LED-Wand zur „Eins“ des Countdowns in einem bekannten Break (0..1), sonst 0 */
export function countdownFlash(c: Pick<Choreography, "knownPauses" | "beatMs">, t: number): number {
  const count = countdownAt(c.knownPauses, t, c.beatMs);
  return count?.count === 1 ? Math.exp(-count.phase / COUNT_FLASH_DECAY) : 0;
}

/**
 * LED-Wand blitzt zur „Eins“ weiß auf: beide Farben in Richtung Weiß, voll hell – nach `withPause`, damit der Blitz
 * im dunklen Break zu sehen ist. Externe Lampen blitzen mit.
 */
export function withCountdownFlash(lf: LightFrame, flash: number): LightFrame {
  if (flash <= 0.001) return lf;
  return {
    ...lf,
    wall: {
      ...lf.wall,
      colorA: mixHex(lf.wall.colorA, WHITE, flash),
      colorB: mixHex(lf.wall.colorB, WHITE, flash),
      level: Math.max(lf.wall.level, flash),
    },
    signal: { ...lf.signal, brightness: Math.max(lf.signal.brightness, flash) },
  };
}

/** Break-Schwenk: so lange (Schläge) reißen die Strahler nach dem Einsatz auseinander, so weit darüber hinaus */
export const BREAK_BURST_BEATS = 1;
const BREAK_BURST_SPREAD = 0.6;
const BREAK_BURST_TILT = 0.35;
/** Zurück aus der Mitte: so schnell (Anteil eines Schlags) */
const BREAK_RELEASE_BEATS = 0.25;
/** Mitte der Bühne: dorthin neigen sich die Strahler (wie beim Abgang, transition.ts) */
const GATHER_TILT = 0.3;

/**
 * Strahler im bekannten Break (Song-Gedächtnis, ab zwei Schlägen): über den ganzen Break fahren sie langsam auf die
 * Bühnenmitte zusammen (`gather` 0..1), zum Einsatz reißen sie in einer Viertel-Schlag auseinander, schießen über ihre
 * Plätze hinaus und federn über einen Schlag zurück (`burst` 1..0)
 */
export function breakSweepAt(c: Pick<Choreography, "knownPauses" | "beatMs">, t: number): { gather: number; burst: number } {
  for (const p of c.knownPauses ?? []) {
    if (p.endMs - p.startMs < 2 * c.beatMs) continue;
    if (t >= p.startMs && t < p.endMs) {
      const u = (t - p.startMs) / (p.endMs - p.startMs);
      return { gather: u * u * (3 - 2 * u), burst: 0 };
    }
    const since = t - p.endMs;
    if (since >= 0 && since < BREAK_BURST_BEATS * c.beatMs) {
      const b = 1 - since / (BREAK_BURST_BEATS * c.beatMs);
      return { gather: Math.max(0, 1 - since / (BREAK_RELEASE_BEATS * c.beatMs)), burst: b * b };
    }
  }
  return { gather: 0, burst: 0 };
}

/** Strahler nach `breakSweepAt` schwenken: zur Mitte zusammen (Schwenk 0, leicht geneigt) bzw. weit auseinander */
export function withBreakSweep(lf: LightFrame, { gather, burst }: { gather: number; burst: number }): LightFrame {
  if (gather <= 0.001 && burst <= 0.001) return lf;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({
      ...h,
      pan: h.pan * (1 - gather) * (1 + BREAK_BURST_SPREAD * burst),
      tilt: h.tilt + (GATHER_TILT - h.tilt) * gather + BREAK_BURST_TILT * burst,
    })),
  };
}

type Seg = [number, number, number, number];
/**
 * Ziffern als Laserstriche (Siebensegment: Breite 1, Höhe 2, Ursprung unten links) in Zeichenreihenfolge – die 1 mit
 * Fähnchen, damit sie nicht wie ein Strich aussieht
 */
export const LASER_DIGITS: Record<1 | 2 | 3, Seg[]> = {
  3: [
    [0, 2, 1, 2],
    [1, 2, 1, 1],
    [1, 1, 0.2, 1],
    [1, 1, 1, 0],
    [1, 0, 0, 0],
  ],
  2: [
    [0, 2, 1, 2],
    [1, 2, 1, 1],
    [1, 1, 0, 1],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
  ],
  1: [
    [0.35, 1.6, 1, 2],
    [1, 2, 1, 1],
    [1, 1, 1, 0],
  ],
};
/** Striche des Laser-Herzes (über die Breite zweier Ziffern, Ursprung wie bei den Ziffern) */
export const HEART_STROKES = 16;

/**
 * Herz als geschlossener Linienzug (klassische Herzkurve), oben in der Mitte begonnen: x −0,5..1,5, y 0,1..1,9 –
 * dieselbe Wandfläche wie eine Ziffer, nur breiter
 */
export const LASER_HEART: Seg[] = (() => {
  const at = (k: number): [number, number] => {
    const a = (k / HEART_STROKES) * 2 * Math.PI;
    const x = 16 * Math.sin(a) ** 3;
    const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    return [0.5 + x / 16, 0.1 + ((y + 17) / 29) * 1.8];
  };
  return Array.from({ length: HEART_STROKES }, (_, k) => [...at(k), ...at(k + 1)] as Seg);
})();

/** Blitz als Zickzack (Fläche einer Ziffer): von oben rechts zur Mitte links, kurz nach rechts, Spitze unten links */
export const LASER_BOLT: Seg[] = [
  [0.85, 2, 0.15, 0.95],
  [0.15, 0.95, 0.85, 1.05],
  [0.85, 1.05, 0.2, 0],
];

/** Zacken des Laser-Sterns und sein Platz auf der Wand (Einheiten wie bei den Ziffern: über den Köpfen) */
export const STAR_POINTS = 5;
const STAR_CENTER_Y = 1.45;
const STAR_OUTER = 0.42;
const STAR_INNER = 0.17;

/** Stern als geschlossener Umriss (zehn Striche), oben an der Spitze begonnen, um x = 0,5 */
export const LASER_STAR: Seg[] = (() => {
  const at = (k: number): [number, number] => {
    const a = (k / (2 * STAR_POINTS)) * 2 * Math.PI;
    const r = k % 2 === 0 ? STAR_OUTER : STAR_INNER;
    return [0.5 + r * Math.sin(a), STAR_CENTER_Y + r * Math.cos(a)];
  };
  return Array.from({ length: 2 * STAR_POINTS }, (_, k) => [...at(k), ...at(k + 1)] as Seg);
})();

/**
 * Ausrufezeichen: schmaler Keil von oben zur Spitze, darunter ein Punkt (Raute) – so hoch wie die Schrift auf der Wand
 * (y 0,55..1,45), um x = 0,5
 */
export const LASER_BANG: Seg[] = [
  [0.42, 1.45, 0.58, 1.45],
  [0.58, 1.45, 0.5, 0.78],
  [0.5, 0.78, 0.42, 1.45],
  [0.5, 0.67, 0.56, 0.61],
  [0.56, 0.61, 0.5, 0.55],
  [0.5, 0.55, 0.44, 0.61],
  [0.44, 0.61, 0.5, 0.67],
];

/** Was die Laser auf die Wand zeichnen: eine Countdown-Ziffer, das Herz, der Blitz, der Stern oder das Ausrufezeichen */
export type LaserFigure = 1 | 2 | 3 | "herz" | "blitz" | "stern" | "ausruf";
/** Diese Figuren dürfen neben dem Namen des Leads stehen (die Strahlen teilen sich Figur und Schrift) */
export const besideWriting = (f: LaserFigure | undefined) => f === "stern" || f === "ausruf";
/**
 * Gezeichnete Figur: wie weit (`draw` 0..1), wie hell (`level`, ohne Angabe voll) und wie weit seitlich (`x` in
 * Metern, ohne Angabe mittig)
 */
export type LaserFigureState = { digit: LaserFigure; draw: number; level?: number; x?: number };
const figureSegs = (f: LaserFigure) =>
  f === "herz"
    ? LASER_HEART
    : f === "blitz"
      ? LASER_BOLT
      : f === "stern"
        ? LASER_STAR
        : f === "ausruf"
          ? LASER_BANG
          : LASER_DIGITS[f];

/** Eine Ziffer ist nach so viel ihres Schlags fertig gezeichnet */
const LASER_DRAW_BEATS = 0.5;

/** Laser-Countdown im bekannten Break: die Ziffer des Countdowns und wie weit sie gezeichnet ist, sonst null */
export function laserCountdownAt(
  c: Pick<Choreography, "knownPauses" | "beatMs">,
  t: number,
): { digit: 1 | 2 | 3; draw: number } | null {
  const count = countdownAt(c.knownPauses, t, c.beatMs);
  return count ? { digit: count.count, draw: Math.min(1, count.phase / LASER_DRAW_BEATS) } : null;
}

/** Gezeichnete Striche einer Ziffer bei `draw` 0..1 – Strich für Strich, der letzte nur zum Teil (gleiche Zeit je Länge) */
export function laserStrokes(digit: LaserFigure, draw: number): Seg[] {
  return strokesOf(figureSegs(digit), draw);
}

/** Gezeichnete Striche eines Linienzugs bei `draw` 0..1 (gleiche Zeit je Länge, der letzte nur zum Teil) */
export function strokesOf(segs: readonly Seg[], draw: number): Seg[] {
  const len = (s: Seg) => Math.hypot(s[2] - s[0], s[3] - s[1]);
  let left = Math.max(0, Math.min(1, draw)) * segs.reduce((sum, s) => sum + len(s), 0);
  const out: Seg[] = [];
  for (const s of segs) {
    if (left <= 1e-9) break;
    const k = Math.min(1, left / len(s));
    out.push([s[0], s[1], s[0] + (s[2] - s[0]) * k, s[1] + (s[3] - s[1]) * k]);
    left -= len(s);
  }
  return out;
}

/**
 * Laser zeichnen den Countdown: an, hell, ohne Drehung – nach `withPause`, das sie im Break sonst ausschaltet. Auf
 * Bühnen ohne Laser bleibt das unsichtbar (die Bühne baut dann keine).
 */
export function withLaserCountdown(lf: LightFrame, figure: LaserFigureState | null): LightFrame {
  if (!figure) return lf;
  return { ...lf, lasers: { ...lf.lasers, on: true, intensity: figure.level ?? 1, rotation: 0, figure } };
}

/** Laser-Blitz zum Drop: in so vielen Schlägen gezeichnet, bis hier gehalten, bis hier ausgeblendet */
export const BOLT_DRAW_BEATS = 0.25;
export const BOLT_HOLD_BEATS = 2;
export const BOLT_END_BEATS = 3;

/**
 * Zum Drop (bekannt aus dem Song-Gedächtnis oder live gemessen, `dropMs`) zucken die Laser einen Blitz auf die
 * Rückwand: in einer Viertel-Schlag-Länge gezeichnet, zwei Schläge hell, im dritten aus. Sonst null.
 */
export function laserBoltAt(c: Pick<Choreography, "beatMs">, dropMs: number | null, t: number): LaserFigureState | null {
  if (dropMs === null) return null;
  const b = (t - dropMs) / c.beatMs;
  if (b < 0 || b >= BOLT_END_BEATS) return null;
  return {
    digit: "blitz",
    draw: Math.min(1, b / BOLT_DRAW_BEATS),
    level: b < BOLT_HOLD_BEATS ? 1 : 1 - (b - BOLT_HOLD_BEATS) / (BOLT_END_BEATS - BOLT_HOLD_BEATS),
  };
}

/** Laser-Herz zum Höhepunkt: so lange (Takte) wird gezeichnet, so lange steht es, so lange (Schläge) blendet es aus */
export const HEART_DRAW_BARS = 1;
export const HEART_HOLD_BARS = 2;
export const HEART_FADE_BEATS = 2;

/**
 * Zum Einsatz des letzten Refrains (Finale-Höhepunkt) zeichnen die Laser ein Herz auf die Rückwand – einen Takt lang
 * in einem Zug, dann steht es zwei Takte und blendet über zwei Schläge aus. Sonst null.
 */
export function laserHeartAt(c: Pick<Choreography, "climaxes" | "beatMs" | "barMs">, t: number): LaserFigureState | null {
  const finale = (c.climaxes ?? []).find((x) => x.finale);
  if (!finale) return null;
  const since = t - finale.atMs;
  const drawMs = HEART_DRAW_BARS * c.barMs;
  const holdMs = drawMs + HEART_HOLD_BARS * c.barMs;
  const endMs = holdMs + HEART_FADE_BEATS * c.beatMs;
  if (since < 0 || since >= endMs) return null;
  return {
    digit: "herz",
    draw: Math.min(1, since / drawMs),
    level: since < holdMs ? 1 : 1 - (since - holdMs) / (endMs - holdMs),
  };
}

/** Laser-Stern beim Namensruf: so lange (ms) wechselt er zum nächsten Gerufenen, so viele Schläge steht der letzte */
export const STAR_SWITCH_MS = 120;
export const STAR_HOLD_BEATS = 2;
/** so weit (m) darf der Stern zur Seite – weiter reicht die Rückwand nicht */
export const STAR_MAX_X = 3.2;

/**
 * Ruft das Publikum einen Sänger beim Namen, zeichnen die Laser einen Stern auf die Rückwand über ihm: in einem Zug,
 * solange der Ruf dauert, dann steht er bis zum nächsten Ruf (kurz ausgeblendet, neu über dem nächsten); über dem
 * letzten Gerufenen steht er noch zwei Schläge und blendet in einem aus. `xOf` gibt die Bühnenposition (x, m). Sonst null.
 */
export function laserStarAt(
  calls: readonly { id: string; atMs: number; endMs: number }[],
  xOf: (id: string) => number | undefined,
  beatMs: number,
  t: number,
): LaserFigureState | null {
  const i = calls.findLastIndex((c) => c.atMs <= t);
  const call = calls[i];
  if (!call) return null;
  const next = calls[i + 1];
  const until = next ? next.atMs : call.endMs + (STAR_HOLD_BEATS + 1) * beatMs;
  const fade = next ? STAR_SWITCH_MS : beatMs;
  if (t >= until) return null;
  const x = xOf(call.id);
  if (x === undefined) return null;
  return {
    digit: "stern",
    draw: Math.min(1, (t - call.atMs) / Math.max(1, call.endMs - call.atMs)),
    level: Math.min(1, (until - t) / fade),
    x: Math.max(-STAR_MAX_X, Math.min(STAR_MAX_X, x)),
  };
}

/** Ausrufezeichen: so lange (Schläge) blendet es zum Songende aus */
export const BANG_FADE_BEATS = 0.5;

/**
 * Zum letzten „Zu-ga-be!“ zeichnen die Laser ein Ausrufezeichen auf die Rückwand (neben den Namen des Leads): vom „Zu“
 * bis zum „be!“ in einem Zug, dann steht es bis zum Songende und blendet im letzten halben Schlag aus. `encore` die
 * Silben der Rufe (je drei). Sonst null.
 */
export function laserBangAt(
  encore: readonly { atMs: number }[],
  c: Pick<Choreography, "durationMs" | "beatMs">,
  t: number,
): LaserFigureState | null {
  const end = c.durationMs ?? 0;
  const from = encore.at(-3);
  const be = encore.at(-1);
  if (!end || !from || !be || t < from.atMs || t >= end) return null;
  return {
    digit: "ausruf",
    draw: Math.min(1, (t - from.atMs) / Math.max(1, be.atMs - from.atMs)),
    level: Math.min(1, (end - t) / (BANG_FADE_BEATS * c.beatMs)),
  };
}

/** Was die Laser auf die Rückwand schreiben: `text` Songtitel oder Name des Leads, `draw` 0..1, `level` Helligkeit */
export type LaserWriting = {
  text: "titel" | "lead" | "gast" | "sieger";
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

/** Songtitel per Laser: so lange (Takte) wird geschrieben, so lange steht er, so lange (Schläge) blendet er aus */
export const TITLE_DRAW_BARS = 1;
export const TITLE_HOLD_BARS = 1;
export const TITLE_FADE_BEATS = 2;

/**
 * Zum Einsatz nach einem bekannten Break mit Countdown schreiben die Laser den Songtitel von links nach rechts auf die
 * Rückwand (ein Takt), er steht einen Takt und blendet über zwei Schläge aus. Sonst null.
 */
export function laserTitleAt(c: Pick<Choreography, "knownPauses" | "beatMs" | "barMs">, t: number): LaserWriting | null {
  const drawMs = TITLE_DRAW_BARS * c.barMs;
  const holdMs = drawMs + TITLE_HOLD_BARS * c.barMs;
  const endMs = holdMs + TITLE_FADE_BEATS * c.beatMs;
  for (const p of c.knownPauses ?? []) {
    if (p.endMs - p.startMs < COUNTDOWN_MIN_BEATS * c.beatMs) continue;
    const since = t - p.endMs;
    if (since < 0 || since >= endMs) continue;
    return {
      text: "titel",
      draw: Math.min(1, since / drawMs),
      level: since < holdMs ? 1 : 1 - (since - holdMs) / (endMs - holdMs),
    };
  }
  return null;
}

/** Name des Leads zum Schluss: so lange (Schläge) blendet er vor dem Songende aus */
export const LEAD_NAME_FADE_BEATS = 2;
/** … in so vielen Schlägen ist er geschrieben (danach bleibt Zeit für Rahmen, Fächer und das lange Finale) */
export const LEAD_NAME_DRAW_BEATS = 2;

/**
 * Zum Schlussakkord (Abgang: Winken und Verbeugung) schreiben die Laser den Namen des Leads auf die Rückwand – in zwei
 * Schlägen, während die Menge die Namen ruft; er steht bis kurz vor Schluss und blendet über zwei Schläge aus. Danach
 * ziehen sie einen Rahmen um ihn (`frame`, `leadFrameSegs`, ab FRAME_FROM_BEATS vor Schluss), der hell aufblitzt, sobald
 * er sich schließt (`flash`, gut vier Schläge vor Schluss); danach fächern die Strahlen zum Applaus weit übers Publikum
 * (`fan`) und schwenken langsam von links nach rechts (`sweep`); zum letzten Ton fallen sie auf einen Punkt im
 * Publikum zusammen und erlöschen (`collapse`, `out`).
 */
export function laserLeadAt(c: Pick<Choreography, "durationMs" | "beatMs" | "barMs">, t: number): LaserWriting | null {
  const end = c.durationMs ?? 0;
  const start = end - EXIT_BARS * c.barMs;
  if (!end || t < start || t >= end) return null;
  const fade = LEAD_NAME_FADE_BEATS * c.beatMs;
  const flashAt = leadFlashMs(c);
  return {
    text: "lead",
    draw: Math.min(1, (t - start) / (LEAD_NAME_DRAW_BEATS * c.beatMs)),
    level: Math.min(1, (end - t) / fade),
    frame: Math.max(0, Math.min(1, (t - (end - FRAME_FROM_BEATS * c.beatMs)) / (FRAME_DRAW_BEATS * c.beatMs))),
    flash: t < flashAt ? 0 : Math.exp(-(t - flashAt) / FRAME_FLASH_MS),
    fan: leadFanAt(flashAt, t),
    sweep: leadSweepAt(flashAt, end - COLLAPSE_BEATS * c.beatMs, t),
    ...leadCollapseAt(c, t),
  };
}

/** Zum letzten Ton: so viele Schläge vor Schluss beginnen die Strahlen zusammenzufallen, in so vielen sind sie beisammen */
export const COLLAPSE_BEATS = 3.5;
export const COLLAPSE_DRAW_BEATS = 0.3;
/** … so viel dunkler wird der Lichtfleck, sobald das Funken-Herz darüber steht */
export const SPOT_HEART_DIM = 0.5;
/** Hier treffen sich die Strahlen (Welt, m): mitten im Publikum, knapp über den gereckten Händen */
export const LASER_POINT: readonly [number, number, number] = [0, 2.3, 8];
/** So weit (m) um den Treffpunkt leuchten die Hände der Menge im Lichtfleck mit */
export const SPOT_HAND_RADIUS = 5.5;

/**
 * Zum letzten Ton fallen alle Strahlen auf einen Punkt mitten im Publikum zusammen (`collapse` 0..1, weich) und
 * erlöschen danach bis zum Songende (`out` 0..1); am Treffpunkt glimmt ein Lichtfleck (`spot` 0..1), der zum Herzschlag
 * der Funken weiß aufblitzt (`pulse` 0..1)
 */
export function leadCollapseAt(
  c: Pick<Choreography, "durationMs" | "beatMs">,
  t: number,
): { collapse: number; out: number; spot: number; collapseMs: number | null; windowMs: number; pulse: number } {
  const end = c.durationMs ?? 0;
  const from = end - COLLAPSE_BEATS * c.beatMs;
  const draw = COLLAPSE_DRAW_BEATS * c.beatMs;
  const u = Math.max(0, Math.min(1, (t - from) / draw));
  const out = Math.max(0, Math.min(1, (t - from - draw) / (end - from - draw)));
  const collapse = u * u * (3 - 2 * u);
  // der Fleck flammt auf, sobald die Strahlen beisammen sind, und verglimmt etwas schneller als sie
  return {
    collapse,
    out,
    // … und tritt zurück, während sich die Funken darüber zum Herz sammeln (sonst überstrahlt er es im langen Finale)
    spot:
      collapse *
      collapse *
      (1 - out) ** 1.5 *
      (1 - SPOT_HEART_DIM * smooth((SPARK_HEART_FROM + SPARK_HEART_SHUT) / 2, SPARK_HEART_SHUT, (t - from) / (end - from))),
    collapseMs: t >= from && end ? t - from : null,
    windowMs: end - from,
    // Herzschlag der Funken: der Fleck darunter blitzt mit (`sparkPulseAt`)
    pulse: t >= from && t < end ? sparkPulseAt((t - from) / (end - from)) : 0,
  };
}

/** Funken aus den Händen im Lichtfleck: so viele, so lange (ms) glüht jeder */
export const SPARK_COUNT = 32;
export const SPARK_LIFE_MS = 900;

/** fester Zufall je Funke (0..1) */
const sparkRand = (i: number, k: number) => {
  const x = Math.sin(i * 17.31 + k * 91.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Funken-Herz über der Menge: Mitte (Welt, m; über den vorderen Reihen, weiter weg von der nahen Kamera als der
 * Lichtfleck, sonst füllt es das halbe Bild), Maßstab der Herzkurve (m je Einheit, ~1,1 m breit)
 */
export const SPARK_HEART_CENTER: readonly [number, number, number] = [LASER_POINT[0], 3.3, 5.5];
export const SPARK_HEART_SCALE = 0.035;
/** Anteile des Fensters bis Songende: ab hier sammeln sich die Funken, hier ist das Herz geschlossen, ab hier verglühen sie */
export const SPARK_HEART_FROM = 0.08;
export const SPARK_HEART_SHUT = 0.2;
export const SPARK_FADE_FROM = 0.3;
export const SPARK_FADE_TO = 0.45;
/** Herzschlag: so (Anteil des Fensters) schlägt das geschlossene Herz einmal, so viel größer wird es dabei */
export const SPARK_PULSE_AT = 0.25;
export const SPARK_PULSE_WIDTH = 0.035;
/** … danach zerfällt der Umriss bis zu diesem Anteil (die Funken sind dann in der Menge) */
export const HEART_CRUMBLE_TO = 0.42;
export const SPARK_PULSE_GROW = 0.3;

/**
 * Laser zeichnen zum Herzschlag den Umriss des Herzens nach: `draw` 0..1 (wie weit der Umriss gezogen ist, ab dem
 * Schließen des Herzens bis zum Herzschlag), `glow` 0..1 (hell im Herzschlag, verglüht bis Songende), `crumble` 0..1
 * (nach dem Herzschlag zerfällt er in Funken, `heartCrumble`). `w` Anteil des Fensters bis Songende (`leadCollapseAt`).
 */
export function heartOutlineAt(w: number): { draw: number; glow: number; crumble: number } {
  if (w < SPARK_HEART_SHUT || w >= 1) return { draw: 0, glow: 0, crumble: 0 };
  const draw = Math.min(1, (w - SPARK_HEART_SHUT) / (SPARK_PULSE_AT - SPARK_HEART_SHUT));
  // nach dem Herzschlag zerfällt der Umriss in Funken, die in die Menge rieseln (bis HEART_CRUMBLE_TO) und verglühen
  const crumble = w <= SPARK_PULSE_AT ? 0 : Math.min(1, (w - SPARK_PULSE_AT) / (HEART_CRUMBLE_TO - SPARK_PULSE_AT));
  return { draw, glow: (0.5 + 0.5 * sparkPulseAt(w)) * (1 - crumble * crumble), crumble };
}

/** Zerfall des Umrisses: so tief (m) fallen die Funken bis Songende (vom Herz bis in die Köpfe der vorderen Reihen) */
export const HEART_CRUMBLE_DROP = 1.3;
/** … so weit (m) treiben sie höchstens zur Seite, auf so viel ihrer Länge schrumpfen die Striche zu Funken */
export const HEART_CRUMBLE_DRIFT = 0.35;
export const HEART_CRUMBLE_DOT = 0.35;

/** Wo die Funken des zerfallenen Herzens ankommen: in diesem Umkreis (m, waagerecht um die Herzmitte) leuchten die Hände */
export const HEART_RAIN_RADIUS = 1.3;

/**
 * Leuchten der erhobenen Hände unter dem zerfallenden Herz (`heartCrumble`), 0..1: setzt ein, wenn die ersten Funken
 * bei den Händen ankommen, ist am stärksten, wenn alle da sind, und klingt mit ihnen bis zum Songende ab. `w` Anteil
 * des Fensters bis Songende (`leadCollapseAt`).
 */
export function heartRainAt(w: number): number {
  const { crumble } = heartOutlineAt(w);
  if (crumble <= 0) return 0;
  return smooth(0.45, 0.8, crumble) * (1 - 0.6 * smooth(0.85, 1, crumble));
}

/** Ein Funke steigt aus den Händen-Schalen (Höhe der Hände, m) senkrecht auf, ab diesem Anteil des Fensters (die Hände
 * leuchten dann, `heartRainAt`) */
export const CUP_SPARK_FROM_Y = 1.5;
export const CUP_SPARK_AT = 0.39;
/** … bis zu diesem Anteil steigt er, dann zerplatzt er in einen Stern aus so vielen Strahlen, so lang (m) */
export const CUP_SPARK_RISE = 0.47;
export const STAR_BURST_RAYS = 8;
export const STAR_BURST_LEN = 0.35;

/**
 * Zum letzten Ton steigt aus den zur Schale gelegten Händen unter dem Herz (`heartRainAt`) ein einzelner Funke senkrecht
 * nach oben – bis dorthin, wo das Herz war, zuerst schnell, dann langsamer – und zerplatzt oben in einen kleinen Stern
 * (`burst` 0..1: wie weit die Strahlen gewachsen sind, `starBurstRays`). Lage (Welt, m) und Leuchten 0..1, sonst null.
 * `w` Anteil des Fensters bis Songende (`leadCollapseAt`).
 */
export function cupSparkAt(w: number): { x: number; y: number; z: number; glow: number; burst: number } | null {
  if (w <= CUP_SPARK_AT || w >= 1) return null;
  const u = (w - CUP_SPARK_AT) / (1 - CUP_SPARK_AT);
  const r = Math.min(1, (w - CUP_SPARK_AT) / (CUP_SPARK_RISE - CUP_SPARK_AT));
  const rise = 1 - (1 - r) * (1 - r);
  const burst = w <= CUP_SPARK_RISE ? 0 : (w - CUP_SPARK_RISE) / (1 - CUP_SPARK_RISE);
  return {
    x: SPARK_HEART_CENTER[0],
    y: CUP_SPARK_FROM_Y + (SPARK_HEART_CENTER[1] - CUP_SPARK_FROM_Y) * rise,
    z: SPARK_HEART_CENTER[2],
    // beim Zerplatzen hell, dann verglühen die Strahlen
    glow: Math.min(1, u * 6) * (burst > 0 ? 1 - 0.7 * burst * burst : 1 - 0.3 * r),
    burst,
  };
}

/**
 * Strahlen des zerplatzten Funkens (`cupSparkAt`), `burst` 0..1: je Strahl Richtung (rad, in der Ebene quer zur Bühne,
 * 0 = nach oben) und Länge (m) – gleichmäßig rundum, schnell herausgeschossen, dann langsamer; dazu die Farbe
 * (`starRayTint`)
 */
export function starBurstRays(burst: number): Array<{ angle: number; length: number; tint: number; band: number }> {
  if (burst <= 0) return [];
  const grow = 1 - (1 - burst) ** 3;
  return Array.from({ length: STAR_BURST_RAYS }, (_, i) => ({
    angle: (i / STAR_BURST_RAYS) * Math.PI * 2,
    length: STAR_BURST_LEN * grow,
    ...starRayTint(i, burst),
  }));
}

/** Welcher Strahl über einer Person steht: so hoch (m) wirkt der Stern über der Menge – weiter seitlich, flacher */
export const STAR_RAY_HEIGHT = 0.6;

/**
 * Index des Sternstrahls über einer Person, die `dx` m (quer zur Bühne) neben der Mitte des Sterns steht: direkt darunter
 * der senkrechte (0), rechts die im Uhrzeigersinn folgenden, links die letzten. Das Publikum rechnet dasselbe im Shader
 * (Armbänder blitzen in der Farbe dieses Strahls, Crowd.tsx).
 */
export function starRayAbove(dx: number): number {
  const i = Math.floor(Math.atan2(dx, STAR_RAY_HEIGHT) / ((2 * Math.PI) / STAR_BURST_RAYS) + 0.5);
  return ((i % STAR_BURST_RAYS) + STAR_BURST_RAYS) % STAR_BURST_RAYS;
}

/** Sternstrahlen färben sich reihum ein: der letzte beginnt bei diesem Anteil des Zerplatzens … */
export const STAR_TINT_SPREAD = 0.55;
/** … und jeder braucht so lange (Anteil), bis er ganz in seiner Farbe leuchtet */
export const STAR_TINT_LEN = 0.3;
/** Farben der LED-Armbänder im Publikum (Crowd.tsx: uA, uB, uC) – die Strahlen nehmen sie der Reihe nach an */
export const STAR_TINT_BANDS = 3;

/**
 * Farbe eines Sternstrahls: aus dem Weiß des Funkens (tint 0) reihum im Uhrzeigersinn in die Farbe eines Armbands
 * (`band`: 0 = uA, 1 = uB, 2 = uC wie im Publikum) – der Stern trägt die Farben der Menge, die ihn hochgeschickt hat
 */
export function starRayTint(i: number, burst: number): { tint: number; band: number } {
  const from = (i / Math.max(STAR_BURST_RAYS - 1, 1)) * STAR_TINT_SPREAD;
  const u = Math.min(Math.max((burst - from) / STAR_TINT_LEN, 0), 1);
  return { tint: u * u * (3 - 2 * u), band: i % STAR_TINT_BANDS };
}

/** Glitzer aus dem Stern: so viele Flitter je Strahl, ab diesem Anteil des Zerplatzens lösen sie sich von den Spitzen … */
export const STAR_GLITTER_PER_RAY = 5;
export const STAR_GLITTER_FROM = 0.12;
/** … und rieseln so tief (m; vom Stern bis auf die Köpfe der Menge), in so viel ihrer Zeit bis Songende sind sie unten
 * (danach liegen sie dort), so weit treiben sie zur Seite */
export const STAR_GLITTER_DROP = 3.4;
export const STAR_GLITTER_FALL = 0.55;
export const STAR_GLITTER_DRIFT = 0.25;

/**
 * Flitter des zerplatzten Sterns (`cupSparkAt`, `burst` 0..1): jeder löst sich (etwas versetzt) von einer Strahlspitze,
 * fliegt noch ein Stück nach außen und rieselt dann flatternd auf die Köpfe – in der Farbe seines Strahls (`band`,
 * `tint` wie `starRayTint`). Lage relativ zur Sternmitte (m, x quer, y hoch), `sparkle` 0..1 funkelt (aus `burst`, also
 * aus der Songzeit), `fade` 0..1. Vor dem Ablösen leer.
 */
export function starGlitter(
  burst: number,
): Array<{ dx: number; dy: number; band: number; tint: number; sparkle: number; fade: number }> {
  if (burst <= STAR_GLITTER_FROM) return [];
  const out: Array<{ dx: number; dy: number; band: number; tint: number; sparkle: number; fade: number }> = [];
  for (let i = 0; i < STAR_BURST_RAYS * STAR_GLITTER_PER_RAY; i++) {
    const ray = i % STAR_BURST_RAYS;
    const from = STAR_GLITTER_FROM + 0.15 * sparkRand(i, 11);
    const u = (burst - from) / (1 - from);
    if (u <= 0) continue;
    const angle = (ray / STAR_BURST_RAYS) * Math.PI * 2;
    // Ablösepunkt: auf dem Strahl, eher außen
    const r0 = STAR_BURST_LEN * (0.55 + 0.45 * sparkRand(i, 12));
    const out1 = r0 + 0.25 * Math.sqrt(u) * (0.5 + 0.5 * sparkRand(i, 13));
    const v = Math.min(1, u / STAR_GLITTER_FALL);
    const fall = STAR_GLITTER_DROP * (0.75 + 0.25 * sparkRand(i, 14)) * v * v;
    const flutter = STAR_GLITTER_DRIFT * v * Math.sin(v * 9 + sparkRand(i, 15) * 6.28);
    const { tint, band } = starRayTint(ray, burst);
    out.push({
      dx: Math.sin(angle) * out1 + flutter,
      dy: Math.cos(angle) * out1 - fall,
      band,
      tint,
      sparkle: 0.5 + 0.5 * Math.sin(burst * 60 + sparkRand(i, 16) * 6.28),
      fade: Math.min(1, u * 5) * (1 - 0.5 * u * u),
    });
  }
  return out;
}

/** Glitzer auf den Köpfen: in diesem Umkreis (m, waagerecht um die Sternmitte) landen die Flitter */
export const STAR_GLITTER_HEAD_RADIUS = 1.2;
/** … ab diesem Anteil des Zerplatzens kommen die ersten auf Kopfhöhe an, hier sind alle unten */
export const STAR_GLITTER_LAND_FROM = 0.5;
export const STAR_GLITTER_LAND_TO = 0.68;
/** … ab diesem Anteil lassen alle die Hände wieder sinken und schauen geradeaus (bis Songende) */
export const STAR_GLITTER_DOWN_FROM = 0.9;

/**
 * Wie sehr die Haare und Kappen unter dem Stern glitzern (0..1): setzt ein, wenn die Flitter (`starGlitter`) auf
 * Kopfhöhe ankommen, und bleibt bis zum Songende. Das Publikum funkelt dort in den Farben der Strahlen (Crowd.tsx).
 */
/** Wer Glitzer abbekommt, legt den Kopf so weit (rad) in den Nacken und schaut kurz zum Stern hoch, schon nach so viel
 * Anteil des Zerplatzens ab den ersten Flocken ganz oben (rascher als der Glitzer selbst: man schaut beim ersten auf) */
export const STAR_GLITTER_LOOK = 0.5;
export const STAR_GLITTER_LOOK_RISE = 0.06;
/** … und streckt dabei eine Hand nach den Flittern aus (Armwinkel, fast senkrecht nach oben) */
export const STAR_GLITTER_REACH = 2.75;
/** … fängt eine Flocke: ab diesem Anteil des Zerplatzens (kurz nach dem Hochgreifen) in so viel Anteil die Hand
 * geschlossen zur Brust gezogen (Armwinkel nach vorn, zur Mitte geschwenkt) */
export const STAR_GLITTER_CATCH_FROM = 0.6;
export const STAR_GLITTER_CATCH_RISE = 0.06;
export const STAR_GLITTER_CATCH_ANGLE = 1.7;
export const STAR_GLITTER_CATCH_ROLL = 0.55;

/**
 * Flocke gefangen: die hochgestreckte Hand (`STAR_GLITTER_REACH`) schließt sich und wird zur Brust gezogen – 0..1, bis
 * der Glitzer liegt (`STAR_GLITTER_LAND_TO`), dann wieder herunter; sonst 0.
 */
export function starGlitterCatchAt(burst: number): number {
  const pull = smooth(STAR_GLITTER_CATCH_FROM, STAR_GLITTER_CATCH_FROM + STAR_GLITTER_CATCH_RISE, burst);
  return pull * (1 - smooth(STAR_GLITTER_DOWN_FROM, 1, burst));
}

/** … und zeigt die Flocke dem Nachbarn: ab diesem Anteil des Zerplatzens (die Hand ist an der Brust) in so viel Anteil
 * die offene Hand zur Seite geschwenkt (Armwinkel, nach außen gedreht), den Kopf so weit (rad) mit zur Hand gedreht */
export const STAR_GLITTER_SHOW_FROM = 0.74;
export const STAR_GLITTER_SHOW_RISE = 0.06;
export const STAR_GLITTER_SHOW_ANGLE = 1.45;
export const STAR_GLITTER_SHOW_ROLL = 0.6;
export const STAR_GLITTER_SHOW_LOOK = 0.5;

/**
 * Flocke zeigen: die gefangene Hand (`starGlitterCatchAt`) öffnet sich und schwenkt zur Seite, zum Nachbarn – 0..1, bis
 * der Glitzer liegt (wie das Fangen), dann wieder herunter; sonst 0.
 */
export function starGlitterShowAt(burst: number): number {
  const open = smooth(STAR_GLITTER_SHOW_FROM, STAR_GLITTER_SHOW_FROM + STAR_GLITTER_SHOW_RISE, burst);
  return open * (1 - smooth(STAR_GLITTER_DOWN_FROM, 1, burst));
}

/** … und wer selbst keine Flocke zeigt (Handy in der Hand), beugt sich kurz danach zur gezeigten Flocke: so viel Anteil des
 * Zerplatzens später, in so viel Anteil vorgebeugt, so weit (m je m Höhe über der Hüfte) zur Mitte des Glitzers, dabei
 * so viel tiefer (Anteil davon) */
export const STAR_GLITTER_LEAN_LAG = 0.03;
export const STAR_GLITTER_LEAN_RISE = 0.06;
export const STAR_GLITTER_LEAN = 0.28;
export const STAR_GLITTER_LEAN_DIP = 0.35;

/**
 * Zur gezeigten Flocke beugen: die Nachbarn ohne Flocke (`starGlitterShowAt`) neigen sich kurz nach dem Zeigen zur Mitte
 * des Glitzers – 0..1, wieder zurück, wenn die Hände sinken; sonst 0.
 */
export function starGlitterLeanAt(burst: number): number {
  const from = STAR_GLITTER_SHOW_FROM + STAR_GLITTER_LEAN_LAG;
  return smooth(from, from + STAR_GLITTER_LEAN_RISE, burst) * (1 - smooth(STAR_GLITTER_DOWN_FROM, 1, burst));
}

/** … und fotografieren die Flocke dabei: in diesem Abschnitt des Zerplatzens blitzt jedes Display einmal auf – je Person
 * zu einem eigenen Zeitpunkt (Versatz bis STAR_GLITTER_SNAP_SPREAD des Abschnitts), so lange (Anteil des Abschnitts) */
export const STAR_GLITTER_SNAP_FROM = 0.8;
export const STAR_GLITTER_SNAP_TO = 0.95;
export const STAR_GLITTER_SNAP_SPREAD = 0.55;
export const STAR_GLITTER_SNAP_LEN = 0.45;

/**
 * Fortschritt des Fotografierens (als Uniform an den Shader): 0..1 im Abschnitt STAR_GLITTER_SNAP_FROM..TO, danach weiter
 * über 1 bis zum Ende des Zerplatzens (für den Blick aufs Display, `glitterSnapLook`), vorher 0
 */
export function starGlitterSnapAt(burst: number): number {
  if (burst <= STAR_GLITTER_SNAP_FROM || burst >= 1) return 0;
  return (burst - STAR_GLITTER_SNAP_FROM) / (STAR_GLITTER_SNAP_TO - STAR_GLITTER_SNAP_FROM);
}

/**
 * Blitz eines Displays (wie im Shader der Handys): `snap` aus `starGlitterSnapAt`, `own` 0..1 je Person – 0..1, sofort
 * hell und dann gleichmäßig abklingend, einmal je Person; sonst 0.
 */
export function glitterSnapFlash(snap: number, own: number): number {
  if (snap <= 0) return 0;
  const d = (snap - own * STAR_GLITTER_SNAP_SPREAD) / STAR_GLITTER_SNAP_LEN;
  return d <= 0 || d >= 1 ? 0 : 1 - d;
}

/** … nach dem eigenen Blitz schaut jeder aufs Display: in so viel (Anteil eines Blitzes) gesenkt, so weit (rad) nickt der
 * Kopf dafür nach vorn */
export const STAR_GLITTER_PEEK_RISE = 0.4;
export const STAR_GLITTER_PEEK = 0.35;

/**
 * Blick aufs Display nach dem eigenen Fotoblitz (`glitterSnapFlash`): 0..1, steigt nach dem Blitz an und bleibt, bis
 * das Vorbeugen endet (mit `lean` aus `starGlitterLeanAt` multipliziert, dort klingt er weich aus); sonst 0.
 */
export function glitterSnapLook(snap: number, own: number, lean: number): number {
  if (snap <= 0) return 0;
  const d = (snap - own * STAR_GLITTER_SNAP_SPREAD) / STAR_GLITTER_SNAP_LEN;
  const k = Math.max(0, Math.min(1, (d - 1) / STAR_GLITTER_PEEK_RISE));
  return k * k * (3 - 2 * k) * lean;
}

/**
 * Blick zum Stern: 0..1, ab den ersten Glitzerflocken auf Kopfhöhe hoch, nach den letzten wieder hinunter (kurz, mit
 * dem Glitzer verbunden, `starGlitterHeadsAt`).
 */
export function starGlitterLookAt(burst: number): number {
  const up = smooth(STAR_GLITTER_LAND_FROM, STAR_GLITTER_LAND_FROM + STAR_GLITTER_LOOK_RISE, burst);
  const down = smooth(STAR_GLITTER_DOWN_FROM, 1, burst);
  return up * (1 - down);
}

export function starGlitterHeadsAt(burst: number): number {
  return smooth(STAR_GLITTER_LAND_FROM, STAR_GLITTER_LAND_TO, burst);
}

/**
 * Strich `i` des zerfallenden Umrisses (`crumble` 0..1 aus `heartOutlineAt`): Versatz (m) nach unten und zur Seite –
 * jeder Funke etwas anders schnell (fester Zufall), zuerst langsam, dann fallend – und Länge (Anteil) des Strichs
 */
export function heartCrumble(i: number, crumble: number): { dx: number; dy: number; len: number } {
  if (crumble <= 0) return { dx: 0, dy: 0, len: 1 };
  const fall = crumble * crumble * (0.6 + 0.4 * sparkRand(i, 7)) + 0.15 * crumble * sparkRand(i, 8);
  const shrink = Math.min(1, crumble * 4);
  return {
    dx: (sparkRand(i, 9) - 0.5) * 2 * HEART_CRUMBLE_DRIFT * crumble,
    dy: -HEART_CRUMBLE_DROP * fall,
    len: 1 - (1 - HEART_CRUMBLE_DOT) * shrink * (2 - shrink),
  };
}

/** Umriss des Herzens als geschlossener Linienzug (Welt, m), `n` Punkte; `grow` vergrößert um die Mitte (Herzschlag) */
export function heartOutline(n: number, grow = 1): Array<[number, number, number]> {
  return Array.from({ length: n }, (_, i) => {
    const th = (i / n) * Math.PI * 2;
    const hx = 16 * Math.sin(th) ** 3;
    const hy = 13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th);
    return [
      SPARK_HEART_CENTER[0] + hx * SPARK_HEART_SCALE * grow,
      SPARK_HEART_CENTER[1] + hy * SPARK_HEART_SCALE * grow,
      SPARK_HEART_CENTER[2],
    ];
  });
}

/** Herzschlag 0..1 (Anteil `w` des Fensters bis Songende): ein kurzer Puls zwischen Schließen und Verglühen */
export function sparkPulseAt(w: number): number {
  const d = (w - SPARK_PULSE_AT) / SPARK_PULSE_WIDTH;
  return Math.abs(d) >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d);
}

/** Punkt `i` von `SPARK_COUNT` auf der Herzkurve (Welt, m; in der Ebene quer zur Bühne) */
export function sparkHeartPoint(i: number): { x: number; y: number; z: number } {
  const th = (i / SPARK_COUNT) * Math.PI * 2;
  const hx = 16 * Math.sin(th) ** 3;
  const hy = 13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th);
  return {
    x: SPARK_HEART_CENTER[0] + hx * SPARK_HEART_SCALE,
    y: SPARK_HEART_CENTER[1] + hy * SPARK_HEART_SCALE,
    z: SPARK_HEART_CENTER[2],
  };
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * Funke `i` aus den Händen unter dem Lichtfleck (`LASER_POINT`), `sinceMs` nach dem Zusammenfallen der Strahlen
 * (`leadCollapseAt`): startet versetzt an einer Hand rund um den Fleck (in Handhöhe), steigt auf, treibt leicht zur
 * Seite und flackert. Ist `windowMs` (Zeit bis Songende) bekannt, sammeln sich alle Funken danach über der Menge kurz zu
 * einem leuchtenden Herz (`sparkHeartPoint`, `heart` 0..1), das einmal schlägt (`pulse` 0..1, `sparkPulseAt`), und
 * verglühen bis zum Songende; sonst nach `SPARK_LIFE_MS`. `glow` 0..1,5 (im Herzschlag über 1; vor dem Start und danach
 * 0). Weltkoordinaten (m).
 */
export function spotSpark(
  i: number,
  sinceMs: number,
  windowMs?: number,
): { x: number; y: number; z: number; glow: number; heart: number; pulse: number } {
  const delay = sparkRand(i, 1) * 150 * Math.min(1, (windowMs ?? SPARK_LIFE_MS) / SPARK_LIFE_MS);
  const s = (sinceMs - delay) / 1000;
  const a = sparkRand(i, 2) * Math.PI * 2;
  const r = 0.4 + sparkRand(i, 3) * 1.3;
  let x = LASER_POINT[0] + Math.cos(a) * r + (sparkRand(i, 4) - 0.5) * 0.6 * Math.max(s, 0);
  let z = LASER_POINT[2] + Math.sin(a) * r;
  let y = 1.95 + (1.6 + sparkRand(i, 5)) * Math.max(s, 0);
  const flicker = 0.65 + 0.35 * Math.sin(sinceMs * 0.05 + i * 2.3);
  if (windowMs && windowMs > 0) {
    const w = sinceMs / windowMs;
    if (sinceMs < delay || w >= 1) return { x, y, z, glow: 0, heart: 0, pulse: 0 };
    const heart = smooth(SPARK_HEART_FROM, SPARK_HEART_SHUT, w);
    // geschlossen schlägt das Herz einmal: kurz größer (um seine Mitte) und heller
    const pulse = sparkPulseAt(w);
    const q = sparkHeartPoint(i);
    const grow = 1 + SPARK_PULSE_GROW * pulse;
    const p = {
      x: SPARK_HEART_CENTER[0] + (q.x - SPARK_HEART_CENTER[0]) * grow,
      y: SPARK_HEART_CENTER[1] + (q.y - SPARK_HEART_CENTER[1]) * grow,
      z: q.z,
    };
    x += (p.x - x) * heart;
    y += (p.y - y) * heart;
    z += (p.z - z) * heart;
    // im Herz ruhiger und heller, dann verglühen alle zugleich
    const calm = Math.min(1, (flicker + (1 - flicker) * heart) * (1 + 0.3 * heart));
    const glow = Math.min(1.5, calm * (1 + 0.5 * pulse)) * (1 - smooth(SPARK_FADE_FROM, SPARK_FADE_TO, w));
    return { x, y, z, glow, heart, pulse };
  }
  const life = (sinceMs - delay) / SPARK_LIFE_MS;
  if (life < 0 || life >= 1) return { x, y, z, glow: 0, heart: 0, pulse: 0 };
  return { x, y, z, glow: (1 - life) * flicker, heart: 0, pulse: 0 };
}

/** Der Rahmen blitzt auf, sobald er sich schließt (Songzeit): zwei Schläge vor Schluss */
export function leadFlashMs(c: Pick<Choreography, "durationMs" | "beatMs" | "barMs">): number {
  return (c.durationMs ?? 0) - (FRAME_FROM_BEATS - FRAME_DRAW_BEATS) * c.beatMs;
}

/**
 * Schwenk des Fächers: steht beim Öffnen links (−1) und zieht bis `endMs` (dann fallen die Strahlen zusammen) weich
 * nach rechts (1) über die Menge
 */
export function leadSweepAt(flashAt: number, endMs: number, t: number): number {
  const open = flashAt + FAN_AFTER_MS + FAN_OPEN_MS;
  const u = Math.max(0, Math.min(1, (t - open) / Math.max(endMs - open, 1)));
  return -1 + 2 * u * u * (3 - 2 * u);
}

/** Fächer zum Applaus: so lange (ms) nach dem Aufblitzen setzt er ein, in so vielen ms ist er ganz offen */
export const FAN_AFTER_MS = 90;
export const FAN_OPEN_MS = 260;
/**
 * Lage der Strahlen im Fächer (rad, Drehung an der Traverse): `tilt` nach vorn übers Publikum (der Strahl zeigt
 * sonst senkrecht nach unten), `spread` seitlich für den äußersten Strahl (die anderen gleichmäßig dazwischen)
 */
export const LASER_FAN = { tilt: 1.2, spread: 1.05, sweep: 0.4 } as const;

/** Wie weit die Strahlen nach dem Aufblitzen (`flashAt`, Songzeit) übers Publikum gefächert sind: 0..1, weich */
export function leadFanAt(flashAt: number, t: number): number {
  const u = Math.max(0, Math.min(1, (t - flashAt - FAN_AFTER_MS) / FAN_OPEN_MS));
  return u * u * (3 - 2 * u);
}

/** Aufblitzen des Rahmens, sobald er sich schließt: klingt mit dieser Zeitkonstante ab (ms) */
export const FRAME_FLASH_MS = 220;

/** Rahmen um den Namen: so viele Schläge vor Songende begonnen, in so vielen gezeichnet; so viel Luft (m) um Schrift und „!“ */
export const FRAME_FROM_BEATS = 6.5;
export const FRAME_DRAW_BEATS = 1.5;
export const FRAME_PAD_X = 0.25;
export const FRAME_PAD_Y = 0.15;

/**
 * Zum Songende umrahmen die Laser den Namen des Leads: ein Rechteck um die Schrift (Mitte im Ursprung, `width` ×
 * `height` m) und, wenn es dasteht, das Ausrufezeichen rechts dahinter (bis `bangRight` m rechts der Mitte).
 * Linienzug in Metern, oben links begonnen, im Uhrzeigersinn.
 */
export function leadFrameSegs(width: number, height: number, bangRight: number | null): Seg[] {
  const left = -width / 2 - FRAME_PAD_X;
  const right = Math.max(width / 2, bangRight ?? -Infinity) + FRAME_PAD_X;
  const half = height / 2 + FRAME_PAD_Y;
  return [
    [left, half, right, half],
    [right, half, right, -half],
    [right, -half, left, -half],
    [left, -half, left, half],
  ];
}

/** Laser schreiben den Titel: an, ohne Drehung, so hell wie der Titel (über dem, was der Refrain ohnehin zeigt) */
export function withLaserTitle(lf: LightFrame, title: LaserWriting | null): LightFrame {
  if (!title) return lf;
  return {
    ...lf,
    lasers: {
      ...lf.lasers,
      on: true,
      rotation: 0,
      intensity: Math.max(lf.lasers.intensity, title.level),
      // Stern über dem Gerufenen und Ausrufezeichen bleiben neben dem Namen des Leads stehen
      figure: besideWriting(lf.lasers.figure?.digit) ? lf.lasers.figure! : null,
      title,
    },
  };
}

/** Spot im Break: heller und warmweiß statt in der Sängerfarbe – alle Augen auf den Lead */
export const spotInPause = (intensity: number, color: string, hold: number) =>
  hold <= 0
    ? { intensity, color }
    : { intensity: intensity * (1 + 0.5 * Math.min(1, hold)), color: mixHex(color, WARM_WHITE, 0.7 * Math.min(1, hold)) };
