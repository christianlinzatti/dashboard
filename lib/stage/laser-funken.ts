/**
 * Funken aus dem Lichtpunkt: sie sprühen, formen ein Herz, das pulst und zerbröselt.
 */

/** Hier treffen sich die Strahlen (Welt, m): mitten im Publikum, knapp über den gereckten Händen */
export const LASER_POINT: readonly [number, number, number] = [0, 2.3, 8];

/** Funken aus den Händen im Lichtfleck: so viele, so lange (ms) glüht jeder */
export const SPARK_COUNT = 32;

export const SPARK_LIFE_MS = 900;

/** fester Zufall je Funke (0..1) */
export const sparkRand = (i: number, k: number) => {
  const x = Math.sin(i * 17.31 + k * 91.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Funken-Herz über der Menge: Mitte (Welt, m; über den vorderen Reihen, weiter weg von der nahen Kamera als der
 * Lichtfleck, sonst füllt es das halbe Bild), Maßstab der Herzkurve (m je Einheit, ~1,1 m breit)
 */
export const SPARK_HEART_CENTER: readonly [number, number, number] = [LASER_POINT[0], 3.3, 5.5];

const SPARK_HEART_SCALE = 0.035;

/** Anteile des Fensters bis Songende: ab hier sammeln sich die Funken, hier ist das Herz geschlossen, ab hier verglühen sie */
export const SPARK_HEART_FROM = 0.08;

export const SPARK_HEART_SHUT = 0.2;

export const SPARK_FADE_FROM = 0.3;

const SPARK_FADE_TO = 0.45;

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
const HEART_CRUMBLE_DROP = 1.3;

/** … so weit (m) treiben sie höchstens zur Seite, auf so viel ihrer Länge schrumpfen die Striche zu Funken */
const HEART_CRUMBLE_DRIFT = 0.35;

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

export const smooth = (a: number, b: number, x: number) => {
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
