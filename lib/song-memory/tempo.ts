import { resolveOctave } from "@/lib/audio/lock";
import type { SongMemory } from "./memory";

/** So viele Messungen müssen übereinstimmen, damit ein Tempo ohne oder gegen die Quelle aus dem Netz als bekannt gilt */
const BESTAETIGT = 2;

/**
 * Was vor dem ersten Schlag über das Tempo bekannt ist – aus dem Netz (Deezer, ReccoBeats) und dem Song-Gedächtnis:
 * - `hint`: gilt als bekannt; das Mikrofon löst damit Oktavfehler auf (`resolveOctave`)
 * - `start`: damit tanzt die Bühne, bis das Mikrofon das Tempo selbst erkannt hat
 *
 * Eine einzelne Messung ist nur `start`: ohne Quelle rastet das Mikrofon manchmal bei zwei Dritteln des Tempos ein. Als
 * `hint` würde sie die nächste Messung zu sich hinziehen und sich so selbst bestätigen.
 */
export function tempoVorab(
  netz: number | undefined,
  mem: Pick<SongMemory, "bpm" | "bpmSeen" | "dreier"> | null | undefined,
): { hint?: number; start?: number } {
  // im gehörten Dreiertakt zählt der Schlag, auf den drei gehen – Quellen nennen dort oft punktierte Viertel oder Halbe
  if (mem?.dreier) return { hint: mem.dreier.bpm, start: mem.dreier.bpm };
  const sicher = (mem?.bpmSeen ?? 1) >= BESTAETIGT;
  if (!mem?.bpm) return { hint: netz, start: netz };
  if (!netz) return { hint: sicher ? mem.bpm : undefined, start: mem.bpm };
  // passt die Messung zur Quelle (auch halb, doppelt, zwei Drittel), ist sie genauer; sonst muss sie bestätigt sein
  const gemessen = resolveOctave(mem.bpm, netz);
  const passt = Math.abs(gemessen / netz - 1) <= 0.06;
  const bpm = passt ? gemessen : sicher ? mem.bpm : netz;
  return { hint: bpm, start: bpm };
}
