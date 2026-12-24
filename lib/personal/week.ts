import { z } from "zod";
import type { createLastfm } from "./lastfm";

type Call = (path: string) => Promise<Response>;

export type WeekStats = {
  source: "lastfm" | "spotify";
  /** meistgehörte Künstler der letzten 7 Tage (Spotify: aus den letzten 50 Songs) */
  top: Array<{ name: string; plays: number }>;
  /** ähnlich wie der Spitzenreiter (Last.fm, sonst Deezer oder ListenBrainz), ohne Künstler aus der Top-Liste */
  similar: string[];
  /** „Neu für dich“: in den letzten 7 Tagen entdeckt (gefolgt oder angehört), neueste zuerst */
  discovered?: string[];
};

const WEEK_MS = 7 * 24 * 3600_000;

/** In den letzten 7 Tagen entdeckte Künstler, neueste zuerst, jeder einmal, höchstens fünf */
export function weekDiscoveries(list: ReadonlyArray<{ name: string; at: number }> | undefined, now: number): string[] {
  const seen = new Set<string>();
  return [...(list ?? [])]
    .filter((d) => now - d.at < WEEK_MS)
    .sort((a, b) => b.at - a.at)
    .filter((d) => !seen.has(d.name.toLowerCase()) && !!seen.add(d.name.toLowerCase()))
    .slice(0, 5)
    .map((d) => d.name);
}

const recentSchema = z.object({
  items: z.array(z.object({ track: z.object({ artists: z.array(z.object({ name: z.string() })).min(1) }) })),
});

/** Künstler aus Spotifys „zuletzt gespielt“ zählen (nur der Hauptkünstler je Song) */
export function topFromRecent(body: unknown, max = 5): WeekStats["top"] {
  const r = recentSchema.safeParse(body);
  if (!r.success) return [];
  const counts = new Map<string, number>();
  for (const it of r.data.items) {
    const name = it.track.artists[0]!.name;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([name, plays]) => ({ name, plays }));
}

/** Ähnliche Künstler ohne die aus der Top-Liste, höchstens drei */
function withoutTop(names: readonly string[], top: WeekStats["top"]) {
  return names.filter((n) => !top.some((t) => t.name.toLowerCase() === n.toLowerCase())).slice(0, 3);
}

/**
 * Deine Woche: Last.fm (echte 7-Tage-Statistik), sonst Spotify (letzte 50 Songs). Last.fm ist optional (braucht
 * inzwischen ein Pro-Konto) – ohne Schlüssel kommen die ähnlichen Künstler von `related` (Deezer, sonst ListenBrainz).
 */
export async function weekStats(deps: {
  spotify: Call;
  lastfm: ReturnType<typeof createLastfm> | null;
  related?: (artist: string) => Promise<string[]>;
}): Promise<WeekStats> {
  if (deps.lastfm) {
    try {
      const top = (await deps.lastfm.topArtists("7day", 5)).filter((a) => a.plays > 0);
      const lead = top[0];
      const similar = lead ? withoutTop(await deps.lastfm.similarArtists(lead.name, 8).catch(() => []), top) : [];
      if (top.length) return { source: "lastfm", top, similar };
    } catch {
      /* Rückfall auf Spotify */
    }
  }
  const res = await deps.spotify("/me/player/recently-played?limit=50");
  const top = res.ok ? topFromRecent(await res.json().catch(() => null)) : [];
  const lead = top[0];
  const similar = lead && deps.related ? withoutTop(await deps.related(lead.name).catch(() => []), top) : [];
  return { source: "spotify", top, similar };
}
