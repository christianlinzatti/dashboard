import type { LaserFigure, LightFrame, LaserFigureState, LaserWriting } from "@/lib/stage/typen";
import type { Choreography } from "@/lib/dance/typen";
import { countdownAt, COUNTDOWN_MIN_BEATS } from "@/lib/dance/pauses";

/**
 * Was die Laser zeichnen (Ziffern, Herz, Blitz, Stern, Ausrufezeichen, Songtitel) und wann.
 */

export type Seg = [number, number, number, number];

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

/** Diese Figuren dürfen neben dem Namen des Leads stehen (die Strahlen teilen sich Figur und Schrift) */
export const besideWriting = (f: LaserFigure | undefined) => f === "stern" || f === "ausruf";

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
const BOLT_DRAW_BEATS = 0.25;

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
const HEART_DRAW_BARS = 1;

const HEART_HOLD_BARS = 2;

const HEART_FADE_BEATS = 2;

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

/** Songtitel per Laser: so lange (Takte) wird geschrieben, so lange steht er, so lange (Schläge) blendet er aus */
const TITLE_DRAW_BARS = 1;

const TITLE_HOLD_BARS = 1;

const TITLE_FADE_BEATS = 2;

/**
 * Zum Einsatz nach einem bekannten Break mit Countdown schreiben die Laser den Songtitel von links nach rechts auf die
 * Rückwand (ein Takt), er steht einen Takt und blendet über zwei Schläge aus. Sonst null.
 */
export function laserTitleAt(c: Pick<Choreography, "knownPauses" | "beatMs" | "barMs">, t: number): LaserWriting | null {
  const drawMs = TITLE_DRAW_BARS * c.barMs;
  const holdMs = drawMs + TITLE_HOLD_BARS * c.barMs;
  const endMs = holdMs + TITLE_FADE_BEATS * c.beatMs;
  for (const p of c.knownPauses ?? []) {
    if (p.still || p.endMs - p.startMs < COUNTDOWN_MIN_BEATS * c.beatMs) continue;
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
