import type { NextRequest } from "next/server";
import { infoFor } from "@/lib/info/service";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { api, LIST_SEP as SEP } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";
// MusicBrainz-Drosselung (1/s) → bei mehreren Artists einige Sekunden
export const maxDuration = 30;

/** Band-Infos und Fotos für die Artists des aktuellen Songs (nur angemeldet). */
export async function GET(req: NextRequest) {
  if (!(await readSession())) return json({ error: "Nicht angemeldet." }, 401);
  const q = readQuery(api.info, req);
  if (!q.ok) return q.response;
  const ids = q.data.ids.split(SEP);
  const names = q.data.names.split(SEP);
  if (ids.length !== names.length) return json({ error: "Ungültige Anfrage." }, 400);
  const song = q.data.title ? { title: q.data.title, album: q.data.album } : undefined;
  return respond(
    api.info,
    await infoFor(
      ids.map((id, i) => ({ id, name: names[i]! })),
      undefined,
      song,
    ),
  );
}
