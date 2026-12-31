import { createStore } from "zustand/vanilla";
import type { Eroeffnung, Mitruf } from "@/lib/dance/typen";
import type { PlanMoment } from "@/lib/show/momente";
import type { AblaufOrt } from "@/lib/show/regie-notiz";
import type { NameSyllable } from "./name-calls";
import type { EffectKind, ThemeId } from "@/lib/show/auswahl";
import type { MicCheck } from "./vorspann-show";

type StageNow = {
  id: ThemeId;
  effects: EffectKind[];
  /** Stellen im Song für Regie-Notizen (lib/show/regie-notiz.ts) */
  orte?: AblaufOrt[];
};
/** Vorspann des laufenden Songs für den Ton der Menge (Sprechchor, Mikrofon-Check des Roadies) */
type OpeningSound = { trackKey: string; chant: NameSyllable[]; micCheck: MicCheck | null };

/**
 * Welche Bühne gerade steht (für die Fernbedienung: nur Effekte anbieten, die es dort gibt) und was der Vorspann des
 * Songs zu hören gibt (lib/live/crowd-sound.ts rechnet nicht selbst die Choreografie aus)
 */
export const stageInfo = createStore<{
  current: StageNow | null;
  opening: OpeningSound | null;
  /** besondere Momente dieses Songs (lib/show/momente.ts) – der Abend-Tracker schreibt sie ins Protokoll */
  momente: { trackKey: string; plan: PlanMoment[] } | null;
  /** was die Menge während des Songs ruft und singt (lib/live/mitruf.ts) */
  mitrufe: { trackKey: string; plan: Mitruf[] } | null;
  /** Eröffnung des Abends (lib/stage/eroeffnung.ts): solange sein Name auf der Wand steht, halten sich die Einblendungen zurück */
  eroeffnung: ({ trackKey: string } & Eroeffnung) | null;
  set: (c: StageNow | null) => void;
  setOpening: (o: OpeningSound | null) => void;
  setMitrufe: (m: { trackKey: string; plan: Mitruf[] } | null) => void;
  setMomente: (m: { trackKey: string; plan: PlanMoment[] } | null) => void;
  setEroeffnung: (e: ({ trackKey: string } & Eroeffnung) | null) => void;
}>()((set) => ({
  current: null,
  opening: null,
  momente: null,
  mitrufe: null,
  eroeffnung: null,
  set: (current) => set({ current }),
  setOpening: (opening) => set({ opening }),
  setMitrufe: (mitrufe) => set({ mitrufe }),
  setMomente: (momente) => set({ momente }),
  setEroeffnung: (eroeffnung) => set({ eroeffnung }),
}));
