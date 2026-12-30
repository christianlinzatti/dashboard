import { z } from "zod";
import { cleanTitle, normalizeLine } from "@/lib/lyrics/text";
import { fetchValidated, type Fetched } from "@/lib/net/validated";
import { sourceUrl } from "@/lib/setup/sources";
import { TOP_TRACKS, type UserInfo } from "@/lib/song-context/schema";
import type { RecentTrack } from "./lastfm";
import type { WeekStats } from "./week";

/**
 * Dein ListenBrainz-Konto (offen, kostenlos, ohne Schlüssel – nur der Benutzername): wie oft du einen Song und einen Künstler
 * gehört hast, deine Herzen, zuletzt Gehörtes und deine Woche. Dasselbe gab es bisher nur mit Last.fm.
 *
 * Der Browser fragt selbst, nicht der Server: Rechenzentren bekommen dort etwa jedes zweite Mal eine Browser-Prüfung (HTML)
 * statt Daten. Die Statistik rechnet ListenBrainz nur etwa täglich neu; was danach gehört wurde, zählen wir selbst dazu –
 * sonst käme ein Meilenstein („zum 100. Mal“) an einem Tag mehrmals.
 */

const TAG_S = 24 * 3600;
const WOCHE_S = 7 * TAG_S;
/** Statistik und Herzen so selten neu holen, was seither gehört wurde bei jedem Song */
const STATISTIK_GILT_MS = 6 * 3600_000;
const VERLAUF_GILT_MS = 50_000;
/** nach einem Fehler so lange nicht mehr fragen (der letzte Stand gilt weiter) */
const SPERRE_MS = 10 * 60_000;
/** so viele Einträge gibt ListenBrainz höchstens auf einmal heraus */
const SEITE = 1000;
/** Songs kommen verspätet an (ListenBrainz fragt Spotify nur alle paar Minuten): so weit zurück noch einmal schauen */
const UEBERLAPP_S = 3600;
/** so weit darf ListenBrainz hinter Spotify liegen und gilt noch als aktuell */
const NACHZUEGLER_S = 45 * 60;
/** ab so vielen Malen zählt ein Song als „meistgehört“ – bei einem neuen Konto sagt Platz 1 noch nichts */
const TOP_AB = 10;
/** so oft gehört kennst du einen Künstler; ein, zwei Songs aus einer Playlist zählen noch nicht */
const BEKANNT_AB = 3;
/** je Abfrage: Die Statistik ist groß und lädt im Hintergrund – im langsamen WLAN lieber warten als zehn Minuten aussetzen */
const FRIST_MS = 30_000;
/** so lange wartet ein neuer Song höchstens auf ListenBrainz */
const GEDULD_MS = 4000;

/** Song unabhängig von der Schreibweise: „Lied - XY Remix“ (Spotify) ist „Lied (XY Remix)“ (MusicBrainz), aber nicht „Lied“ */
export function songSchluessel(titel: string, kuenstler: string): string {
  const ohneKlammer = cleanTitle(titel).replace(/\s*[([]([^)\]]+)[)\]]\s*$/, " - $1");
  const t = cleanTitle(ohneKlammer.replace(/\s+-\s+original mix$/i, ""));
  return `${normalizeLine(kuenstler)}\n${normalizeLine(t) || t}`;
}

type SongName = { title: string; artist: string };
type Gehoert = { um: number; titel: string; anzeige: string; kuenstler: string[]; album?: string; bild?: string };
/** Zählung bis zum Zeitpunkt `bis` (s); `alle`: was fehlt, wurde nie gehört (sonst nur nicht unter den ersten tausend) */
type Zaehlung = { zahlen: ReadonlyMap<string, number>; bis: number; alle: boolean };
export type Konto = {
  name: string;
  songs: Zaehlung | null;
  kuenstler: Zaehlung | null;
  /** Schreibweise der Songs aus der Statistik, meistgehörte zuerst */
  titel: ReadonlyMap<string, SongName>;
  herzen: ReadonlySet<string>;
  /** Verlauf, neueste zuerst: mindestens die letzten sieben Tage und alles nach der Statistik */
  verlauf: readonly Gehoert[];
  /** so weit (s) reicht der Verlauf zurück; 0: von Anfang an */
  verlaufAb: number;
  statistikUm: number;
  verlaufUm: number;
};

