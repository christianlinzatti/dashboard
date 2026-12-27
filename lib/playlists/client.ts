import { api, type Contract, type QueryOf, type ResponseOf } from "@/lib/api/contracts";
import { apiUrl } from "@/lib/api/client";
import { holen } from "@/lib/net/holen";
import type { z } from "zod";
import type { PlaylistId, PlaylistTrack } from "./schema";

type Sent<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };
/** Ergebnis als kurzer Text für die Anzeige */
type Gespielt = { ok: boolean; text: string };

/**
 * Eine Playlist-Route fragen; anders als `callApi` mit der Meldung des Servers („Kein aktives Spotify-Gerät …“), die
 * die Seite so anzeigt. Ein 404 ohne Gerät ist kein Netzwerkfehler und landet darum nicht in der Kurzdiagnose.
 */
async function anfrage<C extends Contract>(
  c: C,
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<Sent<z.output<C["response"]>>> {
  try {
    const res = await fetchImpl(url, { method: c.method, ...init });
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

/** POST an eine Playlist-Route */
export const send = <C extends Contract & { body: z.ZodType }>(
  c: C,
  body: z.input<C["body"]>,
  fetchImpl: typeof fetch = holen,
): Promise<Sent<z.output<C["response"]>>> =>
  anfrage(c, c.path, { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, fetchImpl);

/** GET an eine Playlist-Route */
export const frage = <C extends Contract>(
  c: C,
  query: QueryOf<C>,
  { signal, fetch: fetchImpl = holen }: { signal?: AbortSignal; fetch?: typeof fetch } = {},
) => anfrage(c, apiUrl(c, query), { cache: "no-store", ...(signal ? { signal } : {}) }, fetchImpl);

const alsText = (r: Sent<ResponseOf<typeof api.playlistPlay>>): Gespielt =>
  r.ok ? { ok: true, text: r.data.detail ?? "Läuft." } : { ok: false, text: r.error };

/** ganze Playlist abspielen, auf Wunsch ab einem Spotify-Song oder gemischt */
export async function playPlaylist(
  id: PlaylistId,
  opts: { fromUri?: string; gemischt?: boolean } = {},
  fetchImpl?: typeof fetch,
): Promise<Gespielt> {
  const { fromUri, gemischt } = opts;
  return alsText(
    await send(
      api.playlistPlay,
      { id, ...(fromUri ? { fromUri } : {}), ...(gemischt !== undefined ? { gemischt } : {}) },
      fetchImpl,
    ),
  );
}

/** einen Song spielen oder an die Warteschlange hängen (Deezer-Songs sucht der Server bei Spotify) */
export async function playTrack(t: PlaylistTrack, queue: boolean, fetchImpl?: typeof fetch): Promise<Gespielt> {
  const track = { title: t.title, artist: t.artist, ...(t.isrc ? { isrc: t.isrc } : {}), ...(t.uri ? { uri: t.uri } : {}) };
  return alsText(await send(api.playlistPlay, { track, queue }, fetchImpl));
}

export type KonzertAntwort = ResponseOf<typeof api.playlistKonzert>;

/** geplante Setlist spielen – genau so, wie sie gerade zu sehen ist */
export async function spieleKonzert(
  plan: Pick<KonzertAntwort, "name" | "imageUrl" | "songs" | "quellen">,
  fetchImpl?: typeof fetch,
): Promise<Gespielt> {
  const songs = plan.songs.map(({ uri, title, artist, imageUrl, durationMs, phase, energie }) => ({
    uri,
    title,
    artist,
    imageUrl,
    durationMs,
    phase,
    energie,
  }));
  const aus = plan.quellen.filter((q) => q.songs > 0).map((q) => q.id);
  const id = aus[0];
  if (!id) return { ok: false, text: "Das Konzert hat keine Songs." };
  const konzert = { id, ...(aus.length > 1 ? { aus } : {}), name: plan.name, imageUrl: plan.imageUrl, songs };
  return alsText(await send(api.playlistPlay, { konzert }, fetchImpl));
}

/** neuer Abend, neue Reihenfolge */
export const neuerSeed = () => Math.random().toString(36).slice(2, 12) || "abend";

/** Konzert ohne Ansehen planen und gleich spielen (Fernbedienung, Alexa) */
export async function konzertStarten(id: PlaylistId, minuten: number, fetchImpl: typeof fetch = holen): Promise<Gespielt> {
  const plan = await frage(api.playlistKonzert, { id, minuten, seed: neuerSeed() }, { fetch: fetchImpl });
  return plan.ok ? spieleKonzert(plan.data, fetchImpl) : { ok: false, text: plan.error };
}
