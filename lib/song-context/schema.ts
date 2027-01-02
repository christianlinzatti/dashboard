import { z } from "zod";
import type { DynamikArt } from "@/lib/audio/live-dynamik";
import { originalSchema } from "@/lib/info/original-schema";
import { tickerFactSchema } from "@/lib/info/ticker";
import { lookOverrideSchema } from "@/lib/avatars/look-override";
import { storedBriefSchema } from "@/lib/show/brief";
import { memorySchema } from "@/lib/song-memory/memory";
import { echtesWetterSchema } from "@/lib/weather/schema";
import { INSTRUMENT_QUELLEN, INSTRUMENTE } from "./instrumente";
import { sectionSchema, klangSchema, SONGTYPEN, type SectionKind } from "@/lib/song-context/basis";

/**
 * Song-Kontext: der eine Ort mit allen Informationen zum aktuellen Song.
 * Quellen schreiben hinein, Anzeige- und Steuerungsmodule lesen nur daraus.
 * Siehe docs/KONZEPT.md, Abschnitt 4.1.
 */

export const SCHEMA_VERSION = 1 as const;

const sourceNames = [
  "spotify",
  "lyrics",
  "music",
  "info",
  "palette",
  "user",
  "concerts",
  "show",
  "tempo",
  "wetter",
  "discover",
  "booklet",
  "original",
] as const;
export type SourceName = (typeof sourceNames)[number];

const sourceStatusSchema = z.object({
  state: z.enum(["idle", "loading", "ok", "missing", "error"]),
  provider: z.string().optional(),
  detail: z.string().optional(),
  updatedAt: z.number().optional(),
});
export type SourceStatus = z.infer<typeof sourceStatusSchema>;

const imageSchema = z.object({
  url: z.string(),
  width: z.number().optional(),
  height: z.number().optional(),
});
export type Image = z.infer<typeof imageSchema>;

const syllableSchema = z.object({
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  text: z.string(),
});

const wordSchema = z.object({
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  text: z.string(),
  /** Silben mit eigenem Timing (z. B. „e|nough“) – die Füllung folgt dann Silbe für Silbe */
  syllables: z.array(syllableSchema).optional(),
});
export type LyricWord = z.infer<typeof wordSchema>;

const lineSchema = z.object({
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  text: z.string(),
  agent: z.string().optional(),
  words: z.array(wordSchema).optional(),
  /** Umschrift in lateinischer Schrift (z. B. Rōmaji), mit eigenem Wort-Timing, falls vorhanden */
  transliteration: z.object({ text: z.string(), words: z.array(wordSchema).optional() }).optional(),
  /** Übersetzung der Zeile (Text, ohne Timing) */
  translation: z.string().optional(),
  /** Hintergrund-/Harmoniestimme (TTML x-bg), mit eigenem Wort-Timing – singt die übrige Crew oder ihr eigener Sänger */
  background: z.object({ text: z.string(), words: z.array(wordSchema).optional(), agent: z.string().optional() }).optional(),
});
export type LyricLine = z.infer<typeof lineSchema>;

export const lyricsSchema = z.object({
  provider: z.string(),
  quality: z.enum(["word", "word-estimated", "line", "plain"]),
  lines: z.array(lineSchema),
  sections: z.array(sectionSchema),
  /** Sprache der Umschrift (z. B. „ja-Latn“) und der Übersetzung (z. B. „en-US“) */
  transliterationLang: z.string().optional(),
  translationLang: z.string().optional(),
  /** woher die Übersetzung kommt: mit dem Liedtext geliefert oder von der KI (deutsch, gekennzeichnet) */
  translationSource: z.enum(["quelle", "ki"]).optional(),
  /** Zuordnung Sänger-Kennung (z. B. TTML-Agent "v1") → Spotify-Artist-ID */
  singers: z.record(z.string(), z.string()).optional(),
  /** Agent-Kennungen, unter denen alle Sänger gemeinsam singen (Unisono, TTML type="group", z. B. "v1000") */
  together: z.array(z.string()).optional(),
});
export type Lyrics = z.infer<typeof lyricsSchema>;

