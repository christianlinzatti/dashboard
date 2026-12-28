import { djRemix } from "./remix";
import { OHNE_PAARTANZ, taktOf, type TaktSong } from "./takt";

/**
 * Songs, zu denen nur ihr eigener Tanz passt: Sie haben eigene Tänze (`stil` in lib/dance/mixamo-clips.json), und dort laufen nur
 * diese. Bei anderer Musik mischt der Planer passende Tänze bloß öfter dazu (`nurStil`).
 */
export type Tanzstil = "walzer" | "tango" | "flamenco";

const TANGO = /tango/i;
/** … und seine Formen; „Rumba“ allein ist die kubanische */
const FLAMENCO = /flamenc|buler[ií]a|sevillana|sole[aá](?![a-zà-ü])|fandango|rumba (catalana|gitana)/i;
/** weiter hinten stehen nur noch Randbemerkungen */
const GENRES_MAX = 3;

/** Zum Ansehen in Demos: `?takt=3`, `?tanzstil=tango`, `?tanzstil=flamenco` */
export function tanzstilOf(
  song: TaktSong,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Tanzstil | null {
  const wahl = search && new URLSearchParams(search).get("tanzstil");
  if (wahl === "tango" || wahl === "flamenco") return wahl;
  const { genres } = song.music;
  const regie = song.show?.genres ?? [];
  const einzeln = !djRemix(song, search) && ![...genres, ...regie].some((g) => OHNE_PAARTANZ.test(g));
  // „Libertango“ und „Kriminal-Tango“ stehen meist unter Jazz oder Schlager
  const passt = (re: RegExp) => einzeln && [song.track.title, ...regie, ...genres.slice(0, GENRES_MAX)].some((x) => re.test(x));
  // vor dem Walzer: Fandango und Bulería stehen im Dreiertakt; vor dem Tango: „Tangos flamencos“ sind keiner
  if (passt(FLAMENCO)) return "flamenco";
  if (taktOf(song, search) === 3) return "walzer";
  return passt(TANGO) ? "tango" : null;
}
