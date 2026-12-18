import { z } from "zod";
import { normalizeLine } from "@/lib/lyrics/text";
import type { LiveStats, Setlist } from "@/lib/song-context/schema";
import { liveSongKey } from "@/lib/show/live-wissen";
import type { ConcertProvider, RawEvent } from "./types";
import { sourceUrl } from "@/lib/setup/sources";

type Http = (url: string, init?: RequestInit) => Promise<Response>;
const same = (a: string, b: string) => normalizeLine(a) === normalizeLine(b);
const coord = z
  .union([z.number(), z.string()])
  .transform((v) => Number(v))
  .optional();

// --- Ticketmaster Discovery API v2 (kostenloser Key) ---
const tmSchema = z.object({
  _embedded: z
    .object({
      events: z.array(
        z.object({
          name: z.string(),
          url: z.string().optional(),
          dates: z.object({
            start: z.object({ localDate: z.string().optional(), localTime: z.string().optional() }),
            status: z.object({ code: z.string() }).optional(),
          }),
          _embedded: z
            .object({
              venues: z
                .array(
                  z.object({
                    name: z.string().optional(),
                    city: z.object({ name: z.string() }).optional(),
                    country: z.object({ countryCode: z.string() }).optional(),
                    location: z.object({ latitude: coord, longitude: coord }).optional(),
                  }),
                )
                .optional(),
              attractions: z.array(z.object({ name: z.string() })).optional(),
            })
            .optional(),
        }),
      ),
    })
    .optional(),
});

export function ticketmaster(apiKey: string, http: Http = fetch): ConcertProvider {
  return {
    id: "ticketmaster",
    ticketPriority: 2,
    async events(artist, signal) {
      const q = new URLSearchParams({
        apikey: apiKey,
        keyword: artist,
        classificationName: "music",
        // 200 = Höchstwert je Seite: große Welttourneen haben mehr als 50 Termine, die nahen kämen sonst nicht vor
        size: "200",
        sort: "date,asc",
        // alle Sprachen/Märkte (Standard ist nur „en“ – österreichische und deutsche Termine fehlen dann teils)
        locale: "*",
      });
      const res = await http(sourceUrl("ticketmaster", "/events.json", q), { signal });
      if (!res.ok) throw new Error(`Ticketmaster ${res.status}`);
      const body = tmSchema.parse(await res.json());
      return (body._embedded?.events ?? []).flatMap((e): RawEvent[] => {
        // nur Termine, bei denen der Künstler wirklich auftritt (Stichwortsuche liefert auch Tribute-Shows)
        if (!e._embedded?.attractions?.some((a) => same(a.name, artist))) return [];
        const v = e._embedded.venues?.[0];
        if (!e.dates.start.localDate || !v?.city) return [];
        return [
          {
            provider: "ticketmaster",
            artistName: artist,
            date: e.dates.start.localDate,
            time: e.dates.start.localTime?.slice(0, 5),
            venue: v.name ?? "",
            city: v.city.name,
            country: v.country?.countryCode,
            lat: v.location?.latitude,
            lon: v.location?.longitude,
            ticketUrl: e.url,
            cancelled: e.dates.status?.code === "cancelled",
          },
        ];
      });
    },
  };
}

// --- Bandsintown (App-ID, Quellenangabe erforderlich) ---
const bitSchema = z.array(
  z.object({
    url: z.string().optional(),
    datetime: z.string(),
    venue: z.object({
      name: z.string().optional(),
      city: z.string(),
      country: z.string().optional(),
      latitude: coord,
      longitude: coord,
    }),
    offers: z
      .array(z.object({ type: z.string().optional(), url: z.string().optional(), status: z.string().optional() }))
      .default([]),
    lineup: z.array(z.string()).default([]),
  }),
);

