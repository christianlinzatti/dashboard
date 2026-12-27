import type { Choreography } from "@/lib/dance/typen";
import { phraseIndexAt, taktVon } from "@/lib/dance/zeit";

/**
 * Grundbausteine der Band: Schlag-Raster, Impulse nach einem Treffer, gehörte Schläge und Nicken.
 * Zustandslos aus Songzeit und Choreografie (gleiche Zeit → gleiches Bild).
 */

/** Abklingzeit eines Treffers (ms) */
const DECAY_MS = 140;

export const pulse = (sinceMs: number, decay = DECAY_MS) => (sinceMs < 0 ? 0 : Math.exp(-sinceMs / decay));

/** Schlag-Raster: Schlag im Takt (0..3, im Walzer 0..2), Zeit seit dem Schlag und Takt seit Phrasenbeginn */
export function grid(c: Choreography, t: number, anchorMs: number | null) {
  const base = anchorMs ?? 0;
  const beats = (t - base) / c.beatMs;
  const beat = Math.floor(beats);
  const since = (beats - beat) * c.beatMs;
  const p = c.phrases[phraseIndexAt(c, t)];
  const barInPhrase = p ? Math.floor((t - p.startMs) / c.barMs) : 0;
  const takt = taktVon(c);
  return { beatInBar: ((beat % takt) + takt) % takt, since, phrase: p, barInPhrase, beats };
}

/** Gehörte Schläge (Mikrofon): Songzeit des letzten Treffers je Trommel (Toms und Becken nicht immer gemessen) */
export type HeardDrums = {
  kick: number | null;
  snare: number | null;
  hat: number | null;
  tom?: number | null;
  floor?: number | null;
  ride?: number | null;
  crash?: number | null;
  hatOpen?: number | null;
  /** Beginn des laufenden Snare-Wirbels (lib/audio/drums.ts) */
  snareRoll?: number | null;
};

/** Kopfnicken der Musiker im Takt (Rad, nach vorn); bei Rock-Refrains Headbangen */
export function headNodAt(c: Choreography, t: number, anchorMs: number | null = null, rock = false): number {
  const { phrase, since } = grid(c, t, anchorMs);
  if (!phrase || phrase.energy <= 0) return 0;
  const hard = rock && (phrase.section === "chorus" || phrase.energy >= 3);
  const down = Math.sin(Math.PI * Math.min(since / c.beatMs, 1));
  return down * (hard ? 0.45 : 0.12);
}

export const smooth = (u: number) => u * u * (3 - 2 * u);

/** Ein Nicken zur Seite `side` über `k` 0..1: Kopf hin und zurück (`look`), in der Mitte kurz nach unten (`nod`) */
export function nodShape(k: number, side: number): { look: number; nod: number } {
  if (k < 0 || k >= 1) return { look: 0, nod: 0 };
  const dip = Math.max(0, Math.min(1, (k - 0.3) / 0.4));
  return { look: side * Math.sin(Math.PI * k), nod: Math.sin(Math.PI * dip) };
}
