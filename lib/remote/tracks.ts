import { z } from "zod";
import { spotifyTrackSchema } from "@/lib/spotify/types";

/** Ein Titel, wie die Fernbedienung ihn zeigt (Warteschlange, zuletzt gehört, Suche) */
export type RemoteTrack = { uri: string; title: string; artist: string; imageUrl?: string; durationMs: number };

/** Spotify-Titel → RemoteTrack (Podcasts, lokale Dateien und kaputte Einträge fallen weg) */
export function toRemoteTrack(raw: unknown): RemoteTrack | null {
  const t = spotifyTrackSchema.safeParse(raw);
  if (!t.success || !t.data.id || t.data.is_local) return null;
  const img = [...t.data.album.images].sort((a, b) => (a.width ?? 0) - (b.width ?? 0)).find((i) => (i.width ?? 0) >= 60);
  return {
    uri: `spotify:track:${t.data.id}`,
    title: t.data.name,
    artist: t.data.artists.map((a) => a.name).join(", "),
    ...(img ? { imageUrl: img.url } : {}),
    durationMs: t.data.duration_ms,
  };
}

export const tracksOf = (list: readonly unknown[], max: number) =>
  list
    .map(toRemoteTrack)
    .filter((t): t is RemoteTrack => t !== null)
    .slice(0, max);

export const queueResponse = z.object({ queue: z.array(z.unknown()).default([]) });
export const recentResponse = z.object({ items: z.array(z.object({ track: z.unknown() })).default([]) });
export const searchResponse = z.object({ tracks: z.object({ items: z.array(z.unknown()).default([]) }) });

/** Antwort von /api/player/queue */
export const remoteQueueSchema = z.object({
  queue: z.array(
    z.object({ uri: z.string(), title: z.string(), artist: z.string(), imageUrl: z.string().optional(), durationMs: z.number() }),
  ),
  recent: z.array(
    z.object({ uri: z.string(), title: z.string(), artist: z.string(), imageUrl: z.string().optional(), durationMs: z.number() }),
  ),
});
