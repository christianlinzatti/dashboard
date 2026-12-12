import { normalizeLine } from "@/lib/lyrics/text";
import type { DiscoverArtist } from "@/lib/song-context/schema";

/**
 * Gedächtnis für „Neu für dich“ im Browser: wer schon auf der Karte stand (Abwechslung über den Abend) und wer bei
 * mehreren Songs als verwandt auftauchte (passt wohl besser zum Geschmack). Liegt in localStorage, damit ein Neustart
 * des Kiosks nichts vergisst; ohne Speicher (privater Modus) gilt es nur bis zum Neuladen.
 */
export type DiscoverMemory = {
  /** zuletzt auf der Karte gezeigt (Unix-ms) je normalisiertem Namen */
  shown: Record<string, number>;
  /** als Kandidat aufgetaucht: Anzahl Songs und zuletzt (Unix-ms) */
  seen: Record<string, { n: number; at: number }>;
};

/** so lange rutscht ein gezeigter Künstler nach hinten */
export const DISCOVER_ROTATE_MS = 3 * 3600_000;
/** so lange zählt ein Auftauchen als Kandidat für die Reihenfolge */
export const DISCOVER_SEEN_MS = 12 * 3600_000;
export const DISCOVER_CARD_MAX = 3;
const MAX_KEYS = 300;

const key = (name: string) => normalizeLine(name);

/**
 * Drei für die Karte: zuerst, wer in den letzten Stunden nicht gezeigt wurde; darunter, wer bei mehr Songs des Abends
 * verwandt war; bei Gleichstand die Reihenfolge von Deezer. Rein (Zeit und Gedächtnis kommen von außen).
 */
export function pickDiscover(
  list: readonly DiscoverArtist[],
  mem: DiscoverMemory,
  now: number,
  max = DISCOVER_CARD_MAX,
): DiscoverArtist[] {
  const recent = (a: DiscoverArtist) => {
    const at = mem.shown[key(a.name)];
    return at !== undefined && now - at < DISCOVER_ROTATE_MS ? at : 0;
  };
  const seen = (a: DiscoverArtist) => {
    const s = mem.seen[key(a.name)];
    return s && now - s.at < DISCOVER_SEEN_MS ? s.n : 0;
  };
  return list
    .map((a, i) => ({ a, i, recent: recent(a), seen: seen(a) }))
    .sort((x, y) => Number(x.recent > 0) - Number(y.recent > 0) || x.recent - y.recent || y.seen - x.seen || x.i - y.i)
    .slice(0, max)
    .map((x) => x.a);
}

/** Kandidaten eines Songs mitzählen (einmal je Song) */
export function noteCandidates(mem: DiscoverMemory, names: readonly string[], now: number): DiscoverMemory {
  const seen = { ...mem.seen };
  for (const n of names) {
    const k = key(n);
    const s = seen[k];
    seen[k] = { n: s && now - s.at < DISCOVER_SEEN_MS ? s.n + 1 : 1, at: now };
  }
  return prune({ ...mem, seen }, now);
}

export function noteShown(mem: DiscoverMemory, names: readonly string[], now: number): DiscoverMemory {
  const shown = { ...mem.shown };
  for (const n of names) shown[key(n)] = now;
  return prune({ ...mem, shown }, now);
}

/** Altes und zu viele Einträge verwerfen */
function prune(mem: DiscoverMemory, now: number): DiscoverMemory {
  const keep = <T>(rec: Record<string, T>, at: (v: T) => number, ms: number) =>
    Object.fromEntries(
      Object.entries(rec)
        .filter(([, v]) => now - at(v) < ms)
        .sort((a, b) => at(b[1]) - at(a[1]))
        .slice(0, MAX_KEYS),
    );
  return {
    shown: keep(mem.shown, (v) => v, DISCOVER_ROTATE_MS),
    seen: keep(mem.seen, (v) => v.at, DISCOVER_SEEN_MS),
  };
}

const STORAGE_KEY = "ss_neu_fuer_dich";
let inMemory: DiscoverMemory = { shown: {}, seen: {} };

export function loadDiscoverMemory(): DiscoverMemory {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<DiscoverMemory> | null;
    if (raw && typeof raw.shown === "object" && typeof raw.seen === "object" && raw.shown && raw.seen)
      return { shown: raw.shown, seen: raw.seen };
  } catch {
    /* privater Modus */
  }
  return inMemory;
}

export function saveDiscoverMemory(mem: DiscoverMemory) {
  inMemory = mem;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mem));
  } catch {
    /* privater Modus: nur im Speicher */
  }
}
