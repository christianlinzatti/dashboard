import { api } from "@/lib/api/contracts";
import { readBody, respond } from "@/lib/api/server";
import { kuenstlerKennung } from "@/lib/playlists/richtung";
import { RICHTUNGEN_MAX, prefsStore } from "@/lib/server/prefs-store";
import { json, withSpotify } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/** Künstler von Hand einer Musikrichtung zuordnen oder die Zuordnung aufheben */
export async function POST(req: Request) {
  const b = await readBody(api.playlistRichtung, req);
  if (!b.ok) return b.response;
  const { name, richtung } = b.data;
  return withSpotify(async (_call, session) => {
    const store = prefsStore();
    const prefs = await store.get(session.uid);
    const andere = (prefs.richtungen ?? []).filter((r) => kuenstlerKennung(r.name) !== kuenstlerKennung(name));
    if (richtung && andere.length >= RICHTUNGEN_MAX) return json({ error: `Höchstens ${RICHTUNGEN_MAX} Künstler.` }, 400);
    await store.set(session.uid, { ...prefs, richtungen: richtung ? [...andere, { name, richtung }] : andere });
    return respond(api.playlistRichtung, { ok: true });
  });
}
