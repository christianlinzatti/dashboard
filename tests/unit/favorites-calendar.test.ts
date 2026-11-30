import { describe, expect, it } from "vitest";
import { reminderToEvent } from "@/lib/concerts/reminders";
import {
  applyFavorite,
  emptyFavorites,
  eventKey,
  FavoriteLimitError,
  favEventSchema,
  favoriteMomentFor,
  mergeEvents,
  notifyEvents,
  isFavoriteArtist,
  isFavoriteEvent,
  matchesGenres,
  MAX_FAV_GENRES,
  type Favorites,
} from "@/lib/favorites";
import {
  dueNotifications,
  eventStartMs,
  localDay,
  zonedMs,
  groupByMonth,
  mergeCalendar,
  pruneSent,
  radarPoint,
  radarRings,
  toFavEvent,
} from "@/lib/concerts/calendar";
import type { Concert } from "@/lib/song-context/schema";

const today = "2026-11-30";
const ev = { artistName: "Wanda", date: "2026-12-19", time: "20:00", venue: "Stadthalle", city: "Wien" };

describe("Favoriten-Sammlungen", () => {
  it("Künstler: per ID oder Name, ohne Doppelte, ID bleibt erhalten", () => {
    let f = applyFavorite(emptyFavorites(), { kind: "artist", item: { id: "0123456789abcdef", name: "Wanda" }, on: true }, today);
    f = applyFavorite(f, { kind: "artist", item: { name: "wanda" }, on: true }, today);
    expect(f.artists).toEqual([{ id: "0123456789abcdef", name: "wanda" }]);
    expect(isFavoriteArtist(f, { name: "WANDA" })).toBe(true);
    f = applyFavorite(f, { kind: "artist", item: { name: "Wanda" }, on: false }, today);
    expect(f.artists).toEqual([]);
  });

  it("Konzerte: Vergangenes fällt weg, sortiert nach Datum", () => {
    const past = { ...ev, date: "2026-01-01" };
    let f: Favorites = { ...emptyFavorites(), events: [past] };
    f = applyFavorite(f, { kind: "event", item: ev, on: true }, today);
    f = applyFavorite(f, { kind: "event", item: { ...ev, date: "2026-12-01", city: "Graz" }, on: true }, today);
    expect(f.events.map((e) => e.date)).toEqual(["2026-12-01", "2026-12-19"]);
    expect(isFavoriteEvent(f, { artistName: "wanda", date: "2026-12-19", city: "WIEN" })).toBe(true);
    // vergangenes Konzert lässt sich nicht merken
    expect(applyFavorite(f, { kind: "event", item: past, on: true }, today).events).toHaveLength(2);
  });

  it("Ticket-Link nur http(s)", () => {
    expect(favEventSchema.safeParse({ ...ev, ticketUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(favEventSchema.safeParse({ ...ev, ticketUrl: "https://x.at/t" }).success).toBe(true);
  });

  it("Genres: Grenze mit verständlichem Fehler", () => {
    const f = { ...emptyFavorites(), genres: Array.from({ length: MAX_FAV_GENRES }, (_, i) => `genre ${i}`) };
    expect(() => applyFavorite(f, { kind: "genre", item: "neu", on: true }, today)).toThrow(FavoriteLimitError);
    expect(applyFavorite(f, { kind: "genre", item: "genre 1", on: false }, today).genres).toHaveLength(MAX_FAV_GENRES - 1);
  });

  it("Genre passt auch als Teilwort", () => {
    expect(matchesGenres(["austrian indie", "pop"], ["indie"])).toBe(true);
    expect(matchesGenres(["Hip-Hop"], ["hip hop"])).toBe(true);
    expect(matchesGenres(["indietronica"], ["indie"])).toBe(false);
    expect(matchesGenres(["pop"], [])).toBe(false);
  });
});

describe("Konzertkalender", () => {
  const c = (date: string, city: string, extra: Partial<Concert> = {}): Concert => ({
    artistId: "a",
    artistName: "Wanda",
    date,
    venue: "Halle",
    city,
    providers: ["tm"],
    ...extra,
  });

  it("nach Monat gruppiert, zusammengeführt ohne Doppelte und Vergangenes", () => {
    const merged = mergeCalendar(
      [
        [c("2027-01-05", "Wien"), c("2026-12-19", "Graz")],
        [c("2026-12-19", "graz"), c("2026-11-01", "Linz")],
      ],
      today,
    );
    expect(merged.map((x) => x.date)).toEqual(["2026-12-19", "2027-01-05"]);
    const g = groupByMonth(merged);
    expect(g.map((x) => x.label)).toEqual(["Dezember 2026", "Jänner 2027"]);
    expect(g[0]!.items).toHaveLength(1);
  });

  it("Merken übernimmt nur gültige Felder", () => {
    const f = toFavEvent(c("2026-12-19", "Wien", { time: "abends", ticketUrl: "javascript:x", lat: 48.2, lon: 16.37 }));
    expect(f).toEqual({ artistName: "Wanda", date: "2026-12-19", venue: "Halle", city: "Wien", lat: 48.2, lon: 16.37 });
  });

  it("Karte: Himmelsrichtung und Rand", () => {
    const home = { lat: 48.21, lon: 16.37 }; // Wien
    const graz = radarPoint(home, { lat: 47.07, lon: 15.44 }, 200);
    expect(graz.y).toBeGreaterThan(0); // südlich
    expect(graz.x).toBeLessThan(0); // westlich
    expect(graz.km).toBeGreaterThan(130);
    expect(graz.km).toBeLessThan(160);
    expect(graz.outside).toBe(false);
    const berlin = radarPoint(home, { lat: 52.52, lon: 13.4 }, 200);
    expect(berlin.outside).toBe(true);
    expect(Math.hypot(berlin.x, berlin.y)).toBeCloseTo(1, 5);
    expect(radarRings(300)).toEqual([100, 200, 300]);
    expect(radarRings(50)).toEqual([15, 30, 50]);
  });
});

describe("Benachrichtigungen vor Terminen", () => {
  const start = eventStartMs(ev);
  const at = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime();
  it("am Vortag ab 10 Uhr und 3 h vorher, je einmal", () => {
    expect(dueNotifications([ev], at("2026-12-18", "09:59"), new Set())).toEqual([]);
    const day = dueNotifications([ev], at("2026-12-18", "10:00"), new Set());
    expect(day).toHaveLength(1);
    expect(day[0]!.title).toBe("Morgen live: Wanda");
    expect(day[0]!.body).toBe("Morgen 20:00 Uhr · Stadthalle, Wien");
    expect(dueNotifications([ev], at("2026-12-18", "22:00"), new Set([day[0]!.key]))).toEqual([]);
    const soon = dueNotifications([ev], start - 2 * 3600_000, new Set([day[0]!.key]));
    expect(soon.map((n) => [n.stage, n.title])).toEqual([["gleich", "Gleich live: Wanda"]]);
    expect(dueNotifications([ev], start + 60_000, new Set())).toEqual([]);
  });
  it("erst am Konzerttag gemerkt: „Heute live“", () => {
    const n = dueNotifications([ev], at("2026-12-19", "11:00"), new Set());
    expect(n.map((x) => [x.stage, x.title, x.body])).toEqual([
      ["morgen", "Heute live: Wanda", "Heute 20:00 Uhr · Stadthalle, Wien"],
    ]);
  });
  it("ohne Uhrzeit gilt 20 Uhr; nach der späten Stufe keine frühe mehr", () => {
    const noTime = { ...ev, time: undefined };
    expect(eventStartMs(noTime)).toBe(start);
    const k = `${eventKey(ev)}|gleich`;
    expect(dueNotifications([noTime], at("2026-12-18", "12:00"), new Set([k]))).toEqual([]);
  });
  it("Server in UTC: Termine in Wiener Ortszeit, inkl. Sommerzeit", () => {
    expect(new Date(zonedMs("2026-12-19", "20:00", "Europe/Vienna")).toISOString()).toBe("2026-12-19T19:00:00.000Z");
    expect(new Date(zonedMs("2026-07-01", "20:00", "Europe/Vienna")).toISOString()).toBe("2026-07-01T18:00:00.000Z");
    // Zeitumstellung: 29. 3. 2026 um 2 Uhr → 3 Uhr
    expect(new Date(zonedMs("2026-03-29", "12:00", "Europe/Vienna")).toISOString()).toBe("2026-03-29T10:00:00.000Z");
    expect(localDay(Date.parse("2026-12-18T23:30:00Z"), "Europe/Vienna")).toBe("2026-12-19");
    // 10 Uhr Wien am Vortag = 9 Uhr UTC
    const tz = "Europe/Vienna";
    expect(dueNotifications([ev], Date.parse("2026-12-18T08:59:00Z"), new Set(), tz)).toEqual([]);
    expect(dueNotifications([ev], Date.parse("2026-12-18T09:00:00Z"), new Set(), tz)).toHaveLength(1);
    expect(dueNotifications([ev], Date.parse("2026-12-19T16:30:00Z"), new Set(), tz)[0]!.stage).toBe("gleich");
  });
  it("gemerkte Schlüssel vergangener Termine werden aufgeräumt", () => {
    const k = `${eventKey(ev)}|morgen`;
    expect(pruneSent([k, "alt|2020-01-01|x|gleich"], [ev])).toEqual([k]);
  });
});

describe("Lieblingskünstler-Moment", () => {
  const song = {
    artists: [
      { spotifyId: "0123456789abcdef", name: "Mira Sol" },
      { spotifyId: "fedcba9876543210", name: "Kai Vento" },
    ],
    concerts: [
      { artistName: "Mira Sol", date: "2027-02-01", city: "Berlin", venue: "Arena", distanceKm: 520 },
      { artistName: "Mira Sol", date: "2027-01-10", city: "Graz", venue: "Halle", distanceKm: 145 },
      { artistName: "Kai Vento", date: "2026-12-05", city: "Wien", venue: "Gasometer", distanceKm: 2 },
    ],
    concertArea: { radiusKm: 200 },
  };
  it("Favorit per ID oder Name; nächster Termin im Umkreis nur von Favoriten", () => {
    const fav = { ...emptyFavorites(), artists: [{ id: "0123456789abcdef", name: "Anderer Name" }] };
    expect(favoriteMomentFor(song, fav, "2026-11-30")).toEqual({ names: ["Mira Sol"], concert: song.concerts[1] });
    const byName = { ...emptyFavorites(), artists: [{ name: "kai vento" }] };
    expect(favoriteMomentFor(song, byName, "2026-11-30")?.concert?.city).toBe("Wien");
    expect(favoriteMomentFor(song, emptyFavorites(), "2026-11-30")).toBeNull();
    expect(favoriteMomentFor({ ...song, concerts: [] }, byName, "2026-11-30")).toEqual({ names: ["Kai Vento"] });
  });
});

describe("Automatische Erinnerungen im Konto", () => {
  it("zusammenführen: ohne Doppelte, Neues gewinnt, Vergangenes weg, höchstens 30", () => {
    const old = { ...ev, ticketUrl: "https://alt.example" };
    const merged = mergeEvents([old, { ...ev, date: "2020-01-01" }], [{ ...ev, ticketUrl: "https://neu.example" }], today);
    expect(merged).toEqual([{ ...ev, ticketUrl: "https://neu.example" }]);
    const many = Array.from({ length: 40 }, (_, i) => ({ ...ev, city: `Ort ${i}` }));
    expect(mergeEvents([], many, today)).toHaveLength(30);
  });
  it("für Push und Kalender: gemerkte und automatische zusammen", () => {
    const fav = { ...emptyFavorites(), events: [ev] };
    const auto = [
      { ...ev, artistName: "WANDA" },
      { ...ev, city: "Graz" },
    ];
    expect(notifyEvents(fav, auto, today).map((e) => e.city)).toEqual(["Wien", "Graz"]);
    expect(notifyEvents(undefined, undefined, today)).toEqual([]);
  });
  it("Erinnerung → Termin: nur gültige Uhrzeit und Ticket-Links", () => {
    expect(
      reminderToEvent({
        key: "k",
        artistName: "Wanda",
        date: "2026-12-19",
        time: "abends",
        city: "Wien",
        venue: "Halle",
        ticketUrl: "javascript:x",
        reason: "folgst",
      }),
    ).toEqual({ artistName: "Wanda", date: "2026-12-19", city: "Wien", venue: "Halle" });
  });
});
