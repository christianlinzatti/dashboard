import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import type { Info, Photo } from "@/lib/song-context/schema";
import { flickrPhotos } from "./flickr";
import { chartRankOf, lastfmArtistListeners, lastfmChartFacts } from "./charts";
import { deezerArtistByName, deezerChartTracks, type DeezerChartTrack } from "@/lib/music/deezer";
import { hoechstens, listenbrainz } from "@/lib/music/listenbrainz";
import { geniusTrivia, type GeniusTrivia } from "./genius";
import type { TickerFact } from "./ticker";
import { discogsDienst, remixDienst, type DiscogsDienst, type RemixDienst } from "./discogs-service";
import { remixFakten, type RemixCredit } from "./remix";
import { songArticle } from "./song-wiki";
import type { WikiSummary } from "./wikimedia";
import { createPoliteFetch, SourceBusyError } from "./http";
import { findArtist, type MbArtist } from "./musicbrainz";
import { AUDIODB_TEST_KEY, audioDbArtist } from "./theaudiodb";
import { commonsImage, wikidataEntity, wikipediaSummary, type WikidataInfo } from "./wikimedia";

type Http = (url: string, signal?: AbortSignal) => Promise<Response>;

export type ArtistInfo = {
  name: string;
  summary: string;
  wikiUrl: string;
  lang: "de" | "en";
  textSource: "wikipedia" | "theaudiodb";
  facts: string[];
  logo?: string;
  photos: Array<Omit<Photo, "artistId">>;
  /** eine Quelle (Wikipedia/Wikidata, TheAudioDB, Flickr, Commons) ist ausgefallen → nur kurz cachen */
  partial?: boolean;
  /** welche („Wikipedia: de.wikipedia.org ausgelastet (429)“) – für die Kurzdiagnose */
  failed?: string[];
};

export type SourceKeys = {
  /** null = TheAudioDB aus; Standard: öffentlicher Test-Key */
  audioDb?: string | null;
  flickr?: string;
};

const year = (d?: string) => d?.match(/^(\d{4})/)?.[1];

/** Kurzfakten aus MusicBrainz (Gründung/Geburt, Auflösung). */
export function factsFor(a: Pick<MbArtist, "type" | "begin" | "end">): string[] {
  const out: string[] = [];
  const b = year(a.begin);
  const e = year(a.end);
  if (a.type === "Group") {
    if (b) out.push(`Gegründet ${b}`);
    if (e) out.push(`Aufgelöst ${e}`);
  } else if (a.type === "Person" && b) out.push(`Geboren ${b}`);
  return out;
}

/**
 * Infos zu einem Artist: MusicBrainz → Wikidata → Wikipedia (de, sonst en) + Commons-Foto,
 * parallel dazu TheAudioDB (Bühnenbilder, Logo, deutsche Biografie) und Flickr (freie Konzertfotos).
 */
export async function lookupArtist(
  name: string,
  http: Http,
  signal?: AbortSignal,
  keys: SourceKeys = {},
  spotifyId?: string,
): Promise<ArtistInfo | null> {
  const mb = await findArtist(name, http, signal, spotifyId);
  if (!mb) return null;
  let partial = false;
  const failed: string[] = [];
  const optional = async <T>(p: Promise<T>, fallback: T, label: string): Promise<T> => {
    try {
      return await p;
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      partial = true;
      failed.push(`${label}: ${(e as Error).message.slice(0, 120)}`);
      return fallback;
    }
  };

  // Wikidata/Wikipedia optional: drosselt Wikimedia (429), bleiben TheAudioDB-Fotos und -Text trotzdem sichtbar
  const wikiPart = (async () => {
    const wd: WikidataInfo = mb.wikidataId ? await optional(wikidataEntity(mb.wikidataId, http, signal), {}, "Wikidata") : {};
    const summary =
      (wd.dewiki ? await optional(wikipediaSummary("de", wd.dewiki, http, signal), null, "Wikipedia") : null) ??
      (wd.enwiki ? await optional(wikipediaSummary("en", wd.enwiki, http, signal), null, "Wikipedia") : null);
    const file = mb.imageFile ?? wd.image;
    const photo = file ? await optional(commonsImage(file, http, signal), null, "Commons") : null;
    return { summary, photo };
  })();
  const audioKey = keys.audioDb === undefined ? AUDIODB_TEST_KEY : keys.audioDb;
  const [{ summary, photo }, adb, flickr] = await Promise.all([
    wikiPart,
    audioKey ? optional(audioDbArtist({ mbid: mb.mbid, name: mb.name }, http, audioKey, signal), null, "TheAudioDB") : null,
    keys.flickr ? optional(flickrPhotos(mb.name, keys.flickr, http, signal), [], "Flickr") : [],
  ]);

  const photos: Array<Omit<Photo, "artistId">> = [
    ...(photo ? [{ ...photo, source: "commons" as const, kind: "photo" as const }] : []),
    ...(adb?.photos ?? []),
    ...flickr,
  ];
  const text =
    summary ?? (adb?.bioDe ? { text: adb.bioDe, url: `https://musicbrainz.org/artist/${mb.mbid}`, lang: "de" as const } : null);
  // nichts gefunden, weil Quellen ausgefallen sind: nicht als „gibt es nicht“ cachen, beim nächsten Song neu versuchen
  if (!text && !photos.length) {
    if (partial) throw new SourceBusyError(`Quellen für ${mb.name} ausgefallen (${failed.join("; ")})`);
    return null;
  }
  const facts = [...new Set([...factsFor(mb), ...(adb?.facts ?? [])])].slice(0, 4);
  return {
    name: mb.name,
    summary: text?.text ?? "",
    wikiUrl: text?.url ?? `https://musicbrainz.org/artist/${mb.mbid}`,
    lang: text?.lang ?? "de",
    textSource: summary ? "wikipedia" : "theaudiodb",
    facts,
    ...(adb?.logo ? { logo: adb.logo } : {}),
    photos,
    ...(partial ? { partial: true, failed } : {}),
  };
}

