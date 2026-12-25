import { createStore } from "zustand/vanilla";

/**
 * Umbaupause (KONZEPT Stufe 22): drückt jemand auf Pause, bleibt die Bühne nicht stehen – das Saallicht geht an, die
 * Kamera wandert, die Crew trinkt einen Schluck, winkt und plaudert, die Menge ratscht, und die Setlist hängt aus.
 * Was wann passiert, steht in `lib/stage/umbaupause.ts`; hier nur, seit wann pausiert ist.
 */

/** So lange nach „Pause“ bleibt alles, wie es war (kurz angehalten, weil jemand etwas fragt) */
export const PAUSE_AB_MS = 4000;

type State = {
  /** Beginn der Pause (performance.now()), null: es läuft Musik */
  seit: number | null;
  /** die Umbaupause hat begonnen (nach `PAUSE_AB_MS`): Setlist zeigen, Lyrics weg */
  aktiv: boolean;
  beginnt: (seit: number) => void;
  laeuft: () => void;
  vorbei: () => void;
};
export const pauseStore = createStore<State>()((set) => ({
  seit: null,
  aktiv: false,
  beginnt: (seit) => set((s) => (s.seit === null ? { seit, aktiv: false } : s)),
  laeuft: () => set((s) => (s.seit === null || s.aktiv ? s : { aktiv: true })),
  vorbei: () => set((s) => (s.seit === null && !s.aktiv ? s : { seit: null, aktiv: false })),
}));

/** Demos und Screenshots: `?pause=<ms>` – so lange dauert die Pause schon (eingefroren) */
export function forcedPause(): number | null {
  if (typeof window === "undefined") return null;
  const v = new URLSearchParams(window.location.search).get("pause");
  const ms = Number(v);
  return v && Number.isFinite(ms) && ms >= 0 ? ms : null;
}