// --- Antworten ---------------------------------------------------------------------------------------------------

const namen = z.array(z.object({ artist_credit_name: z.string() })).nullish();
const liste = z.array(z.unknown());
const kopf = { to_ts: z.number() };
const songsSchema = z
  .object({ payload: z.object({ ...kopf, recordings: liste, total_recording_count: z.number().optional() }) })
  .nullable();
const kuenstlerSchema = z
  .object({ payload: z.object({ ...kopf, artists: liste, total_artist_count: z.number().optional() }) })
  .nullable();
const verlaufSchema = z.object({ payload: z.object({ listens: liste }) });
const herzenSchema = z.object({ feedback: liste });
const anzahlSchema = z.object({ payload: z.object({ count: z.number().int().nonnegative() }) });

const songZeile = z.object({ track_name: z.string(), artist_name: z.string(), artists: namen, listen_count: z.number() });
const kuenstlerZeile = z.object({ artist_name: z.string(), listen_count: z.number() });
const angaben = z.object({
  track_name: z.string(),
  artist_name: z.string(),
  release_name: z.string().nullish(),
  additional_info: z.object({ artist_names: z.array(z.string()).nullish() }).nullish(),
  mbid_mapping: z.object({ artists: namen, caa_id: z.number().nullish(), caa_release_mbid: z.string().nullish() }).nullish(),
});
const verlaufZeile = z.object({ listened_at: z.number(), track_metadata: angaben });
const herzZeile = z.object({ track_metadata: angaben });

/** Einzelne kaputte Zeilen fallen weg, der Rest zählt */
const zeilen = <S extends z.ZodType>(schema: S, roh: readonly unknown[]): z.infer<S>[] =>
  roh.flatMap((r) => {
    const v = schema.safeParse(r);
    return v.success ? [v.data] : [];
  });

/** Künstler einzeln; ohne Zuordnung aus dem Text („A, B“, „A feat. B“) */
const einzeln = (text: string, zugeordnet: z.infer<typeof namen>, weitere?: string[] | null): string[] =>
  zugeordnet?.length
    ? zugeordnet.map((a) => a.artist_credit_name)
    : weitere?.length
      ? weitere
      : text.split(/,\s+|\s+(?:feat\.?|ft\.?)\s+/i);

const vonAngaben = (a: z.infer<typeof angaben>) =>
  einzeln(a.artist_name, a.mbid_mapping?.artists, a.additional_info?.artist_names);

function gehoertAus({ listened_at: um, track_metadata: a }: z.infer<typeof verlaufZeile>): Gehoert {
  const { caa_id: id, caa_release_mbid: mbid } = a.mbid_mapping ?? {};
  return {
    um,
    titel: a.track_name,
    anzeige: a.artist_name,
    kuenstler: vonAngaben(a),
    ...(a.release_name ? { album: a.release_name } : {}),
    ...(id && mbid && /^[0-9a-f-]{36}$/.test(mbid)
      ? { bild: sourceUrl("coverArtArchive", `/release/${mbid}/${id}-250.jpg`) }
      : {}),
  };
}

// --- Abfragen ----------------------------------------------------------------------------------------------------

type Opts = { fetch?: typeof fetch; jetzt?: number };

/** 204 heißt „noch keine Statistik“ (neues Konto) → `null` statt eines Fehlers */
function frage<S extends z.ZodType>(pfad: string, query: Record<string, string | number>, schema: S, opts: Opts) {
  const hole: typeof fetch = async (url, init) => {
    const res = await (opts.fetch ?? fetch)(url, init);
    return res.status === 204 ? new Response("null") : res;
  };
  return fetchValidated(sourceUrl("listenbrainz", pfad, query), schema, {
    source: "listenbrainz",
    fetch: hole,
    init: { signal: AbortSignal.timeout(FRIST_MS), credentials: "omit", referrerPolicy: "no-referrer" },
  });
}

