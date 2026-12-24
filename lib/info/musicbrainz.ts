import { z } from "zod";
import { normalizeLine } from "@/lib/lyrics/text";
import type { FetchLike } from "./http";
import { SourceBusyError } from "./http";
import { sourceUrl } from "@/lib/setup/sources";

const searchSchema = z.object({
  artists: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      score: z.number(),
      type: z.string().nullable().optional(),
      aliases: z.array(z.object({ name: z.string() })).optional(),
    }),
  ),
});

const lookupSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string().nullable().optional(),
  "life-span": z
    .object({
      begin: z.string().nullable().optional(),
      end: z.string().nullable().optional(),
      ended: z.boolean().nullable().optional(),
    })
    .optional(),
  relations: z.array(z.object({ type: z.string(), url: z.object({ resource: z.string() }).optional() })).default([]),
});

export type MbArtist = {
  mbid: string;
  name: string;
  type: "Person" | "Group" | "Other";
  begin?: string;
  end?: string;
  wikidataId?: string;
  /** Dateiname auf Wikimedia Commons (aus der „image“-Beziehung) */
  imageFile?: string;
};

const same = (a: string, b: string) => normalizeLine(a) === normalizeLine(b);

async function getJson(f: FetchLike | ((u: string, s?: AbortSignal) => Promise<Response>), url: string, signal?: AbortSignal) {
  const res = await (f as (u: string, s?: AbortSignal) => Promise<Response>)(url, signal);
  if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
  const body = await res.json();
  // MusicBrainz meldet Überlast teils als 200 mit {"error": "...busy..."}
  if (body && typeof body === "object" && "error" in body) throw new SourceBusyError(String((body as { error: unknown }).error));
  return body;
}

const urlSchema = z.object({
  relations: z.array(z.object({ artist: z.object({ id: z.string(), name: z.string() }).optional() })).default([]),
});

/** Spotify-IDs sind 22 Zeichen Base62 (Demo-IDs wie „demo-mira“ nicht) */
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;

/**
 * MusicBrainz-Künstler über den Spotify-Link (MusicBrainz speichert ihn als „free streaming“) – eindeutig, auch bei
 * Namen, die es mehrfach gibt (die Band „Wanda“ hat in der Namenssuche nur 87 Punkte, „Wanda Jackson“ 100).
 */
async function bySpotifyId(
  spotifyId: string,
  name: string,
  http: (u: string, s?: AbortSignal) => Promise<Response>,
  signal?: AbortSignal,
): Promise<string | null> {
  const q = new URLSearchParams({ resource: `https://open.spotify.com/artist/${spotifyId}`, inc: "artist-rels", fmt: "json" });
  const res = await http(sourceUrl("musicbrainz", "/url", q), signal);
  if (res.status === 404) return null; // Link nicht in MusicBrainz eingetragen
  if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
  const body = await res.json();
  if (body && typeof body === "object" && "error" in body) throw new SourceBusyError(String((body as { error: unknown }).error));
  const artists = urlSchema.parse(body).relations.flatMap((r) => (r.artist ? [r.artist] : []));
  // selten mehrere (z. B. Duo und Mitglied teilen sich ein Profil): der mit gleichem Namen
  return (artists.find((a) => same(a.name, name)) ?? artists[0])?.id ?? null;
}

/**
 * MusicBrainz-ID eines Künstlers: zuerst über die Spotify-ID, sonst Namenssuche mit hohem Suchscore und gleichem Namen
 * (oder Alias).
 */
export async function artistMbid(
  name: string,
  http: (u: string, s?: AbortSignal) => Promise<Response>,
  signal?: AbortSignal,
  spotifyId?: string,
): Promise<string | null> {
  const id = spotifyId && SPOTIFY_ID.test(spotifyId) ? await bySpotifyId(spotifyId, name, http, signal) : null;
  if (id) return id;
  const q = new URLSearchParams({ query: `artist:"${name.replace(/"/g, "")}"`, fmt: "json", limit: "5" });
  const s = searchSchema.parse(await getJson(http, sourceUrl("musicbrainz", "/artist", q), signal));
  return s.artists.find((a) => a.score >= 90 && (same(a.name, name) || a.aliases?.some((al) => same(al.name, name))))?.id ?? null;
}

/** Künstler eindeutig finden (`artistMbid`) und seine Stammdaten laden */
export async function findArtist(
  name: string,
  http: (u: string, s?: AbortSignal) => Promise<Response>,
  signal?: AbortSignal,
  spotifyId?: string,
): Promise<MbArtist | null> {
  const id = await artistMbid(name, http, signal, spotifyId);
  if (!id) return null;
  const a = lookupSchema.parse(
    await getJson(http, sourceUrl("musicbrainz", `/artist/${id}`, { inc: "url-rels", fmt: "json" }), signal),
  );
  const rel = (type: string) => a.relations.find((r) => r.type === type)?.url?.resource;
  const wikidata = rel("wikidata")?.match(/\/(Q\d+)$/)?.[1];
  const image = rel("image")?.match(/\/File:(.+)$/)?.[1];
  return {
    mbid: a.id,
    name: a.name,
    type: a.type === "Person" ? "Person" : a.type === "Group" ? "Group" : "Other",
    begin: a["life-span"]?.begin ?? undefined,
    end: a["life-span"]?.ended ? (a["life-span"]?.end ?? undefined) : undefined,
    wikidataId: wikidata,
    imageFile: image ? decodeURIComponent(image) : undefined,
  };
}

const creditsSchema = z.object({
  recordings: z
    .array(
      z.object({
        relations: z.array(z.object({ type: z.string(), attributes: z.array(z.string()).default([]) })).default([]),
      }),
    )
    .default([]),
});

/**
 * Instrumente einer Aufnahme über den ISRC (Namen wie in MusicBrainz: „piano“, „drums (drum set)“ …). Teilen sich mehrere
 * Aufnahmen den Code, zählt die mit den meisten Angaben. Unbekannter Code oder keine Credits: leere Liste.
 */
export async function recordingCredits(
  isrc: string,
  http: (u: string, s?: AbortSignal) => Promise<Response>,
  signal?: AbortSignal,
): Promise<string[]> {
  const res = await http(sourceUrl("musicbrainz", `/isrc/${isrc}`, { inc: "artist-rels", fmt: "json" }), signal);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
  const body = await res.json();
  if (body && typeof body === "object" && "error" in body) throw new SourceBusyError(String((body as { error: unknown }).error));
  const listen = creditsSchema
    .parse(body)
    .recordings.map((r) => r.relations.filter((x) => x.type === "instrument").flatMap((x) => x.attributes));
  return listen.reduce((a, b) => (b.length > a.length ? b : a), []);
}
