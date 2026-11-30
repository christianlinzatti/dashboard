import { z } from "zod";
import { CACHE_TTL } from "@/lib/cache-policy";
import { setlistHistory, type SetlistEntry } from "@/lib/concerts/providers";
import type { Cache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import { sourceUrl } from "@/lib/setup/sources";

/**
 * Künstlerprofil zum Folgen: wer, populäre Songs, neue Releases und die Setlist-Historie. Die nächsten Konzerte holt
 * die Seite selbst über /api/concerts (dieselben Quellen und derselbe Cache wie die Kiosk-Karte).
 *
 * Quellen: Spotify (Künstler, Top-Songs, Alben/Singles), Last.fm als Ersatz für populäre Songs (manche Apps im
 * Entwicklungsmodus bekommen Spotifys Top-Songs nicht), setlist.fm für die Historie. Jede Quelle darf ausfallen –
 * das Profil zeigt dann, was da ist, und nennt die Lücke.
 */
type Call = (path: string) => Promise<Response>;
type Http = (url: string, init?: RequestInit) => Promise<Response>;

export type ProfileTrack = { title: string; album?: string; imageUrl?: string; url?: string; uri?: string; plays?: number };
export type ProfileRelease = {
  title: string;
  kind: "album" | "single" | "compilation";
  /** JJJJ, JJJJ-MM oder JJJJ-MM-TT (wie Spotify es kennt) */
  date: string;
  imageUrl?: string;
  url?: string;
  tracks?: number;
};
export type ArtistProfile = {
  artist: { id?: string; name: string; imageUrl?: string; genres: string[]; url?: string };
  topTracks: ProfileTrack[];
  topSource: "spotify" | "lastfm" | null;
  releases: ProfileRelease[];
  setlists: SetlistEntry[];
  /** fehlende oder gestörte Quellen, verständlich formuliert */
  issues: string[];
  /** eine Quelle war gestört (nicht bloß nicht eingerichtet) – dann nur kurz cachen */
  partial?: boolean;
};

const image = z.object({ url: z.string().url(), width: z.number().nullish() });
const bigImage = (imgs: Array<z.infer<typeof image>> | undefined) =>
  imgs?.slice().sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url;
const smallImage = (imgs: Array<z.infer<typeof image>> | undefined) =>
  imgs
    ?.slice()
    .sort((a, b) => (a.width ?? 0) - (b.width ?? 0))
    .find((i) => (i.width ?? 0) >= 64)?.url ?? bigImage(imgs);
const spotifyUrl = z.object({ spotify: z.string().url().optional() }).partial().optional();

const artistSchema = z.object({
  id: z.string(),
  name: z.string(),
  genres: z.array(z.string()).optional(),
  images: z.array(image).optional(),
  external_urls: spotifyUrl,
});
const searchSchema = z.object({ artists: z.object({ items: z.array(artistSchema) }) });
const topSchema = z.object({
  tracks: z.array(
    z.object({
      name: z.string(),
      uri: z.string().optional(),
      album: z.object({ name: z.string(), images: z.array(image).optional() }).optional(),
      external_urls: spotifyUrl,
    }),
  ),
});
const albumsSchema = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      album_type: z.string(),
      album_group: z.string().optional(),
      release_date: z.string(),
      total_tracks: z.number().optional(),
      images: z.array(image).optional(),
      external_urls: spotifyUrl,
    }),
  ),
});
const lastfmTopSchema = z.object({
  toptracks: z.object({
    track: z.array(z.object({ name: z.string(), playcount: z.coerce.number().optional(), url: z.string().optional() })),
  }),
});

const getJson = async (call: Call, path: string) => {
  const res = await call(path);
  if (!res.ok) throw new Error(`Spotify ${res.status}`);
  return res.json() as Promise<unknown>;
};

const same = (a: string, b: string) => normalizeLine(a) === normalizeLine(b);

