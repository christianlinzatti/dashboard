import type { NextRequest } from "next/server";
import { originalFor } from "@/lib/info/original-service";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";
// MusicBrainz ist oft ausgelastet: mehrere Versuche mit Pausen, danach kommt alles aus dem Cache
export const maxDuration = 60;

/** Coverversion: wer den Song im Original gespielt hat (MusicBrainz). Eine Störung ist kein Fehler – Genius springt ein. */
export async function GET(req: NextRequest) {
  if (!(await readSession())) return json({ error: "Nicht angemeldet." }, 401);
  const q = readQuery(api.original, req);
  if (!q.ok) return q.response;
  try {
    return respond(api.original, { original: await originalFor(q.data.isrc) });
  } catch (e) {
    console.warn("Original (MusicBrainz) fehlgeschlagen:", (e as Error).message);
    return respond(api.original, { original: null, gestoert: true });
  }
}
