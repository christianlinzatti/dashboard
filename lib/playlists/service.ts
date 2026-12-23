import "server-only";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { CACHE_TTL } from "@/lib/cache-policy";
import {
  deezerChartPlaylists,
  deezerPlaylistInfo,
  deezerPlaylistTracks,
  deezerSearchPlaylists,
  deezerSearchTracks,
  type DeezerPlaylist,
  type DeezerTrack,
} from "@/lib/music/deezer";
import { normalizeLine } from "@/lib/lyrics/text";
import { findOnSpotify, spotifyPlaylistTracks } from "./spotify";
import { isSpotifyPlaylist, playlistKey, type PlaylistId, type PlaylistRef, type PlaylistTrack } from "./schema";

type Call = (path: string, init?: RequestInit) => Promise<Response>;
type Http = (url: string, init?: RequestInit) => Promise<Response>;

/** so viele Songs einer Deezer-Playlist sucht „Abspielen“ bei Spotify (je eine Suche, gecacht über die ISRC) */
export const DEEZER_PLAY_MAX = 25;
const SEARCH_PARALLEL = 5;

export const deezerRef = (p: DeezerPlaylist): PlaylistRef => ({
  id: `deezer:playlist:${p.id}`,
  name: p.name.slice(0, 200),
  ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
  ...(p.owner ? { owner: p.owner.slice(0, 200) } : {}),
  ...(p.tracks !== undefined ? { tracks: p.tracks } : {}),
  readable: true,
  ...(p.editorial ? { editorial: true } : {}),
});

const toTrack = (t: DeezerTrack): PlaylistTrack => ({
  title: t.title.slice(0, 300),
  artist: t.artist.slice(0, 300),
  ...(t.isrc ? { isrc: t.isrc } : {}),
  ...(t.imageUrl ? { imageUrl: t.imageUrl } : {}),
  ...(t.durationMs !== undefined ? { durationMs: t.durationMs } : {}),
});

/** Parallel mit Obergrenze, Reihenfolge bleibt */
async function mapLimited<T, R>(list: readonly T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array<R>(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i]!);
      }
    }),
  );
  return out;
}

export function createPlaylistService(deps: { cache: Cache; fetch: Http }) {
  async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const hit = await deps.cache.get<{ v: T }>(key);
    if (hit) return hit.v;
    const v = await load();
    await deps.cache.set(key, { v }, ttl);
    return v;
  }

  /** Deezer-Vorschläge: beliebt (ohne Suchbegriff) bzw. zum Suchbegriff – Redaktion zuerst */
  function deezerChoices(q?: string): Promise<PlaylistRef[]> {
    const signal = AbortSignal.timeout(4000);
    const term = q ? normalizeLine(q) : "";
    return cached(`playlists:deezer:v1:${term || "beliebt"}`, CACHE_TTL.playlistsDeezer, async () =>
      (term ? await deezerSearchPlaylists(q!, 20, deps.fetch, signal) : await deezerChartPlaylists(20, deps.fetch, signal)).map(
        deezerRef,
      ),
    );
  }

  /** Titelsuche bei Deezer (Songwünsche der Gäste) */
  function deezerSongs(q: string): Promise<PlaylistTrack[]> {
    return cached(`wunsch-suche:v1:${q.toLowerCase().replace(/\s+/g, " ")}`, CACHE_TTL.playlistsDeezer, async () =>
      (await deezerSearchTracks(q, 8, deps.fetch, AbortSignal.timeout(4000))).map(toTrack),
    );
  }

  async function deezerInfo(id: number): Promise<PlaylistRef | null> {
    const p = await deezerPlaylistInfo(id, deps.fetch, AbortSignal.timeout(4000));
    return p ? deezerRef(p) : null;
  }

  function deezerTracks(id: number): Promise<PlaylistTrack[] | null> {
    return cached(`playlists:deezer-titel:v1:${id}`, CACHE_TTL.playlistsDeezer, async () => {
      const list = await deezerPlaylistTracks(id, 50, deps.fetch, AbortSignal.timeout(4000));
      return list ? list.map(toTrack) : null;
    });
  }

  /** Songs einer Playlist; `readable: false` = Spotify gibt sie nicht heraus (nur abspielen) */
  async function tracksOf(id: PlaylistId, call: Call): Promise<{ tracks: PlaylistTrack[]; readable: boolean }> {
    const tracks = isSpotifyPlaylist(id)
      ? await spotifyPlaylistTracks(call, playlistKey(id))
      : await deezerTracks(Number(playlistKey(id)));
    return tracks ? { tracks, readable: true } : { tracks: [], readable: false };
  }

  /** Deezer-Playlist für Spotify: die ersten Songs suchen (über die ISRC gecacht), nicht gefundene fallen weg */
  async function spotifyUrisFor(id: number, call: Call): Promise<{ uris: string[]; missing: number }> {
    const tracks = ((await deezerTracks(id)) ?? []).slice(0, DEEZER_PLAY_MAX);
    const uris = await mapLimited(tracks, SEARCH_PARALLEL, (t) => findOnSpotify(call, t, deps.cache).catch(() => null));
    const found = uris.filter((u): u is string => !!u);
    return { uris: found, missing: tracks.length - found.length };
  }

  const find = (call: Call, t: Pick<PlaylistTrack, "title" | "artist" | "isrc">) => findOnSpotify(call, t, deps.cache);

  return { deezerChoices, deezerSongs, deezerInfo, tracksOf, spotifyUrisFor, find };
}

let shared: ReturnType<typeof createPlaylistService> | undefined;
export const playlistService = () => (shared ??= createPlaylistService({ cache: getCache(), fetch }));
