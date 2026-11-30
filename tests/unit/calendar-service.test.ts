import { describe, expect, it, vi } from "vitest";
import { buildCalendar, calendarArtists } from "@/lib/concerts/calendar-service";
import type { Concert } from "@/lib/song-context/schema";

const concert = (artistName: string, date: string): Concert => ({
  artistId: "x",
  artistName,
  date,
  venue: "Halle",
  city: "Wien",
  providers: ["tm"],
});

describe("Konzertkalender auf dem Server", () => {
  it("Favoriten zuerst, Gefolgte ohne Doppelte, Genres übernommen", () => {
    const list = calendarArtists(
      [{ name: "Wanda" }, { id: "0123456789abcdef", name: "Bilderbuch" }],
      [
        { id: "0123456789abcdef", name: "Bilderbuch", genres: ["indie"] },
        { id: "fedcba9876543210", name: "Voodoo Jürgens", genres: [] },
      ],
    );
    expect(list.map((a) => [a.name, a.source, a.genres])).toEqual([
      ["Wanda", "favorit", []],
      ["Bilderbuch", "favorit", ["indie"]],
      ["Voodoo Jürgens", "gefolgt", []],
    ]);
  });

  it("Gruppen zu 5, Ausfälle gezählt, Vergangenes weg", async () => {
    const artists = Array.from({ length: 12 }, (_, i) => ({ name: `K${i}` }));
    const fetch = vi.fn(async (batch: Array<{ id: string; name: string }>) => {
      if (batch[0]!.name === "K5") throw new Error("weg");
      return batch.map((a) => concert(a.name, a.name === "K0" ? "2020-01-01" : "2099-01-01"));
    });
    const r = await buildCalendar(artists, { fetch, today: "2026-11-30", budgetMs: 60_000 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[0]![0]).toEqual(["K0", "K1", "K2", "K3", "K4"].map((name) => ({ id: "name", name })));
    expect(r).toMatchObject({ done: 3, total: 3, failed: 1, complete: true });
    expect(r.concerts.map((c) => c.artistName)).not.toContain("K0");
    expect(r.concerts).toHaveLength(6); // K1–K4, K10, K11
  });

  it("Zeitbudget: hört auf und meldet den Zwischenstand", async () => {
    let t = 0;
    const r = await buildCalendar(
      Array.from({ length: 20 }, (_, i) => ({ name: `K${i}` })),
      {
        fetch: async (b) => {
          t += 10_000;
          return b.map((a) => concert(a.name, "2099-01-01"));
        },
        today: "2026-11-30",
        budgetMs: 15_000,
        now: () => t,
        parallel: 1,
      },
    );
    expect(r).toMatchObject({ done: 2, total: 4, complete: false });
  });
});
