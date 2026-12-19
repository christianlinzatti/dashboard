import "server-only";
import { z } from "zod";
import { validate } from "@/lib/net/validated";
import { cleanTitle, normalizeLine } from "@/lib/lyrics/text";
import { TOP_TRACKS, type UserInfo } from "@/lib/song-context/schema";
import { createLastfm, type RecentTrack } from "./lastfm";
import { artistsFollowed, trackSaved } from "./spotify-library";

type Call = (path: string) => Promise<Response>;
type Http = (url: string, signal?: AbortSignal) => Promise<Response>;

export function lastfmFromEnv(http: Http = (u, s) => fetch(u, { signal: s, cache: "no-store" })) {
  const apiKey = process.env.LASTFM_API_KEY;
  const user = process.env.LASTFM_USER;
  return apiKey && user ? createLastfm({ apiKey, user }, http) : null;
}

/**
 * Likes, Follows und Hörstatistik für den aktuellen Song. Jede Quelle ist optional:
 * Fehler einer Quelle lassen die anderen Werte unberührt.
 */
export async function userInfoFor(
  q: { trackId: string; title: string; artists: Array<{ id: string; name: string }> },
  deps: { spotify: Call; lastfm: ReturnType<typeof createLastfm> | null },
): Promise<UserInfo> {
  const info: UserInfo = { artists: {} };
  const lead = q.artists[0]?.name ?? "";
  const [saved, followed, trackStats, artistStats, similar, top] = await Promise.all([
    trackSaved(deps.spotify, q.trackId).catch(() => undefined),
    artistsFollowed(
      deps.spotify,
      q.artists.map((a) => a.id),
    ).catch(() => ({}) as Record<string, boolean>),
    deps.lastfm?.trackStats(lead, q.title).catch(() => null) ?? null,
    Promise.all(q.artists.slice(0, 5).map((a) => deps.lastfm?.artistStats(a.name).catch(() => null) ?? null)),
    (lead && deps.lastfm?.similarArtists(lead).catch(() => [])) || [],
    deps.lastfm?.topTracks("overall", TOP_TRACKS).catch(() => []) ?? [],
  ]);
  // Platz unter deinen meistgehörten Songs (Titel ohne „Remastered“, „feat.“ u. ä.; Künstler: der erste)
  const same = (a: string, b: string) => normalizeLine(cleanTitle(a)) === normalizeLine(cleanTitle(b));
  const rank = top.findIndex((t) => same(t.title, q.title) && same(t.artist, lead));
  if (rank >= 0) info.topRank = rank + 1;
  if (saved !== undefined) info.trackSaved = saved;
  if (trackStats) {
    info.trackPlays = trackStats.plays;
    info.lovedOnLastfm = trackStats.loved;
  }
  // ähnliche Künstler ohne die, die ohnehin im Song mitspielen
  const own = new Set(q.artists.map((a) => a.name.toLowerCase()));
  const others = similar.filter((n) => !own.has(n.toLowerCase())).slice(0, 5);
  if (others.length) info.similar = others;
  q.artists.forEach((a, i) => {
    const entry: UserInfo["artists"][string] = {};
    if (followed[a.id] !== undefined) entry.following = followed[a.id];
    const st = artistStats[i];
    if (st) entry.plays = st.plays;
    if (Object.keys(entry).length) info.artists[a.id] = entry;
  });
  return info;
}

/** Zuletzt gehört bei Spotify: unvollständige Einträge fallen einzeln weg, eine kaputte Antwort ergibt eine leere Liste */
const recentItemSchema = z.object({
  played_at: z.string().optional(),
  track: z
    .object({
      name: z.string(),
      artists: z.array(z.object({ name: z.string() })).default([]),
      album: z
        .object({
          name: z.string().optional(),
          images: z.array(z.object({ url: z.string(), width: z.number().nullish() })).default([]),
        })
        .optional(),
    })
    .nullish(),
});
const recentSchema = z.object({ items: z.array(z.unknown()).default([]) });

const recentSpotify = (body: unknown): RecentTrack[] => {
  const v = validate(recentSchema, body, "spotify-zuletzt");
  if (!v.ok) return [];
  return v.data.items.flatMap((raw) => {
    const item = recentItemSchema.safeParse(raw);
    const it = item.success ? item.data : null;
    if (!it?.track) return [];
    return [
      {
        title: it.track.name,
        artist: it.track.artists.map((a) => a.name).join(", "),
        album: it.track.album?.name,
        imageUrl: [...(it.track.album?.images ?? [])]
          .sort((a, b) => (a.width ?? 0) - (b.width ?? 0))
          .find((i) => (i.width ?? 0) >= 64)?.url,
        playedAt: it.played_at ? Math.floor(Date.parse(it.played_at) / 1000) : undefined,
        nowPlaying: false,
        loved: false,
      },
    ];
  });
};

/** Zuletzt gehört: Last.fm (inkl. Scrobbles anderer Geräte), sonst Spotify. */
export async function recentTracks(deps: { spotify: Call; lastfm: ReturnType<typeof createLastfm> | null }) {
  if (deps.lastfm) {
    try {
      return { source: "lastfm" as const, tracks: await deps.lastfm.recentTracks(10) };
    } catch {
      /* Rückfall auf Spotify */
    }
  }
  const res = await deps.spotify("/me/player/recently-played?limit=10");
  return { source: "spotify" as const, tracks: res.ok ? recentSpotify(await res.json()) : [] };
}
