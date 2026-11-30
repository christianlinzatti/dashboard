import { createGuestToken } from "@/lib/remote/access";
import { liveStore } from "@/lib/server/live-store";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/** Gäste-Link erzeugen (nur mit Konto): `/fernbedienung?gast=…`, 12 Stunden gültig */
export async function POST(req: Request) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const epoch = await liveStore().guestEpoch(session.uid);
  const { token, expiresAt } = createGuestToken(session.uid, epoch);
  const url = new URL(`/fernbedienung?gast=${encodeURIComponent(token)}`, req.url).toString();
  return json({ url, expiresAt });
}

/** Alle Gäste-Links ungültig machen (z. B. nach der Party) */
export async function DELETE() {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  await liveStore().rotateGuests(session.uid);
  return json({ ok: true });
}
