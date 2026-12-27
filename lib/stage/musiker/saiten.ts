import type { Takt } from "@/lib/song-context/takt";
import type { Choreography } from "@/lib/dance/typen";
import { bandSaluteWindow } from "@/lib/dance/gestures";

/**
 * Gitarre und Bass: Griffe, Zupfen, Vibrato und das Zudrehen am Schluss.
 */

export type FingerName = "Thumb" | "Index" | "Middle" | "Ring" | "Little";

/**
 * Zählen mit den Fingern (wie man es von vorn sieht): Zeigefinger für 1, dazu Mittelfinger für 2 und Ringfinger für 3;
 * Daumen und die übrigen Finger zur Faust gebeugt (0 = gestreckt, 1 = gebeugt)
 */
export function countFingers(count: 1 | 2 | 3): Record<FingerName, number> {
  return { Thumb: 1, Index: 0, Middle: count >= 2 ? 0 : 1, Ring: count >= 3 ? 0 : 1, Little: 1 };
}

/** Zeigen: nur der Zeigefinger gestreckt (wie die „1“) */
export const POINT_FINGERS: Readonly<Record<FingerName, number>> = countFingers(1);

/**
 * Griffe der Gitarre (0 = gestreckt, 1 = gebeugt), je Lage einer: die Finger drücken unterschiedlich tief auf die
 * Saiten, freie Finger bleiben angehoben, der Daumen liegt halb gebeugt hinter dem Hals. Der zweite ist ein Barré.
 */
export const GUITAR_CHORDS: ReadonlyArray<Readonly<Record<FingerName, number>>> = [
  { Thumb: 0.5, Index: 0.75, Middle: 0.6, Ring: 0.6, Little: 0.25 },
  { Thumb: 0.5, Index: 0.45, Middle: 0.85, Ring: 0.85, Little: 0.85 },
  { Thumb: 0.5, Index: 0.65, Middle: 0.8, Ring: 0.3, Little: 0.3 },
  { Thumb: 0.5, Index: 0.7, Middle: 0.3, Ring: 0.8, Little: 0.75 },
];

/** Griffwechsel: so lange (ms) gleiten die Finger vom alten in den neuen Griff */
export const CHORD_CHANGE_MS = 140;

/** so viele Schläge hält die Greifhand eine Lage und einen Griff (zwei Takte, im Walzer 6) */
export const CHORD_BEATS = 8;
const griffBeats = (takt: Takt) => (CHORD_BEATS * takt) / 4;

/** Lage am Hals (0..1, Anteil der Halslänge) und Griff (Index in GUITAR_CHORDS) zum Schlag `beats` */
export const chordIndexAt = (beats: number, takt: Takt = 4) =>
  (((Math.floor(beats / griffBeats(takt)) % 4) + 4) % 4) as 0 | 1 | 2 | 3;

/** Fingerbeugung der Greifhand zum Schlag `beats` – beim Griffwechsel gleitend vom vorigen Griff */
export function chordFingersAt(beats: number, beatMs: number, takt: Takt = 4): Record<FingerName, number> {
  const i = chordIndexAt(beats, takt);
  const n = griffBeats(takt);
  const to = GUITAR_CHORDS[i]!;
  const sinceMs = (beats - Math.floor(beats / n) * n) * beatMs;
  const w = Math.min(1, sinceMs / CHORD_CHANGE_MS);
  const from = GUITAR_CHORDS[(i + 3) % 4]!;
  const out = {} as Record<FingerName, number>;
  for (const f of Object.keys(to) as FingerName[]) out[f] = from[f] + (to[f] - from[f]) * w;
  return out;
}

/**
 * Bass zupfen: Zeige- und Mittelfinger schlagen im Wechsel an, einer je Achtel – der zupfende Finger zieht durch die
 * Saite (gestreckt → gebeugt → zurück), der andere wartet leicht gebeugt; Ring- und kleiner Finger eingerollt, der Daumen
 * ruht auf dem Tonabnehmer
 */
