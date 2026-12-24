import { z } from "zod";
import { CACHE_TTL } from "@/lib/cache-policy";
import { SourceBusyError, createPoliteFetch, type PoliteInit } from "@/lib/info/http";
import { artistMbid } from "@/lib/info/musicbrainz";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import { sourceSignal, sourceUrl } from "@/lib/setup/sources";

/**
 * ListenBrainz (offen, ohne Schlüssel) als zweite Quelle, wenn Last.fm fehlt, ausfällt oder nichts weiß: Genres,
 * ähnliche Künstler und Hörerzahl. Künstler heißen dort nach ihrer MusicBrainz-ID, die zuerst nachgeschlagen wird.
 *
 * Die Hörhistorie einzelner Konten (`/user/…/listens`) fehlt hier bewusst: ListenBrainz antwortet Rechenzentren dort
 * etwa jedes zweite Mal mit einer Browser-Prüfung (HTML, Status 200) statt mit Daten.
 */
type Http = (url: string, signal?: AbortSignal, init?: PoliteInit) => Promise<Response>;
export type LbArtist = { name: string; /** Spotify-ID: eindeutig auch bei gleichnamigen Künstlern */ id?: string };

/** Antwort als JSON; null bei „keine Daten“ (204) und unbekannt (404) */
async function lbJson(res: Response): Promise<unknown> {
  if (res.status === 204 || res.status === 404) return null;
  if (!res.ok) throw new Error(`ListenBrainz ${res.status}`);
  if (/text\/html/i.test(res.headers.get("content-type") ?? ""))
    throw new SourceBusyError("ListenBrainz verlangt eine Browser-Prüfung");
  return res.json();
}

const metaSchema = z.array(
  z.object({
    tag: z
      .object({
        artist: z.array(z.object({ tag: z.string(), count: z.number(), genre_mbid: z.string().nullish() })).optional(),
      })
      .nullish(),
  }),
);

/**
 * Genres eines Künstlers, häufigste zuerst – nur Tags, die MusicBrainz als Genre führt (sonst stehen dort auch
 * „german“ oder Songtitel) und die mindestens ein Fünftel so oft wie das häufigste vergeben wurden.
 */
export async function listenbrainzGenres(mbid: string, http: Http, signal?: AbortSignal): Promise<string[]> {
  const body = await lbJson(
    await http(sourceUrl("listenbrainz", "/metadata/artist/", { artist_mbids: mbid, inc: "tag" }), signal),
  );
  if (body === null) return [];
  const genres = (metaSchema.parse(body)[0]?.tag?.artist ?? []).filter((t) => t.genre_mbid).sort((a, b) => b.count - a.count);
  const top = genres[0]?.count ?? 0;
  return genres.filter((t) => t.count >= top / 5).map((t) => t.tag);
}

const radioSchema = z.record(z.string(), z.array(z.object({ similar_artist_mbid: z.string(), similar_artist_name: z.string() })));

/** Ähnliche Künstler (aus dem „Radio“ zu einem Künstler), ohne ihn selbst */
export async function listenbrainzSimilar(mbid: string, http: Http, limit = 12, signal?: AbortSignal): Promise<string[]> {
  const url = sourceUrl("listenbrainz", `/lb-radio/artist/${mbid}`, {
    mode: "easy",
    max_similar_artists: limit,
    max_recordings_per_artist: 1,
    pop_begin: 0,
    pop_end: 100,
  });
  const body = await lbJson(await http(url, signal));
  if (body === null) return [];
  const names = Object.values(radioSchema.parse(body)).flatMap((r) =>
    r[0] && r[0].similar_artist_mbid !== mbid ? [r[0].similar_artist_name] : [],
  );
  return [...new Set(names)].slice(0, limit);
}

const popularitySchema = z.array(
  z.object({ artist_mbid: z.string(), total_user_count: z.number().int().nonnegative().nullish() }),
);

/** Hörer eines Künstlers auf ListenBrainz – viel weniger als auf Last.fm, eigene Schwellen in lib/stage/groesse.ts */
export async function listenbrainzListeners(mbid: string, http: Http, signal?: AbortSignal): Promise<number | null> {
  const init: PoliteInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ artist_mbids: [mbid] }),
  };
  const body = await lbJson(await http(sourceUrl("listenbrainz", "/popularity/artist"), signal, init));
  if (body === null) return null;
  return popularitySchema.parse(body).find((a) => a.artist_mbid === mbid)?.total_user_count ?? null;
}