export const artistSchema = z.object({
  spotifyId: z.string(),
  name: z.string(),
  role: z.enum(["main", "feature"]),
  mbid: z.string().optional(),
  genres: z.array(z.string()),
  images: z.array(imageSchema),
  avatarId: z.string(),
  color: z.string(),
});
export type Artist = z.infer<typeof artistSchema>;

const paletteSchema = z.object({
  dominant: z.string(),
  accent: z.string(),
  dark: z.string(),
  light: z.string(),
});
export type Palette = z.infer<typeof paletteSchema>;

const castMemberSchema = z.object({
  avatarId: z.string(),
  artistId: z.string().optional(),
  role: z.enum(["lead", "feature", "backup"]),
  position: z.number(),
  /** Outfit (lib/avatars/outfits.ts) und Farbe der Leuchtstreifen; ohne Angabe das Original des Modells */
  outfit: z.string().optional(),
  trim: z.string().optional(),
  /** Wünsche aus dem Avatar-Baukasten (Hut, Brille, Kopfhörer, Größe) */
  look: lookOverrideSchema.optional(),
});
export type CastMember = z.infer<typeof castMemberSchema>;

const photoSchema = imageSchema.extend({
  /** zu welchem Artist das Foto gehört (Spotify-ID) */
  artistId: z.string().optional(),
  credit: z.string(),
  license: z.string(),
  sourceUrl: z.string(),
  /** Herkunft (für Ranking und Quellenangabe) */
  source: z.enum(["commons", "theaudiodb", "flickr", "demo"]).optional(),
  /** photo = Foto, fanart = Bühnenbild 16:9 ohne Text, thumb = Porträt/quadratisch */
  kind: z.enum(["photo", "fanart", "thumb"]).optional(),
});

export type Photo = z.infer<typeof photoSchema>;

/** Teil eines Bilds, gemessen in Bildbreiten und -höhen (0–1) ab oben links */
const ausschnittSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  b: z.number().positive().max(1),
  h: z.number().positive().max(1),
});
export type Ausschnitt = z.infer<typeof ausschnittSchema>;

/** Foto aus dem Booklet des Albums (Cover Art Archive) und der Ausschnitt für die LED-Wand */
export const bookletBildSchema = z.object({ url: z.string(), ausschnitt: ausschnittSchema });
export type BookletBild = z.infer<typeof bookletBildSchema>;

export const infoSchema = z.object({
  artists: z.record(
    z.string(),
    z.object({
      name: z.string().optional(),
      summary: z.string(),
      wikiUrl: z.string(),
      lang: z.enum(["de", "en"]),
      facts: z.array(z.string()),
      /** Herkunft des Textes (Standard: Wikipedia) */
      textSource: z.enum(["wikipedia", "theaudiodb"]).optional(),
      /** Schriftzug (transparentes PNG, TheAudioDB) */
      logo: z.string().optional(),
    }),
  ),
  /** Song-Trivia (Genius): Produzenten, Songwriter, Samples; dazu der Wikipedia-Artikel zum Song, falls es einen gibt */
  song: z
    .object({
      trivia: z.array(z.string()),
      /** dieselben Fakten mit Kategorie (Ticker-Filter); ältere Stände haben sie nicht */
      facts: z.array(tickerFactSchema).optional(),
      url: z.string().optional(),
      /** Original einer Coverversion laut Genius (ohne Jahr) – Ersatz, wenn MusicBrainz nichts weiß */
      original: originalSchema.optional(),
      wiki: z.object({ text: z.string(), url: z.string(), lang: z.enum(["de", "en"]) }).optional(),
    })
    .optional(),
  photos: z.array(photoSchema),
  /**
   * Reichweite des Leads (bestimmt die Größe der Bühne): Hörer auf Last.fm, sonst Fans auf Deezer, sonst Hörer auf ListenBrainz; `chartRank` = Platz
   * des Songs in den weltweiten Deezer-Charts (Chart-Aufsteiger füllen die Halle)
   */
  reach: z
    .object({
      listeners: z.number().int().nonnegative().optional(),
      fans: z.number().int().nonnegative().optional(),
      listenbrainz: z.number().int().nonnegative().optional(),
      chartRank: z.number().int().min(1).max(500).optional(),
    })
    .optional(),
});

export type Info = z.infer<typeof infoSchema>;

/** So viele meistgehörte Songs (aller Zeiten) fragt der Server bei Last.fm ab; bis zu diesem Platz gibt es `topRank` */
export const TOP_TRACKS = 5;

