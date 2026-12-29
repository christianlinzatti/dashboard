/**
 * Bildnachbearbeitung wie bei einer Konzertübertragung (nur ab „mittel“ – dort läuft ohnehin der Bloom-Durchgang):
 *
 * - **Filmkorn:** feines Rauschen, in dunklen Bildteilen stärker (wie bei Kameras im Konzertlicht). Es wechselt 24-mal
 *   je Sekunde Songzeit – aus der Songzeit, nicht aus der Uhr: gleiche Zeit → gleiches Korn (Screenshots bleiben stabil).
 * - **Chromatische Aberration nur bei Schnitten:** ein kurzer Farbversatz am Bildrand im Moment des Kameraschnitts,
 *   der schnell abklingt – sonst ein sauberes Bild.
 *
 * Tiefenschärfe gibt es nur in „hoch“ (lib/stage/tiefenschaerfe.ts), Bewegungsunschärfe ist zu teuer und fehlt bewusst.
 */

/** Stärke des Korns (Helligkeitsabweichung ±) in dunklen Bildteilen */
export const GRAIN = 0.035;
/** Korn wechselt so oft je Sekunde (Film) */
export const GRAIN_FPS = 24;

/** Startwert des Korns zur Songzeit (ms): je Filmbild ein anderer, wiederholt sich nach 1000 Bildern */
export const grainSeed = (tMs: number) => (Math.floor(Math.max(0, tMs) / (1000 / GRAIN_FPS)) % 1000) / 7.31;

/** Farbversatz beim Schnitt: größter Versatz (Anteil der Bildbreite) und Abklingzeit (ms) */
export const CUT_ABERRATION = 0.0045;
export const CUT_DECAY_MS = 140;

/** Farbversatz `ms` nach einem Schnitt (0 ohne Schnitt oder nach dem Abklingen) */
export function cutAberration(ms: number | null): number {
  if (ms === null || ms < 0 || ms > CUT_DECAY_MS * 5) return 0;
  return CUT_ABERRATION * Math.exp(-ms / CUT_DECAY_MS);
}

/** Einstellung der Kamera ohne Zusätze („nah+drehbuehne“ → „nah“): nur ein Wechsel davon ist ein Schnitt */
export const shotOf = (label: string | undefined) => (label ?? "").split("+")[0] ?? "";

/**
 * Linsenreflex nur zur Kamera: leuchtet ein Moving Head (fast) direkt in die Kamera, blendet seine Linse – Lichthof
 * und waagrechter Streifen. `facing` = Kosinus zwischen Strahlrichtung und Richtung zur Kamera (1 = genau hinein).
 * Unterhalb von FLARE_FROM nichts (sonst stünden ständig Reflexe im Bild).
 */
export const FLARE_FROM = 0.85;
const FLARE_FULL = 0.985;

export function flareStrength(facing: number, intensity: number): number {
  if (intensity <= 0.01 || facing <= FLARE_FROM) return 0;
  const x = Math.min(1, (facing - FLARE_FROM) / (FLARE_FULL - FLARE_FROM));
  return intensity * x * x * (3 - 2 * x);
}
