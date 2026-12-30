import "server-only";
import { z } from "zod";
import { toRemoteTrack } from "@/lib/remote/tracks";
import { cleanTitle, normalizeLine } from "@/lib/lyrics/text";
import type { Cache } from "@/lib/lyrics/cache";
import type { PlaylistRef, PlaylistTrack, Programm } from "./schema";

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

/** so viele Songs liefert Spotify je Anfrage */
const SEITE = 50;
const itemsSchema = z.object({
  items: z.array(z.object({ item: z.unknown().optional(), track: z.unknown().optional() })).default([]),
  total: z.number().int().nonnegative().optional(),
});

const toPlaylistTrack = (raw: unknown): PlaylistTrack[] => {
  const t = toRemoteTrack(raw);
  if (!t) return [];
  const isrc = isrcSchema.safeParse(raw).data?.external_ids?.isrc?.toUpperCase();
  return [
    {
      title: t.title,
      artist: t.artist,
      uri: t.uri,
      ...(isrc && /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc) ? { isrc } : {}),
      ...(t.imageUrl ? { imageUrl: t.imageUrl } : {}),
      durationMs: t.durationMs,
    },
  ];
};
const isrcSchema = z.object({ external_ids: z.object({ isrc: z.string().optional() }).optional() });

/**
 * Songs einer Playlist, seitenweise bis `max` (die weiteren Seiten gleichzeitig); gesperrt (fremde Playlist im
 * Entwicklungsmodus) oder unbekannt → null. `total` zählt auch, was darüber hinausgeht.
 */
export async function spotifyPlaylistTracks(
  call: Call,
  key: string,
  max = SEITE,
): Promise<{ tracks: PlaylistTrack[]; total: number } | null> {
  const seite = async (offset: number) => {
    const res = await call(`/playlists/${encodeURIComponent(key)}/items?limit=${SEITE}${offset ? `&offset=${offset}` : ""}`);
    if (res.status === 403 || res.status === 404) return null;
    if (!res.ok) throw new Error(`Spotify ${res.status}`);
    return itemsSchema.parse(await res.json());
  };
  const erste = await seite(0);
  if (!erste) return null;
  const total = erste.total ?? erste.items.length;
  const offsets: number[] = [];
  for (let o = SEITE; o < Math.min(max, total); o += SEITE) offsets.push(o);
  const weitere = await Promise.all(offsets.map(seite));
  const tracks = [erste, ...weitere].flatMap((s) => (s?.items ?? []).flatMap((i) => toPlaylistTrack(i.item ?? i.track)));
  return { tracks: tracks.slice(0, max), total };
}

const gemerktSchema = z.object({
  items: z.array(z.object({ track: z.unknown().optional() })).default([]),
  total: z.number().int().nonnegative(),
});

/**
 * Gemerkte Songs: die neuesten 50, dazu Seiten quer durch die ganze Sammlung (sonst kämen alte Lieblinge nie dran).
 * `wuerfel` 0..1 bestimmt, welche. Ohne Berechtigung `user-library-read` → null.
 */
export async function spotifyLieblinge(
  call: Call,
  max: number,
  wuerfel: () => number,
): Promise<{ tracks: PlaylistTrack[]; total: number } | null> {
  const seite = async (offset: number) => {
    const res = await call(`/me/tracks?limit=${SEITE}${offset ? `&offset=${offset}` : ""}`);
    if (res.status === 403) return null;
    if (!res.ok) throw new Error(`Spotify ${res.status}`);
    return gemerktSchema.parse(await res.json());
  };
  const erste = await seite(0);
  if (!erste) return null;
  const offen: number[] = [];
  for (let o = SEITE; o < erste.total; o += SEITE) offen.push(o);
  const wahl: number[] = [];
  while (offen.length && wahl.length < Math.ceil(max / SEITE) - 1)
    wahl.push(...offen.splice(Math.min(offen.length - 1, Math.floor(wuerfel() * offen.length)), 1));
  const weitere = await Promise.all(wahl.sort((a, b) => a - b).map(seite));
  const tracks = [erste, ...weitere].flatMap((s) => (s?.items ?? []).flatMap((i) => toPlaylistTrack(i.track)));
  return { tracks: tracks.slice(0, max), total: erste.total };
}

const albumSchema = z.object({
  name: z.string(),
  images: imagesSchema,
  artists: z.array(z.object({ name: z.string() })).default([]),
  total_tracks: z.number().int().nonnegative().optional(),
  tracks: z.object({
    items: z.array(
      z.object({
        id: z.string().regex(/^[A-Za-z0-9]{10,40}$/),
        name: z.string(),
        duration_ms: z.number().optional(),
        artists: z.array(z.object({ name: z.string() })).default([]),
      }),
    ),
  }),
});

