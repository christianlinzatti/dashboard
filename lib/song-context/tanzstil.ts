import { djRemix } from "./remix";
import { OHNE_PAARTANZ, taktOf, type TaktSong } from "./takt";

/**
 * Songs, zu denen nur ihr eigener Tanz passt: Sie haben eigene Tänze (`stil` in lib/dance/mixamo-clips.json), und dort laufen nur
 * diese. Bei anderer Musik mischt der Planer passende Tänze bloß öfter dazu (`nurStil`).
 */
export type Tanzstil = "walzer" | "tango";

const TANGO = /tango/i;
/** weiter hinten stehen nur noch Randbemerkungen */
const GENRES_MAX = 3;

/** Zum Ansehen in Demos: `?takt=3`, `?tanzstil=tango` */
export function tanzstilOf(
  song: TaktSong,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Tanzstil | null {
  if (taktOf(song, search) === 3) return "walzer";
  if (search && new URLSearchParams(search).get("tanzstil") === "tango") return "tango";
  const { genres } = song.music;
  const regie = song.show?.genres ?? [];
  if (djRemix(song, search) || [...genres, ...regie].some((g) => OHNE_PAARTANZ.test(g))) return null;
  // „Libertango“ und „Kriminal-Tango“ stehen meist unter Jazz oder Schlager
  return [song.track.title, ...regie, ...genres.slice(0, GENRES_MAX)].some((x) => TANGO.test(x)) ? "tango" : null;
}