export function createInfoService(deps: {
  cache: Cache;
  http: Http;
  keys?: SourceKeys;
  genius?: { token: string; fetch?: typeof fetch };
  /** selbst gecacht; fehlt ohne DISCOGS_TOKEN */
  discogs?: DiscogsDienst;
  /** Remixe des Songs von Discogs (selbst gecacht); fehlt ohne DISCOGS_TOKEN */
  remixe?: RemixDienst;
  /** Last.fm-API-Key für weltweite Hörerzahlen („Charts“ im Fakten-Ticker) */
  lastfmKey?: string;
  /** Hörer des Leads auf ListenBrainz (selbst gecacht), wenn weder Last.fm noch Deezer ihn kennen */
  listenbrainz?: (artist: { id: string; name: string }) => Promise<number | null>;
}) {
  /** Infos für alle Artists eines Songs (je Artist gecacht, nacheinander wegen der Ratenbegrenzung) und Song-Trivia. */
  return async function infoFor(
    artists: Array<{ id: string; name: string }>,
    signal?: AbortSignal,
    song?: { title: string; album?: string },
  ): Promise<{ info: Info; complete: boolean; issues: string[] }> {
    const info: Info = { artists: {}, photos: [] };
    let complete = true;
    const issues = new Set<string>();
    for (const a of artists.slice(0, 5)) {
      // v3: Künstler über die Spotify-ID (gleichnamige Künstler werden nicht mehr verwechselt oder verworfen)
      const key = `info:v3:${normalizeLine(a.name)}|${a.id}`;
      let hit = await deps.cache.get<{ value: ArtistInfo | null }>(key);
      if (!hit) {
        try {
          const value = await lookupArtist(a.name, deps.http, signal, deps.keys, a.id);
          hit = { value };
          // fehlt eine optionale Quelle, nur kurz cachen (dann neuer Versuch)
          await deps.cache.set(
            key,
            hit,
            !value ? CACHE_TTL.infoMissing : value.partial ? CACHE_TTL.infoPartial : CACHE_TTL.infoFound,
          );
        } catch (e) {
          // Überlastung/Netzfehler: nicht cachen, beim nächsten Song erneut versuchen
          complete = false;
          issues.add(`${a.name}: ${(e as Error).message.slice(0, 200)}`);
          if (!(e instanceof SourceBusyError)) console.warn(`Info für ${a.name} fehlgeschlagen:`, (e as Error).message);
          continue;
        }
      }
      const v = hit.value;
      if (!v) continue;
      for (const f of v.failed ?? []) issues.add(`${v.name} – ${f}`);
      info.artists[a.id] = {
        name: v.name,
        summary: v.summary,
        wikiUrl: v.wikiUrl,
        lang: v.lang,
        facts: v.facts,
        ...(v.textSource !== "wikipedia" ? { textSource: v.textSource } : {}),
        ...(v.logo ? { logo: v.logo } : {}),
      };
      for (const p of v.photos) info.photos.push({ ...p, artistId: a.id });
    }

    // Song-Trivia von Genius (optional) – v3: mit Original bei Coverversionen
    const lead = artists[0];
    const facts: TickerFact[] = [];
    let geniusUrl: string | undefined;
    let original: GeniusTrivia["original"];
    if (deps.genius && song && lead) {
      const key = `genius:v3:${normalizeLine(lead.name)}|${normalizeLine(song.title)}`;
      let hit = await deps.cache.get<{ value: GeniusTrivia | null }>(key);
      if (!hit) {
        try {
          const value = await geniusTrivia(
            { title: song.title, artist: lead.name, artists: artists.map((x) => x.name) },
            deps.genius.token,
            deps.genius.fetch,
            signal,
          );
          hit = { value };
          await deps.cache.set(key, hit, value ? CACHE_TTL.infoFound : CACHE_TTL.infoMissing);
        } catch (e) {
          complete = false;
          console.warn("Genius fehlgeschlagen:", (e as Error).message);
        }
      }
      if (hit?.value) {
        facts.push(...(hit.value.facts ?? hit.value.trivia.map((text) => ({ kind: "trivia" as const, text }))));
        geniusUrl = hit.value.url;
        original = hit.value.original;
      }
    }

    // Remix: von wem er ist (steht oft schon im Titel oder bei den Künstlern) und welche es noch gibt (Discogs, optional)
    if (song && lead) {
      let credits: RemixCredit[] = [];
      try {
        credits = (await deps.remixe?.({ title: song.title, artist: lead.name })) ?? [];
      } catch (e) {
        complete = false;
        console.warn("Remixe (Discogs) fehlgeschlagen:", (e as Error).message);
      }
      facts.unshift(...remixFakten({ title: song.title, artists: artists.map((x) => x.name) }, credits));
    }

    // Mitwirkende, Musiker, Studio von Discogs (optional, über das Album); was Genius schon nennt, nicht doppelt
    if (deps.discogs && song?.album && lead) {
      let von: TickerFact[] = [];
      try {
        const names = artists.map((x) => x.name);
        von = (await deps.discogs({ title: song.title, album: song.album, artist: lead.name, artists: names }))?.facts ?? [];
      } catch (e) {
        complete = false;
        console.warn("Discogs fehlgeschlagen:", (e as Error).message);
      }
      const schon = (re: RegExp) => facts.some((f) => re.test(f.text));
      const doppelt = [/^Produziert von/, /^(Mitg|G)eschrieben von/].filter(schon);
      facts.push(...von.filter((f) => !doppelt.some((re) => re.test(f.text))));
    }

    // Charts: weltweite Hörer auf Last.fm (optional, ändert sich langsam – einen Tag gecacht)
    if (deps.lastfmKey && song && lead) {
      const key = `charts:v1:${normalizeLine(lead.name)}|${normalizeLine(song.title)}`;
      let hit = await deps.cache.get<{ value: TickerFact[] | null }>(key);
      if (!hit) {
        try {
          const value = await lastfmChartFacts(deps.lastfmKey, { artist: lead.name, title: song.title }, deps.http, signal);
          hit = { value };
          await deps.cache.set(key, hit, CACHE_TTL.infoMissing);
        } catch (e) {
          console.warn("Last.fm (Charts) fehlgeschlagen:", (e as Error).message);
        }
      }
      if (hit?.value) facts.push(...hit.value);
    }
    // Reichweite des Leads: Hörer auf Last.fm (Größe der Bühne; ändert sich langsam)
    if (deps.lastfmKey && lead) {
      const key = `reach:v1:${normalizeLine(lead.name)}`;
      let hit = await deps.cache.get<{ value: number | null }>(key);
      if (!hit) {
        try {
          const value = await lastfmArtistListeners(deps.lastfmKey, lead.name, deps.http, signal);
          hit = { value };
          await deps.cache.set(key, hit, CACHE_TTL.infoMissing);
        } catch (e) {
          console.warn("Last.fm (Hörer) fehlgeschlagen:", (e as Error).message);
        }
      }
      if (hit?.value != null) info.reach = { listeners: hit.value };
    }
    // ohne Last.fm (kein Key, unbekannt): Fans auf Deezer (öffentlich, ohne Key)
    if (!info.reach && lead) {
      const key = `reach-deezer:v1:${normalizeLine(lead.name)}`;
      let hit = await deps.cache.get<{ value: number | null }>(key);
      if (!hit) {
        try {
          const a = await deezerArtistByName(
            lead.name,
            (x, y) => normalizeLine(x) === normalizeLine(y),
            (u) => deps.http(u, signal),
            signal,
          );
          hit = { value: a?.fans ?? null };
          await deps.cache.set(key, hit, CACHE_TTL.infoMissing);
        } catch (e) {
          console.warn("Deezer (Fans) fehlgeschlagen:", (e as Error).message);
        }
      }
      if (hit?.value != null) info.reach = { fans: hit.value };
    }
    // weder Last.fm noch Deezer: Hörer auf ListenBrainz (offen, ohne Key)
    if (!info.reach && lead && deps.listenbrainz) {
      try {
        const value = await deps.listenbrainz(lead);
        if (value != null) info.reach = { listenbrainz: value };
      } catch (e) {
        console.warn("ListenBrainz (Hörer) fehlgeschlagen:", (e as Error).message);
      }
    }
    // Chart-Aufsteiger: steht der Song in den weltweiten Deezer-Charts, füllt er die Halle (lib/stage/groesse.ts) –
    // eine Liste für alle Songs, ein paar Stunden gecacht
    if (song && lead) {
      const key = "deezer-chart:v1:welt";
      let hit = await deps.cache.get<{ value: DeezerChartTrack[] }>(key);
      if (!hit) {
        try {
          hit = { value: await deezerChartTracks(100, (u) => deps.http(u, signal), signal) };
          await deps.cache.set(key, hit, CACHE_TTL.playlistsDeezer);
        } catch (e) {
          console.warn("Deezer (Charts) fehlgeschlagen:", (e as Error).message);
        }
      }
      const rank = hit ? chartRankOf(hit.value, { artist: lead.name, title: song.title }) : null;
      if (rank !== null) {
        info.reach = { ...info.reach, chartRank: rank };
        facts.push({ kind: "charts", text: `Platz ${rank} der weltweiten Deezer-Charts` });
      }
    }
    if (facts.length)
      info.song = {
        trivia: facts.map((f) => f.text),
        facts,
        ...(geniusUrl ? { url: geniusUrl } : {}),
        ...(original ? { original } : {}),
      };

    // Wikipedia-Artikel zum Song (nur bekanntere Songs haben einen)
    if (song && lead) {
      const key = `songwiki:v1:${normalizeLine(lead.name)}|${normalizeLine(song.title)}`;
      let hit = await deps.cache.get<{ value: WikiSummary | null }>(key);
      if (!hit) {
        try {
          const value = await songArticle({ title: song.title, artist: lead.name }, deps.http, signal);
          hit = { value };
          await deps.cache.set(key, hit, value ? CACHE_TTL.infoFound : CACHE_TTL.infoMissing);
        } catch (e) {
          complete = false;
          if (!(e instanceof SourceBusyError)) console.warn("Wikipedia (Song) fehlgeschlagen:", (e as Error).message);
        }
      }
      if (hit?.value) info.song = { ...(info.song ?? { trivia: [] }), wiki: hit.value };
    }
    return { info, complete, issues: [...issues] };
  };
}

