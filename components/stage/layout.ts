/** Feste Maße der Bühne, die mehrere Teile teilen */
export { TRUSS_Y, TRUSS_Z } from "@/lib/stage/masse";

/**
 * Ebene für Feinheiten, die die Live-Bildschirme nicht mitfilmen (zu klein für deren Auflösung, z. B. Staub in den
 * Lichtkegeln): die Hauptkamera sieht Ebene 0 und diese, die Kamera der Bildschirme nur Ebene 0. Spart Zeichenaufrufe.
 */
export const NOT_ON_SCREENS = 1;
