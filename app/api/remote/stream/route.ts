import { remoteAccess } from "@/lib/remote/access";
import { forRole } from "@/lib/remote/permissions";
import { isDeviceId, liveStore } from "@/lib/server/live-store";
import { json } from "@/lib/server/spotify-route";
import { STREAM_MS, STREAM_TICK_MS, streamFrames } from "@/lib/remote/stream";

export const dynamic = "force-dynamic";
/** Vercel: die Verbindung endet nach STREAM_MS (< maxDuration); EventSource verbindet sich von selbst neu */
export const maxDuration = 60;

/**
 * Live-Stand für die Fernbedienung als Server-Sent Events (statt Abfragen alle 4 s): jede Änderung des Bildschirms
 * (Song, Pause, Bühne, Lautstärke, Quittungen von Befehlen) kommt in etwa einer Sekunde an. WebSockets gibt es auf
 * Vercel-Funktionen nicht; SSE läuft über normales HTTP und verbindet sich nach dem Ende selbst neu.
 */
export async function GET(req: Request) {
  const access = await remoteAccess(req);
  if (!access) return json({ error: "Nicht angemeldet." }, 401);
  const store = liveStore();
  const device = new URL(req.url).searchParams.get("geraet");
  const id = isDeviceId(device) ? device : undefined;
  const frames = streamFrames({
    read: async () => {
      const [snapshot, remotes] = await Promise.all([store.getSnapshot(access.uid), store.remotes(access.uid)]);
      return { snapshot: forRole(snapshot, access.role), role: access.role, stufe: access.stufe, remotes };
    },
    alive: () => store.markRemote(access.uid, id ? { id, role: access.role } : undefined),
    signal: req.signal,
    durationMs: STREAM_MS,
    tickMs: STREAM_TICK_MS,
  });
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      const { value, done } = await frames.next();
      if (done) ctrl.close();
      else ctrl.enqueue(encoder.encode(value));
    },
    cancel() {
      void frames.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
