import "server-only";
import { z } from "zod";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import type { DiscoverArtist } from "@/lib/song-context/schema";
import { artistsFollowed } from "@/lib/personal/spotify-library";
import { hoechstens, listenbrainz } from "./listenbrainz";
import { deezerArtistByIsrc, deezerArtistByName, deezerRelated, type DeezerRelated } from "./deezer";

/**
 * „Neu für dich“: verwandte Künstler zum Song (Deezer, sonst ListenBrainz, beide ohne Key), gefiltert gegen das, was du schon kennst –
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

/** Verwandter Künstler: von Deezer mit Nummer, Fans und Link, von ListenBrainz nur der Name */
type Related = Omit<DeezerRelated, "id"> & { id?: number };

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

const topSchema = z.object({ items: z.array(z.object({ name: z.string() })).default([]) });

/**
 * Meistgehörte Künstler (Spotify, letzte ~6 Monate, normalisiert). Fehlt die Berechtigung (Anmeldung vor
 * user-top-read): leer, aber kein Fehler; Spotify gestört: null (nicht cachen).
 */
async function topArtistNames(call: Call): Promise<string[] | null> {
  try {
    const res = await call("/me/top/artists?limit=50&time_range=medium_term");
    if (res.status === 403) return [];
    if (!res.ok) return null;
    const body = topSchema.safeParse(await res.json());
    return body.success ? body.data.items.map((a) => same(a.name)) : null;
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

export function createDiscoverService(deps: {
  cache: Cache;
  fetch?: typeof fetch;
  /** Ähnliche Künstler von ListenBrainz (selbst gecacht), wenn Deezer ausfällt oder nichts weiß */
  listenbrainz?: (artist: string) => Promise<string[]>;
}) {
  /** Deezer, sonst ListenBrainz; ein Ausfall von Deezer bleibt nur dann ein Fehler, wenn auch das nichts bringt */
  async function mitErsatz(name: string | undefined, deezer: Promise<Related[]>): Promise<Related[]> {
    const r = await deezer.catch((e: Error) => e);
    if (Array.isArray(r) && r.length) return r;
    const names = name && deps.listenbrainz ? await deps.listenbrainz(name).catch(() => []) : [];
    if (names.length) return names.map((n) => ({ name: n }));
    if (r instanceof Error) throw r;
    return r;
  }

  /** Verwandte Künstler zum Song (Deezer, gecacht – unabhängig vom Konto) */
  async function relatedFor(isrc: string): Promise<DeezerRelated[]> {
    const key = `neu-fuer-dich:v1:${isrc}`;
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

  /** Künstler, die du schon kennst: zuletzt gehört und meistgehört, je Konto kurz gecacht (Fehler nicht) */
  async function knownFor(uid: string | undefined, call: Call): Promise<string[]> {
    const key = uid ? `discover-known:v1:${uid}` : undefined;
    const hit = key ? await deps.cache.get<{ names: string[] }>(key) : null;
    if (hit) return hit.names;
    const [recent, top] = await Promise.all([recentArtistNames(call), topArtistNames(call)]);
    const names = [...new Set([...(recent ?? []), ...(top ?? [])])];
    if (recent && top && key) await deps.cache.set(key, { names }, RECENT_TTL_S);
    return names;
  }

  /** Verwandte Künstler zu einem Namen (Deezer-Suche, gecacht wie die zum Song) */
  async function relatedBySeed(name: string): Promise<DeezerRelated[]> {
    const key = `neu-fuer-dich:seed:v1:${same(name)}`;
    const hit = await deps.cache.get<{ related: DeezerRelated[] }>(key);
    if (hit) return hit.related;
    const signal = AbortSignal.timeout(4000);
    const artist = await deezerArtistByName(name, (a, b) => same(a) === same(b), deps.fetch, signal);
    const related = artist ? await deezerRelated(artist.id, 12, deps.fetch, signal) : [];
    await deps.cache.set(key, { related }, related.length ? CACHE_TTL.discoverRelated : CACHE_TTL.discoverMissing);
    return related;
  }

  /** Kandidaten mit Spotify abgleichen und Gefolgte entfernen */
  async function resolve<T extends Related>(candidates: readonly T[], call: Call, max: number) {
    const matched = await Promise.all(candidates.map(async (a) => ({ a, sp: await spotifyFor(a.name, call) })));
    const ids = matched.flatMap((m) => (m.sp ? [m.sp.id] : []));
    const followed = ids.length ? await artistsFollowed(call, ids).catch(() => ({}) as Record<string, boolean>) : {};
    return matched
      .filter((m) => !(m.sp && followed[m.sp.id]))
      .slice(0, max)
      .map(({ a, sp }) => ({
        a,
        artist: {
          name: a.name,
          ...(sp ? { spotifyId: sp.id } : {}),
          ...(sp?.imageUrl ? { imageUrl: sp.imageUrl } : {}),
          ...(sp?.genres?.length ? { genres: sp.genres } : {}),
          ...(a.fans !== undefined ? { fans: a.fans } : {}),
          ...(a.link ? { deezerUrl: a.link } : {}),
        } satisfies DiscoverArtist,
      }));
  }

  /**
   * Ähnlich wie deine Lieblingskünstler (Konzertseite): verwandte Künstler zu bis zu fünf Startkünstlern – wer zu
   * mehreren passt, zuerst – ohne Bekannte, Gefolgte, Favoriten und Ausgeblendete. „because“: zu welchen er passt.
   */
  async function similarFor(q: SimilarQuery, call: Call): Promise<{ artists: SimilarArtist[] }> {
    const seeds = q.seeds.slice(0, SIMILAR_SEEDS);
    if (!seeds.length) return { artists: [] };
    const lists = await Promise.all(seeds.map((s) => mitErsatz(s, relatedBySeed(s)).catch(() => [] as Related[])));
    const known = new Set(await knownFor(q.uid, call));
    for (const n of [...seeds, ...q.exclude, ...(q.hidden ?? [])]) known.add(same(n));
    const score = new Map<string, Related & { score: number; rank: number; because: string[] }>();
    lists.forEach((list, i) =>
      list.forEach((a, j) => {
        const k = same(a.name);
        if (known.has(k)) return;
        const e = score.get(k) ?? { ...a, score: 0, rank: Infinity, because: [] };
        e.score += 1;
        e.rank = Math.min(e.rank, j);
        e.because.push(seeds[i]!);
        score.set(k, e);
      }),
    );
    const candidates = [...score.values()]
      .sort((x, y) => y.score - x.score || x.rank - y.rank || x.name.localeCompare(y.name))
      .slice(0, DISCOVER_CANDIDATES);
    const out = await resolve(candidates, call, SIMILAR_MAX);
    return { artists: out.map(({ a, artist }) => ({ ...artist, because: a.because.slice(0, 3) })) };
  }

  async function discoverFor(q: DiscoverQuery, call: Call): Promise<{ artists: DiscoverArtist[] }> {
    const related = await mitErsatz(q.names[0], relatedFor(q.isrc));
    if (!related.length) return { artists: [] };
    const known = new Set(await knownFor(q.uid, call));
    for (const n of q.names) known.add(same(n));
    for (const n of q.hidden ?? []) known.add(same(n));
    const candidates = related.filter((a) => !known.has(same(a.name))).slice(0, DISCOVER_CANDIDATES);
    const out = await resolve(candidates, call, DISCOVER_SEND);
    return { artists: out.map((o) => o.artist) };
  }

  return Object.assign(discoverFor, { similar: similarFor });
}

/** Startkünstler (Favoriten, sonst Gefolgte) und wer sonst nicht vorgeschlagen werden soll */
export type SimilarQuery = { seeds: string[]; exclude: string[]; uid?: string; hidden?: readonly string[] };
export type SimilarArtist = DiscoverArtist & { because: string[] };
export const SIMILAR_SEEDS = 5;
export const SIMILAR_MAX = 8;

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
  shared ??= createDiscoverService({
    cache: getCache(),
    listenbrainz: (name) => hoechstens(listenbrainz().similar({ name }), 5000),
  });
  return shared(q, call);
}
export function similarFor(q: SimilarQuery, call: Call) {
  shared ??= createDiscoverService({
    cache: getCache(),
    listenbrainz: (name) => hoechstens(listenbrainz().similar({ name }), 5000),
  });
  return shared.similar(q, call);
}
