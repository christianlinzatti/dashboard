import type { NextRequest } from "next/server";
import { z } from "zod";
import { notizServerStore } from "@/lib/server/notiz-store";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { notizenSchema } from "@/lib/show/regie-notiz";

export const dynamic = "force-dynamic";

const track = z.string().min(1).max(200);
const body = z.object({ track, notizen: notizenSchema });

/** Eigene Regie-Notizen zu einem Song (nur mit Konto – Gäste haben keine Sitzung). */
export async function GET(req: NextRequest) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const q = track.safeParse(req.nextUrl.searchParams.get("track"));
  if (!q.success) return json({ error: "Ungültige Anfrage." }, 400);
  return json({ notizen: await notizServerStore().get(session.uid, q.data) });
}

/** Alle Notizen eines Songs ersetzen (leere Liste: keine mehr). */
export async function POST(req: Request) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return json({ error: "Ungültige Notiz." }, 400);
  await notizServerStore().set(session.uid, b.data.track, b.data.notizen);
  return json({ notizen: b.data.notizen });
}