/** Releases: neueste zuerst, Dubletten (gleicher Titel, z. B. Single und Album-Version) nur einmal */
export function sortReleases(list: ProfileRelease[], max = 12): ProfileRelease[] {
  const seen = new Set<string>();
  return [...list]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((r) => {
      const k = normalizeLine(r.title);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, max);
}

export async function loadArtistProfile(
  q: { id?: string; name: string },
  deps: { call?: Call; http: Http; lastfmKey?: string; setlistKey?: string; signal?: AbortSignal },
): Promise<ArtistProfile> {
  const issues: string[] = [];
  let partial = false;
  const fail = (text: string) => {
    issues.push(text);
    partial = true;
  };
  let artist: ArtistProfile["artist"] = { ...(q.id ? { id: q.id } : {}), name: q.name, genres: [] };
  const call = deps.call;

  // 1) Künstler (über die ID, sonst über die Suche – nur bei exaktem Namen)
  if (call) {
    try {
      const a = q.id
        ? artistSchema.parse(await getJson(call, `/artists/${encodeURIComponent(q.id)}`))
        : searchSchema
            .parse(await getJson(call, `/search?${new URLSearchParams({ type: "artist", q: q.name, limit: "5" })}`))
            .artists.items.find((x) => same(x.name, q.name));
      if (a)
        artist = {
          id: a.id,
          name: a.name,
          genres: (a.genres ?? []).slice(0, 6),
          ...(bigImage(a.images) ? { imageUrl: bigImage(a.images) } : {}),
          ...(a.external_urls?.spotify ? { url: a.external_urls.spotify } : {}),
        };
    } catch (e) {
      fail(`Spotify: ${(e as Error).message}`);
    }
  } else issues.push("Spotify: nicht angemeldet");

  const id = artist.id;
  const [top, albums, lfm, sets] = await Promise.allSettled([
    call && id ? getJson(call, `/artists/${encodeURIComponent(id)}/top-tracks?market=from_token`) : Promise.resolve(null),
    call && id
      ? getJson(call, `/artists/${encodeURIComponent(id)}/albums?include_groups=album,single&limit=10`)
      : Promise.resolve(null),
    deps.lastfmKey
      ? deps
          .http(
            sourceUrl("lastfm", "/", {
              method: "artist.gettoptracks",
              artist: artist.name,
              limit: 10,
              autocorrect: 1,
              api_key: deps.lastfmKey,
              format: "json",
            }),
            { signal: deps.signal },
          )
          .then((r) => (r.ok ? r.json() : null))
      : Promise.resolve(null),
    deps.setlistKey
      ? setlistHistory(deps.setlistKey, artist.name, deps.http, deps.signal)
      : Promise.resolve(null as SetlistEntry[] | null),
  ]);

  // 2) populäre Songs: Spotify, sonst Last.fm
  let topTracks: ProfileTrack[] = [];
  let topSource: ArtistProfile["topSource"] = null;
  const st = top.status === "fulfilled" ? topSchema.safeParse(top.value) : null;
  if (st?.success && st.data.tracks.length) {
    topSource = "spotify";
    topTracks = st.data.tracks.slice(0, 10).map((t) => ({
      title: t.name,
      ...(t.album ? { album: t.album.name } : {}),
      ...(smallImage(t.album?.images) ? { imageUrl: smallImage(t.album?.images) } : {}),
      ...(t.external_urls?.spotify ? { url: t.external_urls.spotify } : {}),
      ...(t.uri ? { uri: t.uri } : {}),
    }));
  } else {
    const lf = lfm.status === "fulfilled" ? lastfmTopSchema.safeParse(lfm.value) : null;
    if (lf?.success && lf.data.toptracks.track.length) {
      topSource = "lastfm";
      topTracks = lf.data.toptracks.track.slice(0, 10).map((t) => ({
        title: t.name,
        ...(t.playcount ? { plays: t.playcount } : {}),
        ...(t.url ? { url: t.url } : {}),
      }));
    } else if (call && id) fail("Populäre Songs: weder Spotify noch Last.fm haben geantwortet");
  }

  // 3) Releases
  let releases: ProfileRelease[] = [];
  const al = albums.status === "fulfilled" ? albumsSchema.safeParse(albums.value) : null;
  if (al?.success)
    releases = sortReleases(
      al.data.items.map((r) => ({
        title: r.name,
        kind: r.album_type === "single" ? "single" : r.album_type === "compilation" ? "compilation" : "album",
        date: r.release_date,
        ...(smallImage(r.images) ? { imageUrl: smallImage(r.images) } : {}),
        ...(r.external_urls?.spotify ? { url: r.external_urls.spotify } : {}),
        ...(r.total_tracks ? { tracks: r.total_tracks } : {}),
      })),
    );
  else if (call && id) fail("Releases: Spotify hat nicht geantwortet");

  // 4) Setlist-Historie
  let setlists: SetlistEntry[] = [];
  if (sets.status === "fulfilled") setlists = sets.value ?? [];
  else fail(`setlist.fm: ${(sets.reason as Error).message.slice(0, 80)}`);
  if (!deps.setlistKey) issues.push("Setlist-Historie: SETLISTFM_API_KEY fehlt");

  return { artist, topTracks, topSource, releases, setlists, issues, ...(partial ? { partial } : {}) };
}

/** Mit Cache (6 h; Profile mit Ausfällen nur 30 min) */
export async function artistProfileFor(
  q: { id?: string; name: string },
  deps: Parameters<typeof loadArtistProfile>[1] & { cache: Cache },
): Promise<ArtistProfile> {
  const key = `artist:profile:v1:${q.id ?? normalizeLine(q.name)}`;
  const hit = await deps.cache.get<ArtistProfile>(key);
  if (hit) return hit;
  const p = await loadArtistProfile(q, deps);
  await deps.cache.set(key, p, p.partial ? CACHE_TTL.concertsPartial : CACHE_TTL.artistProfile);
  return p;
}