/** Persönliches (Stufe 5): Likes, Follows, Hörstatistik. Unbekannte Werte fehlen. */
export const userSchema = z.object({
  /** Song in den Spotify-Lieblingssongs */
  trackSaved: z.boolean().optional(),
  /** Song auf Last.fm „geliebt“ */
  lovedOnLastfm: z.boolean().optional(),
  /** Song auf ListenBrainz mit Herz (nur im Browser, lib/personal/listenbrainz-konto.ts) */
  lovedOnListenbrainz: z.boolean().optional(),
  /** wie oft gehört (Last.fm, ListenBrainz) */
  trackPlays: z.number().int().nonnegative().optional(),
  /** Platz unter deinen meistgehörten Songs aller Zeiten (Last.fm, ListenBrainz; 1 = meistgehört); fehlt außerhalb der Spitze */
  topRank: z.number().int().min(1).max(TOP_TRACKS).optional(),
  /** ähnliche Künstler zum Lead (Last.fm), beste zuerst */
  similar: z.array(z.string().max(200)).max(5).optional(),
  artists: z.record(
    z.string(),
    z.object({ following: z.boolean().optional(), plays: z.number().int().nonnegative().optional() }),
  ),
});
export type UserInfo = z.infer<typeof userSchema>;

/** Magst du den Song? Gemerkt bei Spotify oder mit Herz auf Last.fm bzw. ListenBrainz */
export const magstDu = (u: UserInfo | null | undefined): boolean =>
  !!(u?.trackSaved || u?.lovedOnLastfm || u?.lovedOnListenbrainz);

/** „Neu für dich“: verwandter Künstler (Deezer), den du noch nicht kennst – Bild und ID von Spotify */
export const discoverArtistSchema = z.object({
  name: z.string().min(1).max(200),
  spotifyId: z
    .string()
    .regex(/^[A-Za-z0-9]{10,40}$/)
    .optional(),
  imageUrl: z.string().url().optional(),
  /** Fans bei Deezer */
  fans: z.number().int().nonnegative().optional(),
  deezerUrl: z.string().url().optional(),
  /** bis zu zwei Genres (Spotify) */
  genres: z.array(z.string().max(60)).max(2).optional(),
});
export type DiscoverArtist = z.infer<typeof discoverArtistSchema>;
/** Konzertseite: ähnlich wie deine Lieblingskünstler – zu welchen er passt */
export const similarArtistSchema = discoverArtistSchema.extend({ because: z.array(z.string().max(200)).max(3) });

/** Bevorstehendes Konzert (Stufe 5b), aus mehreren Quellen zusammengeführt. */
export const concertSchema = z.object({
  artistId: z.string(),
  artistName: z.string(),
  /** Datum JJJJ-MM-TT (Ortszeit) */
  date: z.string(),
  time: z.string().optional(),
  venue: z.string(),
  city: z.string(),
  country: z.string().optional(),
  distanceKm: z.number().optional(),
  /** Koordinaten des Veranstaltungsorts (für die Konzertkarte), auf ~100 m gerundet */
  lat: z.number().optional(),
  lon: z.number().optional(),
  ticketUrl: z.string().optional(),
  soldOut: z.boolean().optional(),
  /** Entfernung aus OpenStreetMap-Ortsdaten berechnet */
  geocoded: z.boolean().optional(),
  providers: z.array(z.string()),
});
export type Concert = z.infer<typeof concertSchema>;

/** Live-Statistik der letzten Konzerte (setlist.fm, bis zu 20): je Song (Schlüssel `liveSongKey`) gespielt, als letzter, in der Zugabe, zuletzt */
export const liveStatsSchema = z.object({
  shows: z.number().int().positive(),
  /** ältestes berücksichtigtes Konzert (JJJJ-MM-TT) */
  since: z.string(),
  songs: z.record(
    z.string(),
    z.object({
      n: z.number().int().positive(),
      last: z.number().int().nonnegative(),
      encore: z.number().int().nonnegative(),
      date: z.string().optional(),
      city: z.string().optional(),
    }),
  ),
});
export type LiveStats = z.infer<typeof liveStatsSchema>;

