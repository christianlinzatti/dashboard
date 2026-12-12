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

/** so viele Deezer-Kandidaten prüft der Server bei Spotify (je einer Suche), höchstens so viele zeigt die Karte */
export const DISCOVER_CANDIDATES = 8;
export const DISCOVER_MAX = 3;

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
    items: z.array(z.object({ id: z.string(), name: z.string(), images: z.array(image).optional() })),
  }),
});
const smallImage = (imgs: Array<z.infer<typeof image>> | undefined) => {
  const sorted = [...(imgs ?? [])].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (sorted.find((i) => (i.width ?? 0) >= 120) ?? sorted.at(-1))?.url;
};

/** Künstlernamen aus „zuletzt gehört“ (normalisiert); Fehler → leer (dann filtert nur der Rest) */
async function recentArtistNames(call: Call): Promise<Set<string>> {
  try {
    const res = await call("/me/player/recently-played?limit=50");
    if (!res.ok) return new Set();
    const body = recentSchema.safeParse(await res.json());
    if (!body.success) return new Set();
    return new Set(body.data.items.flatMap((i) => i.track?.artists.map((a) => same(a.name)) ?? []));
  } catch {
    return new Set();
  }
}

/** Spotify-Künstler zum Namen (nur exakter Treffer); „fehler“ = Spotify gestört (nicht cachen) */
async function spotifyArtist(call: Call, name: string): Promise<{ id: string; imageUrl?: string } | null | "fehler"> {
  try {
    const res = await call(`/search?${new URLSearchParams({ type: "artist", q: name, limit: "5" })}`);
    if (!res.ok) return "fehler";
    const body = searchSchema.safeParse(await res.json());
    if (!body.success) return "fehler";
    const hit = body.data.artists.items.find((a) => same(a.name) === same(name));
    if (!hit) return null;
    const img = smallImage(hit.images);
    return { id: hit.id, ...(img ? { imageUrl: img } : {}) };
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
    const key = `discover-artist:v1:${same(name)}`;
    const hit = await deps.cache.get<{ sp: { id: string; imageUrl?: string } | null }>(key);
    if (hit) return hit.sp;
    const r = await spotifyArtist(call, name);
    if (r !== "fehler") await deps.cache.set(key, { sp: r }, r ? CACHE_TTL.artistMeta : CACHE_TTL.artistMetaMissing);
    return r === "fehler" ? null : r;
  }

  return async function discoverFor(q: { isrc: string; names: string[] }, call: Call): Promise<{ artists: DiscoverArtist[] }> {
    const related = await relatedFor(q.isrc);
    if (!related.length) return { artists: [] };
    const known = await recentArtistNames(call);
    for (const n of q.names) known.add(same(n));
    const candidates = related.filter((a) => !known.has(same(a.name))).slice(0, DISCOVER_CANDIDATES);
    const matched = await Promise.all(candidates.map(async (a) => ({ a, sp: await spotifyFor(a.name, call) })));
    const ids = matched.flatMap((m) => (m.sp ? [m.sp.id] : []));
    const followed = ids.length ? await artistsFollowed(call, ids).catch(() => ({}) as Record<string, boolean>) : {};
    const artists = matched
      .filter((m) => !(m.sp && followed[m.sp.id]))
      .slice(0, DISCOVER_MAX)
      .map(({ a, sp }): DiscoverArtist => ({
        name: a.name,
        ...(sp ? { spotifyId: sp.id } : {}),
        ...(sp?.imageUrl ? { imageUrl: sp.imageUrl } : {}),
        ...(a.fans !== undefined ? { fans: a.fans } : {}),
        ...(a.link ? { deezerUrl: a.link } : {}),
      }));
    return { artists };
  };
}

let shared: ReturnType<typeof createDiscoverService> | undefined;
export function discoverFor(q: { isrc: string; names: string[] }, call: Call) {
  shared ??= createDiscoverService({ cache: getCache() });
  return shared(q, call);
}
