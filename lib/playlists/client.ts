import { api, type Contract } from "@/lib/api/contracts";
import type { z } from "zod";
import type { PlaylistId, PlaylistTrack } from "./schema";

type Sent<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

/**
 * POST an eine Playlist-Route; anders als `callApi` mit der Meldung des Servers („Kein aktives Spotify-Gerät …“), die
 * die Seite so anzeigt. Ein 404 ohne Gerät ist kein Netzwerkfehler und landet darum nicht in der Kurzdiagnose.
 */
export async function send<C extends Contract & { body: z.ZodType }>(
  c: C,
  body: z.input<C["body"]>,
  fetchImpl: typeof fetch = fetch,
): Promise<Sent<z.output<C["response"]>>> {
  try {
    const res = await fetchImpl(c.path, {
      method: c.method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const raw: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const error = (raw as { error?: unknown } | null)?.error;
      return { ok: false, status: res.status, error: typeof error === "string" ? error : `Fehler ${res.status}` };
    }
    const parsed = c.response.safeParse(raw);
    return parsed.success
      ? { ok: true, data: parsed.data as z.output<C["response"]> }
      : { ok: false, error: "Ungültige Antwort vom Server." };
  } catch {
    return { ok: false, error: "Server nicht erreichbar." };
  }
}

/** ganze Playlist abspielen (auf Wunsch ab einem Spotify-Song); Ergebnis als kurzer Text */
export async function playPlaylist(id: PlaylistId, fromUri?: string, fetchImpl?: typeof fetch) {
  const r = await send(api.playlistPlay, { id, ...(fromUri ? { fromUri } : {}) }, fetchImpl);
  return r.ok ? { ok: true as const, text: r.data.detail ?? "Läuft." } : { ok: false as const, text: r.error };
}

/** einen Song spielen oder an die Warteschlange hängen (Deezer-Songs sucht der Server bei Spotify) */
export async function playTrack(t: PlaylistTrack, queue: boolean, fetchImpl?: typeof fetch) {
  const track = { title: t.title, artist: t.artist, ...(t.isrc ? { isrc: t.isrc } : {}), ...(t.uri ? { uri: t.uri } : {}) };
  const r = await send(api.playlistPlay, { track, queue }, fetchImpl);
  return r.ok ? { ok: true as const, text: r.data.detail ?? "Läuft." } : { ok: false as const, text: r.error };
}
