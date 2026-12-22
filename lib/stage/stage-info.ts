import { createStore } from "zustand/vanilla";
import type { PlanMoment } from "@/lib/show/momente";
import type { AblaufOrt } from "@/lib/show/regie-notiz";
import type { NameSyllable } from "./name-calls";
import type { EffectKind, ThemeId } from "./themes";
import type { MicCheck } from "./vorspann-show";

export type StageNow = {
  id: ThemeId;
  effects: EffectKind[];
  /** Stellen im Song für Regie-Notizen (lib/show/regie-notiz.ts) */
  orte?: AblaufOrt[];
};
/** Vorspann des laufenden Songs für den Ton der Menge (Sprechchor, Mikrofon-Check des Roadies) */
export type OpeningSound = { trackKey: string; chant: NameSyllable[]; micCheck: MicCheck | null };

/**
 * Welche Bühne gerade steht (für die Fernbedienung: nur Effekte anbieten, die es dort gibt) und was der Vorspann des
 * Songs zu hören gibt (lib/live/crowd-sound.ts rechnet nicht selbst die Choreografie aus)
 */
export const stageInfo = createStore<{
  current: StageNow | null;
  opening: OpeningSound | null;
  /** besondere Momente dieses Songs (lib/show/momente.ts) – der Abend-Tracker schreibt sie ins Protokoll */
  momente: { trackKey: string; plan: PlanMoment[] } | null;
  set: (c: StageNow | null) => void;
  setOpening: (o: OpeningSound | null) => void;
  setMomente: (m: { trackKey: string; plan: PlanMoment[] } | null) => void;
}>()((set) => ({
  current: null,
  opening: null,
  momente: null,
  set: (current) => set({ current }),
  setOpening: (opening) => set({ opening }),
  setMomente: (momente) => set({ momente }),
}));
