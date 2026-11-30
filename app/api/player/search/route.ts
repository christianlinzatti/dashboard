import { searchResponse, tracksOf } from "@/lib/remote/tracks";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { api } from "@/lib/api/contracts";
import { respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/** Titelsuche für die Fernbedienung (nur mit Konto): die 8 besten Treffer */
export async function GET(req: Request) {
  // zu kurze Suche: einfach keine Treffer (kein Fehler beim Tippen)
  const q = api.playerSearch.query.shape.q.safeParse(new URL(req.url).searchParams.get("q"));
  if (!q.success) return respond(api.playerSearch, { tracks: [] });
  return withSpotify(async (call) => {
    const res = await call(`/search?type=track&limit=8&q=${encodeURIComponent(q.data)}`);
    if (res.status === 429) return json({ error: "Spotify-Limit erreicht" }, 429);
    if (!res.ok) return json({ error: `Spotify antwortet mit ${res.status}` }, 502);
    const body = searchResponse.safeParse(await res.json().catch(() => null));
    return respond(api.playerSearch, { tracks: body.success ? tracksOf(body.data.tracks.items, 8) : [] });
  });
}
