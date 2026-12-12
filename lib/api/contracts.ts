import { z } from "zod";
import {
  infoResponseSchema,
  lyricsResponseSchema,
  nowPlayingSchema,
  showResponseSchema,
  tempoResponseSchema,
  freshArtistsResponseSchema,
  similarArtistsResponseSchema,
  userResponseSchema,
} from "@/lib/net/responses";
import { remoteQueueSchema } from "@/lib/remote/tracks";
import { commandSchema } from "@/lib/song-context/snapshot";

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

/** Fehlerantwort aller Routen */
export const errorSchema = z.object({
  error: z.string(),
  retryAfter: z.number().optional(),
  reauth: z.boolean().optional(),
});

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
  tempo: {
    method: "GET",
    path: "/api/tempo",
    query: z.object({
      isrc: z.string().regex(/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/),
      durationMs: z.coerce.number().int().positive().optional(),
    }),
    response: tempoResponseSchema,
  },
  freshArtists: {
    method: "GET",
    path: "/api/neu-fuer-dich",
    query: z.object({
      isrc: z.string().regex(/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/),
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

export type Api = typeof api;
export type QueryOf<C extends Contract> = C["query"] extends z.ZodType ? z.input<C["query"]> : never;
export type ResponseOf<C extends Contract> = z.output<C["response"]>;
/** Was eine Route zurückgeben darf (vor Standardwerten des Schemas) */
export type ResponseInput<C extends Contract> = z.input<C["response"]>;
