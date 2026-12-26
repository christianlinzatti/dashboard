import type { NextRequest } from "next/server";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { gemeinsamerName, isSpotifyPlaylist, KONZERT_MIN, LIEBLINGE, playlistKey } from "@/lib/playlists/schema";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";
/** Deezer-Songs werden einzeln bei Spotify gesucht */
export const maxDuration = 60;

/** Playlist oder Lieblingssongs (oder mehrere zusammen) als Konzert planen – die Setlist zum Ansehen; gespielt wird sie mit /api/playlists/abspielen */
export async function GET(req: NextRequest) {
  const q = readQuery(api.playlistKonzert, req);
  if (!q.ok) return q.response;
  return withSpotify(async (call, session) => {
    const svc = playlistService();
    const ids = [...new Set([q.data.id, ...(q.data.mit ?? [])])];
    let plan, infos;
    try {
      const info = async (id: (typeof ids)[number]): Promise<{ name: string; imageUrl?: string } | null> =>
        id === LIEBLINGE.id
          ? LIEBLINGE
          : isSpotifyPlaylist(id)
            ? svc.programmOf(id, session.uid, call)
            : svc.deezerInfo(Number(playlistKey(id)));
      plan = await svc.konzertOf(ids, session.uid, call, q.data);
      // eine einzelne Störung beim Namen verdirbt ein gemeinsames Konzert nicht
      infos = await Promise.all(ids.map((id) => (ids.length > 1 ? info(id).catch(() => null) : info(id))));
    } catch {
      return json({ error: "Die Songs lassen sich gerade nicht abrufen." }, 502);
    }
    if (!plan)
      return json(
        {
          error:
            q.data.id === LIEBLINGE.id
              ? "Dafür fehlt die Spotify-Berechtigung – einmal abmelden und neu anmelden."
              : "Spotify gibt Apps die Songs dieser Playlist nicht heraus – planen geht nur mit eigenen.",
        },
        403,
      );
    if (plan.songs.length < KONZERT_MIN) return json({ error: "Für ein Konzert braucht es mindestens drei Songs." }, 404);
    const quellen = ids.map((id, i) => ({
      id,
      songs: ids.length > 1 ? plan.songs.filter((s) => s.quelle === i).length : plan.songs.length,
    }));
    const dabei = infos.filter((x, i) => x && quellen[i]!.songs > 0);
    return respond(api.playlistKonzert, {
      name: gemeinsamerName(dabei.map((x) => x!.name)),
      imageUrl: dabei.find((x) => x?.imageUrl)?.imageUrl,
      quellen,
      dauerMs: plan.dauerMs,
      gemessen: plan.gemessen,
      songs: plan.songs.flatMap(({ uri, title, artist, imageUrl, durationMs, phase, energie, gemessen }) =>
        uri ? [{ uri, title, artist, imageUrl, durationMs, phase, energie, gemessen }] : [],
      ),
    });
  });
}
