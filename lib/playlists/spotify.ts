import "server-only";
import { z } from "zod";
import { toRemoteTrack } from "@/lib/remote/tracks";
import { normalizeLine } from "@/lib/lyrics/text";
import type { Cache } from "@/lib/lyrics/cache";
import type { PlaylistRef, PlaylistTrack } from "./schema";

type Call = (path: string, init?: RequestInit) => Promise<Response>;

/** Spotify-Bilder: das kleinste ab 160 px (Kacheln), sonst das erste */
const imagesSchema = z
  .array(z.object({ url: z.string(), width: z.number().nullable().optional() }))
  .nullable()
  .optional();
function tileImage(images: z.infer<typeof imagesSchema>): string | undefined {
  const list = (images ?? []).filter((i) => i.url.startsWith("https://"));
  const sorted = [...list].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (sorted.find((i) => (i.width ?? 0) >= 160) ?? sorted[sorted.length - 1] ?? list[0])?.url;
}

const playlistSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9]{10,40}$/),
  name: z.string(),
  images: imagesSchema,
  collaborative: z.boolean().optional(),
  owner: z.object({ id: z.string(), display_name: z.string().nullable().optional() }).optional(),
  /** seit Februar 2026 „items“, vorher „tracks“ */
  items: z.object({ total: z.number().int().nonnegative() }).nullable().optional(),
  tracks: z.object({ total: z.number().int().nonnegative() }).nullable().optional(),
});

function toRef(p: z.infer<typeof playlistSchema>, uid: string): PlaylistRef {
  const owner = p.owner?.display_name?.trim() || p.owner?.id;
  const total = p.items?.total ?? p.tracks?.total;
  const imageUrl = tileImage(p.images);
  return {
    id: `spotify:playlist:${p.id}`,
    name: p.name.trim().slice(0, 200) || "Playlist",
    ...(imageUrl ? { imageUrl } : {}),
    ...(owner ? { owner: owner.slice(0, 200) } : {}),
    ...(total !== undefined ? { tracks: total } : {}),
    readable: p.owner?.id === uid || !!p.collaborative,
  };
}

/**
 * Playlists aus deiner Spotify-Bibliothek (eigene und gefolgte, bis 100). Ohne Berechtigung `playlist-read-private`
 * (alte Anmeldung) → „neu-anmelden“.
 */
export async function libraryPlaylists(call: Call, uid: string): Promise<PlaylistRef[] | "neu-anmelden"> {
  const out: PlaylistRef[] = [];
  for (let offset = 0; offset < 100; offset += 50) {
    const res = await call(`/me/playlists?limit=50&offset=${offset}`);
    if (res.status === 403) return "neu-anmelden";
    if (!res.ok) throw new Error(`Spotify ${res.status}`);
    const body = z
      .object({ items: z.array(z.unknown()).default([]), next: z.string().nullable().optional() })
      .parse(await res.json());
    for (const raw of body.items) {
      const p = playlistSchema.safeParse(raw);
      if (p.success) out.push(toRef(p.data, uid));
    }
    if (!body.next) break;
  }
  return out;
}

/** eine Playlist zum Link; Spotify-eigene (Discover Weekly …) gibt Spotify Apps nicht heraus → null */
export async function spotifyPlaylistInfo(call: Call, key: string, uid: string): Promise<PlaylistRef | null> {
  const res = await call(`/playlists/${encodeURIComponent(key)}`);
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Spotify ${res.status}`);
  const p = playlistSchema.safeParse(await res.json());
  return p.success ? toRef(p.data, uid) : null;
}

/** die ersten 50 Songs; gesperrt (fremde Playlist im Entwicklungsmodus) oder unbekannt → null */
export async function spotifyPlaylistTracks(call: Call, key: string): Promise<PlaylistTrack[] | null> {
  const res = await call(`/playlists/${encodeURIComponent(key)}/items?limit=50`);
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Spotify ${res.status}`);
  const body = z
    .object({ items: z.array(z.object({ item: z.unknown().optional(), track: z.unknown().optional() })).default([]) })
    .parse(await res.json());
  return body.items.flatMap((i) => {
    const t = toRemoteTrack(i.item ?? i.track);
    return t
      ? [
          {
            title: t.title,
            artist: t.artist,
            uri: t.uri,
            ...(t.imageUrl ? { imageUrl: t.imageUrl } : {}),
            durationMs: t.durationMs,
          },
        ]
      : [];
  });
}

