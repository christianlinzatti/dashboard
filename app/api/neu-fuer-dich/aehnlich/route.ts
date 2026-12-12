import { similarFor } from "@/lib/music/discover-service";
import { followedArtists } from "@/lib/personal/spotify-library";
import { emptyFavorites } from "@/lib/favorites";
import { prefsStore } from "@/lib/server/prefs-store";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { api } from "@/lib/api/contracts";
import { respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/**
 * Konzertseite: Künstler, die ähnlich klingen wie deine Lieblingskünstler (Favoriten zuerst, sonst die zuletzt
 * gefolgten) – ohne Favoriten, Gefolgte, Bekannte und Ausgeblendete.
 */
export async function GET() {
  return withSpotify(async (call, session) => {
    const prefs = await prefsStore().get(session.uid);
    const fav = (prefs.favorites ?? emptyFavorites()).artists.map((a) => a.name);
    const followed = ((await followedArtists(call, 50)) ?? []).map((a) => a.name);
    const seeds = [...new Set([...fav, ...followed])].slice(0, 5);
    try {
      const r = await similarFor({ seeds, exclude: [...fav, ...followed], uid: session.uid, hidden: prefs.discoverHidden }, call);
      return respond(api.similarArtists, { seeds, artists: r.artists });
    } catch {
      return json({ seeds, artists: [], error: "Deezer gerade nicht erreichbar." }, 502);
    }
  });
}
