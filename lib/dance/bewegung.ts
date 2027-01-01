import type { Move, Phrase } from "@/lib/dance/typen";

/**
 * Bewegungen einer Phrase lesen: Teile, Clips, Schlag im Clip, seitenverkehrt.
 */

/** Schlag im Clip (gerundet), den eine Bewegung zur Songzeit `atMs` erreicht hat – mit Halftime halb so schnell */
export function clipBeatAt(m: Pick<Move, "clipStartMs" | "offsetBeats" | "half">, atMs: number, timeScale: number): number {
  return Math.round(((atMs - m.clipStartMs) / 1000) * timeScale * 2 * (m.half ? 0.5 : 1) + m.offsetBeats);
}

/** Halftime-Phrase: die ganze Gruppe tanzt ihre Clips auf halber Geschwindigkeit (im Kontrast nur die Crew) */
export const isHalftime = (p: Pick<Phrase, "moves">) => Object.values(p.moves).every((m) => m.half);

/** Tanzt diese Figur zur Songzeit `t` in halbem Tempo? Ohne Figur: die ganze Gruppe */
export function halbAt(p: Pick<Phrase, "moves" | "startMs" | "endMs">, t: number, id?: string): boolean {
  const m = id === undefined ? undefined : p.moves[id];
  return m ? !!moveParts(m, p.startMs, p.endMs).findLast((x) => x.from <= t)?.part.half : isHalftime(p);
}

/** Bewegung bzw. Schritt seitenverkehrt oder normal */
export function withSide<T extends { mirror?: true }>(m: T, mirror: boolean): T {
  const { mirror: _old, ...rest } = m;
  void _old;
  return (mirror ? { ...rest, mirror: true } : rest) as T;
}

/** Der Teil einer Bewegung, der am Ende ihrer Phrase läuft (mit Wechseln der letzte) */
export function lastPart(m: Move): Omit<Move, "then"> {
  const last = m.then?.at(-1);
  if (!last) return m;
  const { atMs, why, ...step } = last;
  void atMs;
  void why;
  return step;
}

/** Alle Clips einer Bewegung (mit Wechseln mehrere) */
export function moveClips(m: Move): string[] {
  return [...new Set([m.clip, ...(m.then ?? []).map((s) => s.clip)])];
}

/** Teile einer Bewegung in ihrer Phrase mit Zeitraum (Songzeit) */
export function moveParts(m: Move, startMs: number, endMs: number): { part: Omit<Move, "then">; from: number; to: number }[] {
  const steps = m.then ?? [];
  return [m, ...steps].map((part, k) => ({ part, from: k ? steps[k - 1]!.atMs : startMs, to: steps[k]?.atMs ?? endMs }));
}
