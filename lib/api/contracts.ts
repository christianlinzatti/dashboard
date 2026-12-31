import { z } from "zod";
import {
  bookletResponseSchema,
  infoResponseSchema,
  lyricsResponseSchema,
  nowPlayingSchema,
  originalResponseSchema,
  showResponseSchema,
  tempoResponseSchema,
  freshArtistsResponseSchema,
  similarArtistsResponseSchema,
  userResponseSchema,
} from "@/lib/net/responses";
import { remoteQueueSchema } from "@/lib/remote/tracks";
import { commandSchema } from "@/lib/song-context/snapshot";
import {
  KONZERT_MAX,
  KONZERT_QUELLEN,
  MAX_PLAYLISTS,
  MEISTGEHOERT_MAX,
  PROGRAMM_MAX,
  playlistIdSchema,
  quelleIdSchema,
  playlistRefSchema,
  playlistStilSchema,
  playlistTrackSchema,
  programmSchema,
  programmSongSchema,
  spotifyTrackUri,
} from "@/lib/playlists/schema";
import { RICHTUNGEN, ZUORDNUNGEN } from "@/lib/playlists/richtung";

/** ISRC einer Aufnahme (Großbuchstaben, ohne Bindestriche) */
export const ISRC = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;
const isrc = z.string().regex(ISRC);

const konzertMinuten = z.coerce.number().int().min(0).max(600);
/** nur Songs dieser Musikrichtungen; leer oder ohne: alle */
const konzertRichtungen = z.array(z.enum(RICHTUNGEN)).max(RICHTUNGEN.length);
const konzertSeed = z.string().regex(/^[a-z0-9-]{1,40}$/i);
/** geplante Setlist */
const konzertAntwort = z.object({
  /** Name und Bild der Playlist – so heißt das Konzert auf der Bühne */
  name: programmSchema.shape.name,
  imageUrl: programmSchema.shape.imageUrl,
  /** Playlists im Konzert mit ihrer Anzahl Songs; 0: nicht lesbar oder nichts davon bei Spotify gefunden */
  quellen: z.array(z.object({ id: quelleIdSchema, songs: z.number().int().nonnegative() })).max(KONZERT_QUELLEN),
  songs: z.array(programmSongSchema.extend({ energie: z.number().min(0).max(1), gemessen: z.boolean() })).max(KONZERT_MAX),
  richtungen: programmSchema.shape.richtungen,
  dauerMs: z.number().nonnegative(),
  gemessen: z.number().min(0).max(1),
  /** so viele Künstler schlägt der Server noch nach (Musikrichtung) – dann gleich noch einmal fragen */
  offen: z.number().int().positive().optional(),
  /** nur mit Musikrichtung: alle Künstler der Quellen – zum Zuordnen von Hand */
  kuenstler: z
    .array(
      z.object({
        name: z.string(),
        songs: z.number().int().positive(),
        automatisch: z.enum(RICHTUNGEN).nullable(),
        eigen: z.enum(ZUORDNUNGEN).optional(),
      }),
    )
    .optional(),
});
const savedPlaylists = z.object({ saved: z.array(playlistRefSchema).max(MAX_PLAYLISTS) });

/**
 * API-Verträge: Methode, Pfad, Eingabe (Query bzw. Body) und Antwort jeder Daten-Route als Zod-Schema – an einer
 * Stelle, von Server und Browser gemeinsam genutzt:
 *
 * - die Route liest ihre Eingabe mit `readQuery`/`readBody` (lib/api/server.ts) und typisiert ihre Antwort mit
 *   `respond` gegen den Vertrag; außerhalb der Produktion prüft sie die Antwort auch zur Laufzeit
 * - der Browser baut die Adresse mit `apiUrl` aus typisierten Parametern und prüft die Antwort mit `callApi`
 *   (lib/api/client.ts) – kaputte Antworten landen als „ungültige Antwort“ in der Kurzdiagnose
 */

/** Trennzeichen für Listen in Suchparametern (kommt in Namen nicht vor) */
export const LIST_SEP = "\u001f";

export type Contract = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  query?: z.ZodType<Record<string, unknown>>;
  body?: z.ZodType;
  response: z.ZodType;
};

