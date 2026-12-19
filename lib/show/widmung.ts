import type { SongStatic } from "@/lib/song-context/schema";
import { spokenTitle } from "./announce";

/**
 * „Dein Song“: persönliche Meilensteine aus Last.fm. Läuft ein Song zum 10., 25., 50., 100. … Mal (oder der 100., 250. …
 * Song eines Künstlers), widmet der Sänger ihn dir – in der Ansage zum Songstart und auf einem Schild in der Menge. Ohne
 * Meilenstein bekommt dein meistgehörter Song aller Zeiten (Last.fm) die Widmung.
 *
 * Datenschutz: Der Vorname kommt nur aus der eigenen Sitzung (Spotify-Profil) und bleibt im Browser – er geht nicht an
 * die KI-Regie, nicht in Protokolle und nicht in gespeicherte Songdaten.
 */
export const SONG_MEILENSTEINE = [10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 750, 1000] as const;
export const KUENSTLER_MEILENSTEINE = [100, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 10_000] as const;

export type Widmung = { kind: "song" | "kuenstler" | "top"; nth: number };

type WidmungSong = Pick<SongStatic, "artists"> & Partial<Pick<SongStatic, "user">>;

/**
 * Meilenstein dieses Abspielens: Last.fm zählt den laufenden Song erst nach dem Scrobbeln mit – das hier ist also das
 * (Zahl + 1). Mal. Der Song geht vor dem Künstler, beide vor dem meistgehörten Song; ohne Last.fm keiner.
 */
export function widmungFor(song: WidmungSong): Widmung | null {
  const plays = song.user?.trackPlays;
  if (plays !== undefined && (SONG_MEILENSTEINE as readonly number[]).includes(plays + 1))
    return { kind: "song", nth: plays + 1 };
  const lead = song.artists[0];
  const artistPlays = lead ? song.user?.artists[lead.spotifyId]?.plays : undefined;
  if (artistPlays !== undefined && (KUENSTLER_MEILENSTEINE as readonly number[]).includes(artistPlays + 1))
    return { kind: "kuenstler", nth: artistPlays + 1 };
  // dein meistgehörter Song überhaupt (nth: Platz 1)
  if (song.user?.topRank === 1) return { kind: "top", nth: 1 };
  return null;
}

/**
 * Vorname aus dem Anzeigenamen des Spotify-Profils: das erste Wort aus Buchstaben. Nichts, wenn der Name wie eine
 * Konto-ID aussieht (Ziffern, sehr lang) – dann spricht der Sänger dich ohne Namen an.
 */
export function firstName(display: string | null | undefined): string | undefined {
  const word = display?.trim().split(/[\s._-]+/)[0] ?? "";
  if (!/^\p{L}[\p{L}'’]{0,19}$/u.test(word)) return undefined;
  return word[0]!.toLocaleUpperCase("de-DE") + word.slice(1);
}

/** 1000 → „1000.“, mit Tausenderpunkt ab 10 000 */
const ordinal = (n: number) => `${n >= 10_000 ? n.toLocaleString("de-DE") : n}.`;

/** Ansage des Sängers zur Widmung */
export function widmungLine(w: Widmung, title: string, artist: string, name?: string): string {
  const an = name ? `an ${name}` : "an dich da draußen";
  const t = spokenTitle(title);
  if (w.kind === "top") return `Der hier geht raus ${an} – dein meistgehörter Song überhaupt: „${t}“!`;
  return w.kind === "song"
    ? `Der hier geht raus ${an} – zum ${ordinal(w.nth)} Mal „${t}“!`
    : `${name ? `${name}, das` : "Das"} ist dein ${ordinal(w.nth)} Song von ${artist} – „${t}“ ist für dich!`;
}

/** Schild in der Menge zur Widmung (kurz genug fürs Schild) */
export function widmungSign(w: Widmung, name?: string): string {
  return name ? `Für ${name} ♥` : w.kind === "top" ? "Deine Nr. 1 ♥" : `${ordinal(w.nth)} Mal ♥`;
}

/** Demo und Sichtprüfung: ?widmung=song|kuenstler|top (100. Mal, 500. Song bzw. meistgehörter Song) */
export function forcedWidmung(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Widmung | null {
  const v = search ? new URLSearchParams(search).get("widmung") : null;
  if (v === "top") return { kind: "top", nth: 1 };
  return v === "song" ? { kind: "song", nth: 100 } : v === "kuenstler" ? { kind: "kuenstler", nth: 500 } : null;
}
