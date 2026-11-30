import { z } from "zod";

/**
 * Kategorien des Fakten-Tickers – einzeln wählbar (Einstellungen): Trivia (Hintergründe zu Song und Band),
 * Songwriting (wer geschrieben und produziert hat), Samples (Samples, Zitate, Coverversionen) und Charts
 * (Beliebtheit: Hörer und Plays auf Last.fm, Aufrufe auf Genius).
 */
export const tickerKinds = ["trivia", "songwriting", "samples", "charts"] as const;
export type TickerKind = (typeof tickerKinds)[number];

export const TICKER_LABEL: Record<TickerKind, string> = {
  trivia: "Trivia",
  songwriting: "Songwriting",
  samples: "Samples",
  charts: "Charts",
};

export const tickerFactSchema = z.object({ kind: z.enum(tickerKinds), text: z.string().max(300) });
export type TickerFact = z.infer<typeof tickerFactSchema>;

/** Auswahl aus Speicher/Konto lesen: unbekannte Kategorien fallen weg, nichts Gültiges = alle */
export function tickerKindsFrom(raw: unknown): TickerKind[] {
  if (!Array.isArray(raw)) return [...tickerKinds];
  const ok = tickerKinds.filter((k) => raw.includes(k));
  return raw.length === 0 ? [] : ok.length ? ok : [...tickerKinds];
}

/** Zahl lesbar: 2,3 Mio., 15.400 */
export function compactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(".", ",")} Mio.`;
  return n.toLocaleString("de-AT");
}