let shared: ReturnType<typeof createInfoService> | undefined;

export function infoFor(
  artists: Array<{ id: string; name: string }>,
  signal?: AbortSignal,
  song?: { title: string; album?: string },
) {
  const env = process.env;
  shared ??= createInfoService({
    cache: getCache(),
    keys: {
      audioDb: env.THEAUDIODB_API_KEY === "0" ? null : env.THEAUDIODB_API_KEY || undefined,
      flickr: env.FLICKR_API_KEY || undefined,
    },
    ...(env.GENIUS_ACCESS_TOKEN ? { genius: { token: env.GENIUS_ACCESS_TOKEN } } : {}),
    discogs: discogsDienst(),
    remixe: remixDienst(),
    ...(env.LASTFM_API_KEY ? { lastfmKey: env.LASTFM_API_KEY } : {}),
    listenbrainz: (a) => hoechstens(listenbrainz().listeners(a), 5000),
    // MusicBrainz erlaubt 1 Anfrage/s; Wikimedia großzügiger, drosselt Cloud-IPs aber schnell
    http: createPoliteFetch({
      minIntervalMs: {
        "musicbrainz.org": 1100,
        "www.wikidata.org": 250,
        "de.wikipedia.org": 250,
        "en.wikipedia.org": 250,
        "commons.wikimedia.org": 250,
        "www.theaudiodb.com": 2100, // kostenloser Zugang: 30 Anfragen/min
        "api.flickr.com": 500,
      },
    }),
  });
  return shared(artists, signal, song);
}
