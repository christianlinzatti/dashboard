import type { SetlistEntry } from "@/lib/concerts/providers";
import { normalizeLine } from "@/lib/lyrics/text";

/** Setlist-Historie als Zeitleiste: nach Jahr gruppiert, neueste zuerst */
export function timelineByYear(list: readonly SetlistEntry[]): Array<{ year: string; items: SetlistEntry[] }> {
  const out: Array<{ year: string; items: SetlistEntry[] }> = [];
  for (const s of [...list].sort((a, b) => b.date.localeCompare(a.date))) {
    const y = s.date.slice(0, 4);
    const last = out.at(-1);
    if (last?.year === y) last.items.push(s);
    else out.push({ year: y, items: [s] });
  }
  return out;
}

/** Am häufigsten gespielte Songs der Historie (mindestens zweimal), meistgespielte zuerst */
export function mostPlayed(list: readonly SetlistEntry[], max = 8): Array<{ title: string; count: number }> {
  const counts = new Map<string, { title: string; count: number }>();
  for (const s of list) {
    // je Konzert jeden Song nur einmal zählen (auch bei anderer Schreibweise)
    const once = new Map(
      s.songs
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => [normalizeLine(t), t] as const),
    );
    for (const [k, t] of once) {
      const c = counts.get(k) ?? { title: t, count: 0 };
      c.count++;
      counts.set(k, c);
    }
  }
  return [...counts.values()]
    .filter((c) => c.count >= 2)
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
    .slice(0, max);
}

/** Ein Release gilt als „neu“, wenn es höchstens so viele Tage alt ist */
export const NEW_RELEASE_DAYS = 90;
export function isNewRelease(r: { date: string }, today: string): boolean {
  if (r.date.length < 10) return false; // nur Jahr/Monat: zu ungenau
  return Date.parse(`${today}T00:00:00Z`) - Date.parse(`${r.date}T00:00:00Z`) <= NEW_RELEASE_DAYS * 86_400_000;
}

export type ExpectedSetlist = {
  /** aus so vielen Konzerten (mit Songs) */
  basedOn: number;
  tour?: string;
  /** typische Reihenfolge; `share` = Anteil der Konzerte, in denen der Song kam */
  songs: Array<{ title: string; share: number }>;
};

/** nur Konzerte aus dem letzten Jahr zählen für die Vorhersage */
const EXPECT_WINDOW_DAYS = 365;
/** höchstens so viele der letzten Konzerte */
const EXPECT_SHOWS = 10;
/** ab diesem Anteil gilt ein Song als „erwartet“ */
const EXPECT_MIN_SHARE = 0.3;

/**
 * Erwartete Setlist fürs nächste Konzert: aus den letzten Konzerten (bevorzugt derselben Tour wie das jüngste) die
 * Songs, die in mindestens 30 % davon kamen, in ihrer typischen Reihenfolge (mittlere Position). Null bei weniger als
 * zwei Konzerten mit Songs.
 */
export function expectedSetlist(list: readonly SetlistEntry[], today: string): ExpectedSetlist | null {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - EXPECT_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
  let shows = [...list]
    .filter((s) => s.songs.length && s.date >= from && s.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date));
  const tour = shows[0]?.tour;
  if (tour) {
    const same = shows.filter((s) => s.tour === tour);
    if (same.length >= 2) shows = same;
  }
  shows = shows.slice(0, EXPECT_SHOWS);
  if (shows.length < 2) return null;
  const stats = new Map<string, { title: string; count: number; pos: number }>();
  for (const s of shows) {
    const uniq = [...new Map(s.songs.map((t) => [normalizeLine(t), t.trim()] as const)).entries()];
    uniq.forEach(([k, t], i) => {
      const st = stats.get(k) ?? { title: t, count: 0, pos: 0 };
      st.count++;
      st.pos += i / Math.max(uniq.length - 1, 1);
      stats.set(k, st);
    });
  }
  const songs = [...stats.values()]
    .filter((st) => st.count / shows.length >= EXPECT_MIN_SHARE)
    .sort((a, b) => a.pos / a.count - b.pos / b.count)
    .map((st) => ({ title: st.title, share: Math.round((st.count / shows.length) * 100) / 100 }));
  return songs.length ? { basedOn: shows.length, ...(tour && shows.every((s) => s.tour === tour) ? { tour } : {}), songs } : null;
}
