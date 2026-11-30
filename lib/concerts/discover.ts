import { CACHE_TTL } from "@/lib/cache-policy";
import { sameArtist } from "@/lib/favorites";
import type { Cache } from "@/lib/lyrics/cache";
import type { Concert } from "@/lib/song-context/schema";
import { distanceKm } from "./geo";
import { ticketmasterNearby, type NearbyEvent } from "./providers";

/** höchstens so viele Lieblings-Genres je Anfrage (je Genre eine Ticketmaster-Abfrage) */
export const MAX_DISCOVER_GENRES = 5;
/** je Genre so viele Vorschläge */
export const DISCOVER_PER_GENRE = 8;

export type DiscoverGroup = { genre: string; concerts: Concert[] };

/**
 * Entdecken: Konzerte im Umkreis zu den Lieblings-Genres – ohne Künstler, die ohnehin im Kalender stehen, je Künstler
 * nur der nächste Termin. Ergebnisse je Genre und Ort 12 h gemerkt.
 */
export async function discoverByGenre(
  genres: readonly string[],
  area: { lat: number; lon: number; radiusKm: number },
  known: ReadonlyArray<{ id?: string; name: string }>,
  deps: {
    apiKey: string;
    cache: Cache;
    today: string;
    http?: (url: string, init?: RequestInit) => Promise<Response>;
    signal?: AbortSignal;
  },
): Promise<{ groups: DiscoverGroup[]; failed: string[] }> {
  const groups: DiscoverGroup[] = [];
  const failed: string[] = [];
  const seen = new Set<string>();
  for (const genre of genres.slice(0, MAX_DISCOVER_GENRES)) {
    const key = `discover:v1:${genre}|${area.lat.toFixed(2)},${area.lon.toFixed(2)}|${area.radiusKm}`;
    let events = await deps.cache.get<NearbyEvent[]>(key);
    if (!events) {
      try {
        events = await ticketmasterNearby(deps.apiKey, { genre, ...area }, deps.http, deps.signal);
        await deps.cache.set(key, events, CACHE_TTL.concerts);
      } catch {
        failed.push(genre);
        continue;
      }
    }
    const concerts: Concert[] = [];
    for (const e of events) {
      if (e.date < deps.today || concerts.length >= DISCOVER_PER_GENRE) continue;
      const name = e.artistName;
      if (known.some((k) => e.attractions.some((a) => sameArtist(k, { name: a })))) continue;
      const k = name.toLowerCase();
      if (seen.has(k)) continue; // je Künstler einmal, auch über Genres hinweg
      seen.add(k);
      concerts.push({
        artistId: "entdecken",
        artistName: name,
        date: e.date,
        ...(e.time ? { time: e.time } : {}),
        venue: e.venue,
        city: e.city,
        ...(e.country ? { country: e.country } : {}),
        ...(e.lat !== undefined && e.lon !== undefined
          ? { lat: e.lat, lon: e.lon, distanceKm: Math.round(distanceKm(area, { lat: e.lat, lon: e.lon })) }
          : {}),
        ...(e.ticketUrl ? { ticketUrl: e.ticketUrl } : {}),
        providers: ["ticketmaster"],
      });
    }
    groups.push({ genre, concerts });
  }
  return { groups, failed };
}
