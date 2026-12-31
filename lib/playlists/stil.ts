import { useStore } from "zustand";
import { PROFIL, type ShowProfil } from "@/lib/show/profil";
import { useSettings } from "@/lib/settings";
import { THEMES, type ThemeChoice } from "@/lib/stage/themes";
import { albumAbend, programmStore, type ProgrammSicht } from "./programm";
import type { ThemeId } from "@/lib/show/auswahl";
import type { Richtung } from "./richtung";
import type { PlaylistStil } from "./schema";

/**
 * Eigene Handschrift einer gemerkten Playlist: feste Bühne, Show-Profil und Motto (Seite /playlists, im Konto neben der
 * Playlist). Sie gilt, solange die Playlist oder ein Konzert daraus läuft, und geht dann vor die allgemeinen
 * Einstellungen – außer jemand stellt währenddessen von Hand um. Das Motto kann Namen enthalten („Omas 80.“): nur auf
 * dem Bildschirm zeigen, nie an KI, Alexa oder in Protokolle geben.
 */

/** So viele fremde Songs hintereinander (Wünsche der Gäste) unterbrechen ein Konzert aus einzelnen Songs nicht */
export const FREMD_MAX = 3;

/** Was gerade gilt; null: nichts Eigenes */
export function stilAus(s: Pick<ProgrammSicht, "programm" | "stil" | "vonHand" | "fremd">): PlaylistStil | null {
  if (!s.programm || !s.stil || s.fremd > FREMD_MAX) return null;
  const { buehne, profil, motto } = s.stil;
  return {
    ...(buehne && !s.vonHand.buehne ? { buehne } : {}),
    ...(profil && !s.vonHand.profil ? { profil } : {}),
    ...(motto ? { motto } : {}),
  };
}

/** „Festival · Karaoke · „Omas 80. Geburtstag““ für die Karte der Playlist */
export const stilText = (s: PlaylistStil | null | undefined, { motto = true } = {}) =>
  [s?.buehne && THEMES[s.buehne].label, s?.profil && `Profil ${PROFIL[s.profil].label}`, motto && s?.motto && `„${s.motto}“`]
    .filter(Boolean)
    .join(" · ");

const RICHTUNG_BUEHNE: Record<Richtung, ThemeId> = {
  techno: "lagerhalle",
  deutschrap: "hinterhof",
  hiphop: "hinterhof",
  deutschrock: "zeche",
};
/** eine Bühne für den ganzen Abend; passen die Musikrichtungen auf verschiedene, wählt weiter jeder Song seine */
export function buehneFuer(richtungen: readonly Richtung[] = []): ThemeId | null {
  const buehnen = new Set(richtungen.map((r) => RICHTUNG_BUEHNE[r]));
  return buehnen.size === 1 ? [...buehnen][0]! : null;
}
/** Konzert in einer Musikrichtung: seine Bühne steht den ganzen Abend, auch bei Balladen und Wünschen dazwischen */
export const abendBuehne = (s: Pick<ProgrammSicht, "programm" | "vonHand" | "fremd">): ThemeId | null =>
  s.vonHand.buehne || s.fremd > FREMD_MAX ? null : buehneFuer(s.programm?.richtungen);

/**
 * Bühnenwahl: Handschrift der Playlist vor der Einstellung; steht sie auf „Auto“, behalten ein Konzert in einer Musikrichtung
 * und ein Albumabend ihr Bühnenbild
 */
export function useBuehnenWahl(): ThemeChoice {
  const eingestellt = useSettings((s) => s.stage);
  const album = useStore(programmStore, (s) => (albumAbend(s) && !s.vonHand.buehne ? s.albumBuehne : null));
  const abend = useStore(programmStore, abendBuehne) ?? album;
  return useStore(programmStore, (s) => stilAus(s)?.buehne) ?? (eingestellt === "auto" && abend ? abend : eingestellt);
}

export const usePlaylistProfil = (): ShowProfil | undefined => useStore(programmStore, (s) => stilAus(s)?.profil);