/** Gibt es das Konto, und wie viele Songs stehen darin? */
export async function pruefeKonto(name: string, opts: Opts = {}): Promise<Fetched<number>> {
  const r = await frage(`/user/${encodeURIComponent(name)}/listen-count`, {}, anzahlSchema, opts);
  return r.ok ? { ...r, data: r.data.payload.count } : r;
}

const addiert = (paare: Array<[string, number]>) => {
  const m = new Map<string, number>();
  for (const [k, n] of paare) m.set(k, (m.get(k) ?? 0) + n);
  return m;
};
const NEU: Zaehlung = { zahlen: new Map(), bis: 0, alle: true };

async function holeStatistik(name: string, alt: Konto | null, opts: Opts) {
  const u = encodeURIComponent(name);
  const alles = { range: "all_time", count: SEITE };
  const [s, k, h] = await Promise.all([
    frage(`/stats/user/${u}/recordings`, alles, songsSchema, opts),
    frage(`/stats/user/${u}/artists`, alles, kuenstlerSchema, opts),
    frage(`/feedback/user/${u}/get-feedback`, { score: 1, count: SEITE, metadata: "true" }, herzenSchema, opts),
  ]);
  const zaehlung = (paare: Array<[string, number]>, bis: number, roh: number, gesamt = Infinity): Zaehlung => ({
    zahlen: addiert(paare),
    bis,
    alle: gesamt <= roh,
  });
  const sp = s.ok ? s.data?.payload : undefined;
  const kp = k.ok ? k.data?.payload : undefined;
  const songs = zeilen(songZeile, sp?.recordings ?? []).map((r) => {
    const artist = einzeln(r.artist_name, r.artists)[0]!;
    return { schluessel: songSchluessel(r.track_name, artist), title: r.track_name, artist, n: r.listen_count };
  });
  return {
    songs: !s.ok
      ? (alt?.songs ?? null)
      : !sp
        ? NEU
        : zaehlung(
            songs.map((r) => [r.schluessel, r.n]),
            sp.to_ts,
            sp.recordings.length,
            sp.total_recording_count,
          ),
    kuenstler: !k.ok
      ? (alt?.kuenstler ?? null)
      : !kp
        ? NEU
        : zaehlung(
            zeilen(kuenstlerZeile, kp.artists).map((r) => [normalizeLine(r.artist_name), r.listen_count]),
            kp.to_ts,
            kp.artists.length,
            kp.total_artist_count,
          ),
    titel: s.ok
      ? new Map(songs.map(({ schluessel, title, artist }) => [schluessel, { title, artist }]))
      : (alt?.titel ?? new Map()),
    herzen: h.ok
      ? new Set(
          zeilen(herzZeile, h.data.feedback).map((f) =>
            songSchluessel(f.track_metadata.track_name, vonAngaben(f.track_metadata)[0]!),
          ),
        )
      : (alt?.herzen ?? new Set<string>()),
    ok: s.ok && k.ok && h.ok,
  };
}

/** Verlauf ab `seit` (s; 0: die neuesten tausend) */
async function holeVerlauf(name: string, seit: number, opts: Opts): Promise<Gehoert[] | null> {
  const r = await frage(
    `/user/${encodeURIComponent(name)}/listens`,
    { count: SEITE, ...(seit ? { min_ts: seit } : {}) },
    verlaufSchema,
    opts,
  );
  return r.ok ? zeilen(verlaufZeile, r.data.payload.listens).map(gehoertAus) : null;
}

