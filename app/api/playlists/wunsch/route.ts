import type { NextRequest } from "next/server";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";

/** Gewünschter Song bei Spotify und seine Energie – der Bildschirm sucht damit die passende Stelle im Konzert */
export async function GET(req: NextRequest) {
  const q = readQuery(api.playlistWunsch, req);
  if (!q.ok) return q.response;
  return withSpotify(async (call) => {
    const song = await playlistService().wunschSong(q.data, call);
    if (!song) return json({ error: `„${q.data.title}“ gibt es bei Spotify nicht.` }, 404);
    return respond(api.playlistWunsch, song);
  });
}
