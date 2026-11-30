import type { NextRequest } from "next/server";
import { z } from "zod";
import { artistProfileFor } from "@/lib/artist/profile";
import { getCache } from "@/lib/lyrics/cache";
import { artistsFollowed } from "@/lib/personal/spotify-library";
import { json, withSpotify } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";
const query = z.object({
  id: z
    .string()
    .regex(/^[A-Za-z0-9]{10,40}$/)
    .optional(),
  name: z.string().trim().min(1).max(120),
});

/** Künstlerprofil: populäre Songs, neue Releases, Setlist-Historie (6 h gemerkt). Konzerte: /api/concerts. */
export async function GET(req: NextRequest) {
  const q = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success) return json({ error: "Ungültige Anfrage." }, 400);
  return withSpotify(async (call) => {
    const profile = await artistProfileFor(q.data, {
      cache: getCache(),
      call,
      http: (url, init) => fetch(url, { ...init, headers: { "User-Agent": "sonic-stage/1.0", ...init?.headers } }),
      lastfmKey: process.env.LASTFM_API_KEY || undefined,
      setlistKey: process.env.SETLISTFM_API_KEY || undefined,
      signal: AbortSignal.timeout(8000),
    });
    // folgst du? – nicht im Profil-Cache, das ändert sich mit einem Tipp
    const id = profile.artist.id;
    const following = id ? (await artistsFollowed(call, [id]).catch(() => ({}) as Record<string, boolean>))[id] : undefined;
    return json({ ...profile, ...(following !== undefined ? { following } : {}) });
  });
}
