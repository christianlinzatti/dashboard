import type { Choreography } from "@/lib/dance/typen";
import { nodShape, type HeardDrums } from "@/lib/stage/musiker/raster";
import { phraseIndexAt } from "@/lib/dance/zeit";
import { bandSaluteWindow } from "@/lib/dance/gestures";
import { VIBRATO_BEATS } from "@/lib/stage/musiker/saiten";
import { KIT } from "@/lib/stage/musiker/schlagzeug-teile";

/**
 * Der letzte Ton: Schlussbecken abstoppen, Nicken in die Band, Stöcke kreuzen und auf die Snare legen.
 */

/** Abstoppen: so kurz (Schläge) vor dem Break darf der Crash liegen, damit der Schlagzeuger ihn mit der Hand stoppt */
export const CHOKE_BEATS = 1;

/** Abstoppen: die Hand greift so weit vor dem Schlagpunkt an den Beckenrand (m, zum Publikum hin) */
export const CHOKE_GRIP = 0.05;

/** Letzter Crash bis `ms`: gehört (Mikrofon) oder nach dem Raster (Phrasenbeginn, im Refrain alle vier Takte) */
export function lastCrashMs(c: Choreography, ms: number, heard?: HeardDrums | null): number | null {
  if (heard) return heard.crash != null && heard.crash <= ms ? heard.crash : null;
  const p = c.phrases[phraseIndexAt(c, ms)];
  if (!p || p.energy <= 0) return null;
  for (let bar = Math.floor((ms - p.startMs) / c.barMs); bar >= 0; bar--)
    if (bar === 0 || (p.section === "chorus" && bar % 4 === 0)) return p.startMs + bar * c.barMs;
  return null;
}

/**
 * Abgestoppter Crash: setzt höchstens einen Schlag nach einem Crash ein Break ein (`pauseFromMs`), greift der
 * Schlagzeuger das Becken mit der linken Hand – es verstummt sofort, solange der Break dauert.
 */
export function chokeAt(
  c: Choreography,
  t: number,
  heard: HeardDrums | null | undefined,
  pauseFromMs: number | null | undefined,
): boolean {
  if (pauseFromMs == null || t < pauseFromMs) return false;
  const crash = lastCrashMs(c, pauseFromMs, heard);
  return crash !== null && pauseFromMs - crash <= CHOKE_BEATS * c.beatMs;
}

/** Schlussbecken: so viele Schläge holt der Stock aus, so lange schwingt das Becken nach dem Schlag, bevor die Hand greift */
export const FINAL_CRASH_SWING_BEATS = 0.5;

export const FINAL_CRASH_RING_BEATS = 0.75;

/**
 * Letzter Ton: der Schlagzeuger schlägt mit links ein letztes Mal das Crash, lässt es kurz schwingen und stoppt es dann
 * mit der Hand ab – während Gitarre (Vibrato, `guitarVibratoAt`) und Bass (Regler, `bassVolumeAt`) verklingen. `hitAt`
 * Songzeit des Schlags; `lift` 0..1 (Stock über dem Becken, 0 = auf dem Becken); `ring` 0..1 (Becken schwingt und
 * leuchtet); `held` die Hand hält den Rand. Bleibt die Band am Platz: nach dem Abschiedsgruß bis zum Hochreißen
 * (`curtainRaiseAt`); geht sie in die Reihe (`joins`): vor dem Gruß. Sonst null.
 */
export function finalChokeAt(
  c: Choreography,
  t: number,
  joins: boolean,
): { hitAt: number; lift: number; ring: number; held: boolean } | null {
  const span = finalChokeSpan(c, joins);
  if (!span || t >= (c.durationMs ?? 0)) return null;
  const b = c.beatMs;
  const { from, until, hitAt } = span;
  if (t < from || t >= until) return null;
  if (t < hitAt) return { hitAt, lift: (hitAt - t) / (FINAL_CRASH_SWING_BEATS * b), ring: 0, held: false };
  const since = t - hitAt;
  const ringMs = FINAL_CRASH_RING_BEATS * b;
  if (since < ringMs) return { hitAt, lift: 0.6 * Math.min(1, since / (0.25 * b)), ring: Math.exp(-since / ringMs), held: false };
  return { hitAt, lift: 0, ring: 0, held: true };
}

