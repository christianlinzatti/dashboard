import type { NextRequest } from "next/server";
import { bookletFor } from "@/lib/info/cover-art-service";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";
// der erste Aufruf je Album sieht sich bis zu 30 Seiten an; danach kommt alles aus dem Cache
export const maxDuration = 60;

/** Fotos aus dem Booklet des Albums (Cover Art Archive) für die LED-Wand */
export async function GET(req: NextRequest) {
  if (!(await readSession())) return json({ error: "Nicht angemeldet." }, 401);
  const q = readQuery(api.booklet, req);
  if (!q.ok) return q.response;
  try {
    return respond(api.booklet, { bilder: await bookletFor(q.data) });
  } catch {
    return json({ bilder: [], error: "Cover Art Archive gerade nicht erreichbar." }, 502);
  }
}
