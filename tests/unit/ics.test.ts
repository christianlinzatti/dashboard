import { describe, expect, it } from "vitest";
import { buildIcs, foldLine, icsText } from "@/lib/concerts/ics";

const ev = {
  artistName: "Wanda",
  date: "2026-12-19",
  time: "22:30",
  venue: "Stadthalle, Halle D",
  city: "Wien",
  lat: 48.2,
  lon: 16.33,
  ticketUrl: "https://tickets.example/x",
};

describe("Kalender-Export (iCalendar)", () => {
  it("Termin mit Ortszeit, Ende über Mitternacht, Erinnerungen, maskierter Ort", () => {
    const ics = buildIcs([ev], { now: Date.parse("2026-11-30T12:00:00Z") });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("DTSTART;TZID=Europe/Vienna:20261219T223000");
    expect(unfolded).toContain("DTEND;TZID=Europe/Vienna:20261220T013000");
    expect(unfolded).toContain("LOCATION:Stadthalle\\, Halle D\\, Wien");
    expect(unfolded).toContain("TRIGGER:-P1D");
    expect(unfolded).toContain("TRIGGER:-PT3H");
    expect(unfolded).toContain("DTSTAMP:20261130T120000Z");
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("gleiche Kennung bei jedem Abruf, ohne Uhrzeit 20 Uhr", () => {
    const a = buildIcs([{ ...ev, time: undefined }]);
    const b = buildIcs([{ ...ev, time: undefined }]);
    const uid = (s: string) => s.match(/UID:(.+)/)![1];
    expect(uid(a)).toBe(uid(b));
    expect(a).toContain("DTSTART;TZID=Europe/Vienna:20261219T200000");
    expect(a.replace(/\r\n /g, "")).toContain("Beginn unbekannt");
  });
  it("Maskieren und Falten", () => {
    expect(icsText("a;b,c\\d\ne")).toBe(String.raw`a\;b\,c\\d\ne`);
    expect(icsText(";")).toHaveLength(2); // Backslash + Semikolon
    const long = `SUMMARY:${"ä".repeat(60)}`;
    const folded = foldLine(long);
    expect(folded.split("\r\n ").join("")).toBe(long);
    for (const l of folded.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});
