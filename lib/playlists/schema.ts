import { z } from "zod";
import { eveningPhases } from "@/lib/show/evening";
import { showProfile } from "@/lib/show/profil";
import { themeIds } from "@/lib/show/auswahl";
import { RICHTUNGEN } from "./richtung";

/** Halbzeit eines Konzerts (lib/stage/halbzeit.ts): Platz des mittleren Songs, ab 1; 0: zu kurz dafür */
export const halbzeitPlatz = (n: number) => (n >= 6 ? Math.ceil(n / 2) : 0);

/** gemerkte Playlists je Konto (Startbildschirm, Seite /playlists, Alexa) */
export const MAX_PLAYLISTS = 24;

/** Spotify- oder Deezer-Playlist: `spotify:playlist:<id>` bzw. `deezer:playlist:<nummer>` */
export const playlistIdSchema = z
  .string()
  .regex(/^(spotify:playlist:[A-Za-z0-9]{10,40}|deezer:playlist:\d{1,20})$/, "ungültige Playlist");
export type PlaylistId = z.infer<typeof playlistIdSchema>;

/**
 * Die gemerkten Songs („Lieblingssongs“) bei Spotify: keine Playlist – sie lassen sich weder merken noch als Ganzes
 * abspielen, aber ein Konzert lässt sich daraus planen, auch zusammen mit Playlists.
 */
export const LIEBLINGE = { id: "spotify:collection", name: "Lieblingssongs" } as const;
/**
 * Deine meistgehörten Songs laut ListenBrainz: Titel und Künstler schickt der Browser mit (nur er darf dort fragen,
 * lib/personal/listenbrainz-konto.ts), der Server sucht sie bei Spotify.
 */
export const MEISTGEHOERT = { id: "listenbrainz:top", name: "Meistgehört" } as const;
/** so viele davon stehen zur Wahl – je Song einmal suchen, danach gemerkt */
export const MEISTGEHOERT_MAX = 60;
export const quelleIdSchema = z.union([playlistIdSchema, z.literal(LIEBLINGE.id), z.literal(MEISTGEHOERT.id)]);
/** woraus ein Konzert entstehen kann */
export type QuelleId = z.infer<typeof quelleIdSchema>;

/** eigene Handschrift einer Playlist (lib/playlists/stil.ts); was fehlt, folgt den Einstellungen */
export const MOTTO_MAX = 60;
export const playlistStilSchema = z.object({
  buehne: z.enum(themeIds).optional(),
  profil: z.enum(showProfile).optional(),
  motto: z.string().trim().min(1).max(MOTTO_MAX).optional(),
});
export type PlaylistStil = z.infer<typeof playlistStilSchema>;

export const playlistRefSchema = z.object({
  id: playlistIdSchema,
  name: z.string().trim().min(1).max(200),
  imageUrl: z.string().url().startsWith("https://").max(500).optional(),
  /** wem sie gehört (Anzeige) */
  owner: z.string().max(200).optional(),
  /** Anzahl Songs, wenn bekannt */
  tracks: z.number().int().nonnegative().optional(),
  /**
   * Songs lesbar? Spotify gibt sie Apps im Entwicklungsmodus nur für eigene und gemeinsame Playlists heraus (seit
   * Februar 2026); Spotify-eigene wie „Discover Weekly“ lassen sich nur abspielen. Deezer: immer.
   */
  readable: z.boolean().optional(),
  /** von der Deezer-Redaktion */
  editorial: z.boolean().optional(),
  stil: playlistStilSchema.optional(),
});
export type PlaylistRef = z.infer<typeof playlistRefSchema>;

/** ein Song einer Playlist; `uri` nur bei Spotify (Deezer-Songs sucht der Server beim Abspielen über die ISRC) */
export const playlistTrackSchema = z.object({
  title: z.string().max(300),
  artist: z.string().max(300),
  uri: z
    .string()
    .regex(/^spotify:track:[A-Za-z0-9]{10,40}$/)
    .optional(),
  isrc: z
    .string()
    .regex(/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/)
    .optional(),
  imageUrl: z.string().url().max(500).optional(),
  durationMs: z.number().int().nonnegative().optional(),
});
export type PlaylistTrack = z.infer<typeof playlistTrackSchema>;

/** so viele Songs einer Playlist kennt das Dashboard höchstens (Programm auf der Bühne, „als Konzert“) */
export const PROGRAMM_MAX = 200;

/** so viele Songs hat ein Konzert höchstens (Spotify nimmt eine Liste einzelner Songs entgegen) … und mindestens */
export const KONZERT_MAX = 100;
export const KONZERT_MIN = 3;
/** aus so vielen Playlists entsteht ein Konzert höchstens */
export const KONZERT_QUELLEN = 5;
/** wählbare Längen in Minuten; 0 = alle Songs */
export const KONZERT_LAENGEN = [45, 90, 0] as const;

export const spotifyTrackUri = z.string().regex(/^spotify:track:[A-Za-z0-9]{10,40}$/);

