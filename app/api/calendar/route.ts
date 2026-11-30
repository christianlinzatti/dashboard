import type { NextRequest } from "next/server";
import { buildCalendar, calendarArtists, type CalendarArtist } from "@/lib/concerts/calendar-service";
import { concertsFor } from "@/lib/concerts/service";
import { todayLocal } from "@/lib/concerts/display";
import { emptyFavorites } from "@/lib/favorites";
import { AUDIODB_TEST_KEY } from "@/lib/info/theaudiodb";
import { getCache } from "@/lib/lyrics/cache";
import { followedArtists } from "@/lib/personal/spotify-library";
import { effectiveArea, prefsStore } from "@/lib/server/prefs-store";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { artistMetaFor } from "@/lib/spotify/artist-meta";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
/** so lange arbeitet eine Anfrage, danach antwortet sie mit dem Zwischenstand */
const BUDGET_MS = 20_000;

/**
 * Konzertkalender: Termine der Lieblingskünstler und (mit `folgen=1`) der auf Spotify gefolgten Künstler, mit Genres
 * je Künstler für den Genre-Filter. `complete: false` → gleich noch einmal fragen.
 */
export async function GET(req: NextRequest) {
  const withFollowed = req.nextUrl.searchParams.get("folgen") !== "0";
  return withSpotify(async (call, session) => {
    const prefs = await prefsStore().get(session.uid);
    const area = effectiveArea(prefs);
    const fav = prefs.favorites ?? emptyFavorites();
    const followed = withFollowed ? ((await followedArtists(call, 100)) ?? []) : [];
    const artists: CalendarArtist[] = calendarArtists(fav.artists, followed);
    // Genres der Favoriten ohne Genre (Spotify bzw. Last.fm/TheAudioDB, 7 Tage gemerkt)
    const missing = artists.filter((a) => a.id && !a.genres.length).map((a) => ({ id: a.id!, name: a.name }));
    for (let i = 0; i < missing.length && i < 20; i += 5) {
      const meta = await artistMetaFor(missing.slice(i, i + 5), {
        cache: getCache(),
        call,
        http: (url, signal) => fetch(url, { signal, headers: { "User-Agent": "sonic-stage/1.0" } }),
        audioDbKey: process.env.THEAUDIODB_API_KEY || AUDIODB_TEST_KEY,
        lastfmKey: process.env.LASTFM_API_KEY || undefined,
        signal: AbortSignal.timeout(6000),
      }).catch(() => ({}) as Record<string, { genres: string[] }>);
      for (const a of artists) if (a.id && meta[a.id]) a.genres = meta[a.id]!.genres;
    }
    const result = await buildCalendar(artists, {
      fetch: async (batch) => (await concertsFor(batch, undefined, area, { limit: 15 })).concerts,
      today: todayLocal(),
      budgetMs: BUDGET_MS,
    });
    return json({
      ...result,
      artists: artists.map((a) => ({ ...(a.id ? { id: a.id } : {}), name: a.name, genres: a.genres, source: a.source })),
      followedAvailable: !withFollowed || followed.length > 0,
      area: { name: area.name, lat: area.lat, lon: area.lon, radiusKm: area.radiusKm },
    });
  });
}