async function holeKonto(name: string, alt: Konto | null, opts: Opts, jetzt: number): Promise<{ konto: Konto; ok: boolean }> {
  const neu = !alt || !alt.songs || !alt.kuenstler || jetzt - alt.statistikUm >= STATISTIK_GILT_MS;
  const statistik = neu ? await holeStatistik(name, alt, opts) : { ...alt, ok: true };
  // so weit muss der Verlauf zurückreichen: eine Woche, und bis zum Ende der Statistik
  const woche = Math.floor(jetzt / 1000) - WOCHE_S;
  const ab = Math.min(woche, statistik.songs?.bis ?? woche, statistik.kuenstler?.bis ?? woche);
  // reicht der bisherige Verlauf so weit zurück, genügt, was seither dazukam
  const juengster = alt && alt.verlaufAb <= ab ? alt.verlauf[0]?.um : undefined;
  const verlauf = await holeVerlauf(name, juengster ? Math.max(ab, juengster - UEBERLAPP_S) : ab, opts);
  const doppelt = new Set<string>();
  const zusammen = [...(verlauf ?? []), ...(alt?.verlauf ?? [])]
    .filter((g) => g.um > ab)
    .filter((g) => {
      const id = `${g.um} ${g.titel}`;
      return !doppelt.has(id) && !!doppelt.add(id);
    })
    .sort((a, b) => b.um - a.um);
  // ohne Statistik zählt allein der Verlauf – hat er mehr als tausend Einträge, fehlt der Anfang
  const unvollstaendig = ab === 0 && zusammen.length >= SEITE;
  const lueckenlos = (z: Zaehlung | null) => (z === NEU && unvollstaendig ? { ...z, alle: false } : z);
  return {
    konto: {
      name,
      songs: lueckenlos(statistik.songs),
      kuenstler: lueckenlos(statistik.kuenstler),
      titel: statistik.titel,
      herzen: statistik.herzen,
      verlauf: zusammen,
      verlaufAb: verlauf ? ab : (alt?.verlaufAb ?? ab),
      statistikUm: neu && statistik.ok ? jetzt : (alt?.statistikUm ?? 0),
      verlaufUm: verlauf ? jetzt : (alt?.verlaufUm ?? 0),
    },
    ok: statistik.ok && !!verlauf,
  };
}

let stand: { name: string; konto: Konto | null; laeuft?: Promise<Konto | null>; sperreBis: number } | null = null;

/** Stand des Kontos, höchstens eine knappe Minute alt; nach Fehlern der letzte bekannte (oder `null`). Wirft nie. */
export function listenbrainzKonto(name: string, opts: Opts = {}): Promise<Konto | null> {
  if (!name) return Promise.resolve(null);
  const jetzt = opts.jetzt ?? Date.now();
  if (stand?.name !== name) stand = { name, konto: null, sperreBis: 0 };
  const s = stand;
  if (s.laeuft) return s.laeuft;
  if (jetzt < s.sperreBis || (s.konto && jetzt - s.konto.verlaufUm < VERLAUF_GILT_MS)) return Promise.resolve(s.konto);
  s.laeuft = holeKonto(name, s.konto, opts, jetzt)
    .then(({ konto, ok }) => {
      if (!ok) s.sperreBis = jetzt + SPERRE_MS;
      return (s.konto = konto.verlaufUm || konto.songs ? konto : s.konto);
    })
    .catch(() => s.konto)
    .finally(() => (s.laeuft = undefined));
  return s.laeuft;
}

/** wie `listenbrainzKonto`, aber ein Song wartet nicht lange: dann gilt der letzte Stand */
export function kontoFuerSong(name: string, geduldMs = GEDULD_MS): Promise<Konto | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const genug = new Promise<Konto | null>((fertig) => {
    timer = setTimeout(() => fertig(stand?.name === name ? stand.konto : null), geduldMs);
  });
  return Promise.race([listenbrainzKonto(name), genug]).finally(() => clearTimeout(timer));
}

// --- Auswertung --------------------------------------------------------------------------------------------------

/** Statistik plus alles, was danach gehört wurde */
function gezaehlt(z: Zaehlung | null, k: Konto, schluessel: (g: Gehoert) => string[]): Map<string, number> {
  const m = new Map(z?.zahlen);
  if (z) for (const g of k.verlauf) if (g.um > z.bis) for (const s of schluessel(g)) m.set(s, (m.get(s) ?? 0) + 1);
  return m;
}
const alsSong = (g: Gehoert) => [songSchluessel(g.titel, g.kuenstler[0]!)];

/** Eine Zahl nur, wenn sie stimmt: fehlt der Song in einer unvollständigen Statistik, ist sie unbekannt (nicht 0) */
const zahl = (z: Zaehlung | null, m: Map<string, number>, s: string) =>
  !z ? undefined : z.alle ? (m.get(s) ?? 0) : z.zahlen.has(s) ? m.get(s) : undefined;

