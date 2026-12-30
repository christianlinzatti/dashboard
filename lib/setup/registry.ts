/**
 * Ein Register für alles, was das Dashboard von außen braucht – Quellen (externe Dienste), Funktionen und
 * Umgebungsvariablen. Daraus entstehen an einer Stelle:
 *
 * - die Adressen der Provider (`sourceUrl`, lib/setup/sources.ts) – keine verstreuten Basis-URLs mehr
 * - die Einrichtungs-Diagnose (`setupStatus`): /api/health, Debug-Panel und /debug sagen, welche Funktion läuft,
 *   welche Variable fehlt und wo es in der Anleitung steht
 * - `.env.example` und die Konfigurationstabelle in der README (`npm run docs:setup`; ein Test hält beide aktuell)
 *
 * Bewusst ohne Werte: Das Register kennt nur Namen und darf auch im Browser geladen werden.
 */

export const features = [
  "spotify",
  "cache",
  "lyrics",
  "canvas",
  "info",
  "persoenlich",
  "konzerte",
  "regie",
  "tempo",
  "wetter",
  "alexa",
  "bridge",
  "push",
] as const;
type FeatureId = (typeof features)[number];

/** Art einer Variable: Pflicht für den Betrieb, für Produktion empfohlen, optionale Erweiterung, Schalter mit Standard */
type EnvKind = "pflicht" | "empfohlen" | "optional" | "schalter";

type EnvDef = {
  key: string;
  feature: FeatureId;
  kind: EnvKind;
  /** Geheimnis (Schlüssel, Token) – erscheint nie in Antworten oder Protokollen */
  secret: boolean;
  /** was die Variable bewirkt (Anleitung, .env.example) */
  description: string;
  /** Wert in .env.example (sonst leer) */
  example?: string;
};

type FeatureDef = {
  id: FeatureId;
  label: string;
  /** Anker in der README */
  docs: string;
  /** Voraussetzung: eine der Gruppen muss vollständig gesetzt sein (leer = läuft immer) */
  needs: readonly (readonly string[])[];
  /** ohne Voraussetzung: kein Betrieb (Pflicht) bzw. nur Komfort fehlt */
  essential: boolean;
  /** abschaltbar: Variable = "0" schaltet die Funktion aus */
  off?: string;
  /** was ohne Einrichtung passiert */
  without: string;
};

export type SourceDef = {
  id: string;
  label: string;
  feature: FeatureId;
  /** Basisadresse der Schnittstelle (ohne Schrägstrich am Ende) */
  base: string;
  /** so lange darf eine Anfrage höchstens dauern */
  timeoutMs: number;
  /** braucht einen Schlüssel aus dieser Variable (sonst offen) */
  key?: string;
};

