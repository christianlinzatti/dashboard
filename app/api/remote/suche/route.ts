import { api } from "@/lib/api/contracts";
import { respond } from "@/lib/api/server";
import { playlistService } from "@/lib/playlists/service";
import { remoteAccess } from "@/lib/remote/access";
import { allowed } from "@/lib/remote/permissions";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/**
 * Titelsuche für Songwünsche – ohne Spotify-Konto des Gasts, darum bei Deezer (öffentlich). Den gewünschten Song
 * sucht dann der Bildschirm mit seinem Konto bei Spotify (über die ISRC).
 */
export async function GET(req: Request) {
  const access = await remoteAccess(req);
  if (!access) return json({ error: "Nicht angemeldet." }, 401);
  if (!allowed(access.role, "wunsch", access.stufe)) return json({ error: "Dafür reicht dein Gäste-Link nicht." }, 403);
  // zu kurze Suche: einfach keine Treffer (kein Fehler beim Tippen)
  const q = api.remoteSearch.query.shape.q.safeParse(new URL(req.url).searchParams.get("q"));
  if (!q.success) return respond(api.remoteSearch, { tracks: [] });
  try {
    return respond(api.remoteSearch, { tracks: await playlistService().deezerSongs(q.data) });
  } catch {
    return json({ error: "Die Suche ist gerade nicht erreichbar." }, 502);
  }
}