/** Hörzahlen und Herz eines Songs zu den übrigen Angaben; kennt Last.fm mehr, gilt dessen Zahl */
export function mitListenbrainz(
  user: UserInfo,
  song: { title: string; artists: ReadonlyArray<{ id: string; name: string }> },
  k: Konto | null,
): UserInfo {
  if (!k) return user;
  const out: UserInfo = { ...user, artists: { ...user.artists } };
  const mehr = (a: number | undefined, b: number | undefined) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));
  const s = songSchluessel(song.title, song.artists[0]?.name ?? "");
  const songs = gezaehlt(k.songs, k, alsSong);
  const plays = mehr(user.trackPlays, zahl(k.songs, songs, s));
  if (plays !== undefined) out.trackPlays = plays;
  const n = songs.get(s) ?? 0;
  if (out.topRank === undefined && n >= TOP_AB && k.songs && (k.songs.alle || k.songs.zahlen.has(s))) {
    const platz = 1 + [...songs.values()].filter((v) => v > n).length;
    if (platz <= TOP_TRACKS) out.topRank = platz;
  }
  if (k.herzen.has(s)) out.lovedOnListenbrainz = true;
  const kuenstler = gezaehlt(k.kuenstler, k, (g) => g.kuenstler.map(normalizeLine));
  for (const a of song.artists) {
    const p = mehr(user.artists[a.id]?.plays, zahl(k.kuenstler, kuenstler, normalizeLine(a.name)));
    if (p !== undefined) out.artists[a.id] = { ...user.artists[a.id], plays: p };
  }
  return out;
}

/**
 * Vorschläge ohne Künstler, die du schon hörst (deine ganze Hörhistorie, nicht nur Spotifys letzte 50 Songs) – die ersten `max`.
 * Kennst du alle, bleibt die Liste leer: lieber kein Vorschlag als ein falscher.
 */
export function nochNeu<T extends { name: string }>(liste: readonly T[], k: Konto | null, max: number): T[] {
  const plays = k ? gezaehlt(k.kuenstler, k, (g) => g.kuenstler.map(normalizeLine)) : null;
  return liste.filter((a) => (plays?.get(normalizeLine(a.name)) ?? 0) < BEKANNT_AB).slice(0, max);
}

/** Deine meistgehörten Songs, häufigste zuerst; einmal Gehörtes zählt nicht dazu */
export function meistgehoert(k: Konto, max: number): SongName[] {
  const titel = new Map([
    ...k.verlauf.map((g) => [alsSong(g)[0]!, { title: g.titel, artist: g.kuenstler[0]! }] as const),
    ...k.titel,
  ]);
  return [...gezaehlt(k.songs, k, alsSong)]
    .filter(([s, n]) => n > 1 && titel.has(s))
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([s]) => titel.get(s)!);
}

/** Zuletzt gehört, neueste zuerst */
export const kontoVerlauf = (k: Konto, max = 10): RecentTrack[] =>
  k.verlauf.slice(0, max).map((g) => ({
    title: g.titel,
    artist: g.anzeige,
    album: g.album,
    imageUrl: g.bild,
    playedAt: g.um,
    nowPlaying: false,
    loved: k.herzen.has(alsSong(g)[0]!),
  }));

/** Ist der Verlauf aus ListenBrainz so aktuell wie der andere? Sonst ist dort Spotify nicht verbunden, oder es hinkt nach. */
export const frischer = (eigene: readonly RecentTrack[], andere: readonly RecentTrack[]): boolean =>
  eigene.length > 0 && (eigene[0]!.playedAt ?? 0) >= Math.max(0, ...andere.map((t) => t.playedAt ?? 0)) - NACHZUEGLER_S;

/** Meistgehörte Künstler der letzten sieben Tage (je Song der erste) */
export function kontoWoche(k: Konto, jetzt: number, max = 5): WeekStats["top"] {
  const ab = jetzt / 1000 - WOCHE_S;
  const plays = new Map<string, { name: string; plays: number }>();
  for (const g of k.verlauf) {
    if (g.um < ab) continue;
    const name = g.kuenstler[0]!;
    const e = plays.get(normalizeLine(name)) ?? { name, plays: 0 };
    plays.set(normalizeLine(name), { ...e, plays: e.plays + 1 });
  }
  return [...plays.values()].sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name)).slice(0, max);
}
