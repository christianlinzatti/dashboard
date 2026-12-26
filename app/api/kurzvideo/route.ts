import { z } from "zod";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { isMp4, VIDEO_ID, videoSpeicher } from "@/lib/server/video-store";
import { MAX_TEILE, TEIL_BYTES } from "@/lib/video/grenzen";

export const dynamic = "force-dynamic";

const abfrage = z.object({
  teil: z.coerce
    .number()
    .int()
    .min(0)
    .max(MAX_TEILE - 1),
  teile: z.coerce.number().int().min(1).max(MAX_TEILE),
  id: z.string().regex(VIDEO_ID).optional(),
});

/** Kurzvideo vom Kiosk in Teilen hochladen (nur angemeldet): `?teil=0&teile=5`, ab dem zweiten mit `id`. Antwort: { id } */
export async function POST(req: Request) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  if (!req.headers.get("content-type")?.startsWith("video/mp4")) return json({ error: "Nur MP4." }, 415);
  const q = abfrage.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return json({ error: "Ungültige Anfrage." }, 400);
  if (Number(req.headers.get("content-length") ?? 0) > TEIL_BYTES) return json({ error: "Teil zu groß." }, 413);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > TEIL_BYTES) return json({ error: "Teil zu groß." }, 413);
  const { teil, teile, id } = q.data;
  if (teil === 0) {
    if (!isMp4(bytes)) return json({ error: "Kein MP4." }, 400);
    if (!(await videoSpeicher().allowUpload(session.uid))) return json({ error: "Zu viele Videos in dieser Stunde." }, 429);
  }
  const video = await videoSpeicher().put(session.uid, bytes, teil, teile, id);
  return video ? json({ id: video }) : json({ error: "Dieses Video nimmt keine Teile an." }, 409);
}
