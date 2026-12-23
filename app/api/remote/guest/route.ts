import { createGuestToken } from "@/lib/remote/access";
import { isGastStufe, STANDARD_STUFE } from "@/lib/remote/stufen";
import { liveStore } from "@/lib/server/live-store";
import { readSession } from "@/lib/server/session";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/** Gäste-Link erzeugen (nur mit Konto): `/fernbedienung?gast=…`, 12 Stunden gültig; Körper: `{ stufe }` */
export async function POST(req: Request) {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  const body = (await req.json().catch(() => null)) as { stufe?: unknown } | null;
  // ohne Angabe (Bildschirm mit älterem Programmstand): Standard; Unbekanntes ablehnen statt zu raten
  const stufe = body?.stufe === undefined ? STANDARD_STUFE : body.stufe;
  if (!isGastStufe(stufe)) return json({ error: "Unbekannte Stufe." }, 400);
  const epoch = await liveStore().guestEpoch(session.uid);
  const { token, expiresAt } = createGuestToken(session.uid, epoch, stufe);
  const url = new URL(`/fernbedienung?gast=${encodeURIComponent(token)}`, req.url).toString();
  return json({ url, expiresAt, stufe });
}

/** Alle Gäste-Links ungültig machen (z. B. nach der Party) */
export async function DELETE() {
  const session = await readSession();
  if (!session) return json({ error: "Nicht angemeldet." }, 401);
  await liveStore().rotateGuests(session.uid);
  return json({ ok: true });
}
