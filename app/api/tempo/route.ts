import type { NextRequest } from "next/server";
import { tempoFor } from "@/lib/music/tempo-service";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/** Tempo-Startwert (BPM) zum Song, solange das Mikrofon noch nicht eingerastet ist. */
export async function GET(req: NextRequest) {
  if (!(await readSession())) return json({ error: "Nicht angemeldet." }, 401);
  const q = readQuery(api.tempo, req);
  if (!q.ok) return q.response;
  try {
    return respond(api.tempo, await tempoFor(q.data.isrc, q.data.durationMs));
  } catch {
    return json({ bpm: null, error: "Tempo-Quelle gerade nicht erreichbar." }, 502);
  }
}
