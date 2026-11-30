import type { NextRequest } from "next/server";
import { lastfmFromEnv, userInfoFor } from "@/lib/personal/service";
import { withSpotify } from "@/lib/server/spotify-route";
import { api, LIST_SEP as SEP } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/** Likes, Follows und Hörstatistik zum aktuellen Song. */
export async function GET(req: NextRequest) {
  const q = readQuery(api.personal, req);
  if (!q.ok) return q.response;
  const ids = q.data.ids.split(SEP);
  const names = q.data.names.split(SEP);
  return withSpotify(async (call) =>
    respond(api.personal, {
      user: await userInfoFor(
        { trackId: q.data.trackId, title: q.data.title, artists: ids.map((id, i) => ({ id, name: names[i] ?? "" })) },
        { spotify: (p) => call(p), lastfm: lastfmFromEnv() },
      ),
    }),
  );
}
