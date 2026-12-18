import { normalizeLine } from "@/lib/lyrics/text";
import type { LiveStats, SongStatic } from "@/lib/song-context/schema";

/**
 * Live-Wissen aus setlist.fm (KONZEPT Stufe 18): wie oft und an welcher Stelle die Band einen Song in ihren letzten
 * Konzerten (bis zu 20) gespielt hat. Drei Fälle, rein aus den Daten und ohne Zufall:
 * - finale: fast immer der letzte Song des Abends → großes Programm (Konfetti/Feuerwerk wie auf dem Höhepunkt)
 * - liebling: in fast jedem Konzert und unter den meistgespielten → die Menge singt ab der ersten Zeile mit
 * - raritaet: in den letzten Konzerten höchstens einmal → Ansage („Rarität …“) und eine überraschte, jubelnde Menge
 * Ohne Statistik (kein SETLISTFM_API_KEY, Demos) bleibt alles wie bisher.
 */
export const liveKinds = ["finale", "liebling", "raritaet"] as const;
export type LiveKind = (typeof liveKinds)[number];

export type LiveWissen = {
  kind: LiveKind;
  /** berücksichtigte Konzerte und wie oft der Song dabei war */
  shows: number;
  played: number;
  /** zuletzt live (nur Rarität, wenn bekannt) */
  date?: string;
  city?: string;
};

/** so viele Konzerte mit Songs braucht es mindestens für eine Aussage */
export const MIN_SHOWS = 5;
/** Finale: mindestens so oft gespielt und dabei mindestens zur Hälfte als letzter Song */
export const FINALE_MIN_PLAYED = 3;
export const FINALE_SHARE = 0.5;
/** Fan-Liebling: in mindestens 80 % der Konzerte und unter den fünf meistgespielten */
export const LIEBLING_SHARE = 0.8;
export const LIEBLING_TOP = 5;
/** Rarität: höchstens einmal gespielt, und das bei mindestens so vielen Konzerten */
export const RARITAET_MIN_SHOWS = 10;

/** Schlüssel eines Songtitels für den Vergleich mit setlist.fm (ohne „- Remastered“, Klammern, Satzzeichen) */
export function liveSongKey(title: string): string {
  return normalizeLine(title.replace(/\s+[-–]\s+.*$/, "").replace(/\[[^\]]*\]/g, ""));
}

export function liveWissenOf(stats: LiveStats | undefined, title: string): LiveWissen | null {
  if (!stats || stats.shows < MIN_SHOWS) return null;
  const key = liveSongKey(title);
  if (!key) return null;
  const e = stats.songs[key];
  const played = e?.n ?? 0;
  const base = { shows: stats.shows, played };
  if (e && played >= FINALE_MIN_PLAYED && e.last / played >= FINALE_SHARE) return { kind: "finale", ...base };
  if (e && played / stats.shows >= LIEBLING_SHARE) {
    const above = Object.values(stats.songs).filter((o) => o.n > played).length;
    if (above < LIEBLING_TOP) return { kind: "liebling", ...base };
  }
  if (played <= 1 && stats.shows >= RARITAET_MIN_SHOWS)
    return { kind: "raritaet", ...base, ...(e?.date && { date: e.date }), ...(e?.city && { city: e.city }) };
  return null;
}

/** Live-Wissen zum Song aus der Statistik des ersten Künstlers */
export function liveWissenFor(song: Pick<SongStatic, "artists" | "track" | "setlists">): LiveWissen | null {
  const lead = song.artists[0];
  return lead ? liveWissenOf(song.setlists?.[lead.spotifyId]?.stats, song.track.title) : null;
}

/** Demo und Sichtprüfung: ?live=finale|liebling|raritaet */
export function forcedLiveWissen(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): LiveWissen | null {
  const v = search ? new URLSearchParams(search).get("live") : null;
  if (!(liveKinds as readonly string[]).includes(v ?? "")) return null;
  const kind = v as LiveKind;
  return kind === "raritaet"
    ? { kind, shows: 20, played: 1, date: "2019-06-14", city: "Wien" }
    : { kind, shows: 20, played: kind === "finale" ? 18 : 19 };
}

const MONATE = [
  "Jänner",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

/** Ansage des Sängers zur Rarität (die anderen Fälle zeigen sich auf der Bühne) */
export function raritaetLine(w: LiveWissen, title: string): string {
  const [y, m] = (w.date ?? "").split("-");
  const wann = y && m && MONATE[Number(m) - 1] ? `${MONATE[Number(m) - 1]} ${y}` : y;
  const zuletzt = w.played && wann ? ` Zuletzt live${w.city ? ` in ${w.city}` : ""}, ${wann}.` : "";
  const selten = w.played ? `nur einmal in den letzten ${w.shows} Konzerten` : `in den letzten ${w.shows} Konzerten nie`;
  return `Eine Rarität für euch: „${title}“ – ${selten}!${zuletzt}`;
}

/** Fenster, in dem die Menge beim Fan-Liebling ab der ersten Zeile mitsingt (die ersten Zeilen bis zum ersten Refrain, höchstens 8 Zeilen) */
export const LIEBLING_LINES = 8;

export function lieblingWindow(
  lines: ReadonlyArray<{ startMs: number }> | undefined,
  firstChorusMs?: number,
): [number, number] | null {
  if (!lines?.length) return null;
  const from = lines[0]!.startMs;
  const take = lines.slice(0, LIEBLING_LINES);
  let to = take.length < lines.length ? lines[take.length]!.startMs : take.at(-1)!.startMs + 4000;
  if (firstChorusMs != null && firstChorusMs > from) to = Math.min(to, firstChorusMs);
  return to > from ? [from, to] : null;
}

/** Was die Bühne aus dem Live-Wissen macht (an der Choreografie, ohne Zufall) */
export type LivePlan = {
  kind: LiveKind;
  /** Fan-Liebling: die Menge singt in diesem Fenster mit */
  sing?: [number, number];
  /** Rarität: überraschter Jubel nach dem Einsatz */
  cheer?: [number, number];
};

/** Rarität: so viele Takte Jubel ab dem Einsatz */
export const RARITAET_CHEER_BARS = 2;

export function planLive(
  w: LiveWissen | null | undefined,
  o: { lines?: ReadonlyArray<{ startMs: number }>; firstChorusMs?: number; einsatzMs: number; barMs: number },
): LivePlan | undefined {
  if (!w) return undefined;
  if (w.kind === "liebling") {
    const sing = lieblingWindow(o.lines, o.firstChorusMs);
    return sing ? { kind: w.kind, sing } : { kind: w.kind };
  }
  if (w.kind === "raritaet") return { kind: w.kind, cheer: [o.einsatzMs, o.einsatzMs + RARITAET_CHEER_BARS * o.barMs] };
  return { kind: w.kind };
}

/** Anteil 0..1 in einem Fenster mit weichem Ein- und Ausblenden (je `fadeMs`) */
export function liveWindowAt(win: readonly [number, number] | undefined, t: number, fadeMs: number): number {
  if (!win || t <= win[0] || t >= win[1]) return 0;
  return Math.min(1, (t - win[0]) / fadeMs, (win[1] - t) / fadeMs);
}
