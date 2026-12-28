import { djRemix } from "./remix";

/**
 * Taktart eines Songs: Viervierteltakt oder Walzer (Dreivierteltakt). Keine der Tempo-Quellen nennt sie, darum aus dem,
 * was bekannt ist: die KI-Regie kennt den Song, der Titel nennt den Walzer, oder ein Genre tut es.
 */
export type Takt = 3 | 4;

const WALZER = /walzer|\bwaltz(es)?\b|\bvalse\b|\bvals\b|\bl(ä|ae)ndler\b/i;
/** Strauss hat das Genre „Walzer“, der Radetzkymarsch steht trotzdem im geraden Takt */
const GERADE = /marsch|\bmarch\b|polka|galopp?\b|quadrille|tango|foxtrott?\b/i;
/** „Christoph Waltz“ im Rap ist kein Tanz */
export const OHNE_PAARTANZ = /hip.?hop|rap\b|techno|\bhouse\b|\bedm\b|\bdrill\b/i;

export type TaktSong = {
  track: { title: string };
  music: { genres: string[] };
  show?: { genres: string[]; dreiviertel?: boolean };
};

/** Schläge je Takt. Demos stehen alle im Viervierteltakt – zum Ansehen `?takt=3`. */
export function taktOf(
  song: TaktSong,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Takt {
  if (search && new URLSearchParams(search).get("takt") === "3") return 3;
  const genres = [...song.music.genres, ...(song.show?.genres ?? [])];
  // zum Remix tanzt die Crew House (lib/song-context/remix.ts)
  if (djRemix(song, search) || genres.some((g) => OHNE_PAARTANZ.test(g))) return 4;
  if (song.show?.dreiviertel) return 3;
  const { title } = song.track;
  if (WALZER.test(title)) return 3;
  return !GERADE.test(title) && genres.some((g) => WALZER.test(g)) ? 3 : 4;
}