/** Zeitraum des Schlussbeckens (`finalChokeAt`): Ausholen ab `from`, Schlag `hitAt`, Hand am Rand bis `until` */
function finalChokeSpan(c: Choreography, joins: boolean): { from: number; until: number; hitAt: number } | null {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs) return null;
  const b = c.beatMs;
  const from = joins ? win[0] - VIBRATO_BEATS * b : win[1];
  return { from, until: joins ? win[0] : c.durationMs - 0.75 * b, hitAt: from + FINAL_CRASH_SWING_BEATS * b };
}

/** Nicken nach dem Abstoppen: so weit (rad) dreht der Schlagzeuger den Kopf, so tief nickt er, so lange je Musiker (Schläge) */
export const DRUMMER_NOD_TURN = 0.6;

export const DRUMMER_NOD_DIP = 0.3;

const DRUMMER_NOD_BEATS = 0.75;

/** Gitarrist und Bassist nicken zurück: so viel (Anteil eines Nickens) nach dem Schlagzeuger, so weit über die Schulter (rad) */
const NOD_BACK_DELAY = 0.35;

export const NOD_BACK_TURN = 0.9;

/** … danach bleibt so viel Zeit (Schläge), bis sie wieder Rücken an Rücken stehen */
const NOD_RETURN_BEATS = 0.6;

/** Zum Abschluss des Zurücknickens: den Hals des Instruments kurz anheben – ab diesem Anteil des Nickens, so lange (Anteil) */
const NECK_LIFT_FROM = 0.55;

const NECK_LIFT_LEN = 0.7;

/** … so weit (Anteil des Hochreckens beim Abschiedsgruß) */
export const NECK_LIFT = 0.35;

/** Antwort des Schlagzeugers auf den gehobenen Bass: Stöcke gekreuzt hoch – ab diesem Anteil des Nickens, so lange (Anteil) */
const STICKS_CROSS_FROM = 2.2;

const STICKS_CROSS_LEN = 1;

/** … dabei leuchtet das abgestoppte Crash noch einmal so hell auf (Anteil des Leuchtens beim Schlag) */
export const CROSS_CRASH_GLOW = 0.8;

/**
 * Zeitraum des Nickens: ab dem Abstoppen (`start`), Länge eines Nickens (`len`, ms), Ende der Antworten (`done`). Das
 * Nicken des Schlagzeugers und das Zurücknicken müssen samt Rückweg vor das Ende des Beckens passen – sonst gestaucht,
 * ohne Zeit dafür null.
 */
export function nodSpan(c: Choreography, joins: boolean): { start: number; len: number; done: number } | null {
  const span = finalChokeSpan(c, joins);
  if (!span) return null;
  const b = c.beatMs;
  const start = span.hitAt + FINAL_CRASH_RING_BEATS * b;
  // der Bassist nickt als Letzter (ab 1 + Verzögerung) und hebt danach noch den Hals seines Basses
  const lastNod = 1 + NOD_BACK_DELAY + NECK_LIFT_FROM + NECK_LIFT_LEN;
  // die gekreuzten Stöcke des Schlagzeugers dürfen in den Rückweg der beiden fallen, müssen aber vor dem Ende passen
  const len = Math.min(
    DRUMMER_NOD_BEATS * b,
    (span.until - start - NOD_RETURN_BEATS * b) / lastNod,
    (span.until - start) / (STICKS_CROSS_FROM + STICKS_CROSS_LEN),
  );
  if (len <= 0) return null;
  return { start, len, done: start + lastNod * len };
}

/**
 * Nach dem Abstoppen des Schlussbeckens (`finalChokeAt`, Hand am Rand) nickt der Schlagzeuger erst dem Gitarristen
 * (links, `look` −1), dann dem Bassisten (rechts, `look` +1) kurz zu: Kopf hin, kleines Nicken (`nod` 0..1), zurück.
 * Passt die Zeit bis zum Ende des Beckens nicht, wird beides gestaucht. Sonst 0.
 */