const searchSchema = z.object({
  tracks: z.object({
    items: z.array(z.object({ uri: z.string(), artists: z.array(z.object({ name: z.string() })).min(1) })).default([]),
  }),
});
/** ein Jahr: die ISRC eines Songs ändert sich nicht */
const FOUND_TTL_S = 365 * 24 * 3600;
const MISSING_TTL_S = 7 * 24 * 3600;

/** Deezer-Song bei Spotify finden: zuerst über die ISRC, sonst Titel und Künstler (Künstler muss passen) */
export async function findOnSpotify(
  call: Call,
  t: Pick<PlaylistTrack, "title" | "artist" | "isrc">,
  cache?: Cache,
): Promise<string | null> {
  const key = t.isrc ? `playlist-isrc:v1:${t.isrc}` : undefined;
  const hit = key && cache ? await cache.get<{ uri: string | null }>(key) : null;
  if (hit) return hit.uri;
  const first = normalizeLine(t.artist.split(",")[0] ?? t.artist);
  const search = async (q: string, anyArtist: boolean) => {
    const res = await call(`/search?${new URLSearchParams({ type: "track", q, limit: "5" })}`);
    if (!res.ok) throw new Error(`Spotify ${res.status}`);
    const body = searchSchema.safeParse(await res.json());
    if (!body.success) return null;
    const ok = body.data.tracks.items.find(
      (i) => anyArtist || i.artists.some((a) => normalizeLine(a.name) === first || first.includes(normalizeLine(a.name))),
    );
    return ok && /^spotify:track:[A-Za-z0-9]{10,40}$/.test(ok.uri) ? ok.uri : null;
  };
  const uri =
    (t.isrc ? await search(`isrc:${t.isrc}`, true) : null) ??
    (await search(`track:"${t.title.replace(/"/g, "")}" artist:"${t.artist.split(",")[0]!.replace(/"/g, "")}"`, false));
  if (key && cache) await cache.set(key, { uri }, uri ? FOUND_TTL_S : MISSING_TTL_S);
  return uri;
}

/** Spotify-Antwort auf einen Abspiel-Befehl in eine Meldung übersetzen (null = geklappt) */
export function playError(res: Response): { error: string; status: number } | null {
  if (res.ok || res.status === 204) return null;
  if (res.status === 404) return { error: "Kein aktives Spotify-Gerät – starte Spotify kurz auf einem Gerät.", status: 404 };
  if (res.status === 403) return { error: "Spotify erlaubt das Abspielen für die App nicht.", status: 403 };
  if (res.status === 429) return { error: "Spotify-Limit erreicht – gleich noch einmal.", status: 429 };
  return { error: `Spotify antwortet mit ${res.status}`, status: 502 };
}

const playInit = (body: unknown): RequestInit => ({
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Spotify-Playlist abspielen, auf Wunsch ab einem Song */
export const playContext = (call: Call, key: string, fromUri?: string) =>
  call("/me/player/play", playInit({ context_uri: `spotify:playlist:${key}`, ...(fromUri ? { offset: { uri: fromUri } } : {}) }));

/** einzelne Songs abspielen (Deezer-Playlist: die gefundenen der Reihe nach) */
export const playUris = (call: Call, uris: readonly string[]) => call("/me/player/play", playInit({ uris }));

/** Song an die Warteschlange hängen */
export const queueUri = (call: Call, uri: string) => call(`/me/player/queue?uri=${encodeURIComponent(uri)}`, { method: "POST" });
