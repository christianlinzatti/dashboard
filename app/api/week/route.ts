import { getCache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import { deezerArtistByName, deezerRelated } from "@/lib/music/deezer";
import { hoechstens, listenbrainz } from "@/lib/music/listenbrainz";
import { lastfmFromEnv } from "@/lib/personal/service";
import { weekDiscoveries, weekStats, type WeekStats } from "@/lib/personal/week";
import { prefsStore } from "@/lib/server/prefs-store";
import { json, withSpotify } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";
const TTL = 3 * 3600;

/** Ähnliche Künstler von Deezer (ohne Schlüssel) – für alle ohne Last.fm; weiß Deezer nichts, ListenBrainz */
async function similar(name: string): Promise<string[]> {
  const names = await deezerSimilar(name).catch(() => []);
  return names.length ? names : hoechstens(listenbrainz().similar({ name }), 5000);
}

async function deezerSimilar(name: string): Promise<string[]> {
  const signal = AbortSignal.timeout(4000);
  const artist = await deezerArtistByName(name, (a, b) => normalizeLine(a) === normalizeLine(b), fetch, signal);
  return artist ? (await deezerRelated(artist.id, 8, fetch, signal)).map((a) => a.name) : [];
}

/** Wochen-Statistik für den Startbildschirm: Top-Künstler der letzten 7 Tage, ähnliche (3 h gemerkt) und entdeckte Künstler */
export async function GET() {
  return withSpotify(async (call, session) => {
    const key = `week:v1:${session.uid}`;
    const cache = getCache();
    // entdeckte Künstler („Neu für dich“) frisch aus dem Konto, die Statistik aus dem Cache
    const discovered = weekDiscoveries((await prefsStore().get(session.uid)).discoveries, Date.now());
    const hit = await cache.get<WeekStats>(key);
    if (hit) return json({ ...hit, discovered });
    const stats = await weekStats({ spotify: (p) => call(p), lastfm: lastfmFromEnv(), related: similar });
    if (stats.top.length) await cache.set(key, stats, TTL);
    return json({ ...stats, discovered });
  });
}
