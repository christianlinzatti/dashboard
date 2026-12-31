import { api } from "@/lib/api/contracts";
import { respond } from "@/lib/api/server";
import { remoteAccess } from "@/lib/remote/access";
import { allowed } from "@/lib/remote/permissions";
import { prefsStore } from "@/lib/server/prefs-store";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/**
 * Gemerkte Playlists für die Fernbedienung – auch für Gäste, die mitsteuern dürfen (Name, Cover und ob die Songs lesbar sind, kein Besitzer): abspielen geht über
 * den Bildschirm (Befehl „playlist“), merken und ändern nur auf /playlists mit Konto.
 */
export async function GET(req: Request) {
  const access = await remoteAccess(req);
  if (!access) return json({ error: "Nicht angemeldet." }, 401);
  if (!allowed(access.role, "playlist", access.stufe)) return json({ error: "Dafür reicht dein Gäste-Link nicht." }, 403);
  const { playlists: saved = [], device } = await prefsStore().get(access.uid);
  return respond(api.remotePlaylists, {
    playlists: saved.map(({ id, name, imageUrl, readable }) => ({ id, name, imageUrl, readable })),
    ...(access.role === "konto" && device?.settings.listenbrainz ? { meistgehoert: true } : {}),
  });
}
