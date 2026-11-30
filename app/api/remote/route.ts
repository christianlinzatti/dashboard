import { z } from "zod";
import { remoteAccess } from "@/lib/remote/access";
import { allowed, forRole } from "@/lib/remote/permissions";
import { liveStore } from "@/lib/server/live-store";
import { json } from "@/lib/server/spotify-route";
import { commandSchema } from "@/lib/song-context/snapshot";

export const dynamic = "force-dynamic";

const device = z.string().regex(/^[\w-]{6,40}$/);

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
    const id = device.safeParse(url.searchParams.get("geraet"));
    await store.markRemote(access.uid, id.success ? { id: id.data, role: access.role } : undefined);
  }
  const [snapshot, remotes] = await Promise.all([store.getSnapshot(access.uid), store.remotes(access.uid)]);
  return json({ snapshot: forRole(snapshot, access.role), role: access.role, remotes });
}

const body = z.object({ command: commandSchema });

/** … und Befehle an den Bildschirm schicken. Antwort: die ID, deren Quittung später im Stand erscheint. */
export async function POST(req: Request) {
  const access = await remoteAccess(req);
  if (!access) return json({ error: "Nicht angemeldet." }, 401);
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success) return json({ error: "Ungültiger Befehl." }, 400);
  if (!allowed(access.role, b.data.command.type)) return json({ error: "Als Gast nicht erlaubt." }, 403);
  const cmd = await liveStore().pushCommand(access.uid, b.data.command, { remote: true, from: access.role });
  return json({ ok: true, id: cmd.id });
}
