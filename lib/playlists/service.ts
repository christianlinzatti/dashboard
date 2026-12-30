import "server-only";
import { rng } from "@/lib/dance/rng";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { CACHE_TTL } from "@/lib/cache-policy";
import {
  deezerChartPlaylists,
  deezerPlaylistInfo,
  deezerPlaylistTracks,
  deezerSearchPlaylists,
  deezerSearchTracks,
  type DeezerPlaylist,
  type DeezerTrack,
} from "@/lib/music/deezer";
import { normalizeLine } from "@/lib/lyrics/text";
import { mapLimited } from "@/lib/net/parallel";
import { reccoBeatsViele } from "@/lib/music/reccobeats";
import { findOnSpotify, songSuche, spotifyAlbum, spotifyLieblinge, spotifyPlaylistInfo, spotifyPlaylistTracks } from "./spotify";
import { hauptKuenstler, kuenstlerKennung, type KuenstlerRichtung, type Richtung, type Zuordnung } from "./richtung";
import { createRichtungen, deezerRichtungen } from "./richtungen";
import { energieOf, planeKonzert, type KlangWerte, type KonzertPlan } from "./konzert";
import {
  isSpotifyPlaylist,
  LIEBLINGE,
  MEISTGEHOERT,
  playlistKey,
  PROGRAMM_MAX,
  programmSchema,
  type PlaylistId,
  type PlaylistRef,
  type PlaylistTrack,
  type Programm,
  type QuelleId,
} from "./schema";

type Call = (path: string, init?: RequestInit) => Promise<Response>;
type Gesucht = { title: string; artist: string };
type Http = (url: string, init?: RequestInit) => Promise<Response>;

/** so viele Songs einer Deezer-Playlist sucht „Abspielen“ bei Spotify (je eine Suche, gecacht über die ISRC) */
export const DEEZER_PLAY_MAX = 25;
/** … und so viele Songs einer Deezer-Playlist kennt das Dashboard überhaupt */
const DEEZER_MAX = 100;
/** so viele Songs zeigt die Seite je Abruf („mehr laden“) */
export const SEITE = 50;
const SEARCH_PARALLEL = 5;
/** Playlists eines gemeinsamen Konzerts gleichzeitig laden (je bis zu vier Seiten und Klang-Abfragen) */
const QUELLEN_PARALLEL = 2;
/** Lieblingssongs: so viele Klang-Messungen bleiben gemerkt – jeden Tag kommen andere Songs aus der Sammlung dazu */
const KLANG_MAX = 1000;

const deezerRef = (p: DeezerPlaylist): PlaylistRef => ({
  id: `deezer:playlist:${p.id}`,
  name: p.name.slice(0, 200),
  ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
  ...(p.owner ? { owner: p.owner.slice(0, 200) } : {}),
  ...(p.tracks !== undefined ? { tracks: p.tracks } : {}),
  readable: true,
  ...(p.editorial ? { editorial: true } : {}),
});

const toTrack = (t: DeezerTrack): PlaylistTrack => ({
  title: t.title.slice(0, 300),
  artist: t.artist.slice(0, 300),
  ...(t.isrc ? { isrc: t.isrc } : {}),
  ...(t.imageUrl ? { imageUrl: t.imageUrl } : {}),
  ...(t.durationMs !== undefined ? { durationMs: t.durationMs } : {}),
});

