import { getCache } from "@/lib/lyrics/cache";
import { lastfmFromEnv } from "@/lib/personal/service";
import { weekDiscoveries, weekStats, type WeekStats } from "@/lib/personal/week";
import { prefsStore } from "@/lib/server/prefs-store";
import { json, withSpotify } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";
const TTL = 3 * 3600;

/** Wochen-Statistik für den Startbildschirm: Top-Künstler der letzten 7 Tage, ähnliche (3 h gemerkt) und entdeckte Künstler */
export async function GET() {
  return withSpotify(async (call, session) => {
    const key = `week:v1:${session.uid}`;
    const cache = getCache();
    // entdeckte Künstler („Neu für dich“) frisch aus dem Konto, die Statistik aus dem Cache
    const discovered = weekDiscoveries((await prefsStore().get(session.uid)).discoveries, Date.now());
    const hit = await cache.get<WeekStats>(key);
    if (hit) return json({ ...hit, discovered });
    const stats = await weekStats({ spotify: (p) => call(p), lastfm: lastfmFromEnv() });
    if (stats.top.length) await cache.set(key, stats, TTL);
    return json({ ...stats, discovered });
  });
}
