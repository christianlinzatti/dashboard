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