export const FEATURES: Record<FeatureId, FeatureDef> = {
  spotify: {
    id: "spotify",
    label: "Spotify-Anmeldung",
    docs: "#spotify-einrichten",
    needs: [["SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET", "SESSION_SECRET"]],
    essential: true,
    without: "keine Anmeldung möglich – nur Demos",
  },
  cache: {
    id: "cache",
    label: "Server-Cache (Upstash Redis)",
    docs: "#cache-upstash-redis--in-produktion-pflicht",
    needs: [
      ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
    ],
    essential: true,
    without: "nur Arbeitsspeicher einer Server-Instanz – in Produktion gehen Einstellungen und Alexa-Stand verloren",
  },
  lyrics: {
    id: "lyrics",
    label: "Lyrics",
    docs: "#schnellstart",
    needs: [],
    essential: false,
    without: "LRCLIB, NetEase und Musixmatch laufen ohne Schlüssel",
  },
  canvas: {
    id: "canvas",
    label: "Spotify Canvas und Color-Lyrics",
    docs: "#spotify-einrichten",
    needs: [["SPOTIFY_SP_DC", "SPOTIFY_TOTP_SECRET"]],
    essential: false,
    without: "keine Canvas-Videos und keine Lyrics von Spotify",
  },
  info: {
    id: "info",
    label: "Band-Infos und Fotos",
    docs: "#betrieb-und-ausfallsicherheit",
    needs: [],
    essential: false,
    without: "MusicBrainz, ListenBrainz, Wikipedia, Commons und TheAudioDB laufen ohne Schlüssel",
  },
  persoenlich: {
    id: "persoenlich",
    label: "Last.fm (optional, Pro-Konto: Hörzahlen)",
    docs: "#schnellstart",
    needs: [["LASTFM_API_KEY", "LASTFM_USER"]],
    essential: false,
    without:
      "zuletzt gehört, Woche und ähnliche Künstler kommen von Spotify und Deezer; Hörzahlen gibt es kostenlos mit einem ListenBrainz-Konto (/einstellungen)",
  },
  konzerte: {
    id: "konzerte",
    label: "Konzerte",
    docs: "#schnellstart",
    needs: [],
    essential: false,
    without: "oeticket und Eventim (über die Pi-Bridge) laufen ohne Schlüssel",
  },
  regie: {
    id: "regie",
    label: "KI-Regie",
    docs: "#schnellstart",
    needs: [["ANTHROPIC_API_KEY"], ["OPENAI_API_KEY"]],
    essential: false,
    without: "Show nach eingebauten Regeln",
  },
  tempo: {
    id: "tempo",
    label: "Tempo-Startwert (Deezer, ReccoBeats), „Neu für dich“ und Playlists (Deezer)",
    docs: "#schnellstart",
    needs: [],
    essential: false,
    without: "läuft ohne Schlüssel",
  },
  wetter: {
    id: "wetter",
    label: "Echtes Wetter auf Freiluftbühnen (Open-Meteo)",
    docs: "#schnellstart",
    needs: [],
    essential: false,
    without: "läuft ohne Schlüssel; Ort aus /einstellungen bzw. HOME_LAT und HOME_LON",
  },
  alexa: {
    id: "alexa",
    label: "Alexa-Skill",
    docs: "#schnellstart",
    needs: [["ALEXA_SKILL_ID"]],
    essential: false,
    without: "Alexa-Anfragen werden abgelehnt",
  },
  bridge: {
    id: "bridge",
    label: "Pi-Bridge (Lampen, Bildschirm, Eventim)",
    docs: "#raspberry-pi-kiosk",
    needs: [],
    essential: false,
    without: "Standardadresse ws://127.0.0.1:8787",
  },
  push: {
    id: "push",
    label: "Push-Benachrichtigungen (Konzerte)",
    docs: "#push-benachrichtigungen",
    needs: [["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "CRON_SECRET"]],
    essential: false,
    without: "Konzert-Erinnerungen nur, solange Dashboard oder Konzertkalender offen sind",
  },
};

export const ENV: readonly EnvDef[] = [
  // Spotify
  {
    key: "SPOTIFY_CLIENT_ID",
    feature: "spotify",
    kind: "pflicht",
    secret: false,
    description: "Client-ID der Spotify-Developer-App",
  },
  {
    key: "SPOTIFY_CLIENT_SECRET",
    feature: "spotify",
    kind: "pflicht",
    secret: true,
    description: "Client-Secret der Spotify-Developer-App",
  },
  {
    key: "SESSION_SECRET",
    feature: "spotify",
    kind: "pflicht",
    secret: true,
    description: "Zufälliger Schlüssel (mind. 32 Zeichen) zum Verschlüsseln von Session-Cookie und Gäste-Links",
  },
  {
    key: "SPOTIFY_REDIRECT_URI",
    feature: "spotify",
    kind: "optional",
    secret: false,
    description: "feste Callback-URL (Standard: <aktuelle Domain>/api/auth/callback)",
  },
  {
    key: "ALLOWED_SPOTIFY_USERS",
    feature: "spotify",
    kind: "empfohlen",
    secret: false,
    description:
      "Kommagetrennte Spotify-User-IDs, die das Dashboard nutzen dürfen (in Produktion nötig: leer = keine neue Anmeldung; lokal leer = alle)",
  },
  // Cache
  {
    key: "UPSTASH_REDIS_REST_URL",
    feature: "cache",
    kind: "empfohlen",
    secret: false,
    description: "Upstash Redis REST-Adresse (oder KV_REST_API_URL vom Vercel-Marketplace)",
  },
  {
    key: "UPSTASH_REDIS_REST_TOKEN",
    feature: "cache",
    kind: "empfohlen",
    secret: true,
    description: "Upstash Redis REST-Token (oder KV_REST_API_TOKEN)",
  },
  {
    key: "KV_REST_API_URL",
    feature: "cache",
    kind: "optional",
    secret: false,
    description: "vom Vercel-Marketplace gesetzt – gleichwertig zu UPSTASH_REDIS_REST_URL",
  },
  {
    key: "KV_REST_API_TOKEN",
    feature: "cache",
    kind: "optional",
    secret: true,
    description: "vom Vercel-Marketplace gesetzt – gleichwertig zu UPSTASH_REDIS_REST_TOKEN",
  },
  // Lyrics und Canvas
  {
    key: "LYRICS_PROVIDERS",
    feature: "lyrics",
    kind: "schalter",
    secret: false,
    description: "Lyrics-Quellen (Reihenfolge egal, Ranking: Wort-Sync vor Zeilen-Sync); nicht eingerichtete werden übersprungen",
    example: "better-lyrics,musixmatch-desktop,spotify-color,netease,lrclib",
  },
  {
    key: "BETTER_LYRICS_API_KEY",
    feature: "lyrics",
    kind: "optional",
    secret: true,
    description: "Better Lyrics (lyrics-api.boidu.dev) – ohne Key nur bereits gecachte Songs",
  },
  {
    key: "SPOTIFY_SP_DC",
    feature: "canvas",
    kind: "optional",
    secret: true,
    description: "sp_dc-Cookie aus open.spotify.com – schaltet Spotify Color-Lyrics und Canvas frei",
  },
  {
    key: "SPOTIFY_TOTP_SECRET",
    feature: "canvas",
    kind: "optional",
    secret: true,
    description: "TOTP-Secret (Zahlenfolge als JSON-Array) – ändert Spotify regelmäßig",
  },
  { key: "SPOTIFY_TOTP_VERSION", feature: "canvas", kind: "optional", secret: false, description: "Version des TOTP-Secrets" },
  // Infos
  {
    key: "INFO_CONTACT",
    feature: "info",
    kind: "empfohlen",
    secret: false,
    description: "Kontakt (z. B. E-Mail) im User-Agent für MusicBrainz/Wikimedia – weniger Drosselung",
  },
  {
    key: "THEAUDIODB_API_KEY",
    feature: "info",
    kind: "optional",
    secret: true,
    description: "TheAudioDB: leer = öffentlicher Test-Key; eigener Key für mehr Anfragen; 0 = aus",
  },
  {
    key: "GENIUS_ACCESS_TOKEN",
    feature: "info",
    kind: "optional",
    secret: true,
    description: "Genius Client Access Token – Trivia: Produzenten, Songwriter, Samples",
  },
  {
    key: "DISCOGS_TOKEN",
    feature: "info",
    kind: "optional",
    secret: true,
    description:
      "Discogs-Zugangstoken (discogs.com → Settings → Developers) – Mitwirkende, Musiker, Studios und Remixe im Fakten-Ticker",
  },
  {
    key: "FLICKR_API_KEY",
    feature: "info",
    kind: "optional",
    secret: true,
    description: "Flickr: Konzertfotos (neue Keys nur für Pro-Konten)",
  },
  // Persönliches
  {
    key: "LASTFM_API_KEY",
    feature: "persoenlich",
    kind: "optional",
    secret: true,
    description: "Last.fm API-Key (zuletzt gehört, Hörzahlen, ähnliche Künstler, Charts im Fakten-Ticker)",
  },
  { key: "LASTFM_USER", feature: "persoenlich", kind: "optional", secret: false, description: "Last.fm-Benutzername" },
  // Konzerte
  {
    key: "OETICKET",
    feature: "konzerte",
    kind: "schalter",
    secret: false,
    description: "oeticket als Konzertquelle (ohne Key); 0 = aus",
    example: "1",
  },
  {
    key: "EVENTIM_DE",
    feature: "konzerte",
    kind: "schalter",
    secret: false,
    description: "Eventim Deutschland über die Pi-Bridge (ohne Key); 0 = aus",
    example: "1",
  },
  { key: "TICKETMASTER_API_KEY", feature: "konzerte", kind: "optional", secret: true, description: "Ticketmaster Discovery API" },
  {
    key: "BANDSINTOWN_APP_ID",
    feature: "konzerte",
    kind: "optional",
    secret: true,
    description: "Bandsintown (App-IDs nur für Künstler und Partner – sonst leer lassen)",
  },
  {
    key: "SETLISTFM_API_KEY",
    feature: "konzerte",
    kind: "optional",
    secret: true,
    description: "setlist.fm: „Zuletzt live … dieser Song war dabei“, Live-Wissen (Finale-Song, Fan-Liebling, Rarität)",
  },
  {
    key: "HOME_LOCATION",
    feature: "konzerte",
    kind: "schalter",
    secret: false,
    description: "Heimatort für „Konzerte in deiner Nähe“ (in /einstellungen je Konto änderbar)",
    example: "Wien",
  },
  {
    key: "HOME_LAT",
    feature: "konzerte",
    kind: "schalter",
    secret: false,
    description: "Breitengrad des Heimatorts",
    example: "48.2082",
  },
  {
    key: "HOME_LON",
    feature: "konzerte",
    kind: "schalter",
    secret: false,
    description: "Längengrad des Heimatorts",
    example: "16.3738",
  },
  {
    key: "CONCERT_RADIUS_KM",
    feature: "konzerte",
    kind: "schalter",
    secret: false,
    description: "Umkreis in km",
    example: "200",
  },
  {
    key: "CONCERT_GEOCODING",
    feature: "konzerte",
    kind: "schalter",
    secret: false,
    description: "Orte ohne Koordinaten über OpenStreetMap verorten; 0 = aus",
    example: "1",
  },
  // Push
  {
    key: "VAPID_PUBLIC_KEY",
    feature: "push",
    kind: "optional",
    secret: false,
    description: "Öffentlicher VAPID-Schlüssel für Web-Push (erzeugen: npx web-push generate-vapid-keys)",
  },
  {
    key: "VAPID_PRIVATE_KEY",
    feature: "push",
    kind: "optional",
    secret: true,
    description: "Privater VAPID-Schlüssel für Web-Push",
  },
  {
    key: "VAPID_SUBJECT",
    feature: "push",
    kind: "optional",
    secret: false,
    description: "Kontakt für die Push-Dienste (mailto: oder https:)",
    example: "mailto:du@example.com",
  },
  {
    key: "CRON_SECRET",
    feature: "push",
    kind: "optional",
    secret: true,
    description: "Geheimnis für den geplanten Lauf /api/cron/konzerte (Vercel Cron schickt es selbst mit)",
  },
  {
    key: "APP_TIMEZONE",
    feature: "push",
    kind: "optional",
    secret: false,
    description: "Zeitzone der Konzerttermine für Push und Kalender-Abo (Standard Europe/Vienna)",
    example: "Europe/Vienna",
  },
  // Regie
  {
    key: "ANTHROPIC_API_KEY",
    feature: "regie",
    kind: "optional",
    secret: true,
    description: "Claude schreibt je Song eine Regieanweisung (console.anthropic.com → API Keys)",
  },
  {
    key: "OPENAI_API_KEY",
    feature: "regie",
    kind: "optional",
    secret: true,
    description: "alternativ OpenAI (genutzt, wenn kein ANTHROPIC_API_KEY gesetzt ist)",
  },
  {
    key: "SHOW_AI_PROVIDER",
    feature: "regie",
    kind: "optional",
    secret: false,
    description: "Anbieter fest wählen, wenn beide Schlüssel gesetzt sind: anthropic | openai",
  },
  {
    key: "SHOW_AI_MODEL",
    feature: "regie",
    kind: "optional",
    secret: false,
    description: "Modell für die Regie (leer = Standard des Anbieters)",
  },
  // Alexa, Bridge
  {
    key: "ALEXA_SKILL_ID",
    feature: "alexa",
    kind: "optional",
    secret: false,
    description: "Skill-ID des Alexa-Skills (alexa/README.md)",
  },
  {
    key: "ALEXA_SPOTIFY_USER",
    feature: "alexa",
    kind: "optional",
    secret: false,
    description: "Spotify-User für Alexa (Standard: erster Eintrag in ALLOWED_SPOTIFY_USERS)",
  },
  {
    key: "NEXT_PUBLIC_BRIDGE_URL",
    feature: "bridge",
    kind: "optional",
    secret: false,
    description: "Adresse der Pi-Bridge (Standard ws://127.0.0.1:8787)",
  },
];

/** Externe Dienste: Basisadresse, Zeitlimit, Funktion, ggf. Schlüssel */
export const SOURCES = {
  spotifyApi: {
    id: "spotifyApi",
    label: "Spotify Web API",
    feature: "spotify",
    base: "https://api.spotify.com/v1",
    timeoutMs: 8000,
  },
  spotifyAccounts: {
    id: "spotifyAccounts",
    label: "Spotify Accounts",
    feature: "spotify",
    base: "https://accounts.spotify.com",
    timeoutMs: 8000,
  },
  spotifyWeb: {
    id: "spotifyWeb",
    label: "Spotify Web-Player",
    feature: "canvas",
    base: "https://open.spotify.com",
    timeoutMs: 6000,
    key: "SPOTIFY_SP_DC",
  },
  spotifyClient: {
    id: "spotifyClient",
    label: "Spotify spclient",
    feature: "canvas",
    base: "https://spclient.wg.spotify.com",
    timeoutMs: 6000,
    key: "SPOTIFY_SP_DC",
  },
  lrclib: { id: "lrclib", label: "LRCLIB", feature: "lyrics", base: "https://lrclib.net/api", timeoutMs: 6000 },
  betterLyrics: {
    id: "betterLyrics",
    label: "Better Lyrics",
    feature: "lyrics",
    base: "https://lyrics-api.boidu.dev",
    timeoutMs: 6000,
  },
  musixmatch: {
    id: "musixmatch",
    label: "Musixmatch Desktop",
    feature: "lyrics",
    base: "https://apic-desktop.musixmatch.com/ws/1.1",
    timeoutMs: 6000,
  },
  netease: { id: "netease", label: "NetEase", feature: "lyrics", base: "https://music.163.com/api", timeoutMs: 6000 },
  musicbrainz: {
    id: "musicbrainz",
    label: "MusicBrainz",
    feature: "info",
    base: "https://musicbrainz.org/ws/2",
    timeoutMs: 8000,
  },
  wikidata: { id: "wikidata", label: "Wikidata", feature: "info", base: "https://www.wikidata.org", timeoutMs: 8000 },
  wikipediaDe: { id: "wikipediaDe", label: "Wikipedia (de)", feature: "info", base: "https://de.wikipedia.org", timeoutMs: 8000 },
  wikipediaEn: { id: "wikipediaEn", label: "Wikipedia (en)", feature: "info", base: "https://en.wikipedia.org", timeoutMs: 8000 },
  commons: { id: "commons", label: "Wikimedia Commons", feature: "info", base: "https://commons.wikimedia.org", timeoutMs: 8000 },
  theaudiodb: {
    id: "theaudiodb",
    label: "TheAudioDB",
    feature: "info",
    base: "https://www.theaudiodb.com/api/v1/json",
    timeoutMs: 6000,
  },
  genius: {
    id: "genius",
    label: "Genius",
    feature: "info",
    base: "https://api.genius.com",
    timeoutMs: 6000,
    key: "GENIUS_ACCESS_TOKEN",
  },
  discogs: {
    id: "discogs",
    label: "Discogs",
    feature: "info",
    base: "https://api.discogs.com",
    timeoutMs: 6000,
    key: "DISCOGS_TOKEN",
  },
  coverArtArchive: {
    id: "coverArtArchive",
    label: "Cover Art Archive",
    feature: "info",
    base: "https://coverartarchive.org",
    timeoutMs: 12_000,
  },
  flickr: {
    id: "flickr",
    label: "Flickr",
    feature: "info",
    base: "https://api.flickr.com/services/rest",
    timeoutMs: 6000,
    key: "FLICKR_API_KEY",
  },
  lastfm: {
    id: "lastfm",
    label: "Last.fm",
    feature: "persoenlich",
    base: "https://ws.audioscrobbler.com/2.0",
    timeoutMs: 6000,
    key: "LASTFM_API_KEY",
  },
  listenbrainz: {
    id: "listenbrainz",
    label: "ListenBrainz",
    feature: "info",
    base: "https://api.listenbrainz.org/1",
    timeoutMs: 8000,
  },
  deezer: { id: "deezer", label: "Deezer", feature: "tempo", base: "https://api.deezer.com", timeoutMs: 5000 },
  reccobeats: {
    id: "reccobeats",
    label: "ReccoBeats",
    feature: "tempo",
    base: "https://api.reccobeats.com/v1",
    timeoutMs: 4000,
  },
  openMeteo: {
    id: "openMeteo",
    label: "Open-Meteo",
    feature: "wetter",
    base: "https://api.open-meteo.com/v1",
    timeoutMs: 5000,
  },
  ticketmaster: {
    id: "ticketmaster",
    label: "Ticketmaster",
    feature: "konzerte",
    base: "https://app.ticketmaster.com/discovery/v2",
    timeoutMs: 8000,
    key: "TICKETMASTER_API_KEY",
  },
  bandsintown: {
    id: "bandsintown",
    label: "Bandsintown",
    feature: "konzerte",
    base: "https://rest.bandsintown.com",
    timeoutMs: 8000,
    key: "BANDSINTOWN_APP_ID",
  },
  setlistfm: {
    id: "setlistfm",
    label: "setlist.fm",
    feature: "konzerte",
    base: "https://api.setlist.fm/rest/1.0",
    timeoutMs: 8000,
    key: "SETLISTFM_API_KEY",
  },
  nominatim: {
    id: "nominatim",
    label: "OpenStreetMap Nominatim",
    feature: "konzerte",
    base: "https://nominatim.openstreetmap.org",
    timeoutMs: 8000,
  },
} as const satisfies Record<string, SourceDef>;
export type SourceId = keyof typeof SOURCES;

export type Env = Record<string, string | undefined>;

const has = (env: Env, key: string) => {
  const v = env[key];
  return typeof v === "string" && v.trim() !== "";
};

type FeatureStatus = {
  id: FeatureId;
  label: string;
  /** aktiv = eingerichtet bzw. ohne Einrichtung lauffähig; aus = abgeschaltet; fehlt = Voraussetzung nicht erfüllt */
  state: "aktiv" | "aus" | "fehlt";
  essential: boolean;
  /** fehlende Variablen der vollständigsten Gruppe (nur Namen) */
  missing: string[];
  /** gesetzte optionale Erweiterungen bzw. fehlende empfohlene Variablen */
  extras: { set: string[]; recommended: string[] };
  without: string;
  docs: string;
};

/**
 * Einrichtungsstand je Funktion aus den Umgebungsvariablen (nur „gesetzt“/„nicht gesetzt“, nie Werte). Grundlage für
 * /api/health, Debug-Panel und /debug – dieselbe Logik wie in der Anleitung beschrieben.
 */
export function setupStatus(env: Env): FeatureStatus[] {
  return features.map((id) => {
    const f = FEATURES[id];
    const vars = ENV.filter((e) => e.feature === id);
    const groups = f.needs.map((g) => g.filter((k) => !has(env, k)));
    const satisfied = !f.needs.length || groups.some((g) => g.length === 0);
    const off = f.off ? env[f.off] === "0" : false;
    const sessionWeak = id === "spotify" && has(env, "SESSION_SECRET") && (env.SESSION_SECRET ?? "").length < 32;
    const missing = satisfied
      ? sessionWeak
        ? ["SESSION_SECRET (mind. 32 Zeichen)"]
        : []
      : ([...groups].sort((a, b) => a.length - b.length)[0] ?? []);
    return {
      id,
      label: f.label,
      state: off ? "aus" : satisfied && !sessionWeak ? "aktiv" : "fehlt",
      essential: f.essential,
      missing,
      extras: {
        set: vars.filter((e) => (e.kind === "optional" || e.kind === "empfohlen") && has(env, e.key)).map((e) => e.key),
        recommended: vars.filter((e) => e.kind === "empfohlen" && !has(env, e.key)).map((e) => e.key),
      },
      without: f.without,
      docs: f.docs,
    };
  });
}

/** `.env.example` aus dem Register (gruppiert nach Funktion, Beschreibung als Kommentar) */
export function envExample(): string {
  const out = [
    "# Erzeugt aus lib/setup/registry.ts (npm run docs:setup) – Beschreibung und Anleitung: README, Abschnitt „Konfiguration“",
  ];
  for (const id of features) {
    const vars = ENV.filter((e) => e.feature === id);
    if (!vars.length) continue;
    out.push("", `# --- ${FEATURES[id].label} ---`);
    for (const e of vars)
      out.push(
        `# ${e.description}${e.kind === "pflicht" ? " (Pflicht)" : e.kind === "empfohlen" ? " (empfohlen)" : ""}`,
        `${e.key}=${e.example ?? ""}`,
      );
  }
  return out.join("\n") + "\n";
}

export const SETUP_BEGIN = "<!-- setup:begin (erzeugt aus lib/setup/registry.ts – npm run docs:setup) -->";
export const SETUP_END = "<!-- setup:end -->";

/** Text für eine Markdown-Tabellenzelle: erst Backslashes, dann senkrechte Striche maskieren */
export const mdCell = (text: string) => text.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");

const KIND_LABEL: Record<EnvKind, string> = {
  pflicht: "Pflicht",
  empfohlen: "empfohlen",
  optional: "optional",
  schalter: "Schalter",
};

/** Konfigurationstabelle für die README (zwischen den Markierungen) */
export function setupTable(): string {
  const rows = [
    "| Funktion | Variable | Art | Wirkung |",
    "|---|---|---|---|",
    ...features.flatMap((id) =>
      ENV.filter((e) => e.feature === id).map(
        (e) =>
          `| [${FEATURES[id].label}](${FEATURES[id].docs}) | \`${e.key}\` | ${KIND_LABEL[e.kind]}${e.secret ? " 🔒" : ""} | ${mdCell(e.description)} |`,
      ),
    ),
  ];
  const sources = [
    "",
    "Externe Dienste (Adressen zentral in `SOURCES`, aufgerufen über `sourceUrl()`):",
    "",
    "| Dienst | Funktion | Adresse | Schlüssel |",
    "|---|---|---|---|",
    ...Object.values(SOURCES).map(
      (s: SourceDef) => `| ${s.label} | ${FEATURES[s.feature].label} | \`${s.base}\` | ${s.key ? `\`${s.key}\`` : "–"} |`,
    ),
  ];
  return [SETUP_BEGIN, ...rows, ...sources, SETUP_END].join("\n");
}
