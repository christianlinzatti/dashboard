import { create } from "zustand";
import { EXIT_BARS } from "@/lib/dance/evaluate";
import type { Choreography } from "@/lib/dance/plan";

/**
 * Nachspiel: der Applaus des Raums auf der Bühne. Nach dem Song steht die Bühne auf ihrem letzten Bild – die Reihe
 * bleibt stehen (statt in die Tanzplätze zurückzuspringen). Hört das Mikrofon Applaus im Raum
 * (lib/live/raum-jubel.ts), verbeugt sich die Reihe zu jeder Runde noch einmal (der letzte Takt des Songs läuft dafür
 * erneut, mit Licht, Kamera und Publikum); ruft die Menge „Zugabe!“, läuft der ganze Abgang noch einmal – Winken,
 * Sprechchor mit Fäusten, Verbeugung. Runden, die während einer Wiederholung kommen, warten, bis sie fertig ist.
 */

/** Runde: der letzte Takt (die Verbeugung) */
export const NACHSPIEL_ROUND_BARS = 1;
/** Zugabe: der Abgang ab dem ersten Viertel des Winkens (davor blendet er erst aus dem Tanz ein) */
export const NACHSPIEL_ENCORE_FROM_BARS = 0.25;
/** danach so viele Schläge auf dem letzten Bild stehen bleiben (Hände oben), bevor die Reihe wieder ruht */
export const NACHSPIEL_HOLD_BEATS = 2;
/** so viele Runden merkt sich der Store (ältere sind längst gespielt) */
const KEEP = 8;

export type NachspielRunde = { atMs: number; encore: boolean };
export type NachspielStand = { trackKey: string | null; rounds: NachspielRunde[] };

type Timing = Pick<Choreography, "durationMs" | "barMs" | "beatMs">;

/** ab welcher Songzeit eine Runde den Song wiederholt */
function replayFrom(c: Timing, encore: boolean): number {
  return c.durationMs - (encore ? EXIT_BARS - NACHSPIEL_ENCORE_FROM_BARS : NACHSPIEL_ROUND_BARS) * c.barMs;
}

/** wie lange (ms) eine Runde auf der Bühne dauert: Wiederholung und Stehenbleiben am Schluss */
export function replayLength(c: Timing, encore: boolean): number {
  return c.durationMs - replayFrom(c, encore) + NACHSPIEL_HOLD_BEATS * c.beatMs;
}

/** Songzeit der Bühne `sinceMs` nach Beginn einer Runde – null, wenn sie vorbei ist (oder noch nicht begonnen hat) */
export function replayAt(c: Timing, encore: boolean, sinceMs: number): number | null {
  if (!c.durationMs || sinceMs < 0 || sinceMs >= replayLength(c, encore)) return null;
  return Math.min(replayFrom(c, encore) + sinceMs, c.durationMs - 1);
}

/**
 * Songzeit der Bühne im Nachspiel zur Uhrzeit `now` (ms derselben Uhr wie `atMs`) – null, wenn gerade keine Runde
 * läuft. Runden spielen nacheinander: eine neue wartet, bis die vorige ganz gelaufen ist.
 */
export function nachspielAt(c: Timing & { trackKey: string }, s: NachspielStand, now: number): number | null {
  if (s.trackKey !== c.trackKey) return null;
  let free = -Infinity;
  for (const r of s.rounds) {
    const start = Math.max(r.atMs, free);
    if (now < start) return null;
    const t = replayAt(c, r.encore, now - start);
    if (t !== null) return t;
    free = start + replayLength(c, r.encore);
  }
  return null;
}

export const nachspiel = create<
  NachspielStand & {
    /** eine Runde Applaus ist beantwortet (zur Zugabe mit `encore`) */
    round: (trackKey: string, encore: boolean, now: number) => void;
    reset: () => void;
  }
>((set) => ({
  trackKey: null,
  rounds: [],
  round: (trackKey, encore, now) =>
    set((s) => ({
      trackKey,
      rounds: [...(s.trackKey === trackKey ? s.rounds : []), { atMs: now, encore }].slice(-KEEP),
    })),
  reset: () => set((s) => (s.trackKey === null && !s.rounds.length ? s : { trackKey: null, rounds: [] })),
}));

/**
 * Zum Ansehen ohne Mikrofon (eingefrorene Demo am Songende, z. B. `?demo=funkenflug&t=100000`):
 * `?nachspiel=<ms>` zeigt eine Runde Applaus `ms` nach ihrem Beginn, `?nachspiel=zugabe:<ms>` die Zugabe-Runde.
 */
export function forcedNachspiel(search?: string): { encore: boolean; sinceMs: number } | null {
  const v = new URLSearchParams(search ?? (typeof location === "undefined" ? "" : location.search)).get("nachspiel");
  const m = v?.match(/^(zugabe:)?(\d{1,6})$/);
  return m ? { encore: !!m[1], sinceMs: Number(m[2]) } : null;
}
