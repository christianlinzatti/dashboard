import { djRemix } from "@/lib/song-context/remix";
import { duellAt, duellLights, duellTogetherSinceMs } from "./duell";
import { HANDSCHRIFT_GOBOS, monochrome } from "./handschrift";
import { ersteFarbe, FAMILIE, lichtFarben, lichtStilOf, type LichtStil } from "./licht-stil";
import { countdownAt } from "@/lib/dance/pauses";
import type { Choreography } from "@/lib/dance/typen";
import { exitAt, phraseIndexAt, taktVon } from "@/lib/dance/zeit";
import type { SongStatic } from "@/lib/song-context/schema";
import { climaxAt } from "./climax";
import { crowdProfile } from "./crowd";
import { showArcAt } from "./show-arc";
import { signatureAt, trussOffsetAt } from "./signature";
import { RUHE_GLEITEN, RUHE_KEIN_STROBE } from "./zurueckhaltung";
import { buildAt } from "./staging";
import { aufbauFlackern, bildSchlaege, lichtTempo, ZITTERN } from "./licht-tempo";
import { mixHex } from "./time-of-day";
import { lightsThrough, transitionAt } from "./transition";
import { finaleLicht } from "./abendfinale";
import { halbzeitLicht } from "./halbzeit";
import { eroeffnungsLicht } from "./eroeffnung";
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
import { aimAt, ease, goboAt, isElectronic, pulseDepth, temperatureTint, WARM_WHITE, type Motion } from "./head-motion";
import type { SectionKind } from "@/lib/song-context/basis";
import type { LightScene, HeadState, LightFrame } from "@/lib/stage/typen";
import { knallSeitMs, uebergabeLights } from "./uebergabe";
import { withPause, withSurgeFlash } from "@/lib/stage/licht-momente";

/** Danke-Licht beim Applaus am Songende: warmes Weiß-Orange auf Bühne, Publikum und Lampen im Raum */
export const APPLAUSE_WARM = "#ffb066";
export const APPLAUSE_BASE = "#ff7a2e";
/** Feuerzeug-Glut für die Lampen im Raum (Balladen) */
const LIGHTER_GLOW = "#ffa040";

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
                    halbzeitLicht(finaleLicht(eroeffnungsLicht(vorspannLights(lf, vorspannAt(c, t)), c, t), c, t), c, t),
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
const leuchtShow = (lf: LightFrame, c: Choreography, t: number) =>
  // … und zuletzt die Übergabe von Song zu Song: fast dunkel bis zum Einsatz, dann ein Blitz
  withSurgeFlash(uebergabeLights(withSurgeFlash(lf, leuchtBackMs(c, t), c.beatMs), c, t), knallSeitMs(c, t), c.beatMs);

/**
 * Im Stille-Takt vor einem Einsatz (Fassung „stille“): die Songzeit, bei der das Licht stehen bleibt – der Höhepunkt
 * des Pulses auf dem letzten Schlag davor –, sonst null
 */
export function stillAt(c: Pick<Choreography, "climaxes" | "bpm" | "barMs" | "beatMs">, t: number): number | null {
  const k = climaxAt(c.climaxes ?? [], t, c.barMs);
  if (k?.phase !== "blackout" || k.cue !== "stille") return null;
  return t - k.beats * c.beatMs - ((1 - PULSE_ATTACK) * c.beatMs) / lichtTempo(c);
}

/** Licht von hinten (Fassung „gegenlicht“): warmes Weiß der Wand, damit die Band als Silhouette davor steht */
export const BACKLIGHT = "#ffe2b8";

/**
 * Helligkeit der Wand im Gegenlicht: über dem üblichen Höchstwert 1 – im ruhigen Wandmodus leuchtet sie sonst nur halb
 * (StageSet), das Gegenlicht soll die Band aber als Silhouette vor eine helle Fläche stellen
 */
const BACKLIGHT_LEVEL = 3;
/** so viel der Abdunklung über dem Bild (Blackout-Schleier) weicht im Gegenlicht */
export const BACKLIGHT_VEIL = 0.45;

