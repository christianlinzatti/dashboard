/**
 * Funken, die auf dem Boden abprallen (Effekt „funken“, components/stage/effects/ParticleFx.tsx).
 *
 * Flug mit Luftwiderstand k und Schwerkraft g, wie im Partikel-Shader: x(t) = v·(1 − e^{−kt})/k, y zusätzlich − g·t²/2.
 * Die Aufprallzeit hat keine geschlossene Form – Newton ab der Flugzeit ohne Luftwiderstand (2·vy/g) läuft von oben
 * monoton auf die Nullstelle zu (die Bahn ist dort fallend und konkav), vier Schritte genügen. Danach ein kurzer Hüpfer
 * ohne Luftwiderstand: senkrecht mit SPARK_BOUNCE der Aufprallgeschwindigkeit, waagrecht gebremst (SPARK_SKID); nach
 * der zweiten Landung bleibt der Funke liegen und verglüht.
 *
 * Reine Funktionen: der Shader rechnet dasselbe (gleiche Songzeit, gleiches Bild). Höhen relativ zum Startpunkt
 * (die Funken-Kanonen stehen auf dem Boden).
 */
export const SPARK_BOUNCE = 0.35;
export const SPARK_SKID = 0.55;
export const SPARK_NEWTON_STEPS = 4;

/** Höhe über dem Startpunkt nach t s (ohne Boden) */
export function sparkHeight(vy: number, k: number, g: number, t: number): number {
  return (vy * (1 - Math.exp(-k * t))) / k - 0.5 * g * t * t;
}

/** Zeitpunkt, an dem der Funke wieder auf Starthöhe ankommt */
export function sparkImpact(vy: number, k: number, g: number): number {
  let t = (2 * vy) / g;
  for (let i = 0; i < SPARK_NEWTON_STEPS; i++) {
    const e = Math.exp(-k * t);
    t -= ((vy * (1 - e)) / k - 0.5 * g * t * t) / (vy * e - g * t);
  }
  return t;
}

export type SparkState = { x: number; y: number; z: number; bounces: 0 | 1 | 2 };

/** Ort (relativ zum Start) nach t s bei Startgeschwindigkeit v = [vx, vy, vz] */
export function sparkAt(v: readonly [number, number, number], k: number, g: number, t: number): SparkState {
  const [vx, vy, vz] = v;
  const ti = sparkImpact(vy, k, g);
  if (t <= ti) {
    const f = (1 - Math.exp(-k * t)) / k;
    return { x: vx * f, y: sparkHeight(vy, k, g, t), z: vz * f, bounces: 0 };
  }
  const e = Math.exp(-k * ti);
  const f = (1 - e) / k;
  const up = -(vy * e - g * ti) * SPARK_BOUNCE;
  const hop = (2 * up) / g;
  const s = Math.min(t - ti, hop);
  const skid = e * SPARK_SKID;
  return {
    x: vx * f + vx * skid * s,
    y: up * s - 0.5 * g * s * s,
    z: vz * f + vz * skid * s,
    bounces: t - ti < hop ? 1 : 2,
  };
}

/** Glut beim Aufschlag: so schnell (s) klingt das Aufglimmen ab, so viel größer und heller wird der Funke dabei */
export const SPARK_EMBER_TAU = 0.12;
export const SPARK_EMBER_GROW = 1.6;
export const SPARK_EMBER_GLOW = 0.9;
/** … beim zweiten, schwächeren Aufschlag (nach dem Hüpfer) nur so stark */
export const SPARK_EMBER_SECOND = 0.55;

/**
 * Aufglimmen am Boden (0..1): im Moment jedes Aufschlags (`sparkAt`) glüht der Funke als kleine Glut auf und klingt
 * schnell ab – beim zweiten Aufschlag schwächer. Der Shader rechnet dasselbe (ParticleFx.tsx).
 */
export function sparkEmber(vy: number, k: number, g: number, t: number): number {
  const ti = sparkImpact(vy, k, g);
  if (t < ti) return 0;
  const e = Math.exp(-k * ti);
  const up = -(vy * e - g * ti) * SPARK_BOUNCE;
  const hop = (2 * up) / g;
  const flash = (s: number) => (s < 0 ? 0 : Math.exp(-s / SPARK_EMBER_TAU));
  return Math.min(1, flash(t - ti) + SPARK_EMBER_SECOND * flash(t - ti - hop));
}

/** Nachglühen liegengebliebener Funken: so rot (Farbe), so viel ihrer Farbe nehmen sie an, so viel langsamer verglühen sie */
export const SPARK_REST_RED: readonly [number, number, number] = [1, 0.16, 0.04];
export const SPARK_REST_TINT = 0.8;
export const SPARK_REST_SLOW = 0.5;

/**
 * Liegt der Funke nach dem zweiten Aufschlag (`sparkAt`, bounces 2) am Boden, glimmt er rot nach: 0..1 (setzt mit dem
 * Liegenbleiben ein). Der Shader färbt ihn danach zur roten Glut und lässt ihn langsamer verglühen (Exponent
 * SPARK_REST_SLOW auf das Ausblenden).
 */
export function sparkRestGlow(vy: number, k: number, g: number, t: number): number {
  const ti = sparkImpact(vy, k, g);
  const e = Math.exp(-k * ti);
  const up = -(vy * e - g * ti) * SPARK_BOUNCE;
  const lie = ti + (2 * up) / g;
  return t <= lie ? 0 : Math.min(1, (t - lie) / SPARK_EMBER_TAU);
}
