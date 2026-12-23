import { hash } from "@/lib/avatars/casting";
import { ENTRANCE_CLIPS, FAREWELL_CLIPS } from "@/lib/dance/clips";
import type { SongStatic } from "@/lib/song-context/schema";
import { vertraut } from "@/lib/stage/identitaet";
import { isDemo } from "@/lib/stage/saison";

/**
 * Tour-Rituale: Wer bei dir oft läuft (oder dem du folgst), hat seine feste Begrüßung, seine Schlussgeste, seine
 * Verbeugung und einen Musiker, der das erste Solo bekommt – jeden Abend gleich, aus der ID des Künstlers. Das geht vor
 * der Abwechslung über den Abend (`avoidEntrances` …): man erkennt den Künstler wieder. Alle anderen wechseln wie bisher.
 */
export const RITUAL_BOWS = ["gemeinsam", "welle", "lead", "sprung"] as const;

export type Ritual = {
  entrance: (typeof ENTRANCE_CLIPS)[number];
  farewell: (typeof FAREWELL_CLIPS)[number];
  bow: (typeof RITUAL_BOWS)[number];
  /** so viele Plätze rückt die Reihenfolge der Solisten weiter */
  solo: number;
};

export function ritualOf(artistId: string): Ritual {
  const h = hash(`${artistId}:ritual`);
  const entrance = ENTRANCE_CLIPS[h % ENTRANCE_CLIPS.length]!;
  const exits = FAREWELL_CLIPS.filter((c) => c !== (entrance as string));
  return {
    entrance,
    farewell: exits[(h >>> 6) % exits.length]!,
    bow: RITUAL_BOWS[(h >>> 12) % RITUAL_BOWS.length]!,
    solo: (h >>> 16) % 2,
  };
}

/** Ritual des Leads, wenn er vertraut ist; Demos nur mit ?ritual=1 */
export function ritualFor(
  song: Pick<SongStatic, "artists" | "trackKey"> & Partial<Pick<SongStatic, "user">>,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Ritual | null {
  const lead = song.artists[0];
  if (!lead) return null;
  const forced = !!search && new URLSearchParams(search).get("ritual") === "1";
  return forced || (!isDemo(song) && vertraut(song)) ? ritualOf(lead.spotifyId) : null;
}
