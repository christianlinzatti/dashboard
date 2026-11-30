import { createPushStore, pushConfig, sendToUser, webPushSender } from "@/lib/server/push";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/** Test-Benachrichtigung an alle Geräte des Kontos */
export async function POST() {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const cfg = pushConfig();
  if (!cfg) return json({ error: "Push ist auf dem Server nicht eingerichtet." }, 503);
  const store = createPushStore();
  const before = await store.get(session.uid);
  if (!before.subs.length) return json({ error: "Kein Gerät angemeldet." }, 400);
  const r = await sendToUser(
    before,
    { title: "Sonic Stage", body: "So sehen Konzert-Erinnerungen aus.", tag: "test", url: "/konzerte" },
    webPushSender(cfg),
  );
  await store.set(session.uid, r.state);
  return json({ ok: r.ok > 0, sent: r.ok, devices: r.state.subs.length });
}