export function drummerNodAt(c: Choreography, t: number, joins: boolean): { look: number; nod: number } {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return { look: 0, nod: 0 };
  const k = (t - span.start) / span.len;
  return k < 1 ? nodShape(k, -1) : nodShape(k - 1, 1);
}

/**
 * Gitarrist und Bassist nicken dem Schlagzeuger zurück, jeder kurz nach seinem Nicken (`drummerNodAt`): Blick über die
 * Schulter nach hinten zum Schlagzeug (`look`: Gitarrist −1 über die rechte, Bassist +1 über die linke Schulter, als
 * Drehung wie `rotation.y`) und ein kleines Nicken. Sonst 0.
 */
export function nodBackAt(c: Choreography, t: number, joins: boolean, role: "gitarre" | "bass"): { look: number; nod: number } {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return { look: 0, nod: 0 };
  const k = (t - span.start) / span.len - NOD_BACK_DELAY - (role === "bass" ? 1 : 0);
  return nodShape(k, role === "gitarre" ? -1 : 1);
}

/**
 * Zum Abschluss des Zurücknickens (`nodBackAt`) heben Gitarrist und Bassist den Hals ihres Instruments kurz zum
 * Schlagzeuger an: 0..1 (hin und zurück), noch bevor sie wieder Rücken an Rücken stehen. Sonst 0.
 */
