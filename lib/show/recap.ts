import { createStore } from "zustand/vanilla";
import type { EveningPhase } from "./evening";
import { highlightsOf, type Highlight, type LogMoment } from "./momente";

/**
 * Rückblick auf den Abend: Welche Songs liefen, was waren die Höhepunkte, gab es eine Zugabe? Das Protokoll liegt im
 * Browser (localStorage), damit ein Neustart des Kiosks (Watchdog) den Abend nicht vergisst. Ein neuer Abend beginnt,
 * wenn länger als sechs Stunden nichts lief.
 */
export type LogEntry = {
  trackKey: string;
  title: string;
  artist: string;
  coverUrl?: string;
  durationMs: number;
  /** Start (Unix-ms) */
  at: number;
  phase?: EveningPhase;
  liked?: boolean;
  finished?: boolean;
  /** Stimmungspegel des Publikums zu Songbeginn (0..1, `lib/show/stimmung.ts`) */
  stimmung?: number;
  /** ähnliche Künstler zum Lead (Last.fm, sonst „Neu für dich“ von Deezer) – daraus Tipps für den nächsten Abend */
  similar?: string[];
  /** auf der Karte „Neu für dich“ gezeigt */
  shown?: string[];
  /** davon entdeckt: gefolgt oder in die Warteschlange gelegt */
  discovered?: string[];
  /** seltene und von Hand markierte Showmomente (lib/show/momente.ts) */
  momente?: LogMoment[];
};

const STORAGE_KEY = "ss_abend";
/** So lange Pause beginnt einen neuen Abend */
export const NEW_EVENING_MS = 6 * 3600_000;
const MAX_ENTRIES = 80;
/** So viele Momente je Song, und so nah beieinander zählt dieselbe Art nur einmal (Doppeltipp, zurückgesprungen) */
const MAX_MOMENTE = 12;
const MOMENT_ABSTAND_MS = 5000;

function load(): LogEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? (raw as LogEntry[]).filter((e) => e && typeof e.trackKey === "string") : [];
  } catch {
    return [];
  }
}
function save(log: LogEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(log));
  } catch {
    /* privater Modus: dann nur im Speicher */
  }
}

type State = {
  log: LogEntry[];
  hydrate: () => void;
  /** Songstart festhalten; derselbe Song direkt nacheinander ergänzt nur */
  start: (e: Omit<LogEntry, "phase" | "liked" | "finished">) => void;
  /** Phase, Like, ausgespielt nachtragen (letzter Eintrag dieses Songs) */
  update: (
    trackKey: string,
    patch: Partial<Pick<LogEntry, "phase" | "liked" | "finished" | "stimmung" | "similar" | "shown" | "discovered">>,
  ) => void;
  /** Showmoment festhalten; false, wenn der Song nicht im Protokoll steht */
  moment: (trackKey: string, m: LogMoment) => boolean;
};

