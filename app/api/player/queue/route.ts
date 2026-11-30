import { z } from "zod";
import { queueResponse, recentResponse, tracksOf } from "@/lib/remote/tracks";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { api } from "@/lib/api/contracts";
import { respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/**
 * Warteschlange (die nächsten 10) und zuletzt gehört (5) für die Fernbedienung. Spotify erlaubt nur Anhängen – Titel
 * entfernen oder umsortieren geht über die API nicht; „bis hierher springen“ übernimmt /api/player/skip.
 */
export async function GET() {
  return withSpotify(async (call) => {
    const [q, r] = await Promise.all([call("/me/player/queue"), call("/me/player/recently-played?limit=8")]);
    if (q.status === 429 || r.status === 429) return json({ error: "Spotify-Limit erreicht" }, 429);
    const queue = q.ok ? queueResponse.safeParse(await q.json().catch(() => null)) : null;
    const recent = r.ok ? recentResponse.safeParse(await r.json().catch(() => null)) : null;
    return respond(api.playerQueue, {
      queue: queue?.success ? tracksOf(queue.data.queue, 10) : [],
      recent: recent?.success
        ? tracksOf(
            recent.data.items.map((i) => i.track),
            5,
          )
        : [],
    });
  });
}

const addBody = z.object({ uri: z.string().regex(/^spotify:track:[A-Za-z0-9]{10,40}$/) });

/** Titel hinten an die Warteschlange hängen */
export async function POST(req: Request) {
  const b = addBody.safeParse(await req.json().catch(() => null));
  if (!b.success) return json({ error: "Ungültiger Titel." }, 400);
  return withSpotify(async (call) => {
    const res = await call(`/me/player/queue?uri=${encodeURIComponent(b.data.uri)}`, { method: "POST" });
    if (res.ok || res.status === 204) return json({ ok: true });
    if (res.status === 404) return json({ error: "Kein aktives Spotify-Gerät." }, 404);
    if (res.status === 403) return json({ error: "Spotify erlaubt das Anhängen für die App nicht." }, 403);
    return json({ error: `Spotify antwortet mit ${res.status}` }, 502);
  });
}