export function pluckFingersAt(beats: number): Record<FingerName, number> {
  const eighth = beats * 2;
  const u = eighth - Math.floor(eighth);
  const pull = 0.15 + 0.65 * Math.sin(Math.PI * u);
  const indexPlucks = ((Math.floor(eighth) % 2) + 2) % 2 === 0;
  return {
    Thumb: 0.3,
    Index: indexPlucks ? pull : PLUCK_WAIT,
    Middle: indexPlucks ? PLUCK_WAIT : pull,
    Ring: 0.8,
    Little: 0.85,
  };
}

/** so weit gebeugt wartet der gerade nicht zupfende Finger */
export const PLUCK_WAIT = 0.35;

/** Lautstärkeregler am Bass (Korpus-Raum, m): unten an der Kante zum Spieler; so weit (rad) dreht er ihn zu */
export const BASS_KNOB: readonly [number, number, number] = [0.11, -0.16, 0.04];

export const BASS_KNOB_TURN = 2.6;

/**
 * Bassist zum Schluss: greift mit der Anschlaghand an den Lautstärkeregler (`reach` 0..1), dreht ihn langsam auf null
 * (`turn` 0..1, die Saiten hören auf zu leuchten und zu schwingen) und nimmt die Hand wieder an die Saiten. Bleibt die
 * Band am Platz: nach dem Abschiedsgruß, bevor sie zum letzten Schlag die Instrumente hebt (`curtainRaiseAt`); geht sie
 * in die Reihe (`joins`): direkt vor dem Gruß. Danach bleibt der Regler zu bis zum Songende.
 */
export function bassVolumeAt(c: Choreography, t: number, joins: boolean): { reach: number; turn: number } {
  const none = { reach: 0, turn: 0 };
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return none;
  const b = c.beatMs;
  const until = joins ? win[0] : c.durationMs - 0.75 * b;
  const from = until - 2.5 * b;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  return {
    reach: Math.min(ease((t - from) / (0.4 * b)), 1 - ease((t - until + 0.3 * b) / (0.3 * b))),
    turn: ease((t - from - 0.4 * b) / (until - from - 0.7 * b)),
  };
}

/** Vibrato des Gitarristen zum Schluss: so schnell (Hz) bebt die Greifhand, so viele Schläge klingt die Saite höchstens */
export const VIBRATO_HZ = 6;

export const VIBRATO_BEATS = 3.25;

/** so weit (m) wandert die Greifhand quer zur Saite, so weit (rad) bebt die Gitarre mit */
export const VIBRATO_BEND = 0.018;

export const VIBRATO_SHAKE = 0.045;

/**
 * Gitarrist zum Schluss: lässt die letzte Saite mit einem langen Vibrato ausklingen. `hold` 0..1 (Greifhand am Hals,
 * Saite leuchtet), `wobble` −1..1 (Beben im Vibrato-Takt, wird zum Ende hin schwächer), `ring` 0..1 (Leuchten der
 * Saite, verklingt). Bleibt die Band am Platz: nach dem Abschiedsgruß, bis sie zum letzten Schlag die Instrumente hebt
 * (`curtainRaiseAt`); geht sie in die Reihe (`joins`): direkt vor dem Gruß. Nur aus der Songzeit (keine Zufallszahlen).
 */
export function guitarVibratoAt(c: Choreography, t: number, joins: boolean): { hold: number; wobble: number; ring: number } {
  const none = { hold: 0, wobble: 0, ring: 0 };
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return none;
  const b = c.beatMs;
  const until = joins ? win[0] : c.durationMs - 0.75 * b;
  const from = Math.max(joins ? -Infinity : win[1], until - VIBRATO_BEATS * b);
  if (t <= from || t >= until) return none;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const hold = Math.min(ease((t - from) / (0.3 * b)), ease((until - t) / (0.3 * b)));
  const k = (t - from) / (until - from);
  const ring = hold * (1 - 0.6 * k);
  return { hold, wobble: ring * Math.sin(2 * Math.PI * VIBRATO_HZ * ((t - from) / 1000)), ring };
}

/** Saiten des Basses: wie hell sie leuchten und wie weit sie schwingen (0..1) – mit dem Regler zugedreht verklingen sie */
export const bassStringsAt = (turn: number) => 1 - turn;
