import { api } from "@/lib/api/contracts";
import { respond } from "@/lib/api/server";
import { remoteAccess } from "@/lib/remote/access";
import { prefsStore } from "@/lib/server/prefs-store";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/**
 * Gemerkte Playlists für die Fernbedienung – auch für Gäste (nur Name und Cover, kein Besitzer): abspielen geht über
 * den Bildschirm (Befehl „playlist“), merken und ändern nur auf /playlists mit Konto.
 */
export async function GET(req: Request) {
  const access = await remoteAccess(req);
  if (!access) return json({ error: "Nicht angemeldet." }, 401);
  const saved = (await prefsStore().get(access.uid)).playlists ?? [];
  return respond(api.remotePlaylists, {
    playlists: saved.map((p) => ({ id: p.id, name: p.name, ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}) })),
  });
}