/** Pausen zwischen den Versuchen: MusicBrainz ist für Rechenzentren etwa jedes zweite Mal „busy“ */
const PAUSEN_MS = [1500, 3000, 6000];
const NACHSCHLAGEN_MS = 25_000;

/**
 * Fragen nach Künstlernamen, je Künstler gecacht. Fehler werfen (und werden nicht gemerkt). Kann dauern, weil das
 * Nachschlagen bei MusicBrainz mehrere Anläufe nimmt – wer auf die Antwort wartet, begrenzt das mit `hoechstens`.
 */
export function createListenbrainz(deps: { cache: Cache; http: Http; sleep?: (ms: number) => Promise<void> }) {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const laufend = new Map<string, Promise<string | null>>();
  const keyOf = (a: LbArtist) => `${normalizeLine(a.name)}|${a.id ?? ""}`;

  async function cached<T>(key: string, load: () => Promise<T>, found: (v: T) => boolean): Promise<T> {
    const hit = await deps.cache.get<{ value: T }>(key);
    if (hit) return hit.value;
    const value = await load();
    await deps.cache.set(key, { value }, found(value) ? CACHE_TTL.infoFound : CACHE_TTL.infoMissing);
    return value;
  }

  async function nachschlagen(a: LbArtist): Promise<string | null> {
    const signal = AbortSignal.timeout(NACHSCHLAGEN_MS);
    for (let i = 0; ; i++) {
      try {
        return await artistMbid(a.name, deps.http, signal, a.id);
      } catch (e) {
        if (i >= PAUSEN_MS.length || signal.aborted) throw e;
        await sleep(PAUSEN_MS[i]!);
      }
    }
  }

  /** MusicBrainz-ID; derselbe Künstler wird gleichzeitig nur einmal nachgeschlagen */
  function mbidOf(a: LbArtist): Promise<string | null> {
    const key = `mbid:v1:${keyOf(a)}`;
    let p = laufend.get(key);
    if (!p) {
      p = cached(
        key,
        () => nachschlagen(a),
        (v) => v !== null,
      ).finally(() => laufend.delete(key));
      laufend.set(key, p);
    }
    return p;
  }

  return {
    genres: (a: LbArtist) =>
      cached(
        `listenbrainz:genres:v1:${keyOf(a)}`,
        async () => {
          const mbid = await mbidOf(a);
          return mbid ? listenbrainzGenres(mbid, deps.http, sourceSignal("listenbrainz")) : [];
        },
        (v) => v.length > 0,
      ),
    similar: (a: LbArtist) =>
      cached(
        `listenbrainz:aehnlich:v1:${keyOf(a)}`,
        async () => {
          const mbid = await mbidOf(a);
          return mbid ? listenbrainzSimilar(mbid, deps.http, 12, sourceSignal("listenbrainz")) : [];
        },
        (v) => v.length > 0,
      ),
    /** Zahlen ändern sich langsam: drei Tage gemerkt */
    listeners: (a: LbArtist) =>
      cached(
        `listenbrainz:hoerer:v1:${keyOf(a)}`,
        async () => {
          const mbid = await mbidOf(a);
          return mbid ? listenbrainzListeners(mbid, deps.http, sourceSignal("listenbrainz")) : null;
        },
        () => false,
      ),
  };
}
export type Listenbrainz = ReturnType<typeof createListenbrainz>;

let shared: Listenbrainz | undefined;
export function listenbrainz(): Listenbrainz {
  shared ??= createListenbrainz({
    cache: getCache(),
    http: createPoliteFetch({ minIntervalMs: { "musicbrainz.org": 1100, "api.listenbrainz.org": 350 } }),
  });
  return shared;
}

/** Höchstens `ms` warten – die Abfrage läuft weiter und füllt den Cache fürs nächste Mal */
export function hoechstens<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const zuSpaet = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new SourceBusyError(`keine Antwort nach ${ms} ms`)), ms);
  });
  return Promise.race([p, zuSpaet]).finally(() => clearTimeout(timer));
}