/** Song im Programm: bei „als Konzert“ mit seiner Rolle im Abend */
export const programmSongSchema = playlistTrackSchema
  .pick({ title: true, artist: true, imageUrl: true, durationMs: true })
  .extend({
    uri: spotifyTrackUri,
    phase: z.enum(eveningPhases).optional(),
    /** Energie 0..1 – damit Songwünsche der Gäste an die passende Stelle kommen (lib/playlists/einreihen.ts) */
    energie: z.number().min(0).max(1).optional(),
  });
export type ProgrammSong = z.infer<typeof programmSongSchema>;

/**
 * Was gerade am Stück läuft: eine Playlist, ein Album oder ein geplantes Konzert – daraus kennt die Bühne den Abend
 * („Song 5 von 24“, letzter Song, was danach kommt).
 */
export const programmSchema = z.object({
  /** Playlist- oder Album-Adresse; beim Konzert die der Playlist (oder Sammlung), aus der es entstand */
  id: z
    .string()
    .regex(/^(spotify:(playlist|album):[A-Za-z0-9]{10,40}|deezer:playlist:\d{1,20}|spotify:collection|listenbrainz:top)$/),
  art: z.enum(["playlist", "album", "konzert"]),
  /** Konzert aus mehreren Playlists: alle, in der gewählten Reihenfolge (`id` ist die erste) */
  aus: z.array(quelleIdSchema).min(2).max(KONZERT_QUELLEN).optional(),
  name: z.string().min(1).max(200),
  imageUrl: z.string().url().startsWith("https://").max(500).optional(),
  /** Anzahl laut Spotify – mehr als `songs`, wenn die Liste länger oder nicht lesbar ist */
  total: z.number().int().nonnegative().optional(),
  songs: z.array(programmSongSchema).max(PROGRAMM_MAX),
  /** Konzert nur aus diesen Musikrichtungen – danach richtet sich die Bühne (lib/playlists/stil.ts) */
  richtungen: z.array(z.enum(RICHTUNGEN)).min(1).max(RICHTUNGEN.length).optional(),
});
export type Programm = z.infer<typeof programmSchema>;

/** alle Playlists, aus denen das Programm besteht */
export const quellenOf = (p: Pick<Programm, "id" | "aus">): readonly string[] => p.aus ?? [p.id];
/** zwei Programme sind dasselbe, wenn Art, Quellen und Musikrichtungen gleich sind */
export const programmKennung = (p: Pick<Programm, "id" | "art" | "aus" | "richtungen">) =>
  [p.art, quellenOf(p).join(","), ...(p.richtungen ? [p.richtungen.join(",")] : [])].join("|");

/** Name eines Konzerts aus mehreren Playlists: „Sommer und Radar“, ab drei „Sommer und 2 weitere“ */
export function gemeinsamerName(namen: readonly string[]): string {
  const [a = "Konzert", b, ...rest] = namen;
  const name = !b ? a : rest.length ? `${a} und ${rest.length + 1} weitere` : `${a} und ${b}`;
  return name.length > 200 ? `${name.slice(0, 199)}…` : name;
}

export const isSpotifyPlaylist = (id: string) => id.startsWith("spotify:playlist:");
export const playlistKey = (id: string) => id.slice(id.lastIndexOf(":") + 1);

/**
 * Playlist aus einem eingefügten Link: open.spotify.com/playlist/…, spotify:playlist:…, deezer.com/…/playlist/…
 * (auch mit Sprachpfad und ?si=…). Anderes → null.
 */
export function parsePlaylistLink(raw: string): PlaylistId | null {
  const s = raw.trim();
  const uri = /^spotify:(?:user:[^:]+:)?playlist:([A-Za-z0-9]{10,40})$/.exec(s);
  if (uri) return `spotify:playlist:${uri[1]}`;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^www\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const at = parts.indexOf("playlist");
  const id = at >= 0 ? parts[at + 1] : undefined;
  if (!id) return null;
  if (host === "open.spotify.com" && /^[A-Za-z0-9]{10,40}$/.test(id)) return `spotify:playlist:${id}`;
  if (host === "deezer.com" && /^\d{1,20}$/.test(id)) return `deezer:playlist:${id}`;
  return null;
}

/** Playlist zum gesprochenen Namen (Alexa): genau gleich, dann enthalten, dann meiste gemeinsame Wörter */
export function findPlaylistByName<T extends { name: string }>(list: readonly T[], spoken: string): T | null {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const want = norm(spoken).replace(/^(?:(?:meine|die|der|das|playlist)\s+)+/, "");
  if (!want) return null;
  const exact = list.find((p) => norm(p.name) === want);
  if (exact) return exact;
  const inside = list.find((p) => norm(p.name).includes(want) || want.includes(norm(p.name)));
  if (inside) return inside;
  const words = new Set(want.split(" ").filter((w) => w.length > 2));
  let best: T | null = null;
  let score = 0;
  for (const p of list) {
    const s = norm(p.name)
      .split(" ")
      .filter((w) => words.has(w)).length;
    if (s > score) [best, score] = [p, s];
  }
  return best;
}
