import { createStore } from "zustand/vanilla";
import { anschluesse, type Anschluss } from "@/lib/dance/typen";

/**
 * Übergang zwischen zwei Songs: welcher Song gerade „angesagt“ wird (Umbau, Zugabe oder Anschluss) und ob das Licht schon
 * wieder an ist. Gesetzt vom Abend-Tracker beim Songwechsel (unabhängig davon, ob Komponenten neu aufgebaut werden).
 */
/** Umbau, Zugabe-Rufe oder ein Übergang ohne Umbau (lib/show/anschluss.ts: fließend, runter, hoch) */
export type TransitionKind = "umbau" | "zugabe" | Anschluss;
export const transitionKinds: readonly TransitionKind[] = ["umbau", "zugabe", ...anschluesse];

type State = {
  key: string | null;
  kind: TransitionKind | null;
  /** Song, dessen Übergang schon ausgeblendet ist */
  hidden: string | null;
  start: (key: string, kind: TransitionKind) => void;
  hide: (key: string) => void;
  reset: () => void;
};

export const transitionStore = createStore<State>()((set) => ({
  key: null,
  kind: null,
  hidden: null,
  start: (key, kind) => set({ key, kind, hidden: null }),
  hide: (key) => set((s) => (s.key === key ? { hidden: key } : s)),
  reset: () => set({ key: null, kind: null, hidden: null }),
}));

/** Anschluss des Songs an den vorigen (nur wenn der Übergang zu genau diesem Song gehört) */
export function anschlussOf(s: { key: string | null; kind: TransitionKind | null }, trackKey: string | undefined) {
  return trackKey && s.key === trackKey ? anschluesse.find((a) => a === s.kind) : undefined;
}
