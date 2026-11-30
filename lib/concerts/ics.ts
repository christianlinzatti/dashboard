import { DEFAULT_START } from "./calendar";
import { eventKey, type FavEvent } from "@/lib/favorites";

/**
 * Gemerkte Konzerte als iCalendar (RFC 5545) – zum Abonnieren im Handy-Kalender (Google, Apple, Outlook) oder als
 * Datei. Zeiten in Ortszeit der Zeitzone (Standard Wien), Dauer 3 Stunden, Erinnerung am Vortag und 3 Stunden vorher.
 */
export const ICS_TIMEZONE = "Europe/Vienna";
const DURATION_H = 3;

/** Text nach RFC 5545 maskieren */
export function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Zeilen über 75 Byte falten (Folgezeilen beginnen mit einem Leerzeichen) */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    const limit = out.length ? 74 : 75;
    if (enc.encode(cur + ch).length > limit) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const stamp = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
const local = (date: string, time: string) => `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;

function endOf(date: string, time: string): { date: string; time: string } {
  const [h, m] = time.split(":").map(Number);
  const total = h! * 60 + m! + DURATION_H * 60;
  const next = total >= 24 * 60;
  const d = next ? new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : date;
  const t = total % (24 * 60);
  return { date: d, time: `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}` };
}

/** einfache, stabile Kennung je Termin (gleich bei jedem Abruf → Kalender aktualisieren statt verdoppeln) */
function uid(e: FavEvent): string {
  let h = 2166136261;
  for (const ch of eventKey(e)) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return `${e.date.replace(/-/g, "")}-${h.toString(16)}@sonic-stage`;
}

export function buildIcs(events: readonly FavEvent[], opts: { name?: string; now?: number; tz?: string } = {}): string {
  const tz = opts.tz ?? ICS_TIMEZONE;
  const now = stamp(opts.now ?? Date.now());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sonic Stage//Konzerte//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(opts.name ?? "Sonic Stage – Konzerte")}`,
    `X-WR-TIMEZONE:${tz}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    const time = e.time ?? DEFAULT_START;
    const end = endOf(e.date, time);
    const where = [e.venue, e.city].filter(Boolean).join(", ");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid(e)}`,
      `DTSTAMP:${now}`,
      `DTSTART;TZID=${tz}:${local(e.date, time)}`,
      `DTEND;TZID=${tz}:${local(end.date, end.time)}`,
      `SUMMARY:${icsText(`${e.artistName} live`)}`,
      ...(where ? [`LOCATION:${icsText(where)}`] : []),
      ...(e.lat !== undefined && e.lon !== undefined ? [`GEO:${e.lat};${e.lon}`] : []),
      ...(e.ticketUrl ? [`URL:${e.ticketUrl}`] : []),
      `DESCRIPTION:${icsText(`${e.time ? "" : "Beginn unbekannt (20 Uhr angenommen). "}Gemerkt in Sonic Stage.${e.ticketUrl ? ` Tickets: ${e.ticketUrl}` : ""}`)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsText(`Morgen: ${e.artistName}`)}`,
      "TRIGGER:-P1D",
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsText(`Gleich: ${e.artistName}`)}`,
      "TRIGGER:-PT3H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
