import type { Choreography } from "@/lib/dance/typen";
import { lastStartedIndex } from "@/lib/song-context/derive";
import type { Takt } from "@/lib/song-context/takt";

/**
 * Wo im Song: laufende Phrase und Abgang. Klein und ohne die Bewegungen, damit Licht, Publikum und Übergänge nicht die
 * ganze Auswertung (evaluate.ts) brauchen.
 */

export function phraseIndexAt(c: Pick<Choreography, "phrases">, t: number) {
  return Math.max(lastStartedIndex(c.phrases, t), 0);
}

/** Schläge je Takt: 4, im Walzer 3 (lib/song-context/takt.ts) */
export const taktVon = (c: Pick<Choreography, "barMs" | "beatMs">): Takt => (Math.round(c.barMs / c.beatMs) === 3 ? 3 : 4);

/** Abgang: Winken und Verbeugung in den letzten Takten */
export const EXIT_BARS = 2;

/** Abgang zur Zeit t: null (auch im DJ-Set, lib/show/dj-set.ts), oder Winken (vorletzter Takt) bzw. Verbeugung (letzter Takt) mit Fortschritt 0..1 */
export function exitAt(c: Choreography, t: number): { phase: "winken" | "verbeugen"; u: number } | null {
  const end = c.durationMs ?? 0;
  const start = end - EXIT_BARS * c.barMs;
  if (!end || c.nahtlos || t < start || t >= end) return null;
  const bar = (t - start) / c.barMs;
  return bar < EXIT_BARS - 1 ? { phase: "winken", u: bar / (EXIT_BARS - 1) } : { phase: "verbeugen", u: bar - (EXIT_BARS - 1) };
}
