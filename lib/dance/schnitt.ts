import type { CameraPreset, Phrase } from "./plan";
import type { Handschrift } from "@/lib/stage/handschrift";

/**
 * Schnitt der Kamera (KONZEPT Stufe 20): wie lange eine Einstellung steht, folgt der Energie der Phrase – ruhige Teile
 * stehen lange, laute werden schnell und hart geschnitten. Dazu die Winkel aus dem Publikum, die sich in lange Phrasen
 * mischen. Der Planer hängt sie nur an (eigene Zufallsfolge), Tänze und übrige Einstellungen bleiben gleich.
 */

/** Schnitt-Raster bei mittlerer Energie: so viele Takte zwischen zwei Einstellungen einer Phrase */
export const CUT_BARS = 4;
/** … im wilden Refrain und Instrumentalteil alle zwei Takte, auf der Eins */
export const CUT_BARS_FAST = 2;
/** … in ruhigen Strophen, wenn die Phrase lang genug für zwei lange Einstellungen ist */
export const CUT_BARS_SLOW = 8;
/** Handschrift „wild“ schneidet auf dem Höhepunkt jeden Takt – außer eine Einstellung stünde kürzer als das (ms) */
export const MIN_SHOT_MS = 1800;

/** Takte je Einstellung einer Phrase (∞: kein Schnitt) */
export function cutBarsFor(
  p: Pick<Phrase, "section" | "energy" | "startMs" | "endMs" | "solo">,
  c: { barMs: number; handschrift?: Handschrift },
): number {
  if (p.energy === 0) return Infinity;
  // Band-Solo: vier Takte am Musiker, darin schneidet die Regie selbst auf Becken und Snare (drumCymbalAt)
  if (p.solo) return CUT_BARS;
  if (p.energy === 1) return p.endMs - p.startMs >= 1.5 * CUT_BARS_SLOW * c.barMs - 1 ? CUT_BARS_SLOW : CUT_BARS;
  if (p.energy === 2) return c.handschrift === "wild" ? CUT_BARS_FAST : CUT_BARS;
  if (p.section !== "chorus" && p.section !== "instrumental") return CUT_BARS;
  return c.handschrift === "wild" && c.barMs >= MIN_SHOT_MS ? 1 : c.handschrift === "ruhig" ? CUT_BARS : CUT_BARS_FAST;
}

/**
 * Einstellung im Schnitt-Raster: `cut` wechselt sich mit der Hauptkamera ab, jeder zweite Schnitt geht auf die dritte
 * Einstellung (`third`), falls es eine gibt.
 */
export function cutShotAt(p: Phrase, t: number, c: { barMs: number; handschrift?: Handschrift }): CameraPreset {
  if (!p.cut) return p.camera;
  const k = Math.floor((t - p.startMs) / (cutBarsFor(p, c) * c.barMs));
  if (k % 2 === 0) return p.camera;
  return k % 4 === 3 && p.third ? p.third : p.cut;
}

/** Winkel aus der Menge: Handy über den Köpfen, vom Rand der Halle */
export const CROWD_SHOTS = ["handy", "rand"] as const satisfies readonly CameraPreset[];

/** Wie oft die zweite Einstellung selbst aus der Menge kommt (sonst nur die dritte) – je Handschrift, ohne: 0,3 */
export const CROWD_CUT_CHANCE: Record<Handschrift, number> = { ruhig: 0.2, dokumentarisch: 0.6, wild: 0.3 };

/**
 * Winkel aus dem Publikum für Phrasen mit Schnitten: die dritte Einstellung immer, die zweite manchmal. „Ruhig“ nur vom
 * Rand der Halle (steht still, das Handy wackelt). Phrasen ohne Energie (Balladen) stehen ganz ohne Schnitt.
 */
export function crowdShots(p: Phrase, r: { next(): number }, h?: Handschrift): Phrase {
  // immer gleich viel Zufall verbrauchen: eine Phrase verschiebt die Winkel der nächsten nicht
  const which = r.next();
  const swap = r.next();
  if (!p.cut) return p;
  if (p.energy === 0) return { ...p, cut: undefined };
  const a: CameraPreset = h === "ruhig" || which < 0.5 ? "rand" : "handy";
  const b: CameraPreset = h === "ruhig" ? p.cut : a === "rand" ? "handy" : "rand";
  return swap < (h ? CROWD_CUT_CHANCE[h] : 0.3) ? { ...p, cut: a, third: b } : { ...p, third: a };
}
