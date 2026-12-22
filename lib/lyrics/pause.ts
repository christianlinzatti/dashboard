import { tickerFacts } from "@/lib/info/display";
import type { TickerKind } from "@/lib/info/ticker";
import type { LiveWissen } from "@/lib/show/live-wissen";
import type { LyricLine, SongStatic } from "@/lib/song-context/schema";

/**
 * Gesangspausen und Songs ohne Lyrics (KONZEPT Stufe 20): statt drei Punkten füllt sich die Leitmotiv-Form des Songs
 * bis zum nächsten Einsatz, darüber steht eine kurze Notiz zum Song (Live-Wissen, Hörzahlen, Fakten, Album). Jede
 * Pause bringt die nächste Notiz. Rein aus Songdaten und Songzeit.
 */

/** ab so langer Pause lohnt sich eine Notiz (kürzere liest niemand) */
export const NOTIZ_AB_MS = 5000;
/** so lange steht eine Notiz in der Pause bzw. bei Songs ohne Lyrics */
export const NOTIZ_MS = 6000;
export const NOTIZ_OHNE_LYRICS_MS = 12_000;
/** längere Texte passen nicht in eine Zeile */
const MAX_ZEICHEN = 90;

export type Pause = { startMs: number; endMs: number; nr: number };

/** Pause vor Zeile `lineIdx + 1` (vor der ersten Zeile: ab Songbeginn); `nr` = laufende Nummer der langen Pausen */
export function pauseNach(lines: readonly LyricLine[], lineIdx: number): Pause | null {
  const next = lines[lineIdx + 1];
  if (!next) return null;
  const start = (i: number) => (i < 0 ? 0 : lines[i]!.endMs);
  let nr = 0;
  for (let i = -1; i < lineIdx; i++) if (lines[i + 1]!.startMs - start(i) >= NOTIZ_AB_MS) nr++;
  return { startMs: start(lineIdx), endMs: next.startMs, nr };
}

function liveNotiz(w: LiveWissen): string {
  if (w.kind === "finale") return "Live meist der letzte Song des Abends";
  if (w.kind === "liebling") return `Live in ${w.played} von ${w.shows} Konzerten gespielt`;
  return w.played
    ? `Live eine Rarität: nur einmal in ${w.shows} Konzerten`
    : `Live eine Rarität: in ${w.shows} Konzerten nie gespielt`;
}

export function pausenNotizen(song: SongStatic, live: LiveWissen | null, kinds?: readonly TickerKind[]): string[] {
  const { trackPlays, topRank } = song.user ?? {};
  const rank = song.info?.reach?.chartRank;
  const year = /^\d{4}/.exec(song.track.releaseDate ?? "")?.[0];
  const album = song.album.name.trim();
  return [
    live ? liveNotiz(live) : "",
    topRank ? `Platz ${topRank} deiner meistgehörten Songs` : (trackPlays ?? 0) > 1 ? `Schon ${trackPlays}× von dir gehört` : "",
    ...tickerFacts(song, kinds).slice(0, 3),
    rank ? `Platz ${rank} der weltweiten Deezer-Charts` : "",
    album && album !== song.track.title ? `Aus dem Album „${album}“${year ? ` (${year})` : ""}` : "",
  ].filter((n) => n && n.length <= MAX_ZEICHEN);
}

/** Notiz in der Pause; null in kurzen Pausen und ohne Daten */
export function notizInPause(notizen: readonly string[], p: Pause | null, t: number): string | null {
  if (!p || !notizen.length || p.endMs - p.startMs < NOTIZ_AB_MS) return null;
  const slot = Math.max(0, Math.floor((t - p.startMs) / NOTIZ_MS));
  return notizen[(p.nr + slot) % notizen.length]!;
}

/** Songs ohne Lyrics: erst der Hinweis, dann die Notizen, reihum (null = Hinweis) */
export function notizOhneLyrics(notizen: readonly string[], t: number): string | null {
  const slot = Math.floor(Math.max(0, t) / NOTIZ_OHNE_LYRICS_MS) % (notizen.length + 1);
  return slot ? notizen[slot - 1]! : null;
}

/** Wie weit die Pause vorbei ist (0..1) */
export const pauseAnteil = (p: Pause | null, t: number) =>
  p && p.endMs > p.startMs ? Math.max(0, Math.min(1, (t - p.startMs) / (p.endMs - p.startMs))) : 0;