export function createPlaylistService(deps: {
  cache: Cache;
  fetch: Http;
  /** Musikrichtungen der Künstler; ohne Angabe ungebremst über `fetch` */
  richtungen?: ReturnType<typeof createRichtungen>;
}) {
  const richtungenOf = deps.richtungen ?? createRichtungen({ cache: deps.cache, http: deps.fetch });

  async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const hit = await deps.cache.get<{ v: T }>(key);
    if (hit) return hit.v;
    const v = await load();
    await deps.cache.set(key, { v }, ttl);
    return v;
  }

  /** Deezer-Vorschläge: beliebt (ohne Suchbegriff) bzw. zum Suchbegriff – Redaktion zuerst */
  function deezerChoices(q?: string): Promise<PlaylistRef[]> {
    const signal = AbortSignal.timeout(4000);
    const term = q ? normalizeLine(q) : "";
    return cached(`playlists:deezer:v1:${term || "beliebt"}`, CACHE_TTL.playlistsDeezer, async () =>
      (term ? await deezerSearchPlaylists(q!, 20, deps.fetch, signal) : await deezerChartPlaylists(20, deps.fetch, signal)).map(
        deezerRef,
      ),
    );
  }

  /** Titelsuche bei Deezer (Songwünsche der Gäste) */
  function deezerSongs(q: string): Promise<PlaylistTrack[]> {
    return cached(`wunsch-suche:v1:${q.toLowerCase().replace(/\s+/g, " ")}`, CACHE_TTL.playlistsDeezer, async () =>
      (await deezerSearchTracks(q, 8, deps.fetch, AbortSignal.timeout(4000))).map(toTrack),
    );
  }

  async function deezerInfo(id: number): Promise<PlaylistRef | null> {
    const p = await deezerPlaylistInfo(id, deps.fetch, AbortSignal.timeout(4000));
    return p ? deezerRef(p) : null;
  }

  function deezerTracks(id: number): Promise<PlaylistTrack[] | null> {
    return cached(`playlists:deezer-titel:v2:${id}`, CACHE_TTL.playlistsDeezer, async () => {
      const list = await deezerPlaylistTracks(id, DEEZER_MAX, deps.fetch, AbortSignal.timeout(4000));
      return list ? list.map(toTrack) : null;
    });
  }

  type Liste = { tracks: PlaylistTrack[]; total: number };
  /**
   * Meistgehörte Songs bei Spotify suchen, ein Eintrag je Konto. Was es dort nicht gibt, fehlt; eine Störung wird nicht
   * gemerkt, und findet sich deswegen gar nichts, ist es ein Fehler.
   */
  async function meistgehoertTitel(songs: readonly Gesucht[], uid: string, call: Call): Promise<Liste> {
    const key = `playlists:meistgehoert:v1:${uid}`;
    const kennung = (s: Gesucht) => normalizeLine(`${s.artist} ${s.title}`) || `${s.artist} ${s.title}`;
    const gemerkt = new Map(Object.entries((await deps.cache.get<Record<string, PlaylistTrack | null>>(key)) ?? {}));
    const neu = songs.filter((s) => !gemerkt.has(kennung(s)));
    let stoerung: unknown;
    await mapLimited(neu, SEARCH_PARALLEL, async (s) => {
      // nach einer Störung (meist das Limit von Spotify) nicht weiter fragen
      if (stoerung) return;
      try {
        gemerkt.set(kennung(s), await songSuche(call, s));
      } catch (e) {
        stoerung = e;
      }
    });
    // nur behalten, was noch zu den meistgehörten zählt
    const stand = songs.flatMap((s) => {
      const t = gemerkt.get(kennung(s));
      return t === undefined ? [] : [[kennung(s), t] as const];
    });
    if (neu.length) await deps.cache.set(key, Object.fromEntries(stand), CACHE_TTL.playlistKlang);
    const tracks = stand.flatMap(([, t]) => t ?? []);
    if (!tracks.length && stoerung) throw stoerung;
    return { tracks, total: tracks.length };
  }

  /** alle Songs einer Playlist (Spotify bis 200, Deezer bis 100); null = Spotify gibt sie nicht heraus (nur abspielen) */
  function alleTitel(id: Exclude<QuelleId, typeof MEISTGEHOERT.id>, uid: string, call: Call): Promise<Liste | null> {
    if (id === LIEBLINGE.id) {
      // den Tag über dieselbe Auswahl aus der Sammlung, morgen eine andere
      const wuerfel = rng(`lieblinge:${uid}:${new Date().toISOString().slice(0, 10)}`);
      return cached(`playlists:lieblinge:v1:${uid}`, CACHE_TTL.programmListe, () =>
        spotifyLieblinge(call, PROGRAMM_MAX, () => wuerfel.next()),
      );
    }
    // je Konto: ob Spotify die Songs herausgibt, hängt davon ab, wem die Playlist gehört
    if (isSpotifyPlaylist(id))
      return cached(`playlists:titel:v1:${uid}:${playlistKey(id)}`, CACHE_TTL.programmListe, () =>
        spotifyPlaylistTracks(call, playlistKey(id), PROGRAMM_MAX),
      );
    return deezerTracks(Number(playlistKey(id))).then((tracks) => tracks && { tracks, total: tracks.length });
  }

  /** Songs einer Playlist ab einer Stelle; `readable: false` = Spotify gibt sie nicht heraus (nur abspielen) */
  async function tracksOf(id: PlaylistId, uid: string, call: Call, ab = 0) {
    const liste = await alleTitel(id, uid, call);
    if (!liste) return { tracks: [], readable: false, total: 0, dauerMs: 0 };
    return {
      tracks: liste.tracks.slice(ab, ab + SEITE),
      readable: true,
      total: liste.tracks.length,
      dauerMs: liste.tracks.reduce((s, t) => s + (t.durationMs ?? 0), 0),
    };
  }

  /**
   * Klang der Songs einer Playlist (Energie, Tempo …) – ein Eintrag je Playlist statt einem je Song (Upstash zählt jeden
   * Befehl). Neue Songs werden nachgefragt; ein Ausfall heißt nur: ohne Messung, beim nächsten Mal neu.
   */
  async function klangOf(id: QuelleId, uid: string, tracks: readonly PlaylistTrack[]): Promise<KlangWerte[]> {
    // Lieblingssongs und Meistgehörtes hat jedes Konto für sich
    const key = `playlists:klang:v1:${id === LIEBLINGE.id || id === MEISTGEHOERT.id ? `${id}:${uid}` : id}`;
    const kennung = (t: PlaylistTrack) => t.uri?.slice("spotify:track:".length) ?? t.isrc;
    const gemerkt = (await deps.cache.get<Record<string, KlangWerte>>(key)) ?? {};
    const bekannt = Object.keys(gemerkt).length > KLANG_MAX ? ({} as Record<string, KlangWerte>) : gemerkt;
    const frage = async (kennungen: (string | undefined)[]) => {
      const fehlend = [...new Set(kennungen.filter((k): k is string => !!k && !(k in bekannt)))];
      if (!fehlend.length) return;
      const neu = await reccoBeatsViele(fehlend, deps.fetch, AbortSignal.timeout(8000)).catch(() => null);
      // eine Störung nicht als „unbekannt“ merken
      if (neu) for (const k of fehlend) bekannt[k] = neu.get(k) ?? { klang: null, bpm: null };
    };
    const vorher = Object.keys(bekannt).length;
    await frage(tracks.map(kennung));
    // die Aufnahme bei Spotify kennt ReccoBeats nicht: dieselbe über die ISRC (andere Ausgabe)
    const klang = (k: string | undefined) => (k ? bekannt[k] : undefined);
    await frage(tracks.filter((t) => !klang(kennung(t))?.klang).map((t) => t.isrc));
    if (Object.keys(bekannt).length > vorher) await deps.cache.set(key, bekannt, CACHE_TTL.playlistKlang);
    return tracks.map((t) => {
      const direkt = klang(kennung(t));
      return (direkt?.klang ? direkt : klang(t.isrc)) ?? direkt ?? { klang: null, bpm: null };
    });
  }

  /**
   * Playlist als Konzert planen, auch mehrere zusammen (lib/playlists/konzert.ts). Deezer-Songs werden danach bei Spotify
   * gesucht; was es dort nicht gibt, fällt weg, und der Bogen wird mit den übrigen neu geplant. Eine nicht lesbare
   * Playlist fehlt im Konzert. null: von keiner sind die Songs lesbar.
   *
   * Mit `richtungen` nur Songs, deren Künstler dazu passt; `offen` zählt die Künstler, die noch nachgeschlagen werden.
   */
  async function konzertOf(
    ids: readonly QuelleId[],
    uid: string,
    call: Call,
    {
      minuten,
      seed,
      meistgehoert = [],
      richtungen = [],
      eigene = [],
    }: {
      minuten: number;
      seed: string;
      meistgehoert?: readonly Gesucht[];
      richtungen?: readonly Richtung[];
      /** von Hand zugeordnete Künstler – gehen vor */
      eigene?: readonly { name: string; richtung: Zuordnung }[];
    },
  ): Promise<(KonzertPlan & { offen: number; kuenstler?: KuenstlerRichtung[] }) | null> {
    let stoerung: unknown;
    const titel = await mapLimited(ids, QUELLEN_PARALLEL, async (id) => {
      try {
        const liste = await (id === MEISTGEHOERT.id ? meistgehoertTitel(meistgehoert, uid, call) : alleTitel(id, uid, call));
        return liste && { id, tracks: liste.tracks };
      } catch (e) {
        stoerung = e;
        return null;
      }
    });
    if (!titel.some(Boolean)) {
      if (stoerung) throw stoerung;
      return null;
    }
    let offen = 0;
    let kuenstler: KuenstlerRichtung[] | undefined;
    if (richtungen.length) {
      const wer = await richtungenOf(titel.flatMap((l) => l?.tracks.map((t) => hauptKuenstler(t.artist)) ?? []));
      offen = wer.offen;
      const vonHand = new Map(eigene.map((e) => [kuenstlerKennung(e.name), e.richtung]));
      const alle = new Map<string, KuenstlerRichtung>();
      for (const l of titel)
        if (l)
          l.tracks = l.tracks.filter((t) => {
            const name = hauptKuenstler(t.artist);
            const k = kuenstlerKennung(name);
            const eigen = vonHand.get(k);
            if (eigen || wer.bekannt(name)) {
              const e = alle.get(k) ?? { name, songs: 0, automatisch: wer.von(name), ...(eigen ? { eigen } : {}) };
              alle.set(k, { ...e, songs: e.songs + 1 });
            }
            const r = eigen ?? wer.von(name);
            return richtungen.some((x) => x === r);
          });
      kuenstler = [...alle.values()].sort((a, b) => b.songs - a.songs || a.name.localeCompare(b.name, "de"));
    }
    const listen = await mapLimited(
      titel,
      QUELLEN_PARALLEL,
      async (l) => l && { tracks: l.tracks, werte: await klangOf(l.id, uid, l.tracks) },
    );
    const songs = listen.flatMap((l, quelle) => l?.tracks.map((t, i) => ({ ...t, ...l.werte[i], quelle })) ?? []);
    const plan = planeKonzert(songs, { minuten, seed });
    const wahl = plan.songs;
    if (wahl.every((t) => t.uri)) return { ...plan, offen, kuenstler };
    const suche = wahl.filter((t) => !t.uri).slice(0, DEEZER_PLAY_MAX * 2);
    const uris = await mapLimited(suche, SEARCH_PARALLEL, (t) => findOnSpotify(call, t, deps.cache).catch(() => null));
    const gefunden = new Map<string, string>();
    suche.forEach((t, i) => uris[i] && gefunden.set(`${t.title}|${t.artist}`, uris[i]));
    for (const t of wahl) if (t.uri) gefunden.set(`${t.title}|${t.artist}`, t.uri);
    const gespielt = planeKonzert(
      songs.flatMap((s) => {
        const uri = gefunden.get(`${s.title}|${s.artist}`);
        return uri ? [{ ...s, uri }] : [];
      }),
      { minuten: 0, seed },
    );
    return { ...gespielt, offen, kuenstler };
  }

  /** Programm zur laufenden Playlist bzw. zum Album; unlesbar: nur Name und Anzahl, unbekannt: null */
  function programmOf(kontext: string, uid: string, call: Call): Promise<Programm | null> {
    const album = /^spotify:album:([A-Za-z0-9]{10,40})$/.exec(kontext)?.[1];
    return cached(`playlists:programm:v1:${uid}:${kontext}`, CACHE_TTL.programmListe, async () => {
      if (album) return spotifyAlbum(call, album);
      const id = kontext as PlaylistId;
      const [info, liste] = await Promise.all([
        spotifyPlaylistInfo(call, playlistKey(id), uid),
        alleTitel(id, uid, call).catch(() => null),
      ]);
      if (!info) return null;
      // ganz gelesen zählt, was wirklich Songs sind (ohne Podcasts und lokale Dateien) – sonst käme der letzte Song nie
      const total = !liste ? info.tracks : liste.total > PROGRAMM_MAX ? liste.total : liste.tracks.length;
      return programmSchema.parse({
        id,
        art: "playlist",
        name: info.name,
        ...(info.imageUrl ? { imageUrl: info.imageUrl } : {}),
        ...(total ? { total } : {}),
        songs: (liste?.tracks ?? []).flatMap(({ uri, title, artist, imageUrl, durationMs }) =>
          uri
            ? [{ uri, title, artist, ...(imageUrl ? { imageUrl } : {}), ...(durationMs !== undefined ? { durationMs } : {}) }]
            : [],
        ),
      });
    });
  }

  /** irgendein Song der Playlist: Spotify beginnt sonst auch gemischt mit dem ersten; nicht lesbar → keiner */
  async function zufallsSong(id: PlaylistId, uid: string, call: Call): Promise<string | undefined> {
    const tracks = (await alleTitel(id, uid, call).catch(() => null))?.tracks ?? [];
    return tracks[Math.floor(Math.random() * tracks.length)]?.uri;
  }

  /** Programm aus einzelnen Songs (Konzert, Deezer): Spotify nennt dazu keinen Kontext – der Server merkt es sich */
  const merkeProgramm = (uid: string, p: Programm) => deps.cache.set(`playlists:laufend:v1:${uid}`, p, CACHE_TTL.programmLaufend);
  const gemerktesProgramm = (uid: string) => deps.cache.get<Programm>(`playlists:laufend:v1:${uid}`);

  /** Deezer-Playlist für Spotify: die ersten Songs suchen (über die ISRC gecacht), nicht gefundene fallen weg */
  async function spotifySongsFor(
    id: number,
    call: Call,
  ): Promise<{ songs: (PlaylistTrack & { uri: string })[]; missing: number }> {
    const tracks = ((await deezerTracks(id)) ?? []).slice(0, DEEZER_PLAY_MAX);
    const uris = await mapLimited(tracks, SEARCH_PARALLEL, (t) => findOnSpotify(call, t, deps.cache).catch(() => null));
    const songs = tracks.flatMap((t, i) => (uris[i] ? [{ ...t, uri: uris[i] }] : []));
    return { songs, missing: tracks.length - songs.length };
  }

  const find = (call: Call, t: Pick<PlaylistTrack, "title" | "artist" | "isrc">) => findOnSpotify(call, t, deps.cache);

  /** Songwunsch: Adresse bei Spotify und gemessene Energie; null = gibt es dort nicht. Ohne Messung geht es auch */
  async function wunschSong(t: Pick<PlaylistTrack, "title" | "artist" | "isrc">, call: Call) {
    const uri = await find(call, t);
    if (!uri) return null;
    const id = uri.slice("spotify:track:".length);
    const key = `wunsch-klang:v1:${id}`;
    let werte = await deps.cache.get<KlangWerte>(key);
    if (!werte) {
      const neu = await reccoBeatsViele([id, ...(t.isrc ? [t.isrc] : [])], deps.fetch, AbortSignal.timeout(4000)).catch(
        () => null,
      );
      // eine Störung nicht als „unbekannt“ merken
      if (neu) {
        werte = [id, t.isrc].map((k) => k && neu.get(k)).find((w) => w && w.klang) || { klang: null, bpm: null };
        await deps.cache.set(key, werte, CACHE_TTL.playlistKlang);
      }
    }
    return { uri, energie: werte ? energieOf(werte) : null };
  }

  return {
    deezerChoices,
    deezerSongs,
    deezerInfo,
    tracksOf,
    konzertOf,
    programmOf,
    zufallsSong,
    merkeProgramm,
    gemerktesProgramm,
    spotifySongsFor,
    find,
    wunschSong,
  };
}

let shared: ReturnType<typeof createPlaylistService> | undefined;
export const playlistService = () =>
  (shared ??= createPlaylistService({ cache: getCache(), fetch, richtungen: deezerRichtungen() }));