export function bandsintown(appId: string, http: Http = fetch): ConcertProvider {
  return {
    id: "bandsintown",
    ticketPriority: 3,
    async events(artist, signal) {
      const res = await http(
        sourceUrl("bandsintown", `/artists/${encodeURIComponent(artist)}/events`, { app_id: appId, date: "upcoming" }),
        {
          signal,
        },
      );
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`Bandsintown ${res.status}`);
      const parsed = bitSchema.safeParse(await res.json().catch(() => null));
      if (!parsed.success) return []; // unbekannter Künstler → {errorMessage} oder leer
      return parsed.data
        .filter((e) => !e.lineup.length || e.lineup.some((n) => same(n, artist)))
        .map((e) => {
          const tickets = e.offers.find((o) => o.type?.toLowerCase() === "tickets") ?? e.offers[0];
          return {
            provider: "bandsintown",
            artistName: artist,
            date: e.datetime.slice(0, 10),
            time: e.datetime.slice(11, 16) || undefined,
            venue: e.venue.name ?? "",
            city: e.venue.city,
            country: e.venue.country,
            lat: e.venue.latitude,
            lon: e.venue.longitude,
            ticketUrl: tickets?.url ?? e.url,
            soldOut: tickets?.status?.toLowerCase() === "sold out",
          };
        });
    },
  };
}

// --- setlist.fm: zuletzt live gespielte Songs (keine Zukunftstermine) ---
const setlistSchema = z.object({
  setlist: z
    .array(
      z.object({
        eventDate: z.string(),
        url: z.string().url().optional(),
        artist: z.object({ name: z.string() }),
        venue: z.object({ name: z.string().optional(), city: z.object({ name: z.string() }).optional() }).optional(),
        tour: z.object({ name: z.string() }).optional(),
        sets: z
          .object({
            set: z
              .array(
                z.object({
                  encore: z.number().optional(),
                  song: z.array(z.object({ name: z.string() })).default([]),
                }),
              )
              .default([]),
          })
          .optional(),
      }),
    )
    .default([]),
});

export type LastSetlist = Setlist;
/** Eintrag der Setlist-Historie (auch Konzerte ohne eingetragene Songs) */
export type SetlistEntry = Setlist & { venue?: string; url?: string; encore?: string[] };

/**
 * Setlist-Historie eines Künstlers (neueste zuerst, eine Seite = bis zu 20 Konzerte). Nur Einträge, deren Künstler
 * wirklich passt (die Suche findet auch Namensvettern).
 */
