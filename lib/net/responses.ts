import { INSTRUMENTE } from "@/lib/song-context/instrumente";
import { originalSchema } from "@/lib/info/original-schema";
import { klangSchema } from "@/lib/song-context/charakter";
import { z } from "zod";
import { folgeSchema } from "@/lib/gespraech/folge";
import {
  bookletBildSchema,
  discoverArtistSchema,
  similarArtistSchema,
  infoSchema,
  lyricsSchema,
  userSchema,
} from "@/lib/song-context/schema";
import { moods, storedBriefSchema } from "@/lib/show/brief";
import { spotifyTrackSchema } from "@/lib/spotify/types";

/**
 * Schemas der Antworten unserer eigenen API-Routen, wie der Browser sie liest. Der Server baut sie selbst – trotzdem
 * prüft der Browser: Caches (Redis, Service Worker) können ältere oder beschädigte Stände liefern, und ein Fehler soll
 * als „ungültige Antwort von …“ in der Kurzdiagnose landen statt die Bühne zu stören.
 */

export const lyricsResponseSchema = z.object({
  lyrics: lyricsSchema.nullable(),
  instrumental: z.boolean().default(false),
  cached: z.boolean().optional(),
  attempts: z
    .array(
      z.object({
        provider: z.string(),
        outcome: z.enum(["ok", "empty", "instrumental", "mismatch", "error", "timeout", "skipped"]),
        ms: z.number(),
      }),
    )
    .default([]),
});

export const infoResponseSchema = z.object({
  info: infoSchema,
  complete: z.boolean().default(true),
  issues: z.array(z.string()).default([]),
});

export const showResponseSchema = z.object({
  genres: z.array(z.string()).default([]),
  mood: z.enum(moods).optional(),
  /** Instrumente der Aufnahme laut Credits (MusicBrainz); fehlt, wenn noch unbekannt */
  instrumente: z.array(z.enum(INSTRUMENTE)).optional(),
  brief: storedBriefSchema.nullable().default(null),
  source: z.object({
    tags: z.string(),
    brief: z.string().nullable(),
    cached: z.boolean().optional(),
    reason: z.string().optional(),
  }),
});

export const userResponseSchema = z.object({ user: userSchema });

/** /api/neu-fuer-dich: verwandte Künstler, die du noch nicht kennst */
/** /api/neu-fuer-dich/aehnlich: ähnlich wie deine Lieblingskünstler (Konzertseite) */
export const similarArtistsResponseSchema = z.object({
  seeds: z.array(z.string().max(200)).max(5),
  artists: z.array(similarArtistSchema).max(8),
});
export const freshArtistsResponseSchema = z.object({ artists: z.array(discoverArtistSchema).max(6) });

export const tempoResponseSchema = z.object({
  bpm: z.number().nonnegative().nullable(),
  source: z.enum(["deezer", "reccobeats"]).optional(),
  klang: klangSchema.optional(),
});

/** /api/booklet: Fotos aus dem Booklet (leer: keine gefunden) */
export const bookletResponseSchema = z.object({ bilder: z.array(bookletBildSchema) });

/** /api/original: wer den Song im Original spielt (null: keine Coverversion); `gestoert` = Quelle antwortet nicht */
export const originalResponseSchema = z.object({ original: originalSchema.nullable(), gestoert: z.boolean().optional() });

/** /api/now-playing (zusätzlich `user`, der angemeldete Spotify-Name) */
export const nowPlayingSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("idle"), user: z.string().optional() }),
  z.object({ state: z.literal("unsupported"), type: z.string(), user: z.string().optional() }),
  z.object({
    state: z.literal("gespraech"),
    laeuft: z.boolean(),
    progressMs: z.number().nonnegative(),
    device: z.string().optional(),
    volume: z.number().optional(),
    folge: folgeSchema,
    user: z.string().optional(),
  }),
  z.object({
    state: z.enum(["playing", "paused"]),
    progressMs: z.number().nonnegative(),
    fetchedAt: z.number(),
    device: z.string().optional(),
    volume: z.number().optional(),
    kontext: z.string().max(200).optional(),
    track: spotifyTrackSchema,
    user: z.string().optional(),
  }),
]);