/** Album als Programm (die ersten 50 Songs); gesperrt oder unbekannt → null */
export async function spotifyAlbum(call: Call, key: string): Promise<Programm | null> {
  const res = await call(`/albums/${encodeURIComponent(key)}`);
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Spotify ${res.status}`);
  const p = albumSchema.safeParse(await res.json());
  if (!p.success) return null;
  const a = p.data;
  const imageUrl = tileImage(a.images);
  return {
    id: `spotify:album:${key}`,
    art: "album",
    name: a.name.trim().slice(0, 200) || "Album",
    ...(imageUrl ? { imageUrl } : {}),
    ...(a.total_tracks !== undefined ? { total: a.total_tracks } : {}),
    songs: a.tracks.items.map((t) => ({
      uri: `spotify:track:${t.id}`,
      title: t.name.slice(0, 300),
      artist: (t.artists.length ? t.artists : a.artists)
        .map((x) => x.name)
        .join(", ")
        .slice(0, 300),
      ...(t.duration_ms ? { durationMs: Math.round(t.duration_ms) } : {}),
    })),
  };
}

const playerSchema = z.object({ shuffle_state: z.boolean().optional() });
const queueSchema = z.object({ currently_playing: z.unknown().optional(), queue: z.array(z.unknown()).default([]) });

/** Zufallswiedergabe an? Unbekannt (kein Gerät, Störung) → null */
export async function mischenAn(call: Call): Promise<boolean | null> {
  const res = await call("/me/player");
  if (!res.ok || res.status === 204) return null;
  return playerSchema.safeParse(await res.json()).data?.shuffle_state ?? null;
}

/**
 * Was laut Spotify als Nächstes kommt; ohne Warteschlange leer. Kommt nichts mehr, steht dort teils nur der
 * laufende Song, immer wieder; eine kurze Playlist auf Wiederholung läuft darin im Kreis – ab der ersten Wiederholung ist Schluss.
 */
export async function warteschlange(call: Call, max: number): Promise<PlaylistTrack[]> {
  const res = await call("/me/player/queue");
  if (!res.ok || res.status === 204) return [];
  const q = queueSchema.safeParse(await res.json());
  if (!q.success) return [];
  const gesehen = new Set(toPlaylistTrack(q.data.currently_playing).map((t) => t.uri));
  const out: PlaylistTrack[] = [];
  for (const t of q.data.queue.flatMap(toPlaylistTrack)) {
    if (gesehen.has(t.uri) || out.length >= max) break;
    gesehen.add(t.uri);
    out.push(t);
  }
  return out;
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

const rohSchema = z.object({ tracks: z.object({ items: z.array(z.unknown()).default([]) }) });

/** Song nur nach Titel und Künstler suchen, mit allen Angaben; ohne ISRC muss auch der Titel passen */
export async function songSuche(call: Call, t: { title: string; artist: string }): Promise<PlaylistTrack | null> {
  const ohne = (s: string) => s.replace(/"/g, "");
  const kern = (s: string) => normalizeLine(cleanTitle(s));
  const titel = kern(t.title);
  const kuenstler = normalizeLine(t.artist);
  const q = `track:"${ohne(cleanTitle(t.title))}" artist:"${ohne(t.artist)}"`;
  const res = await call(`/search?${new URLSearchParams({ type: "track", q, limit: "5" })}`);
  if (!res.ok) throw new Error(`Spotify ${res.status}`);
  const treffer = rohSchema
    .parse(await res.json())
    .tracks.items.flatMap(toPlaylistTrack)
    .filter((s) => ` ${normalizeLine(s.artist)} `.includes(` ${kuenstler} `));
  return treffer.find((s) => kern(s.title) === titel) ?? treffer.find((s) => kern(s.title).startsWith(`${titel} `)) ?? null;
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

/** Zufallswiedergabe und Wiederholung einstellen; klappt es nicht (Gerät kann es nicht), spielt die Musik trotzdem */
export const mischen = (call: Call, an: boolean) =>
  call(`/me/player/shuffle?state=${an}`, { method: "PUT" }).catch(() => undefined);
export const nichtWiederholen = (call: Call) => call("/me/player/repeat?state=off", { method: "PUT" }).catch(() => undefined);

/** einzelne Songs abspielen (Deezer-Playlist: die gefundenen der Reihe nach) */
export const playUris = (call: Call, uris: readonly string[]) => call("/me/player/play", playInit({ uris }));

/** Song an die Warteschlange hängen */
export const queueUri = (call: Call, uri: string) => call(`/me/player/queue?uri=${encodeURIComponent(uri)}`, { method: "POST" });
