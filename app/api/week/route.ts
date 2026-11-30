import { getCache } from "@/lib/lyrics/cache";
import { lastfmFromEnv } from "@/lib/personal/service";
import { weekStats, type WeekStats } from "@/lib/personal/week";
import { json, withSpotify } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";
const TTL = 3 * 3600;

/** Wochen-Statistik für den Startbildschirm: Top-Künstler der letzten 7 Tage und ähnliche Künstler (3 h gemerkt) */
export async function GET() {
  return withSpotify(async (call, session) => {
    const key = `week:v1:${session.uid}`;
    const cache = getCache();
    const hit = await cache.get<WeekStats>(key);
    if (hit) return json(hit);
    const stats = await weekStats({ spotify: (p) => call(p), lastfm: lastfmFromEnv() });
    if (stats.top.length) await cache.set(key, stats, TTL);
    return json(stats);
  });
}
