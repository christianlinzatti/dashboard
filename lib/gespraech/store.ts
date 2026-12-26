import { createStore } from "zustand/vanilla";
import { measuredPosition, reconcilePosition } from "@/lib/spotify/clock";
import type { Folge } from "./folge";

/** Laufende Podcast-Folge bzw. Hörbuch – eigener Stand neben dem Song-Kontext, der nur Musik kennt */
export type Gespraech = {
  folge: Folge;
  laeuft: boolean;
  positionMs: number;
  /** Messzeitpunkt (performance.now()) */
  am: number;
  /** Spotify-Gerät und Lautstärke (Fernbedienung) */
  device?: string;
  volume?: number;
  /** zum Ansehen eingefroren (`?gespraech=…`) */
  fest?: boolean;
};

export const gespraechStore = createStore<{ jetzt: Gespraech | null }>()(() => ({ jetzt: null }));

export const stelleVon = (g: Gespraech, now: number) =>
  Math.min(g.folge.dauerMs, g.positionMs + (g.laeuft && !g.fest ? Math.max(0, now - g.am) : 0));

/** läuft gerade ein Gespräch? (Ruhezeit, neue Fassung laden) */
export const gespraechLaeuft = () => !!gespraechStore.getState().jetzt?.laeuft;

/** Antwort von /api/now-playing übernehmen */
export function uebernimm(
  np: { folge: Folge; laeuft: boolean; progressMs: number; device?: string; volume?: number },
  rttMs: number,
  now: number,
) {
  const alt = gespraechStore.getState().jetzt;
  const gemessen = np.laeuft ? measuredPosition(np.progressMs, rttMs) : np.progressMs;
  const gleich = alt?.folge.id === np.folge.id;
  gespraechStore.setState({
    jetzt: {
      // dieselbe Folge behält ihr Objekt: sonst zeichnete die Oberfläche bei jeder Abfrage neu
      folge: gleich ? alt.folge : np.folge,
      laeuft: np.laeuft,
      positionMs: gleich && alt.laeuft === np.laeuft ? reconcilePosition(stelleVon(alt, now), gemessen) : gemessen,
      am: now,
      device: np.device,
      volume: np.volume,
    },
  });
}

export function gespraechVorbei() {
  const { jetzt } = gespraechStore.getState();
  if (jetzt && !jetzt.fest) gespraechStore.setState({ jetzt: null });
}
