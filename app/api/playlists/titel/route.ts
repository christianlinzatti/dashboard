import type { NextRequest } from "next/server";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";

/** Songs einer Playlist (je 50, `ab` blättert weiter); Spotify gibt sie nur für eigene und gemeinsame heraus */
export async function GET(req: NextRequest) {
  const q = readQuery(api.playlistTracks, req);
  if (!q.ok) return q.response;
  return withSpotify(async (call, session) => {
    try {
      return respond(api.playlistTracks, await playlistService().tracksOf(q.data.id, session.uid, call, q.data.ab));
    } catch {
      return json({ error: "Die Songs lassen sich gerade nicht abrufen." }, 502);
    }
  });
}
