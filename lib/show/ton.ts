import { crowdStyleFor, songGenres } from "@/lib/stage/band";
import { forcedDeutschrock } from "@/lib/stage/fankurve";
import { forcedRap } from "@/lib/stage/geldregen";
import { songtypOf } from "@/lib/song-context/charakter";
import { istDeutschrock } from "@/lib/song-context/genres";
import type { SongStatic } from "@/lib/song-context/schema";

/**
 * Tonfall des Abends: Ein Rapper redet anders mit der Menge als eine Deutschrock-Band, und ein DJ sagt fast nichts. Danach richten sich
 * Ansagen (`announce.ts`), Zwischenrufe (`zwischenrufe.ts`), Motto (`motto.ts`) und Schilder in der Menge (`fan-signs.ts`). Alle anderen
 * Richtungen (`null`) sprechen wie bisher.
 */
export type Ton = "rap" | "deutschrock" | "techno";

export const TON_NAME: Record<Ton, string> = { rap: "Rap", deutschrock: "Deutschrock", techno: "Techno" };

export function tonOf(
  song: Pick<SongStatic, "music" | "artists" | "track">,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Ton | null {
  if (forcedRap(search)) return "rap";
  if (forcedDeutschrock(search)) return "deutschrock";
  const typ = songtypOf(song, search);
  const stil = crowdStyleFor(song);
  // Deutschrap mit einem Deutschrock-Etikett weiter hinten bleibt Rap
  if (typ === "hiphop" || stil === "rap") return "rap";
  if (istDeutschrock(songGenres(song))) return "deutschrock";
  return typ === "techno" || stil === "techno" ? "techno" : null;
}
