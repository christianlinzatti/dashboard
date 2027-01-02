import type { SongStatic } from "@/lib/song-context/schema";
import { djRemix } from "@/lib/song-context/remix";
import { istDeutschrock } from "@/lib/song-context/genres";
import { rocktanz } from "./deutschrock";
import { NUR_STIL_GEWICHT } from "./mixamo";
import { NUR_RAP, strassentanz, tanztRap } from "./rap";
import { CLUB_GEWICHT, clubtanz, hartGewicht, harttanz, tanztClub, tanztHart } from "./techno";

/**
 * Welche Tänze für diesen Song in Frage kommen und wie viel die selbst gebauten zählen. Techno, Rap und Deutschrock tanzen nur, was dorthin
 * gehört; harte Richtungen wie Hardtekk noch enger. Bei Rap und Deutschrock zählen die eigenen Tänze wie die übrigen passenden: es gibt genug davon.
 */
export function tanzauswahl(
  song: SongStatic,
  genres: readonly string[],
): { passt: (clip: string) => boolean; eigene: (clip: string) => number } {
  if (!djRemix(song)) {
    if (tanztHart(song, genres)) return { passt: harttanz, eigene: hartGewicht(genres) };
    if (tanztClub(song)) return { passt: clubtanz, eigene: () => CLUB_GEWICHT };
    if (tanztRap(song)) return { passt: strassentanz, eigene: () => 2 };
    if (istDeutschrock(genres)) return { passt: rocktanz, eigene: () => 2 };
  }
  return { passt: (c) => !NUR_RAP.includes(c), eigene: () => NUR_STIL_GEWICHT };
}
