import { z } from "zod";
import { sourceUrl } from "@/lib/setup/sources";

type Http = (url: string, init?: RequestInit) => Promise<Response>;

const trackSchema = z.union([
  z.object({ error: z.object({ code: z.number(), message: z.string().optional() }) }),
  z.object({ isrc: z.string(), bpm: z.number().nullable().optional(), duration: z.number().optional() }),
]);

/**
 * Tempo-Startwert von Deezer (öffentliche API, ohne Key) über die ISRC.
 * Deezer liefert 0, wenn das Tempo unbekannt ist; unbekannte ISRC → Fehler-Objekt (Code 800).
 * Plausibel sind 50–220 BPM; die Dauer muss grob passen (andere Version → kein Wert).
 */
export async function deezerBpm(
  isrc: string,
  durationMs: number | undefined,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<number | null> {
  if (!/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc)) return null;
  const res = await http(sourceUrl("deezer", `/track/isrc:${isrc}`), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = trackSchema.parse(await res.json());
  if ("error" in body) {
    if (body.error.code === 800) return null; // nicht gefunden
    throw new Error(`Deezer ${body.error.code}`); // z. B. Kontingent (Code 4) – nicht cachen
  }
  if (body.isrc !== isrc) return null;
  if (durationMs && body.duration && Math.abs(body.duration * 1000 - durationMs) > 10_000) return null;
  const bpm = body.bpm ?? 0;
  return bpm >= 50 && bpm <= 220 ? Math.round(bpm * 10) / 10 : null;
}

/** Deezer-Künstler (id, Name) zum Song über die ISRC; null, wenn Deezer den Song nicht kennt */
const trackArtistSchema = z.union([
  z.object({ error: z.object({ code: z.number(), message: z.string().optional() }) }),
  z.object({ isrc: z.string(), artist: z.object({ id: z.number().int().positive(), name: z.string() }) }),
]);

export async function deezerArtistByIsrc(
  isrc: string,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<{ id: number; name: string } | null> {
  if (!/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc)) return null;
  const res = await http(sourceUrl("deezer", `/track/isrc:${isrc}`), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = trackArtistSchema.parse(await res.json());
  if ("error" in body) {
    if (body.error.code === 800) return null;
    throw new Error(`Deezer ${body.error.code}`);
  }
  return body.isrc === isrc ? body.artist : null;
}

/** Verwandter Künstler laut Deezer (beste zuerst): Name, Fans, Seite bei Deezer */
export type DeezerRelated = { id: number; name: string; fans?: number; link?: string };

const relatedSchema = z.union([
  z.object({ error: z.object({ code: z.number(), message: z.string().optional() }) }),
  z.object({
    data: z.array(
      z.object({
        id: z.number().int().positive(),
        name: z.string(),
        nb_fan: z.number().int().nonnegative().optional(),
        link: z.string().url().optional(),
      }),
    ),
  }),
]);

/** Verwandte Künstler (`/artist/{id}/related`); unbekannter Künstler → leer, Kontingent u. ä. → Fehler (nicht cachen) */
export async function deezerRelated(
  artistId: number,
  limit = 12,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<DeezerRelated[]> {
  const res = await http(sourceUrl("deezer", `/artist/${artistId}/related`, { limit }), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = relatedSchema.parse(await res.json());
  if ("error" in body) {
    if (body.error.code === 800) return [];
    throw new Error(`Deezer ${body.error.code}`);
  }
  return body.data
    .filter((a) => a.name.trim())
    .slice(0, limit)
    .map((a) => ({
      id: a.id,
      name: a.name.trim(),
      ...(a.nb_fan !== undefined ? { fans: a.nb_fan } : {}),
      ...(a.link ? { link: a.link } : {}),
    }));
}

const artistSearchSchema = z.union([
  z.object({ error: z.object({ code: z.number(), message: z.string().optional() }) }),
  z.object({
    data: z.array(
      z.object({ id: z.number().int().positive(), name: z.string(), nb_fan: z.number().int().nonnegative().optional() }),
    ),
  }),
]);

/** Deezer-Künstler zum Namen (nur exakter Treffer, Groß/klein und Akzente egal; von mehreren der mit den meisten Fans) */
export async function deezerArtistByName(
  name: string,
  same: (a: string, b: string) => boolean,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<{ id: number; name: string; fans?: number } | null> {
  const res = await http(sourceUrl("deezer", "/search/artist", { q: name, limit: 5 }), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = artistSearchSchema.parse(await res.json());
  if ("error" in body) {
    if (body.error.code === 800) return null;
    throw new Error(`Deezer ${body.error.code}`);
  }
  const hit = body.data.filter((a) => same(a.name, name)).sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0))[0];
  return hit ? { id: hit.id, name: hit.name, ...(hit.nb_fan !== undefined ? { fans: hit.nb_fan } : {}) } : null;
}

const werkeSchema = z.union([
  z.object({ error: z.object({ code: z.number(), message: z.string().optional() }) }),
  z.object({ data: z.array(z.object({ title: z.string(), genre_id: z.number().int().nullish() })) }),
]);

/** Alben und Singles eines Künstlers mit ihrer Genre-Nummer; −1 = ohne Genre */
export async function deezerWerke(
  artistId: number,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<{ genre: number; titel: string }[]> {
  const res = await http(sourceUrl("deezer", `/artist/${artistId}/albums`, { limit: 50 }), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = werkeSchema.parse(await res.json());
  if ("error" in body) {
    if (body.error.code === 800) return [];
    throw new Error(`Deezer ${body.error.code}`);
  }
  return body.data.map((a) => ({ genre: a.genre_id ?? -1, titel: a.title }));
}

const deezerError = z.object({ error: z.object({ code: z.number(), message: z.string().optional() }) });
const deezerPlaylistItem = z.object({
  id: z.number().int().positive(),
  title: z.string(),
  nb_tracks: z.number().int().nonnegative().optional(),
  picture_medium: z.string().optional(),
  public: z.boolean().optional(),
  user: z.object({ name: z.string() }).optional(),
  creator: z.object({ name: z.string() }).optional(),
});
type DeezerPlaylistItem = z.infer<typeof deezerPlaylistItem>;

/** Deezer-Playlist, wie das Dashboard sie zeigt (Bilder nur über https) */
export type DeezerPlaylist = {
  id: number;
  name: string;
  imageUrl?: string;
  owner?: string;
  tracks?: number;
  /** von der Deezer-Redaktion („… - Deezer Pop Editor“) */
  editorial: boolean;
};

function toPlaylist(p: DeezerPlaylistItem): DeezerPlaylist {
  const owner = (p.user ?? p.creator)?.name.trim();
  return {
    id: p.id,
    name: p.title.trim() || `Playlist ${p.id}`,
    ...(p.picture_medium?.startsWith("https://") ? { imageUrl: p.picture_medium } : {}),
    ...(owner ? { owner } : {}),
    ...(p.nb_tracks !== undefined ? { tracks: p.nb_tracks } : {}),
    editorial: !!owner && /deezer/i.test(owner) && /editor/i.test(owner),
  };
}

async function deezerList(url: string, http: Http, signal?: AbortSignal): Promise<DeezerPlaylist[]> {
  const res = await http(url, { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = z.union([deezerError, z.object({ data: z.array(z.unknown()) })]).parse(await res.json());
  if ("error" in body) throw new Error(`Deezer ${body.error.code}`);
  return body.data.flatMap((raw) => {
    const p = deezerPlaylistItem.safeParse(raw);
    return p.success && p.data.public !== false && (p.data.nb_tracks ?? 1) > 0 ? [toPlaylist(p.data)] : [];
  });
}

const chartTrack = z.object({
  title: z.string(),
  title_short: z.string().optional(),
  position: z.number().int().positive().optional(),
  artist: z.object({ name: z.string() }),
});
export type DeezerChartTrack = { rank: number; title: string; artist: string };

/** die weltweiten Song-Charts bei Deezer (`/chart/0/tracks`, öffentlich, ohne Key), Platz 1 zuerst */
export async function deezerChartTracks(limit = 100, http: Http = fetch, signal?: AbortSignal): Promise<DeezerChartTrack[]> {
  const res = await http(sourceUrl("deezer", "/chart/0/tracks", { limit }), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = z.union([deezerError, z.object({ data: z.array(z.unknown()) })]).parse(await res.json());
  if ("error" in body) throw new Error(`Deezer ${body.error.code}`);
  return body.data.flatMap((raw, i) => {
    const t = chartTrack.safeParse(raw);
    return t.success
      ? [{ rank: t.data.position ?? i + 1, title: t.data.title_short || t.data.title, artist: t.data.artist.name }]
      : [];
  });
}

/** beliebte Playlists bei Deezer (`/chart/0/playlists`, meist von der Redaktion) */
export function deezerChartPlaylists(limit = 20, http: Http = fetch, signal?: AbortSignal) {
  return deezerList(sourceUrl("deezer", "/chart/0/playlists", { limit }), http, signal);
}

/** Playlists zum Suchbegriff – die der Deezer-Redaktion zuerst, dann die mit mehr Songs */
export async function deezerSearchPlaylists(q: string, limit = 20, http: Http = fetch, signal?: AbortSignal) {
  const list = await deezerList(sourceUrl("deezer", "/search/playlist", { q, limit: 40 }), http, signal);
  return list
    .filter((p) => (p.tracks ?? 0) >= 5)
    .sort((a, b) => Number(b.editorial) - Number(a.editorial) || (b.tracks ?? 0) - (a.tracks ?? 0))
    .slice(0, limit);
}

/** eine Playlist (Name, Bild …); unbekannt → null */
export async function deezerPlaylistInfo(id: number, http: Http = fetch, signal?: AbortSignal) {
  const res = await http(sourceUrl("deezer", `/playlist/${id}`), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const raw: unknown = await res.json();
  const err = deezerError.safeParse(raw);
  if (err.success) {
    if (err.data.error.code === 800) return null;
    throw new Error(`Deezer ${err.data.error.code}`);
  }
  const p = deezerPlaylistItem.safeParse(raw);
  return p.success ? toPlaylist(p.data) : null;
}

const deezerTrack = z.object({
  title: z.string(),
  isrc: z.string().optional(),
  duration: z.number().nonnegative().optional(),
  readable: z.boolean().optional(),
  artist: z.object({ name: z.string() }),
  album: z.object({ cover_medium: z.string().optional() }).optional(),
});

/** Song einer Deezer-Playlist: Titel, Künstler, ISRC (zum Finden bei Spotify), Cover */
export type DeezerTrack = { title: string; artist: string; isrc?: string; imageUrl?: string; durationMs?: number };

const toDeezerTrack = (raw: unknown): DeezerTrack[] => {
  const t = deezerTrack.safeParse(raw);
  if (!t.success || !t.data.title.trim()) return [];
  const isrc = t.data.isrc?.toUpperCase();
  const cover = t.data.album?.cover_medium;
  return [
    {
      title: t.data.title.trim(),
      artist: t.data.artist.name.trim(),
      ...(isrc && /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc) ? { isrc } : {}),
      ...(cover?.startsWith("https://") ? { imageUrl: cover } : {}),
      ...(t.data.duration ? { durationMs: Math.round(t.data.duration * 1000) } : {}),
    },
  ];
};

/** Titelsuche (`/search`, öffentlich, ohne Key); dieselbe Aufnahme auf mehreren Alben nur einmal */
export async function deezerSearchTracks(q: string, limit = 8, http: Http = fetch, signal?: AbortSignal): Promise<DeezerTrack[]> {
  const res = await http(sourceUrl("deezer", "/search", { q, limit: limit * 2 }), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = z.union([deezerError, z.object({ data: z.array(z.unknown()) })]).parse(await res.json());
  if ("error" in body) throw new Error(`Deezer ${body.error.code}`);
  const seen = new Set<string>();
  return body.data
    .flatMap(toDeezerTrack)
    .filter((t) => {
      const key = `${t.title}|${t.artist}`.toLowerCase();
      return t.artist && !seen.has(key) && seen.add(key);
    })
    .slice(0, limit);
}

/** Songs einer Playlist (die ersten `limit`); unbekannte Playlist → null */
export async function deezerPlaylistTracks(
  id: number,
  limit = 50,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<DeezerTrack[] | null> {
  const res = await http(sourceUrl("deezer", `/playlist/${id}/tracks`, { limit }), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = z.union([deezerError, z.object({ data: z.array(z.unknown()) })]).parse(await res.json());
  if ("error" in body) {
    if (body.error.code === 800) return null;
    throw new Error(`Deezer ${body.error.code}`);
  }
  return body.data.flatMap(toDeezerTrack).slice(0, limit);
}
