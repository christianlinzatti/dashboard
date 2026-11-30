import { eventKey, type FavEvent } from "@/lib/favorites";
import type { Concert } from "@/lib/song-context/schema";

/**
 * Konzertkalender: Termine nach Monat gruppiert, Lage auf der Umgebungskarte (Radar um den Heimatort, ohne
 * Kartendienst) und Benachrichtigungen kurz vor gemerkten Terminen. Reine Funktionen – die Seite liefert die Daten.
 */

/** ohne Uhrzeit beginnt ein Konzert hier (für Benachrichtigungen) */
export const DEFAULT_START = "20:00";

/** Beginn in Ortszeit des Geräts (ms) */
export function eventStartMs(e: { date: string; time?: string }): number {
  return new Date(`${e.date}T${e.time ?? DEFAULT_START}:00`).getTime();
}

const MONTH = new Intl.DateTimeFormat("de-AT", { month: "long", year: "numeric", timeZone: "UTC" });
export const monthLabel = (ym: string) => MONTH.format(new Date(`${ym}-01T00:00:00Z`));

export type MonthGroup<T> = { month: string; label: string; items: T[] };

/** nach Datum sortiert, je Monat eine Gruppe */
export function groupByMonth<T extends { date: string; time?: string }>(items: readonly T[]): MonthGroup<T>[] {
  const out: MonthGroup<T>[] = [];
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
  for (const it of sorted) {
    const m = it.date.slice(0, 7);
    const last = out.at(-1);
    if (last?.month === m) last.items.push(it);
    else out.push({ month: m, label: monthLabel(m), items: [it] });
  }
  return out;
}

/** Termine mehrerer Abfragen zusammenführen (gleicher Künstler, Tag und Ort nur einmal), Vergangenes weg */
export function mergeCalendar(lists: ReadonlyArray<readonly Concert[]>, today: string): Concert[] {
  const byKey = new Map<string, Concert>();
  for (const l of lists) for (const c of l) if (c.date >= today && !byKey.has(eventKey(c))) byKey.set(eventKey(c), c);
  return [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Konzert als merkbarer Termin */
export function toFavEvent(c: Concert): FavEvent {
  return {
    artistName: c.artistName,
    date: c.date,
    ...(c.time && /^\d{2}:\d{2}$/.test(c.time) ? { time: c.time } : {}),
    venue: c.venue.slice(0, 200),
    city: c.city.slice(0, 120),
    ...(c.lat !== undefined && c.lon !== undefined ? { lat: c.lat, lon: c.lon } : {}),
    ...(c.ticketUrl && /^https?:\/\//.test(c.ticketUrl) ? { ticketUrl: c.ticketUrl } : {}),
  };
}

/**
 * Lage eines Orts auf der Umgebungskarte: Heimatort in der Mitte, Rand = Umkreis. x nach Osten, y nach Süden (wie
 * SVG), je −1..1; weiter weg wird an den Rand gesetzt (`outside`). Flache Näherung – für ein paar hundert km genau
 * genug.
 */
export function radarPoint(
  home: { lat: number; lon: number },
  p: { lat: number; lon: number },
  radiusKm: number,
): { x: number; y: number; km: number; outside: boolean } {
  const kx = 111.32 * Math.cos((home.lat * Math.PI) / 180);
  const dx = (p.lon - home.lon) * kx;
  const dy = (home.lat - p.lat) * 110.57;
  const km = Math.hypot(dx, dy);
  const r = Math.max(radiusKm, 1);
  const s = km > r ? r / km : 1;
  return { x: (dx * s) / r, y: (dy * s) / r, km: Math.round(km), outside: km > r };
}

/** Ringe der Karte (km): drei gleichmäßige, gerundete Abstände bis zum Umkreis */
export function radarRings(radiusKm: number): number[] {
  const step = radiusKm / 3;
  const to = (n: number) => Math.max(Math.round(step / n) * n, n);
  const nice = step >= 100 ? to(50) : step >= 20 ? to(10) : step >= 5 ? to(5) : to(1);
  return [nice, nice * 2, radiusKm];
}

/** Benachrichtigungen: am Vortag (24 h vorher) und kurz davor (3 h vorher) */
export const NOTIFY_STAGES = [
  { id: "morgen", beforeMs: 24 * 3600_000 },
  { id: "gleich", beforeMs: 3 * 3600_000 },
] as const;
export type NotifyStage = (typeof NOTIFY_STAGES)[number]["id"];

export type DueNotification = { key: string; stage: NotifyStage; title: string; body: string; tag: string };

type Notifiable = Pick<FavEvent, "artistName" | "date" | "time" | "venue" | "city">;

const timeText = (e: Notifiable) => (e.time ? `${e.time} Uhr` : "am Abend");

/**
 * Welche Benachrichtigungen jetzt fällig sind: jeder Termin höchstens einmal je Stufe (`sent` enthält bereits
 * gezeigte Schlüssel). Ist schon die späte Stufe fällig, entfällt die frühe. Nach Beginn kommt nichts mehr.
 */
export function dueNotifications(events: readonly Notifiable[], now: number, sent: ReadonlySet<string>): DueNotification[] {
  const out: DueNotification[] = [];
  for (const e of events) {
    const start = eventStartMs(e);
    if (!Number.isFinite(start) || start <= now) continue;
    const k = eventKey(e);
    // späteste fällige Stufe
    const stage = [...NOTIFY_STAGES].reverse().find((s) => start - now <= s.beforeMs);
    if (!stage) continue;
    const key = `${k}|${stage.id}`;
    if (sent.has(key) || (stage.id === "morgen" && sent.has(`${k}|gleich`))) continue;
    const where = [e.venue, e.city].filter(Boolean).join(", ");
    out.push({
      key,
      stage: stage.id,
      tag: `konzert-${k}`,
      title: stage.id === "gleich" ? `Gleich live: ${e.artistName}` : `Morgen live: ${e.artistName}`,
      body: `${stage.id === "gleich" ? "Heute" : "Morgen"} ${timeText(e)} · ${where}`,
    });
  }
  return out;
}

/** gemerkte Schlüssel aufräumen: nur die von noch kommenden Terminen behalten */
export function pruneSent(sent: Iterable<string>, events: readonly Notifiable[]): string[] {
  const live = new Set(events.map(eventKey));
  return [...sent].filter((k) => live.has(k.slice(0, k.lastIndexOf("|"))));
}