const durationMs = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export const api = {
  nowPlaying: { method: "GET", path: "/api/now-playing", response: nowPlayingSchema },
  lyrics: {
    method: "GET",
    path: "/api/lyrics",
    query: z.object({
      trackKey: z.string().min(1).max(200),
      spotifyId: z.string().max(100).optional(),
      isrc: z.string().max(20).optional(),
      title: z.string().min(1).max(300),
      /** Namen, getrennt mit LIST_SEP */
      artists: z.string().min(1).max(500),
      artistIds: z.string().max(500).optional(),
      album: z.string().max(300).optional(),
      durationMs: durationMs(1, 3 * 3600_000),
    }),
    response: lyricsResponseSchema,
  },
  info: {
    method: "GET",
    path: "/api/info",
    query: z.object({
      ids: z.string().min(1).max(1000),
      names: z.string().min(1).max(1500),
      title: z.string().max(300).optional(),
      album: z.string().max(300).optional(),
    }),
    response: infoResponseSchema,
  },
  show: {
    method: "GET",
    path: "/api/show",
    query: z.object({
      track: z.string().min(1).max(200),
      title: z.string().min(1).max(300),
      artists: z.string().min(1).max(1500),
      album: z.string().max(300).optional(),
      year: z.coerce.number().int().min(1800).max(2200).optional(),
      durationMs: durationMs(1000, 4 * 3600_000),
      /** für die Mitwirkenden der Aufnahme (Instrumente) */
      isrc: isrc.optional(),
      /** 0 = KI in den Einstellungen ausgeschaltet */
      ki: z.enum(["0", "1"]).optional(),
    }),
    response: showResponseSchema,
  },
  personal: {
    method: "GET",
    path: "/api/personal",
    query: z.object({
      trackId: z.string().min(1).max(100),
      title: z.string().min(1).max(300),
      ids: z.string().min(1).max(1000),
      names: z.string().min(1).max(1500),
    }),
    response: userResponseSchema,
  },
  booklet: {
    method: "GET",
    path: "/api/booklet",
    query: z.object({ artist: z.string().min(1).max(200), album: z.string().min(1).max(300) }),
    response: bookletResponseSchema,
  },
  original: {
    method: "GET",
    path: "/api/original",
    query: z.object({ isrc }),
    response: originalResponseSchema,
  },
  tempo: {
    method: "GET",
    path: "/api/tempo",
    query: z.object({
      isrc,
      durationMs: z.coerce.number().int().positive().optional(),
    }),
    response: tempoResponseSchema,
  },
  freshArtists: {
    method: "GET",
    path: "/api/neu-fuer-dich",
    query: z.object({
      isrc,
      /** Künstler des Songs (die kennst du schon), getrennt mit LIST_SEP */
      names: z.string().min(1).max(1500),
    }),
    response: freshArtistsResponseSchema,
  },
  similarArtists: {
    method: "GET",
    path: "/api/neu-fuer-dich/aehnlich",
    response: similarArtistsResponseSchema,
  },
  /** gemerkte Playlists (Startbildschirm, Seite /playlists) */
  playlists: { method: "GET", path: "/api/playlists", response: savedPlaylists },
  playlistsChange: {
    method: "POST",
    path: "/api/playlists",
    body: z.discriminatedUnion("action", [
      /** aus der Bibliothek oder den Deezer-Vorschlägen merken */
      z.object({ action: z.literal("merken"), playlist: playlistRefSchema }),
      /** per Link (Spotify oder Deezer); Name nur nötig, wenn Spotify die Playlist nicht herausgibt */
      z.object({
        action: z.literal("link"),
        url: z.string().trim().min(1).max(500),
        name: z.string().trim().max(200).optional(),
      }),
      z.object({ action: z.literal("entfernen"), id: playlistIdSchema }),
      /** eine Stelle nach vorn (-1) oder hinten (1) – die ersten stehen auf dem Startbildschirm */
      z.object({ action: z.literal("verschieben"), id: playlistIdSchema, dir: z.union([z.literal(-1), z.literal(1)]) }),
      /** eigene Handschrift: Bühne, Show-Profil, Motto (leer: wieder wie eingestellt) */
      z.object({ action: z.literal("stil"), id: playlistIdSchema, stil: playlistStilSchema }),
    ]),
    response: savedPlaylists,
  },
  /** zum Aussuchen: deine Spotify-Bibliothek und Playlists von Deezer (beliebt bzw. zum Suchbegriff) */
  playlistChoices: {
    method: "GET",
    path: "/api/playlists/auswahl",
    query: z.object({ q: z.string().trim().max(100).optional() }),
    response: z.object({
      library: z.array(playlistRefSchema).max(100),
      /** Spotify-Berechtigung fehlt: einmal neu anmelden */
      needsLogin: z.boolean(),
      deezer: z.array(playlistRefSchema).max(30),
    }),
  },
  /** Fernbedienung (auch Gäste): gemerkte Playlists zum Abspielen über den Bildschirm */
  remotePlaylists: {
    method: "GET",
    path: "/api/remote/playlists",
    response: z.object({
      playlists: z.array(playlistRefSchema.pick({ id: true, name: true, imageUrl: true, readable: true })).max(MAX_PLAYLISTS),
      /** nur mit Konto: ein ListenBrainz-Name ist eingetragen, „Meistgehört“ geht */
      meistgehoert: z.boolean().optional(),
    }),
  },
  /** Titelsuche für Songwünsche (Gäste ab Stufe „Songs wünschen“) */
  remoteSearch: {
    method: "GET",
    path: "/api/remote/suche",
    query: z.object({ q: z.string().trim().min(2).max(100) }),
    response: z.object({ tracks: z.array(playlistTrackSchema).max(8) }),
  },
  playlistTracks: {
    method: "GET",
    path: "/api/playlists/titel",
    /** `ab`: weiterblättern (je 50) */
    query: z.object({ id: playlistIdSchema, ab: z.coerce.number().int().min(0).max(PROGRAMM_MAX).optional() }),
    response: z.object({
      tracks: z.array(playlistTrackSchema).max(50),
      readable: z.boolean(),
      /** Anzahl und Spielzeit der ganzen Liste (soweit das Dashboard sie kennt) */
      total: z.number().int().nonnegative(),
      dauerMs: z.number().nonnegative(),
    }),
  },
  /** Playlist oder Lieblingssongs als Konzert planen: Setlist mit Spannungsbogen (lib/playlists/konzert.ts) – spielt noch nichts */
  playlistKonzert: {
    method: "GET",
    path: "/api/playlists/konzert",
    query: z.object({
      id: quelleIdSchema,
      /** weitere Playlists für dasselbe Konzert, mit Komma getrennt */
      mit: z
        .string()
        .transform((s) => s.split(","))
        .pipe(z.array(quelleIdSchema).max(KONZERT_QUELLEN - 1))
        .optional(),
      /** gewünschte Länge in Minuten, 0 = alle Songs */
      minuten: konzertMinuten.default(0),
      /** gleicher Wert, gleiche Reihenfolge – „neu mischen“ schickt einen anderen */
      seed: konzertSeed,
      /** mit Komma getrennt */
      richtungen: z
        .string()
        .transform((s) => s.split(","))
        .pipe(konzertRichtungen)
        .optional(),
    }),
    response: konzertAntwort,
  },
  /** dasselbe mit deinen meistgehörten Songs (ListenBrainz): die kennt nur der Browser und schickt sie mit */
  playlistKonzertMeistgehoert: {
    method: "POST",
    path: "/api/playlists/konzert",
    body: z.object({
      ids: z.array(quelleIdSchema).min(1).max(KONZERT_QUELLEN),
      minuten: konzertMinuten,
      seed: konzertSeed,
      richtungen: konzertRichtungen.optional(),
      meistgehoert: z
        .array(z.object({ title: z.string().trim().min(1).max(300), artist: z.string().trim().min(1).max(300) }))
        .min(1)
        .max(MEISTGEHOERT_MAX),
    }),
    response: konzertAntwort,
  },
  /** Künstler von Hand einer Musikrichtung zuordnen (je Konto, gilt für alle Konzerte); null = wieder automatisch */
  playlistRichtung: {
    method: "POST",
    path: "/api/playlists/richtung",
    body: z.object({ name: z.string().trim().min(1).max(300), richtung: z.enum(ZUORDNUNGEN).nullable() }),
    response: z.object({ ok: z.literal(true) }),
  },
  /**
   * Programm zum laufenden Song: die Playlist oder das Album aus `kontext` (Spotify), sonst das zuletzt gestartete
   * Konzert; dazu, was laut Warteschlange als Nächstes kommt
   */
  playlistProgramm: {
    method: "GET",
    path: "/api/playlists/programm",
    query: z.object({ kontext: z.string().max(200).optional() }),
    response: z.object({
      programm: programmSchema.nullable(),
      /** Handschrift der gemerkten Playlist, zu der das Programm gehört */
      stil: playlistStilSchema.nullish(),
      gemischt: z.boolean().nullable(),
      naechste: z
        .array(playlistTrackSchema.pick({ title: true, artist: true, uri: true, imageUrl: true, durationMs: true }))
        .max(5),
    }),
  },
  /** Songwunsch im laufenden Konzert: bei Spotify suchen und die Energie messen (null = keine Messung) */
  playlistWunsch: {
    method: "GET",
    path: "/api/playlists/wunsch",
    query: z.object({
      title: z.string().trim().min(1).max(300),
      artist: z.string().trim().min(1).max(300),
      isrc: isrc.optional(),
    }),
    response: z.object({ uri: spotifyTrackUri, energie: z.number().min(0).max(1).nullable() }),
  },
  playlistPlay: {
    method: "POST",
    path: "/api/playlists/abspielen",
    body: z.union([
      /** ganze Playlist, auf Wunsch ab einem Song (Spotify) */
      z.object({
        id: playlistIdSchema,
        fromUri: spotifyTrackUri.optional(),
        /** Zufallswiedergabe an- bzw. ausschalten (fehlt: wie am Gerät eingestellt) */
        gemischt: z.boolean().optional(),
      }),
      /** geplantes Konzert: genau diese Songs in dieser Reihenfolge */
      z.object({
        konzert: programmSchema
          .pick({ id: true, aus: true, name: true, imageUrl: true, richtungen: true })
          .extend({ songs: z.array(programmSongSchema).min(1).max(KONZERT_MAX) }),
      }),
      /** einen Song (z. B. aus einer Deezer-Playlist) bei Spotify suchen und spielen bzw. anhängen */
      z.object({ track: playlistTrackSchema.pick({ title: true, artist: true, isrc: true, uri: true }), queue: z.boolean() }),
    ]),
    /** `uri`: der bei Spotify gefundene Song */
    response: z.object({ ok: z.literal(true), detail: z.string().max(300).optional(), uri: z.string().max(100).optional() }),
  },
  health: {
    method: "GET",
    path: "/api/health",
    response: z.object({
      ok: z.boolean(),
      production: z.boolean(),
      cache: z.object({
        backend: z.enum(["redis", "speicher"]),
        ok: z.boolean(),
        latencyMs: z.number().optional(),
        error: z.string().optional(),
      }),
      setup: z.array(
        z.object({
          id: z.string(),
          label: z.string(),
          state: z.enum(["aktiv", "aus", "fehlt"]),
          essential: z.boolean(),
          missing: z.array(z.string()),
          extras: z.object({ set: z.array(z.string()), recommended: z.array(z.string()) }),
          without: z.string(),
          docs: z.string(),
        }),
      ),
      warnings: z.array(z.string()),
      at: z.number(),
    }),
  },
  remoteCommand: {
    method: "POST",
    path: "/api/remote",
    body: z.object({ command: commandSchema }),
    response: z.object({ ok: z.literal(true), id: z.string() }),
  },
  playerQueue: { method: "GET", path: "/api/player/queue", response: remoteQueueSchema },
  playerSearch: {
    method: "GET",
    path: "/api/player/search",
    query: z.object({ q: z.string().trim().min(2).max(100) }),
    response: z.object({ tracks: remoteQueueSchema.shape.queue }),
  },
} as const satisfies Record<string, Contract>;

export type QueryOf<C extends Contract> = C["query"] extends z.ZodType ? z.input<C["query"]> : never;
export type ResponseOf<C extends Contract> = z.output<C["response"]>;
/** Was eine Route zurückgeben darf (vor Standardwerten des Schemas) */
export type ResponseInput<C extends Contract> = z.input<C["response"]>;
