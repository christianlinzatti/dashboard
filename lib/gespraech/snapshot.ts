import type { Snapshot } from "@/lib/song-context/snapshot";
import { stelleVon, type Gespraech } from "./store";

/** Farben der Gesprächsbühne (Lampenlicht) */
const PALETTE = { dominant: "#4a2f28", accent: "#fcd34d" };

/** eindeutig neben den Song-Kennungen von Spotify (die kennen keinen Doppelpunkt) */
export const folgeKey = (id: string) => `folge:${id}`.slice(0, 200);

/**
 * Laufende Folge als Stand für Fernbedienung und Alexa: dieselbe Form wie bei Songs, damit Anzeige, Steuerung und
 * Quittungen gleich bleiben – `gespraech` sagt, dass es kein Song ist.
 */
export function gespraechSnapshot(g: Gespraech, now: number): Snapshot {
  const { folge } = g;
  return {
    trackKey: folgeKey(folge.id),
    title: folge.titel,
    artists: [{ name: folge.sendung.slice(0, 200), role: "main" }],
    album: folge.sendung,
    isPlaying: g.laeuft,
    positionMs: Math.round(stelleVon(g, now)),
    durationMs: Math.max(1, folge.dauerMs),
    section: null,
    activeSinger: null,
    bpm: 120,
    palette: PALETTE,
    light: null,
    updatedAt: Date.now(),
    gespraech: {
      art: folge.art,
      ...(folge.von ? { von: folge.von } : {}),
      ...(folge.kapitel.length ? { kapitel: folge.kapitel } : {}),
    },
  };
}