/** Zuletzt live gespielte Songs eines Artists (setlist.fm). */
export const setlistSchema = z.object({
  date: z.string(),
  city: z.string().optional(),
  tour: z.string().optional(),
  songs: z.array(z.string()),
  stats: liveStatsSchema.optional(),
});
export type Setlist = z.infer<typeof setlistSchema>;

/** Stammdaten: einmal pro Song, serverseitig aggregiert und gecacht. */
export const songStaticSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  trackKey: z.string(),
  track: z.object({
    spotifyId: z.string(),
    isrc: z.string().optional(),
    title: z.string(),
    durationMs: z.number().positive(),
    explicit: z.boolean(),
    releaseDate: z.string().optional(),
    isFeature: z.boolean(),
  }),
  artists: z.array(artistSchema).min(1),
  album: z.object({ name: z.string(), coverUrl: z.string(), palette: paletteSchema }),
  lyrics: lyricsSchema.optional(),
  music: z.object({
    bpmHint: z.number().optional(),
    /** Tempo laut Quelle aus dem Netz (Deezer, ReccoBeats), unabhängig vom Song-Gedächtnis (`tempoVorab`) */
    bpmNetz: z.number().optional(),
    /** gemessener Klang der Aufnahme (lib/music/reccobeats.ts) */
    klang: klangSchema.optional(),
    genres: z.array(z.string()),
    mood: z.enum(["ruhig", "mittel", "energetisch"]).optional(),
    /** Songtyp neben dem Genre (lib/song-context/charakter.ts); fehlt, wenn keiner passt */
    typ: z.enum(SONGTYPEN).optional(),
    /** wer auf der Aufnahme spielt und woher wir das wissen (lib/song-context/instrumente.ts) */
    instrumente: z.object({ liste: z.array(z.enum(INSTRUMENTE)), quelle: z.enum(INSTRUMENT_QUELLEN) }).optional(),
  }),
  /** Regieanweisung der KI für diesen Song (lib/show) */
  show: storedBriefSchema.optional(),
  /** Song-Gedächtnis: früher per Mikrofon gemessene Drops und Tempo (lib/song-memory) */
  memory: memorySchema.optional(),
  /** echtes Wetter am Heimatort zu Songbeginn (nur Live-Betrieb, lib/weather) */
  wetter: echtesWetterSchema.optional(),
  /** Tagesform: gleiche Regeln, anderer Zufall – derselbe Song sieht jeden Tag etwas anders aus (nur Live-Betrieb) */
  variant: z.string().optional(),
  info: infoSchema.optional(),
  /** Fotos aus dem Booklet des Albums (Cover Art Archive), in der Reihenfolge des Hefts */
  booklet: z.array(bookletBildSchema).max(12).optional(),
  /** Original einer Coverversion; `abMs`: Songzeit, zu der es bekannt wurde – die Tafel kommt erst danach */
  original: originalSchema.extend({ abMs: z.number().nonnegative() }).optional(),
  user: userSchema.optional(),
  /** verwandte Künstler, die du noch nicht kennst (leer: keine gefunden) */
  discover: z.array(discoverArtistSchema).max(3).optional(),
  concerts: z.array(concertSchema).optional(),
  setlists: z.record(z.string(), setlistSchema).optional(),
  /** Bereich, für den „in deiner Nähe“ gilt (Heimatort und Umkreis) */
  concertArea: z.object({ name: z.string(), radiusKm: z.number().positive() }).optional(),
  cast: z.array(castMemberSchema),
  status: z.partialRecord(z.enum(sourceNames), sourceStatusSchema),
});
export type SongStatic = z.infer<typeof songStaticSchema>;

/** Wiedergabe: aus Spotify-Polling, Songzeit wird lokal interpoliert. */
export type Playback = {
  isPlaying: boolean;
  /** Songzeit zum Zeitpunkt `updatedAt` (performance.now()-Basis) */
  positionMs: number;
  updatedAt: number;
  /** Manuelle Verschiebung der Lyrics in ms (+ = Lyrics später) */
  offsetMs: number;
  device?: string;
  volume?: number;
  /** Playlist oder Album, aus dem gespielt wird (Spotify-URI) – daraus lädt das Programm (lib/playlists/programm.ts) */
  kontext?: string;
};

