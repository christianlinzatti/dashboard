import { mergeCalendar } from "./calendar";
import { sameArtist, type FavArtist } from "@/lib/favorites";
import type { Concert } from "@/lib/song-context/schema";

/**
 * Konzertkalender auf dem Server: Termine aller Kalender-Künstler (Favoriten zuerst, dann gefolgte) in Gruppen zu 5
 * (so viele fragt der Konzertdienst je Aufruf), zwei Gruppen gleichzeitig. Eine Anfrage arbeitet höchstens
 * `budgetMs`; was fertig ist, liegt danach im Konzert-Cache (je Künstler 12 h). Der Browser fragt bei
 * `complete: false` einfach noch einmal – jeder Durchgang kommt weiter, weil Erledigtes aus dem Cache kommt.
 */
export const CALENDAR_BATCH = 5;
export const MAX_CALENDAR_ARTISTS = 120;

export type CalendarArtist = FavArtist & { genres: string[]; source: "favorit" | "gefolgt" };

/** Favoriten zuerst, dann gefolgte Künstler, ohne Doppelte (Genres der gefolgten übernehmen) */
export function calendarArtists(
  favorites: readonly FavArtist[],
  followed: ReadonlyArray<{ id: string; name: string; genres: string[] }>,
  max = MAX_CALENDAR_ARTISTS,
): CalendarArtist[] {
  const out: CalendarArtist[] = favorites.map((a) => ({
    ...a,
    genres: followed.find((f) => sameArtist(f, a))?.genres ?? [],
    source: "favorit",
  }));
  for (const f of followed) if (!out.some((a) => sameArtist(a, f))) out.push({ ...f, source: "gefolgt" });
  return out.slice(0, max);
}

export type CalendarResult = { concerts: Concert[]; done: number; total: number; failed: number; complete: boolean };

export async function buildCalendar(
  artists: ReadonlyArray<{ id?: string; name: string }>,
  deps: {
    fetch: (batch: Array<{ id: string; name: string }>) => Promise<Concert[]>;
    today: string;
    budgetMs: number;
    now?: () => number;
    parallel?: number;
  },
): Promise<CalendarResult> {
  const now = deps.now ?? Date.now;
  const start = now();
  const batches: Array<Array<{ id: string; name: string }>> = [];
  for (let i = 0; i < artists.length; i += CALENDAR_BATCH)
    batches.push(artists.slice(i, i + CALENDAR_BATCH).map((a) => ({ id: a.id ?? "name", name: a.name })));
  const results: Concert[][] = [];
  let next = 0;
  let done = 0;
  let failed = 0;
  const worker = async () => {
    while (next < batches.length && now() - start < deps.budgetMs) {
      const b = batches[next++]!;
      try {
        results.push(await deps.fetch(b));
      } catch {
        failed++;
      }
      done++;
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, deps.parallel ?? 2) }, worker));
  return {
    concerts: mergeCalendar(results, deps.today),
    done,
    total: batches.length,
    failed,
    complete: done === batches.length,
  };
}
