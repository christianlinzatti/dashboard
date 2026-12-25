import { api } from "@/lib/api/contracts";
import { readBody, respond } from "@/lib/api/server";
import { prefsStore } from "@/lib/server/prefs-store";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { MAX_PLAYLISTS, isSpotifyPlaylist, parsePlaylistLink, playlistKey, type PlaylistRef } from "@/lib/playlists/schema";
import { spotifyPlaylistInfo } from "@/lib/playlists/spotify";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";

/** gemerkte Playlists des Kontos */
export async function GET() {
  return withSpotify(async (_call, session) => {
    const prefs = await prefsStore().get(session.uid);
    return respond(api.playlists, { saved: prefs.playlists ?? [] });
  });
}

/** merken (aus Bibliothek, Deezer oder per Link), entfernen, verschieben */
export async function POST(req: Request) {
  const b = await readBody(api.playlistsChange, req);
  if (!b.ok) return b.response;
  const d = b.data;
  return withSpotify(async (call, session) => {
    const store = prefsStore();
    const prefs = await store.get(session.uid);
    let list: PlaylistRef[] = prefs.playlists ?? [];
    const add = (p: PlaylistRef) => {
      const at = list.findIndex((x) => x.id === p.id);
      if (at >= 0) list = list.map((x, i) => (i === at ? { ...p, stil: p.stil ?? x.stil } : x));
      else if (list.length >= MAX_PLAYLISTS) return false;
      else list = [...list, p];
      return true;
    };

    if (d.action === "entfernen") list = list.filter((p) => p.id !== d.id);
    else if (d.action === "stil") {
      if (!list.some((p) => p.id === d.id)) return json({ error: "Diese Playlist ist nicht gemerkt." }, 404);
      const leer = !Object.values(d.stil).some(Boolean);
      list = list.map((p) => (p.id === d.id ? { ...p, stil: leer ? undefined : d.stil } : p));
    } else if (d.action === "verschieben") {
      const i = list.findIndex((p) => p.id === d.id);
      const j = i + d.dir;
      if (i >= 0 && j >= 0 && j < list.length) {
        const next = [...list];
        [next[i], next[j]] = [next[j]!, next[i]!];
        list = next;
      }
    } else {
      let p: PlaylistRef | null;
      if (d.action === "merken") p = d.playlist;
      else {
        const id = parsePlaylistLink(d.url);
        if (!id) return json({ error: "Das ist kein Playlist-Link von Spotify oder Deezer." }, 400);
        const key = playlistKey(id);
        try {
          p = isSpotifyPlaylist(id)
            ? await spotifyPlaylistInfo(call, key, session.uid)
            : await playlistService().deezerInfo(Number(key));
        } catch {
          return json({ error: "Die Playlist lässt sich gerade nicht abrufen." }, 502);
        }
        if (!p && !isSpotifyPlaylist(id)) return json({ error: "Diese Deezer-Playlist gibt es nicht." }, 404);
        // Spotify-eigene (Discover Weekly …) gibt Spotify Apps nicht heraus – abspielen geht trotzdem
        p ??= { id, name: d.name || "Spotify-Playlist", readable: false };
        if (d.name) p = { ...p, name: d.name };
      }
      if (!add(p)) return json({ error: `Höchstens ${MAX_PLAYLISTS} Playlists.` }, 400);
    }
    await store.set(session.uid, { ...prefs, playlists: list });
    return respond(api.playlistsChange, { saved: list });
  });
}
