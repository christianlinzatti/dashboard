import { remoteAccess } from "@/lib/remote/access";
import { allowed, forRole } from "@/lib/remote/permissions";
import { isDeviceId, liveStore } from "@/lib/server/live-store";
import { json } from "@/lib/server/spotify-route";
import { api } from "@/lib/api/contracts";
import { readBody, respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/**
 * Fernbedienung: Stand des Bildschirms lesen (`?alive=1&geraet=…` hält den schnellen Befehlsabruf des Kiosks an und
 * zählt das Gerät als verbunden). Mit Spotify-Konto oder Gäste-Link; Gäste sehen nur Song und Bühne.
 */
export async function GET(req: Request) {
  const access = await remoteAccess(req);
  if (!access) return json({ error: "Nicht angemeldet." }, 401);
  const url = new URL(req.url);
  const store = liveStore();
  if (url.searchParams.get("alive") === "1") {
    const id = url.searchParams.get("geraet");
    await store.markRemote(access.uid, isDeviceId(id) ? { id, role: access.role } : undefined);
  }
  const [snapshot, remotes] = await Promise.all([store.getSnapshot(access.uid), store.remotes(access.uid)]);
  return json({ snapshot: forRole(snapshot, access.role), role: access.role, stufe: access.stufe, remotes });
}

/** … und Befehle an den Bildschirm schicken. Antwort: die ID, deren Quittung später im Stand erscheint. */
export async function POST(req: Request) {
  const access = await remoteAccess(req);
  if (!access) return json({ error: "Nicht angemeldet." }, 401);
  const b = await readBody(api.remoteCommand, req);
  if (!b.ok) return b.response;
  if (!allowed(access.role, b.data.command.type, access.stufe))
    return json({ error: "Dafür reicht dein Gäste-Link nicht." }, 403);
  const cmd = await liveStore().pushCommand(access.uid, b.data.command, { remote: true, from: access.role });
  return respond(api.remoteCommand, { ok: true, id: cmd.id });
}