export function neckLiftAt(c: Choreography, t: number, joins: boolean, role: "gitarre" | "bass"): number {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return 0;
  const k = (t - span.start) / span.len - NOD_BACK_DELAY - (role === "bass" ? 1 : 0) - NECK_LIFT_FROM;
  const u = k / NECK_LIFT_LEN;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/**
 * Antwort auf den gehobenen Hals des Basses (`neckLiftAt`): der Schlagzeuger hält beide Stöcke kurz über dem Kopf
 * gekreuzt hoch – 0..1 (hin und zurück, wie das Kreuzen beim Abschiedsgruß), auf dem Rückweg legt er sie quer über die
 * Snare (`sticksRestAt`), danach greift die Hand wieder das Becken. Sonst 0.
 */
export function sticksCrossAt(c: Choreography, t: number, joins: boolean): number {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return 0;
  const u = ((t - span.start) / span.len - STICKS_CROSS_FROM) / STICKS_CROSS_LEN;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/** Stöcke ablegen: so lange (Anteil eines Nickens) nach dem Kreuzen kehrt die Hand ohne Stock zurück zum Becken */
const STICKS_REST_RELEASE = 0.6;

/** … auf dem Rückweg klopft die rechte Hand einmal flach auf die liegenden Stöcke (das Schlussbecken klingt nicht lange
 * genug, um erst ganz zurückzukehren): ab so viel (Anteil eines Nickens) nach dem Kreuzen, so lange, die Hand liegt so
 * hoch (m) über der Kreuzung auf */
const STICKS_REST_TAP_FROM = 0.12;

const STICKS_REST_TAP_LEN = 0.36;

export const STICKS_REST_TAP_HEIGHT = 0.05;

/** … unter dem Klaps hüpfen die liegenden Stöcke so hoch (m), ab dem Aufliegen der Hand so lange (Anteil eines Nickens) */
export const STICKS_HOP_HEIGHT = 0.025;

const STICKS_HOP_LEN = 0.16;

/** … so weit (m) liegen Griff und Spitze von der Snare-Mitte entfernt (quer, zum Schlagzeuger hin bzw. von ihm weg) */
const REST_HALF = 0.125;

/**
 * Nach den gekreuzten Stöcken (`sticksCrossAt`): statt sie wieder zum Spielen zu senken, legt der Schlagzeuger sie in der
 * zweiten Hälfte des Kreuzens gekreuzt quer über die Snare (`lay` 0..1) und nimmt danach die Hände ohne Stöcke zurück
 * (`release` 0..1) – die Stöcke bleiben liegen, solange das Schlussbecken gehalten wird. Auf dem Rückweg klopft die
 * rechte Hand einmal flach auf die Kreuzung (`tap` 0..1, aufgelegt bei 1), die Stöcke hüpfen darunter kurz auf dem Fell
 * (`hop` 0..1). Sonst null.
 */
export function sticksRestAt(
  c: Choreography,
  t: number,
  joins: boolean,
): { lay: number; release: number; tap: number; hop: number } | null {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return null;
  const u = ((t - span.start) / span.len - STICKS_CROSS_FROM) / STICKS_CROSS_LEN;
  if (u <= 0.5) return null;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const after = (u - 1) * STICKS_CROSS_LEN;
  const k = (after - STICKS_REST_TAP_FROM) / STICKS_REST_TAP_LEN;
  const h = (after - STICKS_REST_TAP_FROM - STICKS_REST_TAP_LEN / 2) / STICKS_HOP_LEN;
  return {
    lay: ease((u - 0.5) / 0.5),
    release: ease(after / STICKS_REST_RELEASE),
    tap: k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * k),
    hop: h <= 0 || h >= 1 ? 0 : Math.sin(Math.PI * h),
  };
}

/** Klaps auf die liegenden Stöcke: die Snare-Teppiche rasseln mit – das Fell zittert so schnell (Hz), so weit (m), und
 * klingt in so vielen ms ab */
const SNARE_RATTLE_HZ = 38;

export const SNARE_RATTLE_DEPTH = 0.004;

const SNARE_RATTLE_DECAY_MS = 45;

/**
 * Unter dem Klaps der flachen Hand (`sticksRestAt`.tap am stärksten) zittert das Snare-Fell kurz, die Teppiche rasseln:
 * Auslenkung −1..1 (Anteil von SNARE_RATTLE_DEPTH, aus der Songzeit), abklingend; nur solange das Schlussbecken klingt,
 * sonst 0.
 */
export function snareRattleAt(c: Choreography, t: number, joins: boolean): number {
  const at = restTapAt(c, t, joins);
  if (at === null) return 0;
  return Math.exp(-(t - at) / SNARE_RATTLE_DECAY_MS) * Math.sin((2 * Math.PI * SNARE_RATTLE_HZ * (t - at)) / 1000 + Math.PI / 2);
}

/** Songzeit des Klapses auf die liegenden Stöcke (Hand aufgelegt), falls er schon war und das Schlussbecken noch gehalten wird */
function restTapAt(c: Choreography, t: number, joins: boolean): number | null {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return null;
  const at = span.start + (STICKS_CROSS_FROM + STICKS_CROSS_LEN + STICKS_REST_TAP_FROM + STICKS_REST_TAP_LEN / 2) * span.len;
  return t < at ? null : at;
}

/** … und das gehaltene Schlussbecken zittert leise nach: so weit (rad), so schnell (Hz), klingt in so vielen ms ab */
export const CRASH_SHIVER_ANGLE = 0.035;

export const CRASH_SHIVER_HZ = 11;

const CRASH_SHIVER_DECAY_MS = 110;

/**
 * Klaps auf die liegenden Stöcke (wie `snareRattleAt`): das Crash unter der haltenden Hand zittert leise mit – Auslenkung
 * −1..1 (Anteil von CRASH_SHIVER_ANGLE, aus der Songzeit), langsamer und länger als die Teppiche; sonst 0.
 */
export function crashShiverAt(c: Choreography, t: number, joins: boolean): number {
  const at = restTapAt(c, t, joins);
  if (at === null) return 0;
  return Math.exp(-(t - at) / CRASH_SHIVER_DECAY_MS) * Math.sin((2 * Math.PI * CRASH_SHIVER_HZ * (t - at)) / 1000);
}

/** Snare unter den abgelegten Stöcken: so hell glimmt das Fell auf (Anteil eines Treffers), so schnell (ms) verklingt es */
export const SNARE_REST_GLOW = 0.55;

const SNARE_REST_DECAY_MS = 220;

/**
 * Sobald die Stöcke ganz auf der Snare liegen (`sticksRestAt`, Ende des Kreuzens), glimmt das Fell kurz auf und
 * verklingt: 0..SNARE_REST_GLOW, nur solange das Schlussbecken gehalten wird; sonst 0.
 */
export function snareRestGlowAt(c: Choreography, t: number, joins: boolean): number {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return 0;
  const at = span.start + (STICKS_CROSS_FROM + STICKS_CROSS_LEN) * span.len;
  return t < at ? 0 : SNARE_REST_GLOW * Math.exp(-(t - at) / SNARE_REST_DECAY_MS);
}

/**
 * Abgelegter Stock der Hand auf Seite `side` (Figur-Raum wie `KIT`: −1 die Hand bei −x, +1 bei +x): Griff (`butt`) am
 * Rand der Snare zum Schlagzeuger hin auf seiner Seite, Spitze (`tip`) schräg gegenüber – beide zusammen ein flaches X
 * auf dem Fell, der Stock der +x-Hand eine Stockdicke höher (er liegt oben)
 */
export function snareRestPose(side: number): { butt: [number, number, number]; tip: [number, number, number] } {
  const s = KIT.snare;
  const y = s.y + s.h / 2 + 0.012 + (side > 0 ? 0.014 : 0);
  return {
    butt: [s.x + side * REST_HALF, y, s.z - REST_HALF],
    tip: [s.x - side * REST_HALF, y, s.z + REST_HALF],
  };
}

/** Tom-Ringe beim Kreuzen der Stöcke: so hell glimmen sie auf (Anteil des Leuchtens beim Treffer) … */
export const CROSS_TOM_GLOW = 0.7;

/** … nacheinander Hängetom 1, Hängetom 2, Standtom – jeder so lange (Anteil des Kreuzens), wie ein kleines Echo des Fills */
const CROSS_TOM_LEN = 0.5;

/**
 * Tom-Ringe glimmen beim Kreuzen der Stöcke mit: einer nach dem anderen (wie ein Fill über die Toms), gleich verteilt
 * über die Zeit des Kreuzens. Werte 0..CROSS_TOM_GLOW für [Hängetom 1, Hängetom 2, Standtom]; ohne Kreuzen null.
 */
export function crossTomsAt(c: Choreography, t: number, joins: boolean): [number, number, number] {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return [0, 0, 0];
  const u = ((t - span.start) / span.len - STICKS_CROSS_FROM) / STICKS_CROSS_LEN;
  if (u <= 0 || u >= 1) return [0, 0, 0];
  const step = (1 - CROSS_TOM_LEN) / 2;
  const glow = (k: number) => {
    const v = (u - k * step) / CROSS_TOM_LEN;
    return v <= 0 || v >= 1 ? 0 : CROSS_TOM_GLOW * Math.sin(Math.PI * v);
  };
  return [glow(0), glow(1), glow(2)];
}

/** Letzter leiser Puls der Bassdrum, wenn die Stöcke ganz gekreuzt sind: so stark (Anteil eines Schlags), so schnell verklingt er (ms) */
export const FINAL_KICK = 0.45;

const FINAL_KICK_DECAY_MS = 160;

/**
 * Bassdrum zum Abschluss: im Moment, in dem die Stöcke ganz gekreuzt über dem Kopf sind (Mitte von `sticksCrossAt`),
 * tritt der Schlagzeuger ein letztes Mal leise – Fell glimmt auf, Schlägel geht halb ans Fell, dann verklingt beides.
 * 0..FINAL_KICK, nur solange das Schlussbecken gehalten wird; sonst 0.
 */
export function finalKickAt(c: Choreography, t: number, joins: boolean): number {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return 0;
  const at = span.start + (STICKS_CROSS_FROM + STICKS_CROSS_LEN / 2) * span.len;
  return t < at ? 0 : FINAL_KICK * Math.exp(-(t - at) / FINAL_KICK_DECAY_MS);
}
