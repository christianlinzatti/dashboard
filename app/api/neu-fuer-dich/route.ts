import type { NextRequest } from "next/server";
import { z } from "zod";
import { discoverFor, topTrackOf } from "@/lib/music/discover-service";
import { prefsStore, MAX_DISCOVER_HIDDEN, MAX_DISCOVERIES, type Discovery } from "@/lib/server/prefs-store";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { api, LIST_SEP } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";
import { normalizeLine } from "@/lib/lyrics/text";

export const dynamic = "force-dynamic";

/** „Neu für dich“: verwandte Künstler zum Song (Deezer), ohne die, die du schon hörst, denen du folgst oder ausblendest. */
export async function GET(req: NextRequest) {
  const q = readQuery(api.freshArtists, req);
  if (!q.ok) return q.response;
  const names = q.data.names.split(LIST_SEP).filter(Boolean);
  return withSpotify(async (call, session) => {
    const prefs = await prefsStore().get(session.uid);
    try {
      return respond(
        api.freshArtists,
        await discoverFor({ isrc: q.data.isrc, names, uid: session.uid, hidden: prefs.discoverHidden }, call),
      );
    } catch {
      return json({ artists: [], error: "Deezer gerade nicht erreichbar." }, 502);
    }
  });
}

const spotifyId = z.string().regex(/^[A-Za-z0-9]{10,40}$/);
const body = z.discriminatedUnion("action", [
  /** nie wieder vorschlagen */
  z.object({ action: z.literal("ausblenden"), name: z.string().trim().min(1).max(200) }),
  /** bekanntesten Song in die Warteschlange und als entdeckt merken */
  z.object({ action: z.literal("anhoeren"), name: z.string().trim().min(1).max(200), spotifyId }),
  /** gefolgt (über /api/follow) – nur als entdeckt merken */
  z.object({ action: z.literal("gefolgt"), name: z.string().trim().min(1).max(200), spotifyId }),
]);

/** Merken als entdeckt: derselbe Künstler mit derselben Aktion nur einmal (neuester Zeitpunkt) */
function remember(list: readonly Discovery[] | undefined, d: Discovery): Discovery[] {
  const key = (x: Discovery) => `${normalizeLine(x.name)}|${x.action}`;
  return [...(list ?? []).filter((x) => key(x) !== key(d)), d].slice(-MAX_DISCOVERIES);
}

export async function POST(req: Request) {
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return json({ error: "Ungültige Anfrage." }, 400);
  const d = b.data;
  return withSpotify(async (call, session) => {
    const store = prefsStore();
    const prefs = await store.get(session.uid);
    if (d.action === "ausblenden") {
      const n = normalizeLine(d.name);
      const hidden = [...(prefs.discoverHidden ?? []).filter((x) => normalizeLine(x) !== n), d.name];
      await store.set(session.uid, { ...prefs, discoverHidden: hidden.slice(-MAX_DISCOVER_HIDDEN) });
      return json({ ok: true });
    }
    if (d.action === "gefolgt") {
      const at = Date.now();
      await store.set(session.uid, {
        ...prefs,
        discoveries: remember(prefs.discoveries, { name: d.name, spotifyId: d.spotifyId, action: "gefolgt", at }),
      });
      return json({ ok: true });
    }
    const top = await topTrackOf(call, { id: d.spotifyId, name: d.name });
    if (!top) return json({ error: `Kein Song von ${d.name} gefunden.` }, 404);
    const res = await call(`/me/player/queue?uri=${encodeURIComponent(top.uri)}`, { method: "POST" });
    if (res.status === 404) return json({ error: "Kein aktives Spotify-Gerät." }, 404);
    if (res.status === 403) return json({ error: "Spotify erlaubt das Anhängen für die App nicht." }, 403);
    if (!res.ok) return json({ error: `Spotify antwortet mit ${res.status}` }, 502);
    await store.set(session.uid, {
      ...prefs,
      discoveries: remember(prefs.discoveries, {
        name: d.name,
        spotifyId: d.spotifyId,
        action: "angehoert",
        at: Date.now(),
      }),
    });
    return json({ ok: true, title: top.title });
  });
}
