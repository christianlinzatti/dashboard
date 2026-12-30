import { cleanTitle } from "@/lib/lyrics/text";
import type { LightFrame } from "@/lib/stage/typen";

/** Plattenbauten ringsum: Mitte (x, z), Breite, Höhe, Tiefe. Hinter der Menge weit genug weg für den Drohnenflug zum Songstart. */
export const HAEUSER = [
  // hinter der Bühne
  [-9.5, -15, 13, 13.2, 6],
  [4, -19, 13, 21, 6],
  [16.5, -14, 11, 15.8, 6],
  // links und rechts
  [-23, 2, 6, 18.4, 19],
  [23.5, 5, 6, 13.2, 20],
  // hinter der Menge
  [-10, 31, 19, 15.8, 6],
  [11, 32, 19, 21, 6],
] as const;

/** So hoch federt ein Lowrider im Refrain (m) */
const HUB = 0.2;
/** … und so weit kippt er dabei (Rad) */
const KIPP = 0.07;

/**
 * Lowrider auf der Hinterhof-Bühne (components/stage/venues/Courtyard.tsx): Im Refrain und beim Drop hüpfen sie im Takt, einer vorn und
 * einer hinten hoch; sonst wippen sie kaum merklich. Der Puls fällt nach jedem Schlag von 1 auf 0 – daraus wird ein Sprung,
 * der auf dem Schlag am Boden beginnt und dort endet.
 */
export function hydraulikAt(
  l: Pick<LightFrame, "scene" | "signal" | "blackout"> | null,
  wagen: number,
): { y: number; kipp: number } {
  if (!l) return { y: 0, kipp: 0 };
  const p = Math.min(1, Math.max(0, l.signal.pulse));
  const sprung = 4 * p * (1 - p);
  const k = (l.scene === "refrain" || l.scene === "drop" ? 1 : 0.15) * (1 - l.blackout);
  return { y: HUB * sprung * k, kipp: KIPP * sprung * k * (wagen % 2 ? -1 : 1) };
}

/** so viele Buchstaben passen als Graffiti auf einen Container */
const WORT_MAX = 14;

/** Wort fürs Graffiti: ganz, wenn es passt, sonst das längste Wort („Die Fantastischen Vier“ → „Fantastischen“); ohne Klammern und Zusätze */
export function graffitiWort(text: string): string {
  const kurz = cleanTitle(text);
  const ganz = kurz || text.trim();
  if ([...ganz].length <= WORT_MAX) return ganz;
  const wort = ganz.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), "");
  return [...wort.replace(/[()[\]]/g, "")].slice(0, WORT_MAX).join("");
}