/** Zustand der Mikrofon-Analyse. */
export type MicState = "aus" | "startet" | "aktiv" | "verweigert" | "nicht-verfuegbar" | "fehler";

/** Live-Analyse aus dem Mikrofon (pro Frame). */
export type Live = {
  /** Tempo für die Tanz-Planung (Startwert, nach Einrasten gemessen) */
  bpm: number;
  /** true, sobald das Tempo per Mikrofon stabil gemessen wurde */
  tempoLocked: boolean;
  /** aktuell gemessenes (noch ungefiltertes) Tempo */
  bpmMeasured: number;
  bpmConfidence: number;
  /** Mikrofon: noch zu wenig vom Song gehört, um über den Schlag etwas zu sagen */
  horcht: boolean;
  /** 0..1 innerhalb des aktuellen Schlags */
  beatPhase: number;
  beatCount: number;
  /** Songzeit (ms) eines Schlags – Raster für die Tanz-Synchronisation; null, bis er sicher zu hören ist (lib/audio/schlag-ohr.ts) oder das
   * Song-Gedächtnis ihn bestätigt kennt */
  gridAnchorMs: number | null;
  /** Schlag aus dem Song-Gedächtnis (lib/song-memory/raster.ts): schon bestätigt? `danebenMs`: so weit lag er neben dem gehörten */
  gemerkterSchlag: { sicher: boolean; danebenMs: number | null } | null;
  /** Songzeit (ms) des letzten erkannten Drops */
  lastDropMs: number | null;
  /** Songzeit (ms), seit der gerade ein Break läuft (Energie bricht weg) – null außerhalb */
  pauseStartMs: number | null;
  /** … und bis wann der letzte lief (die Musik kam zurück; aus einem Breakdown heraus nicht) */
  pauseEndMs: number | null;
  /**
   * Live-Dynamik (lib/audio/live-dynamik.ts): Breakdown, A cappella, Solo – von wann bis wann (Songzeit, null = läuft);
   * `aus`: ging direkt aus dieser Art hervor (`vonMs`: Beginn der ganzen Stelle). null = noch nichts davon gehört
   */
  dynamik: { art: DynamikArt; seitMs: number; bisMs: number | null; aus?: DynamikArt; vonMs?: number } | null;
  /** Songzeit (ms) des letzten gehörten Fills */
  fillMs: number | null;
  energy: number;
  /** Sub-Bass, Bass, Low-Mid, Mid, High, Air – jeweils 0..1 relativ */
  bands: number[];
  /** Stimm-Aktivität 0..1 */
  vocal: number;
  /** Songzeit (ms) des letzten gehörten Schlags je Trommel (Mikrofon) */
  drums: {
    kick: number | null;
    snare: number | null;
    hat: number | null;
    tom: number | null;
    floor: number | null;
    ride: number | null;
    crash: number | null;
    /** offene Hi-Hat (Songzeit des Schlags) */
    hatOpen: number | null;
    /** Beginn des laufenden (oder letzten) Snare-Wirbels – Songzeit; gilt, solange `snare` dicht folgt */
    snareRoll?: number | null;
  };
  /** Applaus im Raum 0..1 (Mikrofon: breites Rauschen über der Stille, s. lib/audio/applause.ts) */
  roomApplause: number;
  /** Klangfarbe (dB, Mitten und Höhen gegen Tiefen; Mikrofon) – im Duell: wer gerade spielt (lib/stage/duell.ts) */
  klang: number;
  micActive: boolean;
  micState: MicState;
};

/** Aus Stammdaten + Songzeit abgeleitete Werte. */
export type Derived = {
  /** Index der zuletzt begonnenen Zeile (-1 = noch keine) */
  lineIdx: number;
  /** true, solange die Zeile gesungen wird (sonst Pause dazwischen) */
  lineActive: boolean;
  wordIdx: number;
  /** Fortschritt 0..1 innerhalb des aktuellen Worts */
  wordProgress: number;
  /** Index des zuletzt begonnenen Worts der Hintergrundstimme (-1 = noch keins) */
  bgIdx: number;
  section: SectionKind | null;
  isChorus: boolean;
  activeSingerId?: string;
  /** Sekunden bis zur nächsten Lyric-Zeile (Instrumental-Countdown) */
  secondsToNextLyric: number | null;
};
