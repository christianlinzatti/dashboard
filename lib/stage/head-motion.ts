import { kelvinToHex, mixHex } from "./time-of-day";

/**
 * Bewegung, Helligkeit und Farbtemperatur der Moving Heads – so, wie ein Lichtoperator fährt statt wie ein Oszillator:
 *
 * - **Ruhige Teile** (Intro, Strophe, Bridge, Outro, Applaus): langsames Gleiten, Weite nach Energie begrenzt,
 *   kaum Pulsieren.
 * - **Energiereiche Teile** (Refrain, Instrumental, Drop): klare Positionen auf dem Schlag. Kurze, weiche Fahrt (Anfahren und
 *   Abbremsen), dann stehen bleiben – keine Dauerbewegung.
 * - **Sets:** Spiegelpaare (links/rechts) bewegen sich gemeinsam, nicht jede Lampe für sich.
 * - **Farbtemperatur nach Energie:** leise Teile und Balladen wärmer (Glühlicht), elektronische Songs bei hoher Energie
 *   kühler (LED-Weiß).
 *
 * Rein und deterministisch (gleiche Songzeit → gleiches Licht); Überblendungen zwischen Szenen rechnet lib/stage/lights.ts.
 */

export type Motion = "gleiten" | "positionen";

/** Ein Kopf zu einem Zeitpunkt (ohne Farbe und Hängung) */
export type Aim = { pan: number; tilt: number };

/** weich anfahren und abbremsen (0..1 → 0..1) */
export const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * Positionen für Schläge (Lichtbilder eines Operators): je Lampe aus ihrer Lage in der Reihe (c = −1 links … 1 rechts).
 * Fächer, Kreuz, Mitte (auf die Bühne), Weit (ins Publikum), schmaler Fächer hoch, weites Kreuz – alle spiegelgleich
 * (Spiegelpaare bleiben ein Set).
 */
const SHAPES: Array<(c: number) => Aim> = [
  (c) => ({ pan: c * 0.6, tilt: 0.45 }),
  (c) => ({ pan: -c * 0.5, tilt: 0.55 }),
  (c) => ({ pan: c * 0.1, tilt: 0.28 }),
  (c) => ({ pan: c * 0.9, tilt: 0.72 }),
  (c) => ({ pan: c * 0.3, tilt: 0.65 }),
  (c) => ({ pan: -c * 0.85, tilt: 0.38 }),
];

/** Anteil eines Positionsschritts, in dem die Lampe fährt (der Rest: stehen) */
export const MOVE_SHARE = 0.35;

/** Lichtbild für Schritt `step` (deterministisch gemischt, nie zweimal dasselbe hintereinander) */
function shapeAt(step: number): (c: number) => Aim {
  const i = (((step * 7 + 3) % SHAPES.length) + SHAPES.length) % SHAPES.length;
  const prev = ((((step - 1) * 7 + 3) % SHAPES.length) + SHAPES.length) % SHAPES.length;
  return SHAPES[i === prev ? (i + 1) % SHAPES.length : i]!;
}

/**
 * Ausrichtung einer Lampe. `beats` = Schläge seit Songanfang, `c` = Lage in der Reihe (−1..1), `amp` = Weite der
 * Szene, `period` = Schläge je Bewegung (gleiten: eine Schwingung, positionen: ein Lichtbild), `energy` 0..1.
 */
export function aimAt(motion: Motion, beats: number, c: number, amp: number, period: number, energy: number): Aim {
  if (motion === "positionen") {
    const step = Math.floor(beats / period);
    const inStep = beats / period - step;
    const from = shapeAt(step - 1)(c);
    const to = shapeAt(step)(c);
    const k = ease(inStep / MOVE_SHARE);
    const scale = Math.min(1.2, amp / 0.7);
    return { pan: (from.pan + (to.pan - from.pan) * k) * scale, tilt: from.tilt + (to.tilt - from.tilt) * k };
  }
  // Gleiten: Spiegelpaare in Phase (Set), Weite nach Energie begrenzt (ruhige Musik: kleine Bewegungen)
  const mirror = c < 0 ? -1 : 1;
  const pair = Math.abs(c);
  const phase = (beats / period) * Math.PI * 2 + pair * 1.3;
  const reach = amp * Math.min(1, 0.45 + energy * 0.7);
  return { pan: Math.sin(phase) * reach * mirror + c * 0.35, tilt: 0.35 + Math.cos(phase * 0.5) * reach * 0.4 };
}

/** Helligkeitspuls auf dem Schlag: in ruhigen Teilen kaum, in energiereichen deutlich */
export const pulseDepth = (motion: Motion) => (motion === "positionen" ? 0.25 : 0.08);

/** Glühlicht (Ballade) und LED-Weiß (elektronisch) */
export const WARM_WHITE = kelvinToHex(2900);
export const COOL_WHITE = kelvinToHex(7800);

const ELECTRONIC = /techno|house|edm|electro|trance|drum.?n.?bass|dnb|dubstep|hardstyle|synth|rave|club/i;

export const isElectronic = (genres: readonly string[]) => genres.some((g) => ELECTRONIC.test(g));

/**
 * Farbtemperatur nach Energie: unter 0,45 wird die Lampenfarbe zunehmend warm (bis 40 % Glühlicht), elektronische
 * Songs über 0,6 kühler (bis 22 % LED-Weiß). Dazwischen bleibt die Farbe, wie sie ist.
 */
export function temperatureTint(color: string, energy: number, electronic: boolean): string {
  if (energy < 0.45) return mixHex(color, WARM_WHITE, ((0.45 - energy) / 0.45) * 0.4);
  if (electronic && energy > 0.6) return mixHex(color, COOL_WHITE, Math.min(1, (energy - 0.6) / 0.4) * 0.22);
  return color;
}

/**
 * Gobos (Muster vor der Linse): 0 offen, 1 Speichen, 2 Punktkranz, 3 Breakup (unregelmäßige Flecken), 4 die Form des
 * Leitmotivs (lib/stage/leitmotiv.ts, setzt lights.ts im Refrain und Finale). Im Dunst werden
 * sie zu Lichtschäften im Kegel, auf dem Boden zum projizierten Muster. Ruhige Teile offen (weiches Licht), Refrain
 * Speichen, Drop Punktkranz, Instrumental und Bridge Breakup – die Bridge dreht langsam, sonst dreht das Rad im Takt.
 * Spiegelpaare drehen gegenläufig (Set).
 */
export type Gobo = 0 | 1 | 2 | 3 | 4;

const GOBO_BY_SCENE: Record<string, { gobo: Gobo; spin: number }> = {
  refrain: { gobo: 1, spin: 0.22 },
  drop: { gobo: 2, spin: 0.35 },
  instrumental: { gobo: 3, spin: 0.15 },
  bridge: { gobo: 3, spin: 0.04 },
};

/**
 * Gobo und Drehung (Rad) einer Lampe zu `beats` Schlägen; c = Lage in der Reihe (−1..1). Mit `set` (Handschrift des
 * Songs, lib/stage/handschrift.ts) gelten dessen Muster, für Szenen ohne Eintrag der Standard.
 */
export function goboAt(
  scene: string,
  beats: number,
  c: number,
  set?: Partial<Record<string, { gobo: Gobo; spin: number }>>,
): { gobo: Gobo; goboSpin: number } {
  const g = set?.[scene] ?? GOBO_BY_SCENE[scene];
  if (!g) return { gobo: 0, goboSpin: 0 };
  return { gobo: g.gobo, goboSpin: beats * g.spin * (c < 0 ? -1 : 1) };
}
