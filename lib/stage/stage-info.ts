import { createStore } from "zustand/vanilla";
import type { NameSyllable } from "./name-calls";
import type { EffectKind, ThemeId } from "./themes";
import type { MicCheck } from "./vorspann-show";

/** Vorspann des laufenden Songs für den Ton der Menge (Sprechchor, Mikrofon-Check des Roadies) */
export type OpeningSound = { trackKey: string; chant: NameSyllable[]; micCheck: MicCheck | null };

/**
 * Welche Bühne gerade steht (für die Fernbedienung: nur Effekte anbieten, die es dort gibt) und was der Vorspann des
 * Songs zu hören gibt (lib/live/crowd-sound.ts rechnet nicht selbst die Choreografie aus)
 */
export const stageInfo = createStore<{
  current: { id: ThemeId; effects: EffectKind[] } | null;
  opening: OpeningSound | null;
  set: (c: { id: ThemeId; effects: EffectKind[] } | null) => void;
  setOpening: (o: OpeningSound | null) => void;
}>()((set) => ({
  current: null,
  opening: null,
  set: (current) => set({ current }),
  setOpening: (opening) => set({ opening }),
}));
