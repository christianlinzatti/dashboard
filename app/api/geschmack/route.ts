import { geschmackServerStore } from "@/lib/server/geschmack-store";
import { liveStore } from "@/lib/server/live-store";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";
import { berichtSchema } from "@/lib/show/geschmack";

export const dynamic = "force-dynamic";

/** Was die Regie über deinen Geschmack gelernt hat (nur angemeldet) */
export async function GET() {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  return json({ geschmack: await geschmackServerStore().get(session.uid) });
}

/** Der Bildschirm meldet nach einem Song, was dir gefallen hat */
export async function POST(req: Request) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const b = berichtSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return json({ error: "Ungültiger Bericht." }, 400);
  return json({ geschmack: await geschmackServerStore().lerne(session.uid, b.data) });
}

/** Alles vergessen – der Bildschirm holt den leeren Stand gleich */
export async function DELETE() {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const geschmack = await geschmackServerStore().vergiss(session.uid);
  await liveStore()
    .markEinstellungen(session.uid, true)
    .catch(() => undefined);
  return json({ geschmack });
}
