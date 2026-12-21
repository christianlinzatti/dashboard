/**
 * Lebendigkeit über dem Tanz: Blinzeln, Atmen, kleine Mikrobewegungen und der Blick zum Lead. Alles klein, unregelmäßig
 * und je Figur verschieden – zustandslos aus Songzeit und Figur (gleiche Zeit → gleiche Pose; Screenshots bleiben
 * reproduzierbar). Die Bühne legt es nach dem Clip über die Knochen (components/stage/Avatar.tsx).
 */

/** Pseudo-Zufall 0..1 aus Zahl und Kanal */
function noise1(seed: number, k: number): number {
  const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Startwert je Figur (aus der ID) */
export function lifeSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Ein Lidschlag dauert 150 ms; zwischen zwei Lidschlägen 2,2–6 s (je Abstand zufällig, je Figur anders) */
export const BLINK_MS = 150;
const GAP_MIN = 2200;
const GAP_SPAN = 3800;

/**
 * Wie weit die Augen geschlossen sind (0 = offen, 1 = zu). Die Abstände entstehen aus einer festen Kette je Figur:
 * Lidschlag k beginnt bei Summe der Abstände davor – über Fenster von 60 s gerechnet, damit es billig bleibt.
 */
export function blinkAt(seed: number, tMs: number): number {
  if (tMs < 0) return 0;
  const win = Math.floor(tMs / 60_000);
  const start = win * 60_000;
  let at = start + noise1(seed + win, 0) * GAP_MIN;
  for (let k = 1; at <= tMs; k++) {
    const dt = tMs - at;
    if (dt < BLINK_MS) {
      // schnell zu (40 %), langsamer auf
      const x = dt / BLINK_MS;
      return x < 0.4 ? x / 0.4 : 1 - (x - 0.4) / 0.6;
    }
    at += GAP_MIN + noise1(seed + win, k) * GAP_SPAN;
  }
  return 0;
}

/** Atmen: 0..1-Welle, 14–18 Atemzüge je Minute (je Figur), schneller bei Energie */
export function breathAt(seed: number, tMs: number, energy = 0): number {
  const perMin = 14 + 4 * seed + 10 * Math.min(1, Math.max(0, energy));
  return 0.5 - 0.5 * Math.cos((tMs / 60_000) * perMin * 2 * Math.PI + seed * 9);
}

/** Langsames, glattes Rauschen −1..1 (Summe zweier unharmonischer Sinus) */
function drift(seed: number, k: number, tMs: number, period: number): number {
  const s = tMs / period;
  return (
    0.6 * Math.sin(s * 2 * Math.PI + noise1(seed, k) * 6.28) + 0.4 * Math.sin(s * 2 * Math.PI * 2.37 + noise1(seed, k + 9) * 6.28)
  );
}

/**
 * Mikrobewegungen (Rad): Kopf neigen (zur Seite), Kopf drehen (Blick wandert), Schultern heben. Ruhige Musik: deutlicher
 * sichtbar, energiereiche: der Tanz überdeckt sie ohnehin.
 */
export function microAt(seed: number, tMs: number, energy = 0): { tilt: number; turn: number; shoulder: number } {
  const calm = 1 - 0.6 * Math.min(1, Math.max(0, energy));
  return {
    tilt: 0.07 * calm * drift(seed, 1, tMs, 5200),
    turn: 0.12 * calm * drift(seed, 2, tMs, 7300),
    shoulder: 0.05 * calm * Math.max(0, drift(seed, 3, tMs, 4100)),
  };
}

/** Höchstens so weit dreht eine Figur den Kopf zum Lead (Rad) – darüber dreht man sich ganz um */
export const GAZE_MAX = 0.6;

/**
 * Blick zum Lead: Kopfdrehung (Rad, um die Hochachse; positiv = nach links) aus der Richtung zum Lead in der Blickebene
 * der Figur. `toLead` = Winkel zwischen Blickrichtung und Richtung zum Lead. Der Blick wandert ab und zu weg (ins
 * Publikum) – im Mittel schaut die Figur gut die Hälfte der Zeit hin.
 */
export function gazeAt(seed: number, tMs: number, toLead: number): number {
  const look = 0.5 + 0.5 * drift(seed, 4, tMs, 9000);
  const w = Math.min(1, Math.max(0, (look - 0.3) / 0.4));
  return Math.max(-GAZE_MAX, Math.min(GAZE_MAX, toLead)) * w;
}

export type Expression = { smile: number; squint: number; widen: number };

/**
 * Gesichtsausdruck aus Ruheenergie und Reaktion – stumm, deterministisch und ohne zusätzlichen Zustand.
 * Freude öffnet die Augen und hebt das Comic-Lächeln; Spannung zieht Augen zusammen und spart Bewegungsgröße.
 */
export function expressionAt(seed: number, tMs: number, energy = 0, joy = 0, tension = 0): Expression {
  const stable = noise1(seed, 25);
  const breath = 0.5 + 0.5 * Math.sin((tMs / 2600) * Math.PI + stable * 6.28);
  const smile = clamp01(0.08 + stable * 0.12 + joy * 0.68 + Math.max(0, energy - 0.65) * 0.18);
  const squint = clamp01(tension * 0.72 + (joy > 0.85 ? 0 : breath * 0.08));
  const widen = clamp01(0.18 + joy * 0.58 + tension * 0.16);
  return { smile, squint, widen };
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Persönlichkeit je Figur (fest aus dem Startwert): eigene Haltung und Temperament.
 * - `lean`: Oberkörper leicht vor (positiv) oder zurück (rad), `tilt`: Kopf leicht schief, `shoulders`: hochgezogen
 * - `temperament`: 0 = zurückhaltend … 1 = überschwänglich – wie oft und wie groß die Figur reagiert (Jubeln)
 */
export type Posture = { lean: number; tilt: number; shoulders: number; temperament: number };

export function postureOf(seed: number): Posture {
  return {
    lean: -0.035 + noise1(seed, 21) * 0.09,
    tilt: (noise1(seed, 22) - 0.5) * 0.12,
    shoulders: noise1(seed, 23) * 0.035,
    temperament: noise1(seed, 24),
  };
}
