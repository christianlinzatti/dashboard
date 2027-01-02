import type { Richtung } from "@/lib/playlists/richtung";
import type { SongStatic } from "@/lib/song-context/schema";
import { musikAusTitel } from "@/lib/song-context/titel-richtung";

/** Zum Ansehen: derselbe Song als Remix einer Richtung, wie ihn der Titel verrät */
export const DEMO_REMIXE = ["Hardtekk", "Techno", "Hardstyle"] as const;

/**
 * Demo-Song zum Ansehen verändert: anderes Tempo (`?bpm=180`), andere Musikrichtung (`?richtung=deutschrock`), als „(Hardtekk Remix)“
 * (`?remix=hardtekk`)
 */
export type DemoAnders = { bpm?: number; richtung?: Richtung; remix?: (typeof DEMO_REMIXE)[number] };

/** So stehen die Richtungen bei echten Songs in der Genre-Liste */
const GENRES: Record<Richtung, string[]> = {
  techno: ["techno"],
  deutschrap: ["german hip hop", "rap"],
  hiphop: ["hip hop", "rap"],
  deutschrock: ["deutschrock", "rock"],
};

/** Tempo aus der Adresse: 60 bis 220 BPM, sonst das des Demo-Songs */
export function bpmParam(v: string | undefined): number | undefined {
  const n = Number(v);
  return n >= 60 && n <= 220 ? Math.round(n) : undefined;
}

/**
 * Die Demos haben höchstens 132 BPM und kein Deutschrock ist dabei: so lässt sich jede Richtung in jedem Tempo ansehen. Zeiten von Lyrics und
 * Abschnitten bleiben, nur getanzt, gespielt und geleuchtet wird im neuen Takt. Mit Richtung immer ein energiegeladener Song, sonst
 * bliebe Abendrot eine Ballade. Ohne Angabe derselbe Song.
 */
export function demoAnders(song: SongStatic, { bpm, richtung, remix }: DemoAnders): SongStatic {
  if (!bpm && !richtung && !remix) return song;
  const title = remix ? `${song.track.title} (${remix} Remix)` : song.track.title;
  return {
    ...song,
    ...(remix ? { track: { ...song.track, title } } : {}),
    music: {
      ...song.music,
      ...(bpm ? { bpmHint: bpm } : {}),
      ...(richtung ? { genres: GENRES[richtung], mood: "energetisch" as const } : {}),
      ...(remix ? musikAusTitel(title) : {}),
    },
  };
}
