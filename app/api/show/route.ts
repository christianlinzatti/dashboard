import type { NextRequest } from "next/server";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { api, LIST_SEP as SEP } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";
import { showFor } from "@/lib/show/service";

export const dynamic = "force-dynamic";
// der erste Aufruf je Song fragt die KI-Regie (einige Sekunden); danach kommt alles aus dem Cache
export const maxDuration = 60;

/** Regie für den aktuellen Song: Genres/Stimmung aus offenen Quellen und – wenn eingerichtet – der KI-Brief (nur angemeldet). */
export async function GET(req: NextRequest) {
  if (!(await readSession())) return json({ error: "Nicht angemeldet." }, 401);
  const q = readQuery(api.show, req);
  if (!q.ok) return q.response;
  const { track, artists, ki, ...rest } = q.data;
  return respond(
    api.show,
    await showFor({ trackKey: track, artists: artists.split(SEP).filter(Boolean), ...rest, ai: ki !== "0" }),
  );
}
