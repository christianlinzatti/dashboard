import { api } from "@/lib/api/contracts";
import { readBody, respond } from "@/lib/api/server";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { isSpotifyPlaylist, playlistKey, type Programm } from "@/lib/playlists/schema";
import { mischen, nichtWiederholen, playContext, playError, playUris, queueUri } from "@/lib/playlists/spotify";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";

/**
 * Abspielen auf dem aktiven Spotify-Gerät: eine Playlist (Spotify direkt, Deezer über die bei Spotify gefundenen
 * Songs), ein geplantes Konzert (genau diese Songs der Reihe nach) oder ein einzelner Song (spielen bzw. an die
 * Warteschlange hängen).
 */
export async function POST(req: Request) {
  const b = await readBody(api.playlistPlay, req);
  if (!b.ok) return b.response;
  const d = b.data;
  return withSpotify(async (call, session) => {
    const svc = playlistService();
    if ("track" in d) {
      const uri = d.track.uri ?? (await svc.find(call, d.track));
      if (!uri) return json({ error: `„${d.track.title}“ gibt es bei Spotify nicht.` }, 404);
      const err = playError(d.queue ? await queueUri(call, uri) : await playUris(call, [uri]));
      if (err) return json({ error: err.error }, err.status);
      return respond(api.playlistPlay, { ok: true, detail: d.queue ? "Hängt an der Warteschlange." : "Läuft.", uri });
    }

    /**
     * Einzelne Songs als Programm: in dieser Reihenfolge (Mischen aus) und nur einmal. Spotify nennt dazu keine Playlist –
     * der Server merkt sich das Programm, damit die Bühne weiß, was läuft.
     */
    const alsProgramm = async (programm: Programm) => {
      await mischen(call, false);
      const err = playError(
        await playUris(
          call,
          programm.songs.map((s) => s.uri),
        ),
      );
      if (err) return err;
      await Promise.all([nichtWiederholen(call), svc.merkeProgramm(session.uid, programm)]);
      return null;
    };

    if ("konzert" in d) {
      const err = await alsProgramm({ ...d.konzert, art: "konzert", total: d.konzert.songs.length });
      if (err) return json({ error: err.error }, err.status);
      return respond(api.playlistPlay, { ok: true, detail: `Das Konzert beginnt – ${d.konzert.songs.length} Songs.` });
    }
    if (isSpotifyPlaylist(d.id)) {
      if (d.gemischt !== undefined) await mischen(call, d.gemischt);
      const ab = d.fromUri ?? (d.gemischt ? await svc.zufallsSong(d.id, session.uid, call) : undefined);
      const err = playError(await playContext(call, playlistKey(d.id), ab));
      if (err) return json({ error: err.error }, err.status);
      return respond(api.playlistPlay, { ok: true, ...(d.gemischt ? { detail: "Läuft gemischt." } : {}) });
    }
    const key = Number(playlistKey(d.id));
    const [{ songs, missing }, info] = await Promise.all([svc.spotifySongsFor(key, call), svc.deezerInfo(key).catch(() => null)]);
    if (!songs.length) return json({ error: "Keinen Song dieser Playlist bei Spotify gefunden." }, 404);
    const err = await alsProgramm({
      id: d.id,
      art: "playlist",
      name: info?.name ?? "Deezer-Playlist",
      ...(info?.imageUrl ? { imageUrl: info.imageUrl } : {}),
      total: songs.length,
      songs: (d.gemischt ? gemischteReihe(songs) : songs).map(({ uri, title, artist, imageUrl, durationMs }) => ({
        uri,
        title,
        artist,
        ...(imageUrl ? { imageUrl } : {}),
        ...(durationMs !== undefined ? { durationMs } : {}),
      })),
    });
    if (err) return json({ error: err.error }, err.status);
    return respond(api.playlistPlay, {
      ok: true,
      detail: `${songs.length} Songs von Deezer bei Spotify gefunden${missing ? `, ${missing} nicht` : ""}.`,
    });
  });
}

function gemischteReihe<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
