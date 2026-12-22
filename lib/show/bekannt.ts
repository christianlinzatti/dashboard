import type { SongStatic } from "@/lib/song-context/schema";
import { forcedLiveWissen, liveWissenFor } from "./live-wissen";

/**
 * Mitsing-Ansicht für bekannte Songs (KONZEPT Stufe 20): kennt die Menge den Song (Fan-Liebling laut Live-Wissen) oder
 * kennst du ihn selbst (sehr oft gehört, Last.fm), ist der ganze Song zum Mitsingen da – nicht nur der Refrain. Die
 * Lyrics-Anzeige zeigt den Mitsing-Hinweis dann auch in den Strophen und bleibt bei der ganzen Zeile (Karaoke), statt
 * Wort für Wort oder als Schreibmaschine zu erscheinen.
 * Ohne Live-Statistik und Hörzahlen (Demos) bleibt alles wie bisher.
 */
export type Bekannt = "liebling" | "oft";

/** so oft gehört gilt ein Song als auswendig gekannt (Last.fm zählt bis zum Ende des Songs) */
export const BEKANNT_PLAYS = 50;

type BekanntSong = Pick<SongStatic, "artists" | "track"> & Partial<Pick<SongStatic, "user" | "setlists">>;

export function bekanntFor(song: BekanntSong): Bekannt | null {
  if (liveWissenFor({ artists: song.artists, track: song.track, setlists: song.setlists })?.kind === "liebling")
    return "liebling";
  return (song.user?.trackPlays ?? 0) >= BEKANNT_PLAYS ? "oft" : null;
}

/** Demo und Sichtprüfung: ?bekannt=liebling|oft (auch ?live=liebling) */
export function forcedBekannt(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Bekannt | null {
  const v = search ? new URLSearchParams(search).get("bekannt") : null;
  if (v === "liebling" || v === "oft") return v;
  return forcedLiveWissen(search)?.kind === "liebling" ? "liebling" : null;
}

/** Hinweis außerhalb des Refrains */
export const BEKANNT_LABEL: Record<Bekannt, string> = {
  liebling: "Alle singen mit",
  oft: "Kennst du – mitsingen",
};