export const recapStore = createStore<State>()((set, get) => ({
  log: [],
  hydrate: () => set({ log: load() }),
  start: (e) => {
    const log = get().log;
    const last = log.at(-1);
    if (last?.trackKey === e.trackKey) return;
    const fresh = last && e.at - last.at > NEW_EVENING_MS ? [] : log;
    const next = [...fresh, e].slice(-MAX_ENTRIES);
    save(next);
    set({ log: next });
  },
  update: (trackKey, patch) => {
    const log = get().log;
    const i = log.findLastIndex((x) => x.trackKey === trackKey);
    if (i < 0) return;
    const merged = { ...log[i]!, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
    if (JSON.stringify(merged) === JSON.stringify(log[i])) return;
    const next = log.with(i, merged);
    save(next);
    set({ log: next });
  },
  moment: (trackKey, m) => {
    const log = get().log;
    const i = log.findLastIndex((x) => x.trackKey === trackKey);
    if (i < 0) return false;
    const old = log[i]!.momente ?? [];
    if (old.some((x) => x.art === m.art && Math.abs(x.ms - m.ms) < MOMENT_ABSTAND_MS)) return true;
    const next = log.with(i, { ...log[i]!, momente: [...old, m].slice(-MAX_MOMENTE) });
    save(next);
    set({ log: next });
    return true;
  },
}));

export type Recap = {
  songs: number;
  minutes: number;
  since: number;
  highlights: string[];
  encores: string[];
  liked: number;
  topArtist?: { name: string; songs: number };
  /** „Wenn euch das gefallen hat“: Künstler, die zu mehreren gespielten passen und heute noch nicht liefen */
  tips: string[];
  /** heute entdeckt (gefolgt oder angehört), in Reihenfolge, jeder einmal */
  discovered: string[];
  /** zuletzt auf der Karte „Neu für dich“ gezeigt */
  lastShown: string[];
  /** die letzten Songs (neueste zuerst) */
  recent: LogEntry[];
  /** alle Songs des Abends in Reihenfolge (für den Abspann; höchstens 30) */
  setlist: LogEntry[];
  /** Stimmungskurve über den Abend (je Song der Pegel zu Beginn, höchstens 30; leer bei älteren Protokollen) */
  stimmung: number[];
  /** Highlight-Zeitlinie: Höhepunkte, Zugaben und Showmomente mit Uhrzeit; leer ohne besonderen Moment */
  momente: Highlight[];
};

/** So viele Tipps zeigt der Rückblick höchstens */
export const MAX_TIPS = 3;

/**
 * Tipps für den nächsten Abend: ähnliche Künstler, gewichtet danach, zu wie vielen gespielten Songs sie passen
 * (Lieblingssongs zählen doppelt, die Reihenfolge bei Last.fm entscheidet bei Gleichstand). Wer heute schon lief,
 * fällt heraus.
 */
export function tipsFor(evening: readonly LogEntry[]): string[] {
  const played = new Set(evening.map((e) => e.artist.toLowerCase()));
  const score = new Map<string, { name: string; score: number; rank: number }>();
  for (const e of evening) {
    (e.similar ?? []).forEach((name, i) => {
      const key = name.toLowerCase();
      if (played.has(key)) return;
      const s = score.get(key) ?? { name, score: 0, rank: Infinity };
      s.score += e.liked ? 2 : 1;
      s.rank = Math.min(s.rank, i);
      score.set(key, s);
    });
  }
  return [...score.values()]
    .sort((a, b) => b.score - a.score || a.rank - b.rank || a.name.localeCompare(b.name))
    .slice(0, MAX_TIPS)
    .map((s) => s.name);
}

/** Mindestens so viele Songs, damit sich ein Rückblick lohnt */
export const MIN_SONGS = 3;

/** Nur der jüngste Abend im Protokoll (nach der letzten langen Pause) – leer, wenn er vorbei ist */
export function currentEvening(log: readonly LogEntry[], now: number): LogEntry[] {
  const last = log.at(-1);
  if (!last || now - last.at > NEW_EVENING_MS) return [];
  let start = log.length - 1;
  while (start > 0 && log[start]!.at - log[start - 1]!.at <= NEW_EVENING_MS) start--;
  return log.slice(start);
}

/** Zusammenfassung des laufenden Abends – null, wenn zu wenig lief oder der Abend vorbei ist (lange Pause) */
export function summarize(log: readonly LogEntry[], now: number): Recap | null {
  const evening = currentEvening(log, now);
  if (evening.length < MIN_SONGS) return null;
  // gehörte Zeit: bis zum nächsten Song, höchstens die Songlänge
  const ms = evening.reduce((sum, e, i) => {
    const next = evening[i + 1]?.at ?? Math.min(now, e.at + e.durationMs);
    return sum + Math.max(0, Math.min(next - e.at, e.durationMs));
  }, 0);
  const byArtist = new Map<string, number>();
  for (const e of evening) byArtist.set(e.artist, (byArtist.get(e.artist) ?? 0) + 1);
  const [name, songs] = [...byArtist].sort((a, b) => b[1] - a[1])[0]!;
  return {
    songs: evening.length,
    minutes: Math.round(ms / 60_000),
    since: evening[0]!.at,
    highlights: evening.filter((e) => e.phase === "hoehepunkt").map((e) => e.title),
    encores: evening.filter((e) => e.phase === "zugabe").map((e) => e.title),
    liked: evening.filter((e) => e.liked).length,
    ...(songs >= 2 ? { topArtist: { name, songs } } : {}),
    tips: tipsFor(evening),
    discovered: [...new Set(evening.flatMap((e) => e.discovered ?? []))],
    lastShown: evening.findLast((e) => e.shown?.length)?.shown ?? [],
    recent: evening.slice(-8).reverse(),
    setlist: evening.slice(-30),
    stimmung: evening.slice(-30).flatMap((e) => (typeof e.stimmung === "number" ? [e.stimmung] : [])),
    momente: evening.some((e) => e.momente?.length) ? highlightsOf(evening) : [],
  };
}
