import type { NextRequest } from "next/server";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";
import { withSpotify } from "@/lib/server/spotify-route";
import { libraryPlaylists } from "@/lib/playlists/spotify";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";

/** zum Aussuchen: Playlists aus deiner Spotify-Bibliothek und von Deezer (beliebt bzw. zum Suchbegriff) */
export async function GET(req: NextRequest) {
  const q = readQuery(api.playlistChoices, req);
  if (!q.ok) return q.response;
  return withSpotify(async (call, session) => {
    const [library, deezer] = await Promise.all([
      // die Bibliothek nur ohne Suchbegriff (die Suche gilt Deezer)
      q.data.q ? Promise.resolve([] as const) : libraryPlaylists(call, session.uid).catch(() => [] as const),
      playlistService()
        .deezerChoices(q.data.q || undefined)
        .catch(() => []),
    ]);
    return respond(api.playlistChoices, {
      library: library === "neu-anmelden" ? [] : [...library],
      needsLogin: library === "neu-anmelden",
      deezer: deezer.slice(0, 30),
    });
  });
}
