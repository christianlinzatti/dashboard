import { createStore } from "zustand/vanilla";
import { NEW_EVENING_MS, recapStore } from "@/lib/show/recap";
import { besteStelle, type Stelle, type Vorlage } from "./moment";

/** Vorlage des Songs, der gerade läuft, und bis wohin er zu hören war (nur im Speicher, je Bild fortgeschrieben) */
let laufend: Vorlage | null = null;
let gehoertBis = 0;

export type Fund = Stelle & { vorlage: Vorlage; at: number };
type Phase = "aus" | "zeichnen" | "hochladen" | "fertig" | "fehler";

type State = {
  /** bester Auftritt des Abends */
  beste: Fund | null;
  phase: Phase;
  /** Fortschritt beim Zeichnen 0..1 */
  anteil: number;
  id: string | null;
  fehler: string | null;
  setze: (s: Partial<Pick<State, "phase" | "anteil" | "id" | "fehler">>) => void;
};

export const videoStore = createStore<State>()((set) => ({
  beste: null,
  phase: "aus",
  anteil: 0,
  id: null,
  fehler: null,
  setze: (s) => set(s),
}));

/** Song vorbei: war er besser als alles bisher? Bei Gleichstand gewinnt der spätere (der Abend steigert sich) */
export function schliesseAb(now = Date.now()) {
  const v = laufend;
  const bis = gehoertBis;
  laufend = null;
  gehoertBis = 0;
  if (!v) return;
  const log = recapStore.getState().log.findLast((e) => e.trackKey === v.song.trackKey);
  const stelle = besteStelle(v, bis, log);
  if (!stelle) return;
  const { beste } = videoStore.getState();
  if (beste && now - beste.at < NEW_EVENING_MS && beste.punkte > stelle.punkte) return;
  videoStore.setState({ beste: { ...stelle, vorlage: v, at: now }, phase: "aus", anteil: 0, id: null, fehler: null });
}

/** Die Bühne hat (neu) geplant – Tempo, Lyrics und Regie kommen auch noch nach dem Songstart */
export function merkeVorlage(v: Vorlage) {
  if (laufend && laufend.song.trackKey !== v.song.trackKey) schliesseAb();
  laufend = v;
}

export function gehoert(trackKey: string, positionMs: number) {
  if (laufend?.song.trackKey === trackKey && positionMs > gehoertBis) gehoertBis = positionMs;
}

/** Auftritt des laufenden Abends; nach sechs Stunden Pause ist er vorbei */
export const fundVon = (beste: Fund | null, now: number) => (beste && now - beste.at < NEW_EVENING_MS ? beste : null);
