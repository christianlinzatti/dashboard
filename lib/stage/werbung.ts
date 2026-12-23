/**
 * Werbetafeln mit Anlass: Steht die Musik eine Weile still, laufen auf der LED-Wand ein paar Tafeln erfundener
 * Sponsoren – wie in der Umbaupause. Nie während eines Songs, und nach einer Runde ist Schluss.
 * Alle Firmen sind ausgedacht.
 */
export const WERBUNG = [
  { sub: "PAUSE MIT", text: "KABELSALAT & SÖHNE" },
  { sub: "HEUTE AM TRESEN", text: "LIMO „ZUGABE“" },
  { sub: "GUT ZU FUSS", text: "SOCKEN SCHNEIDER" },
  { sub: "OHREN SAGEN DANKE", text: "STÖPSEL-KÖNIG" },
  { sub: "NACH DEM KONZERT", text: "NACHTBUS LINIE 7" },
  { sub: "KLINGT GUT", text: "BÄCKEREI TAKTGEFÜHL" },
] as const;

/** so lange (ms) steht die Musik, bevor die erste Tafel kommt – davor gehört die Pause Applaus und Zugabe-Rufen */
export const WERBUNG_AB_MS = 25_000;
/** so lange (ms) steht eine Tafel */
export const WERBUNG_MS = 7000;
/** so viele Tafeln je Pause */
export const WERBUNG_ANZAHL = 3;
const FADE_MS = 600;

/** Tafel nach `pausedMs` Pause; `seed` wählt, mit welcher die Runde beginnt */
export function werbungAt(pausedMs: number, seed: number): { sub: string; text: string; amount: number } | null {
  const t = pausedMs - WERBUNG_AB_MS;
  const i = Math.floor(t / WERBUNG_MS);
  if (t < 0 || i >= WERBUNG_ANZAHL) return null;
  const into = t - i * WERBUNG_MS;
  const tafel = WERBUNG[(seed + i) % WERBUNG.length]!;
  return { ...tafel, amount: Math.min(1, into / FADE_MS, (WERBUNG_MS - into) / FADE_MS) };
}

/** Demo und Sichtprüfung: ?werbung=1…6 zeigt diese Tafel dauerhaft */
export function forcedWerbung(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): { sub: string; text: string; amount: number } | null {
  const n = Number(search ? new URLSearchParams(search).get("werbung") : 0);
  const tafel = WERBUNG[n - 1];
  return tafel ? { ...tafel, amount: 1 } : null;
}
