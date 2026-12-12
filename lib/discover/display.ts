import { CONCERT_HIDE_LAST_MS, CONCERT_WINDOW_MS } from "@/lib/concerts/display";
import type { Derived, DiscoverArtist, SongStatic } from "@/lib/song-context/schema";

/** so lange steht „Neu für dich“ vor der Konzertkarte (ohne Konzerte: an ihrer Stelle) */
export const DISCOVER_WINDOW_MS = 14_000;

/**
 * Karte „Neu für dich“ gegen Songende, solange nicht gesungen wird: direkt vor der Konzertkarte, ohne Konzerte in
 * deren Fenster. Ohne Treffer (oder im Demo ohne Daten) keine Karte.
 */
export function discoverCardAt(song: SongStatic, d: Derived, t: number): DiscoverArtist[] | null {
  const list = song.discover;
  if (!list?.length || d.lineActive) return null;
  const left = song.track.durationMs - t;
  const [from, to] = song.concerts?.length
    ? [CONCERT_WINDOW_MS, CONCERT_WINDOW_MS + DISCOVER_WINDOW_MS]
    : [CONCERT_HIDE_LAST_MS, CONCERT_WINDOW_MS];
  return left > from && left <= to ? list : null;
}

/** „1,2 Mio. Fans“ (Deezer) */
export function formatFans(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} Mio. Fans`;
  if (n >= 1_000) return `${Math.round(n / 1_000).toLocaleString("de-DE")} Tsd. Fans`;
  return `${n} Fans`;
}
