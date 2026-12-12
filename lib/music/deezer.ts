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
  z.object({ data: z.array(z.object({ id: z.number().int().positive(), name: z.string() })) }),
]);

/** Deezer-Künstler zum Namen (nur exakter Treffer, Groß/klein und Akzente egal) */
export async function deezerArtistByName(
  name: string,
  same: (a: string, b: string) => boolean,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<{ id: number; name: string } | null> {
  const res = await http(sourceUrl("deezer", "/search/artist", { q: name, limit: 5 }), { signal });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const body = artistSearchSchema.parse(await res.json());
  if ("error" in body) {
    if (body.error.code === 800) return null;
    throw new Error(`Deezer ${body.error.code}`);
  }
  return body.data.find((a) => same(a.name, name)) ?? null;
}
