import { z } from "zod";
import { pushSubscriptionSchema } from "@/lib/push/subscription";
import { addSub, createPushStore, pushConfig, removeSub } from "@/lib/server/push";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/** Push-Status: eingerichtet? öffentlicher VAPID-Schlüssel (für den Browser) und wie viele Geräte ein Abo haben */
export async function GET() {
  const cfg = pushConfig();
  const session = await readSession();
  const devices = session && cfg ? (await createPushStore().get(session.uid)).subs.length : 0;
  return json({ enabled: !!cfg, publicKey: cfg?.publicKey ?? null, devices });
}

const body = z.object({ subscription: pushSubscriptionSchema });

/** Dieses Gerät für Push anmelden */
export async function POST(req: Request) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  if (!pushConfig()) return json({ error: "Push ist auf dem Server nicht eingerichtet (VAPID-Schlüssel fehlen)." }, 503);
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return json({ error: "Ungültiges Push-Abo." }, 400);
  const store = createPushStore();
  const state = addSub(await store.get(session.uid), b.data.subscription, Date.now());
  await store.set(session.uid, state);
  return json({ ok: true, devices: state.subs.length });
}

const del = z.object({ endpoint: z.string().max(1000) });

/** Dieses Gerät abmelden */
export async function DELETE(req: Request) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const b = del.safeParse(await req.json().catch(() => null));
  if (!b.success) return json({ error: "Ungültige Anfrage." }, 400);
  const store = createPushStore();
  const state = removeSub(await store.get(session.uid), b.data.endpoint);
  await store.set(session.uid, state);
  return json({ ok: true, devices: state.subs.length });
}
