import { postureOf } from "./life";

/**
 * Persönlicher Tanzstil je Figur – fest aus dem Startwert (lib/dance/life.ts), damit dieselbe Figur in jedem Song
 * gleich „tickt“. Derselbe Beat führt so zu unterschiedlichen Bewegungen:
 *
 * - **lässig**: leicht hinter dem Schlag, viel Wiegen, wenig Federn, seltene, weiche Akzente
 * - **präzise**: genau auf dem Schlag, scharfes Federn und Nicken, kaum Wiegen, klare Akzente
 * - **verspielt**: mehr Kopf und Wiegen, Akzente auch auf dem „und“
 * - **energiegeladen**: kräftiges Federn, große Akzente, voraus auf dem Schlag
 */
export type DanceStyle = "lässig" | "präzise" | "verspielt" | "energiegeladen";

export type StyleParams = {
  /** Vielfaches des Grundgrooves (lib/stage/groove.ts) */
  squash: number;
  nod: number;
  sway: number;
  /** Versatz gegenüber dem Schlag (Schläge; positiv = später) */
  lag: number;
  /** Größe der Akzente (lib/dance/accents.ts) */
  accent: number;
  /** Akzente auch auf dem „und“ (zwischen den Schlägen) */
  offbeat: boolean;
};

export const STYLES: Record<DanceStyle, StyleParams> = {
  lässig: { squash: 0.6, nod: 0.8, sway: 1.5, lag: 0.12, accent: 0.7, offbeat: false },
  präzise: { squash: 1.2, nod: 1.2, sway: 0.5, lag: 0, accent: 1, offbeat: false },
  verspielt: { squash: 0.9, nod: 1.4, sway: 1.2, lag: 0.04, accent: 0.9, offbeat: true },
  energiegeladen: { squash: 1.5, nod: 1, sway: 0.9, lag: -0.04, accent: 1.3, offbeat: false },
};

/** Stil einer Figur aus ihrem Startwert: Temperament (ruhig → energiegeladen) und ein zweiter Wurf */
export function styleOf(seed: number): DanceStyle {
  const { temperament } = postureOf(seed);
  const other = (Math.sin(seed * 91.7 + 3.1) * 43758.5453) % 1;
  const k = other < 0 ? other + 1 : other;
  if (temperament > 0.7) return "energiegeladen";
  if (temperament < 0.3) return "lässig";
  return k < 0.5 ? "präzise" : "verspielt";
}
