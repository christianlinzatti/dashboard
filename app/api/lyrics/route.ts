import type { NextRequest } from "next/server";
import { lyricsFor } from "@/lib/lyrics/service";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { api, LIST_SEP } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/** Lyrics für den aktuellen Song (nur für angemeldete Nutzer – Texte nicht öffentlich ausliefern). */
export async function GET(req: NextRequest) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const parsed = readQuery(api.lyrics, req);
  if (!parsed.ok) return parsed.response;
  const { artists, artistIds, ...rest } = parsed.data;
  // Anmelde-Token nur weitergeben, wenn es noch gilt (Erneuerung übernimmt /api/now-playing)
  const userAccessToken = session.expiresAt > Date.now() + 30_000 ? session.accessToken : undefined;
  const result = await lyricsFor({
    ...rest,
    artists: artists.split(LIST_SEP).filter(Boolean),
    ...(artistIds ? { artistIds: artistIds.split(LIST_SEP).filter(Boolean) } : {}),
    userAccessToken,
  });
  return respond(api.lyrics, result);
}
