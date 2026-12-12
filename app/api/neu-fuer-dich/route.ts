import type { NextRequest } from "next/server";
import { discoverFor } from "@/lib/music/discover-service";
import { json, withSpotify } from "@/lib/server/spotify-route";
import { api, LIST_SEP } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/** „Neu für dich“: verwandte Künstler zum Song (Deezer), ohne die, die du schon hörst oder denen du folgst. */
export async function GET(req: NextRequest) {
  const q = readQuery(api.freshArtists, req);
  if (!q.ok) return q.response;
  const names = q.data.names.split(LIST_SEP).filter(Boolean);
  return withSpotify(async (call) => {
    try {
      return respond(api.freshArtists, await discoverFor({ isrc: q.data.isrc, names }, call));
    } catch {
      return json({ artists: [], error: "Deezer gerade nicht erreichbar." }, 502);
    }
  });
}
