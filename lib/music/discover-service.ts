import "server-only";
import { z } from "zod";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import type { DiscoverArtist } from "@/lib/song-context/schema";
import { artistsFollowed } from "@/lib/personal/spotify-library";
import { deezerArtistByIsrc, deezerRelated, type DeezerRelated } from "./deezer";

/**
 * „Neu für dich“: verwandte Künstler zum Song (Deezer, ohne Key), gefiltert gegen das, was du schon kennst –
 * die Künstler des Songs, deine zuletzt gehörten (Spotify, 50 Songs) und die, denen du folgst. Spotify liefert dazu
 * ID und Bild (Suche, nur bei exaktem Namen). Ohne Last.fm: das braucht inzwischen ein Pro-Konto.
 */
type Call = (path: string) => Promise<Response>;

/**
 * so viele Deezer-Kandidaten prüft der Server bei Spotify (je eine Suche, gecacht), so viele schickt er dem Browser –
 * der wählt daraus die drei für die Karte (Abwechslung über den Abend, lib/discover/memory.ts)
 */
export const DISCOVER_CANDIDATES = 10;
export const DISCOVER_SEND = 6;
/** „zuletzt gehört“ je Konto kurz merken: ändert sich höchstens um einen Song je Songwechsel */
export const RECENT_TTL_S = 180;

type SpArtist = { id: string; imageUrl?: string; genres?: string[] };

const same = (a: string) => normalizeLine(a);

const recentSchema = z.object({
  items: z
    .array(
      z.object({
        track: z.object({ artists: z.array(z.object({ name: z.string() })).default([]) }).nullish(),
      }),
    )
    .default([]),
});

const image = z.object({ url: z.string().url(), width: z.number().nullish() });
const searchSchema = z.object({
  artists: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        images: z.array(image).optional(),
        genres: z.array(z.string()).optional(),
      }),
    ),
  }),
});
const smallImage = (imgs: Array<z.infer<typeof image>> | undefined) => {
  const sorted = [...(imgs ?? [])].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (sorted.find((i) => (i.width ?? 0) >= 120) ?? sorted.at(-1))?.url;
};

/** Künstlernamen aus „zuletzt gehört“ (normalisiert); Fehler → leer (dann filtert nur der Rest) */
async function recentArtistNames(call: Call): Promise<string[] | null> {
  try {
    const res = await call("/me/player/recently-played?limit=50");
    if (!res.ok) return null;
    const body = recentSchema.safeParse(await res.json());
    if (!body.success) return null;
    return [...new Set(body.data.items.flatMap((i) => i.track?.artists.map((a) => same(a.name)) ?? []))];
  } catch {
    return null;
  }
}

/** Spotify-Künstler zum Namen (nur exakter Treffer); „fehler“ = Spotify gestört (nicht cachen) */
async function spotifyArtist(call: Call, name: string): Promise<SpArtist | null | "fehler"> {
  try {
    const res = await call(`/search?${new URLSearchParams({ type: "artist", q: name, limit: "5" })}`);
    if (!res.ok) return "fehler";
    const body = searchSchema.safeParse(await res.json());
    if (!body.success) return "fehler";
    const hit = body.data.artists.items.find((a) => same(a.name) === same(name));
    if (!hit) return null;
    const img = smallImage(hit.images);
    const genres = (hit.genres ?? []).slice(0, 2);
    return { id: hit.id, ...(img ? { imageUrl: img } : {}), ...(genres.length ? { genres } : {}) };
  } catch {
    return "fehler";
  }
}

