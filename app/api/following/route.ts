import { followedArtists } from "@/lib/personal/spotify-library";
import { json, withSpotify } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/** Künstler, denen du auf Spotify folgst (mit Genres) – Grundlage des Konzertkalenders neben den Favoriten */
export async function GET() {
  return withSpotify(async (call) => {
    const list = await followedArtists(call, 100);
    if (!list) return json({ artists: [], error: "Spotify liefert die gefolgten Künstler nicht (ggf. neu anmelden)." });
    return json({ artists: list });
  });
}
