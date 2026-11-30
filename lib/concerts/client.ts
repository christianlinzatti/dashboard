import { z } from "zod";
import { concertSchema, type Concert } from "@/lib/song-context/schema";

/** Antwort von /api/concerts, soweit Kalender und Profil sie brauchen */
const answerSchema = z.object({
  concerts: z.array(concertSchema),
  area: z.object({ name: z.string(), radiusKm: z.number() }).optional(),
});

/** So viele Künstler fragt eine Anfrage höchstens (wie der Server) */
export const CONCERT_BATCH = 5;

/** Konzerte für bis zu 5 Künstler; ohne Spotify-ID zählt der Name */
export async function fetchConcerts(
  artists: ReadonlyArray<{ id?: string; name: string }>,
  limit: number,
  signal?: AbortSignal,
): Promise<Concert[]> {
  const list = artists.slice(0, CONCERT_BATCH);
  const q = new URLSearchParams({
    ids: list.map((a) => a.id ?? "name").join("\u001f"),
    names: list.map((a) => a.name).join("\u001f"),
    limit: String(limit),
  });
  const res = await fetch(`/api/concerts?${q}`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(res.status === 401 ? "Nicht angemeldet." : `Konzerte: Server ${res.status}`);
  return answerSchema.parse(await res.json()).concerts;
}

export type CalendarArtistView = { id?: string; name: string; genres: string[]; source: "favorit" | "gefolgt" };
const calendarSchema = z.object({
  concerts: z.array(concertSchema),
  artists: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string(),
      genres: z.array(z.string()),
      source: z.enum(["favorit", "gefolgt"]),
    }),
  ),
  done: z.number(),
  total: z.number(),
  failed: z.number(),
  complete: z.boolean(),
});

/** Konzertkalender vom Server (/api/calendar); `complete: false` → noch einmal fragen */
export async function fetchCalendar(withFollowed: boolean, signal?: AbortSignal) {
  const res = await fetch(`/api/calendar?folgen=${withFollowed ? 1 : 0}`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(res.status === 401 ? "Nicht angemeldet." : `Server ${res.status}`);
  return calendarSchema.parse(await res.json());
}
