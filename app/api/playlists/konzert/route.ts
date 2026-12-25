import type { NextRequest } from "next/server";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { isSpotifyPlaylist, KONZERT_MIN, playlistKey } from "@/lib/playlists/schema";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";
/** Deezer-Songs werden einzeln bei Spotify gesucht */
export const maxDuration = 60;

/** Playlist als Konzert planen – die Setlist zum Ansehen; gespielt wird sie mit /api/playlists/abspielen */
export async function GET(req: NextRequest) {
  const q = readQuery(api.playlistKonzert, req);
  if (!q.ok) return q.response;
  return withSpotify(async (call, session) => {
    const svc = playlistService();
    const { id } = q.data;
    let plan, info;
    try {
      [plan, info] = await Promise.all([
        svc.konzertOf(id, session.uid, call, q.data),
        isSpotifyPlaylist(id) ? svc.programmOf(id, session.uid, call) : svc.deezerInfo(Number(playlistKey(id))),
      ]);
    } catch {
      return json({ error: "Die Songs lassen sich gerade nicht abrufen." }, 502);
    }
    if (!plan)
      return json({ error: "Spotify gibt Apps die Songs dieser Playlist nicht heraus – planen geht nur mit eigenen." }, 403);
    if (plan.songs.length < KONZERT_MIN) return json({ error: "Für ein Konzert braucht es mindestens drei Songs." }, 404);
    return respond(api.playlistKonzert, {
      name: info?.name ?? "Konzert",
      imageUrl: info?.imageUrl,
      dauerMs: plan.dauerMs,
      gemessen: plan.gemessen,
      songs: plan.songs.flatMap(({ uri, title, artist, imageUrl, durationMs, phase, energie, gemessen }) =>
        uri ? [{ uri, title, artist, imageUrl, durationMs, phase, energie, gemessen }] : [],
      ),
    });
  });
}