/** Gegenlicht im Takt vor dem Einsatz: im letzten Schlag schlägt die Wand voll ein und klingt leicht ab (0..1), sonst 0 */
export function backlightAt(c: Pick<Choreography, "climaxes" | "barMs" | "beatMs">, t: number): number {
  const k = climaxAt(c.climaxes ?? [], t, c.barMs);
  const letzter = taktVon(c) - 1;
  if (k?.phase !== "blackout" || k.cue !== "gegenlicht" || k.beats < letzter) return 0;
  return 1 - 0.25 * (k.beats - letzter);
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

  // gezählte Schläge des Songs und die des Lichts: in sehr schnellen Songs läuft es im halben Tempo (lib/stage/licht-tempo.ts)
  const schlaege = (t - (input.anchorMs ?? 0)) / c.beatMs;
  const tempo = lichtTempo(c);
  const beats = schlaege * tempo;
  const beatPhase = ((beats % 1) + 1) % 1;
  const takt = taktVon(c);
  const bar = Math.floor(beats / takt);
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
  const inBar = beats / takt - bar;
  const fade = ease(inBar / COLOR_FADE);
  const barColor = fade >= 1 ? colorOf(bar) : mixHex(colorOf(bar - 1), colorOf(bar), fade);
  // Handschrift „ruhig“: alle Köpfe in derselben Farbe
  const alt = monochrome(c.handschrift) ? barColor : fade >= 1 ? colorOf(bar + 1) : mixHex(colorOf(bar), colorOf(bar + 1), fade);

  // Aufbau: das Licht schlägt dichter, zittert immer schneller und wird heller
  const flackern = aufbauFlackern(schlaege, build, c.beatMs);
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
        motion === "positionen" ? bildSchlaege(prof.period * familie.tempo, c.beatMs / tempo) : prof.period * familie.tempo,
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
        // alle Kegel schwenken zur Bühnenmitte und blitzen immer dichter
        return {
          pan: pan * (1 - build),
          tilt: tilt + (0.5 - tilt) * build,
          color,
          intensity:
            Math.min(1, (0.3 + 0.7 * build) * (0.45 + (0.55 - ZITTERN) * flackern.schlag + ZITTERN * flackern.zittern)) *
            (input.headLevel ?? 1),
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
        ((change.last - (input.anchorMs ?? 0)) / c.beatMs) * tempo,
      );
      out = out.map((h, i) => blendHead(from[i]!, h, w));
    }
  }

  // Strobe: nur bei Drops, ein Blitz pro Schlag, bei sehr schnellen Songs jeder zweite, im Walzer nur die Eins (Fotosensitivität)
  const fast = 60_000 / c.beatMs > 150;
  const jeder = fast ? (takt === 3 ? 3 : 2) : 1;
  // beim Einsatz und beim gehörten Drop zählen die Schläge ab dort (Blitz genau auf „1“) – dieselben wie bei den Blindern, sonst
  // blitzten beide im Wechsel und doch auf jedem Schlag
  const sinceHit = climax?.phase === "hit" ? climax.beats : micDrop ? (t - input.dropMs!) / c.beatMs : -1;
  const schlag = sinceHit < 0 ? schlaege : sinceHit;
  const flashPhase = ((schlag % 1) + 1) % 1;
  const flashBeat = Math.floor(schlag) % jeder === 0;
  const strobe =
    inDrop && input.strobeAllowed && ruhe < RUHE_KEIN_STROBE && flashBeat && flashPhase < 0.12 ? 1 - flashPhase / 0.12 : 0;

  // Blinder: beim Einsatz voll an, klingen über den Schlag ab; mit Strobe-Erlaubnis auf jedem Schlag des Einsatztakts,
  // sonst nur ein einziges Aufleuchten auf der „1“ (langsamer als ein Blitz, aber trotzdem schonend)
  // Bei schnellen Songs wie das Strobe auf jedem zweiten: nie mehr als drei Blitze je Sekunde
  const blinders =
    sinceHit < 0 || sinceHit >= 4
      ? 0
      : input.strobeAllowed
        ? Math.floor(sinceHit) % jeder === 0
          ? Math.pow(1 - (sinceHit % 1), 1.6) * (1 - sinceHit / 6)
          : 0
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
                ? (0.25 + 0.75 * build) * (0.4 + (0.6 - ZITTERN) * flackern.schlag + ZITTERN * flackern.zittern)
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
    // Aufbau: Lampen im Raum werden heller und schlagen im selben Raster mit
    if (scene === "aufbau")
      return { base: pal.dominant, accent: barColor, brightness: 0.3 + 0.6 * build, pulse: flackern.schlag, chase: -1 };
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

/** Spot im Break: heller und warmweiß statt in der Sängerfarbe – alle Augen auf den Lead */
export const spotInPause = (intensity: number, color: string, hold: number) =>
  hold <= 0
    ? { intensity, color }
    : { intensity: intensity * (1 + 0.5 * Math.min(1, hold)), color: mixHex(color, WARM_WHITE, 0.7 * Math.min(1, hold)) };
