import { z } from "zod";
import { searchResponse, tracksOf } from "@/lib/remote/tracks";
import { json, withSpotify } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

const query = z.string().trim().min(2).max(100);

/** Titelsuche für die Fernbedienung (nur mit Konto): die 8 besten Treffer */
export async function GET(req: Request) {
  const q = query.safeParse(new URL(req.url).searchParams.get("q"));
  if (!q.success) return json({ tracks: [] });
  return withSpotify(async (call) => {
    const res = await call(`/search?type=track&limit=8&q=${encodeURIComponent(q.data)}`);
    if (res.status === 429) return json({ error: "Spotify-Limit erreicht" }, 429);
    if (!res.ok) return json({ error: `Spotify antwortet mit ${res.status}` }, 502);
    const body = searchResponse.safeParse(await res.json().catch(() => null));
    return json({ tracks: body.success ? tracksOf(body.data.tracks.items, 8) : [] });
  });
}