export function createDiscoverService(deps: { cache: Cache; fetch?: typeof fetch }) {
  /** Verwandte Künstler zum Song (Deezer, gecacht – unabhängig vom Konto) */
  async function relatedFor(isrc: string): Promise<DeezerRelated[]> {
    const key = `discover:v1:${isrc}`;
    const hit = await deps.cache.get<{ related: DeezerRelated[] }>(key);
    if (hit) return hit.related;
    const signal = AbortSignal.timeout(4000);
    const lead = await deezerArtistByIsrc(isrc, deps.fetch, signal);
    const related = lead ? await deezerRelated(lead.id, 12, deps.fetch, signal) : [];
    await deps.cache.set(key, { related }, related.length ? CACHE_TTL.discoverRelated : CACHE_TTL.discoverMissing);
    return related;
  }

  /** Spotify-ID und Bild je Name (gecacht wie andere Künstler-Stammdaten; Fehler nicht cachen) */
  async function spotifyFor(name: string, call: Call) {
    const key = `discover-artist:v2:${same(name)}`;
    const hit = await deps.cache.get<{ sp: SpArtist | null }>(key);
    if (hit) return hit.sp;
    const r = await spotifyArtist(call, name);
    if (r !== "fehler") await deps.cache.set(key, { sp: r }, r ? CACHE_TTL.artistMeta : CACHE_TTL.artistMetaMissing);
    return r === "fehler" ? null : r;
  }

  /** zuletzt gehörte Künstler je Konto (kurz gecacht; Fehler nicht) */
  async function recentFor(uid: string | undefined, call: Call): Promise<string[]> {
    const key = uid ? `discover-recent:v1:${uid}` : undefined;
    const hit = key ? await deps.cache.get<{ names: string[] }>(key) : null;
    if (hit) return hit.names;
    const names = await recentArtistNames(call);
    if (names && key) await deps.cache.set(key, { names }, RECENT_TTL_S);
    return names ?? [];
  }

  return async function discoverFor(q: DiscoverQuery, call: Call): Promise<{ artists: DiscoverArtist[] }> {
    const related = await relatedFor(q.isrc);
    if (!related.length) return { artists: [] };
    const known = new Set(await recentFor(q.uid, call));
    for (const n of q.names) known.add(same(n));
    for (const n of q.hidden ?? []) known.add(same(n));
    const candidates = related.filter((a) => !known.has(same(a.name))).slice(0, DISCOVER_CANDIDATES);
    const matched = await Promise.all(candidates.map(async (a) => ({ a, sp: await spotifyFor(a.name, call) })));
    const ids = matched.flatMap((m) => (m.sp ? [m.sp.id] : []));
    const followed = ids.length ? await artistsFollowed(call, ids).catch(() => ({}) as Record<string, boolean>) : {};
    const artists = matched
      .filter((m) => !(m.sp && followed[m.sp.id]))
      .slice(0, DISCOVER_SEND)
      .map(({ a, sp }): DiscoverArtist => ({
        name: a.name,
        ...(sp ? { spotifyId: sp.id } : {}),
        ...(sp?.imageUrl ? { imageUrl: sp.imageUrl } : {}),
        ...(sp?.genres?.length ? { genres: sp.genres } : {}),
        ...(a.fans !== undefined ? { fans: a.fans } : {}),
        ...(a.link ? { deezerUrl: a.link } : {}),
      }));
    return { artists };
  };
}

/** isrc: Song; names: seine Künstler; uid: Konto (Cache „zuletzt gehört“); hidden: „kein Interesse“ (Einstellungen) */
export type DiscoverQuery = { isrc: string; names: string[]; uid?: string; hidden?: readonly string[] };

const trackSearchSchema = z.object({
  tracks: z.object({
    items: z.array(
      z.object({
        uri: z.string(),
        name: z.string(),
        popularity: z.number().optional(),
        artists: z.array(z.object({ id: z.string() })),
      }),
    ),
  }),
});

/** Bekanntester Song eines Künstlers über die Suche (Top-Songs gibt Spotify manchen Apps nicht) */
export async function topTrackOf(
  call: Call,
  artist: { id: string; name: string },
): Promise<{ uri: string; title: string } | null> {
  const res = await call(`/search?${new URLSearchParams({ type: "track", q: `artist:"${artist.name}"`, limit: "10" })}`);
  if (!res.ok) throw new Error(`Spotify ${res.status}`);
  const body = trackSearchSchema.safeParse(await res.json());
  if (!body.success) return null;
  const own = body.data.tracks.items
    .filter((t) => t.artists[0]?.id === artist.id && /^spotify:track:[A-Za-z0-9]{10,40}$/.test(t.uri))
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))[0];
  return own ? { uri: own.uri, title: own.name } : null;
}

let shared: ReturnType<typeof createDiscoverService> | undefined;
export function discoverFor(q: DiscoverQuery, call: Call) {
  shared ??= createDiscoverService({ cache: getCache() });
  return shared(q, call);
}
