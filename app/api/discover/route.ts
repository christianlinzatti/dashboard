import { discoverByGenre } from "@/lib/concerts/discover";
import { todayLocal } from "@/lib/concerts/display";
import { emptyFavorites } from "@/lib/favorites";
import { getCache } from "@/lib/lyrics/cache";
import { effectiveArea, prefsStore } from "@/lib/server/prefs-store";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/** Entdecken: Konzerte in der Nähe zu den Lieblings-Genres (braucht TICKETMASTER_API_KEY) */
export async function GET() {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const apiKey = process.env.TICKETMASTER_API_KEY?.trim();
  if (!apiKey) return json({ available: false, groups: [], failed: [] });
  const prefs = await prefsStore().get(session.uid);
  const fav = prefs.favorites ?? emptyFavorites();
  const r = await discoverByGenre(fav.genres, effectiveArea(prefs), fav.artists, {
    apiKey,
    cache: getCache(),
    today: todayLocal(),
    signal: AbortSignal.timeout(15_000),
  });
  return json({ available: true, ...r });
}