export async function setlistHistory(
  apiKey: string,
  artist: string,
  http: Http = fetch,
  signal?: AbortSignal,
  page = 1,
): Promise<SetlistEntry[]> {
  const res = await http(sourceUrl("setlistfm", "/search/setlists", { artistName: artist, p: String(page) }), {
    headers: { "x-api-key": apiKey, Accept: "application/json" },
    signal,
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`setlist.fm ${res.status}`);
  return setlistSchema
    .parse(await res.json())
    .setlist.filter((s) => same(s.artist.name, artist))
    .map((sl) => {
      const [d, m, y] = sl.eventDate.split("-");
      return {
        date: `${y}-${m}-${d}`,
        ...(sl.venue?.city?.name ? { city: sl.venue.city.name } : {}),
        ...(sl.venue?.name ? { venue: sl.venue.name } : {}),
        ...(sl.tour?.name ? { tour: sl.tour.name } : {}),
        ...(sl.url ? { url: sl.url } : {}),
        songs: (sl.sets?.set ?? []).flatMap((s) => s.song.map((x) => x.name)).filter(Boolean),
        ...(sl.sets?.set.some((s) => s.encore) && {
          encore: sl.sets.set.filter((s) => s.encore).flatMap((s) => s.song.map((x) => x.name).filter(Boolean)),
        }),
      };
    });
}

/** Zuletzt gespielte Setlist mit Songs (für die Kiosk-Karte) und Live-Statistik der letzten Konzerte */
export async function lastSetlist(
  apiKey: string,
  artist: string,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<LastSetlist | null> {
  const history = await setlistHistory(apiKey, artist, http, signal);
  const sl = history.find((s) => s.songs.length);
  if (!sl) return null;
  const stats = liveStatsOf(history);
  return {
    date: sl.date,
    city: sl.city,
    tour: sl.tour,
    songs: sl.songs,
    ...(stats && { stats }),
  };
}

/**
 * Live-Statistik aus der Setlist-Historie (nur Konzerte mit eingetragenen Songs): je Song wie oft gespielt, wie oft
 * als letzter Song, wie oft in der Zugabe und wann zuletzt (mit Ort)
 */
export function liveStatsOf(history: readonly SetlistEntry[]): LiveStats | undefined {
  const shows = history.filter((s) => s.songs.length);
  if (!shows.length) return undefined;
  const songs: LiveStats["songs"] = {};
  for (const show of shows) {
    const keys = [...new Set(show.songs.map(liveSongKey).filter(Boolean))];
    const last = liveSongKey(show.songs.at(-1)!);
    const encore = new Set((show.encore ?? []).map(liveSongKey));
    for (const k of keys) {
      const e = (songs[k] ??= { n: 0, last: 0, encore: 0 });
      e.n++;
      if (k === last) e.last++;
      if (encore.has(k)) e.encore++;
      // neueste zuerst: der erste Treffer ist der jüngste
      if (!e.date) Object.assign(e, { date: show.date, ...(show.city ? { city: show.city } : {}) });
    }
  }
  return { shows: shows.length, since: shows.at(-1)!.date, songs };
}

// --- oeticket / eventim.de: lib/concerts/eventim.ts (auch von der Pi-Bridge genutzt) ---
export { EVENTIM_SHOPS, eventimSearch, isOeticketMatch, oeticket, type EventimShop } from "./shared/eventim";

// --- Entdecken: Konzerte in der Nähe nach Genre (Ticketmaster) ---
export type NearbyEvent = RawEvent & { attractions: string[] };

/**
 * Konzerte im Umkreis zu einem Genre (Ticketmaster kennt Genres und Untergenres als „classificationName“, z. B.
 * „Indie“, „Hip-Hop/Rap“, „Jazz“). Neueste Termine zuerst nach Datum, abgesagte fallen weg.
 */
export async function ticketmasterNearby(
  apiKey: string,
  q: { genre: string; lat: number; lon: number; radiusKm: number; size?: number },
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<NearbyEvent[]> {
  const params = new URLSearchParams({
    apikey: apiKey,
    classificationName: q.genre,
    segmentName: "Music",
    latlong: `${q.lat.toFixed(4)},${q.lon.toFixed(4)}`,
    radius: String(Math.min(Math.max(Math.round(q.radiusKm), 1), 19_999)),
    unit: "km",
    size: String(q.size ?? 40),
    sort: "date,asc",
    locale: "*",
  });
  const res = await http(sourceUrl("ticketmaster", "/events.json", params), { signal });
  if (!res.ok) throw new Error(`Ticketmaster ${res.status}`);
  const body = tmSchema.parse(await res.json());
  return (body._embedded?.events ?? []).flatMap((e): NearbyEvent[] => {
    const v = e._embedded?.venues?.[0];
    const attractions = (e._embedded?.attractions ?? []).map((a) => a.name);
    if (!e.dates.start.localDate || !v?.city || e.dates.status?.code === "cancelled") return [];
    return [
      {
        provider: "ticketmaster",
        artistName: attractions[0] ?? e.name,
        attractions,
        date: e.dates.start.localDate,
        time: e.dates.start.localTime?.slice(0, 5),
        venue: v.name ?? "",
        city: v.city.name,
        country: v.country?.countryCode,
        lat: v.location?.latitude,
        lon: v.location?.longitude,
        ticketUrl: e.url,
      },
    ];
  });
}
