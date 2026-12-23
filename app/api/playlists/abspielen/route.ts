import { api } from "@/lib/api/contracts";
import { readBody, respond } from "@/lib/api/server";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { isSpotifyPlaylist, playlistKey } from "@/lib/playlists/schema";
import { playContext, playError, playUris, queueUri } from "@/lib/playlists/spotify";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";

/**
 * Abspielen auf dem aktiven Spotify-Gerät: eine Playlist (Spotify direkt, Deezer über die bei Spotify gefundenen
 * Songs) oder einen einzelnen Song (spielen bzw. an die Warteschlange hängen).
 */
export async function POST(req: Request) {
  const b = await readBody(api.playlistPlay, req);
  if (!b.ok) return b.response;
  const d = b.data;
  return withSpotify(async (call) => {
    const svc = playlistService();
    if ("track" in d) {
      const uri = d.track.uri ?? (await svc.find(call, d.track));
      if (!uri) return json({ error: `„${d.track.title}“ gibt es bei Spotify nicht.` }, 404);
      const err = playError(d.queue ? await queueUri(call, uri) : await playUris(call, [uri]));
      if (err) return json({ error: err.error }, err.status);
      return respond(api.playlistPlay, { ok: true, detail: d.queue ? "Hängt an der Warteschlange." : "Läuft.", uri });
    }
    if (isSpotifyPlaylist(d.id)) {
      const err = playError(await playContext(call, playlistKey(d.id), d.fromUri));
      if (err) return json({ error: err.error }, err.status);
      return respond(api.playlistPlay, { ok: true });
    }
    const { uris, missing } = await svc.spotifyUrisFor(Number(playlistKey(d.id)), call);
    if (!uris.length) return json({ error: "Keinen Song dieser Playlist bei Spotify gefunden." }, 404);
    const err = playError(await playUris(call, uris));
    if (err) return json({ error: err.error }, err.status);
    return respond(api.playlistPlay, {
      ok: true,
      detail: `${uris.length} Songs von Deezer bei Spotify gefunden${missing ? `, ${missing} nicht` : ""}.`,
    });
  });
}
