import { z } from "zod";
import { json, withSpotify } from "@/lib/server/spotify-route";

const simple = {
  play: { method: "PUT", path: "/me/player/play" },
  pause: { method: "PUT", path: "/me/player/pause" },
  next: { method: "POST", path: "/me/player/next" },
  previous: { method: "POST", path: "/me/player/previous" },
} as const;

const volumeBody = z.object({ percent: z.number().int().min(0).max(100) });
const seekBody = z.object({
  positionMs: z
    .number()
    .int()
    .min(0)
    .max(24 * 3600_000),
});
/** einen bestimmten Titel sofort spielen (Künstlerprofil) */
const trackBody = z.object({ uri: z.string().regex(/^spotify:track:[A-Za-z0-9]{10,40}$/) });
/** bis zu einem Titel der Warteschlange vorspringen (so oft „weiter“) */
const skipBody = z.object({ count: z.number().int().min(1).max(20) });

/** Spotify-Antwort in eine verständliche Meldung übersetzen */
function answer(res: Response) {
  if (res.ok || res.status === 204) return json({ ok: true });
  if (res.status === 403) return json({ error: "Spotify erlaubt diese Steuerung für die App nicht." }, 403);
  if (res.status === 404) return json({ error: "Kein aktives Spotify-Gerät." }, 404);
  if (res.status === 429) return json({ error: "Spotify-Limit erreicht – gleich noch einmal." }, 429);
  return json({ error: `Spotify antwortet mit ${res.status}` }, 502);
}

/**
 * Player-Steuerung: play, pause, next, previous; volume `{ percent }`, seek `{ positionMs }`, skip `{ count }`,
 * track `{ uri }` (diesen Titel sofort spielen).
 * Im Spotify-Entwicklungsmodus kann Schreibzugriff gesperrt sein → 403 sauber melden.
 */
export async function POST(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  const a = simple[action as keyof typeof simple];
  const raw = action in simple ? null : await req.json().catch(() => null);
  if (!a && !["volume", "seek", "skip", "track"].includes(action)) return json({ error: "Unbekannte Aktion" }, 404);

  return withSpotify(async (call) => {
    if (a) return answer(await call(a.path, { method: a.method }));
    if (action === "volume") {
      const b = volumeBody.safeParse(raw);
      if (!b.success) return json({ error: "Ungültige Lautstärke." }, 400);
      return answer(await call(`/me/player/volume?volume_percent=${b.data.percent}`, { method: "PUT" }));
    }
    if (action === "seek") {
      const b = seekBody.safeParse(raw);
      if (!b.success) return json({ error: "Ungültige Position." }, 400);
      return answer(await call(`/me/player/seek?position_ms=${b.data.positionMs}`, { method: "PUT" }));
    }
    if (action === "track") {
      const b = trackBody.safeParse(raw);
      if (!b.success) return json({ error: "Ungültiger Titel." }, 400);
      return answer(
        await call("/me/player/play", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uris: [b.data.uri] }),
        }),
      );
    }
    const b = skipBody.safeParse(raw);
    if (!b.success) return json({ error: "Ungültige Anzahl." }, 400);
    for (let i = 0; i < b.data.count; i++) {
      const res = await call("/me/player/next", { method: "POST" });
      if (!res.ok && res.status !== 204) return answer(res);
    }
    return json({ ok: true });
  });
}
