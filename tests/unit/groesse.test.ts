import { describe, expect, it, vi } from "vitest";
import { chartRankOf, lastfmArtistListeners } from "@/lib/info/charts";
import { deezerArtistByName, deezerChartTracks } from "@/lib/music/deezer";
import { infoSchema } from "@/lib/song-context/schema";
import {
  CLUB_BELOW,
  CLUB_FANS_BELOW,
  forcedGroesse,
  GROESSE,
  groesseFor,
  HALLE_BELOW,
  HALLE_FANS_BELOW,
  squeezeSpots,
} from "@/lib/stage/groesse";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("Bühne nach Größe des Künstlers", () => {
  it("Hörerzahl → Club, Halle, Stadion; ohne Zahl wie bisher", () => {
    expect(groesseFor(undefined)).toBeNull();
    expect(groesseFor(null)).toBeNull();
    expect(groesseFor({})).toBeNull();
    expect(groesseFor({ listeners: 800 })).toBe("club");
    expect(groesseFor({ listeners: CLUB_BELOW })).toBe("halle");
    expect(groesseFor({ listeners: HALLE_BELOW - 1 })).toBe("halle");
    expect(groesseFor({ listeners: 40_000_000 })).toBe("stadion");
  });

  it("ohne Last.fm zählen die Fans auf Deezer (eigene Schwellen); Last.fm geht vor", () => {
    expect(groesseFor({ fans: 23_000 })).toBe("club");
    expect(groesseFor({ fans: CLUB_FANS_BELOW })).toBe("halle");
    expect(groesseFor({ fans: HALLE_FANS_BELOW })).toBe("stadion");
    expect(groesseFor({ listeners: 800, fans: 5_000_000 })).toBe("club");
  });

  it("Deezer: Fans aus der Künstlersuche, nur bei exaktem Namen", async () => {
    const http = async () =>
      ok({
        data: [
          { id: 2, name: "Faber Drive", nb_fan: 9 },
          { id: 1, name: "Faber", nb_fan: 23_471 },
        ],
      });
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    expect(await deezerArtistByName("faber", same, http)).toEqual({ id: 1, name: "Faber", fans: 23_471 });
    expect(await deezerArtistByName("Unbekannt", same, http)).toBeNull();
  });

  it("nie mehr Leute als bisher; der Club steht dichter an der Bühne", () => {
    expect(GROESSE.stadion).toEqual({ share: 1, depth: 1 });
    for (const g of Object.values(GROESSE)) expect(g.share).toBeLessThanOrEqual(1);
    expect(GROESSE.club.share).toBeLessThan(GROESSE.halle.share);
    expect(GROESSE.club.depth).toBeLessThan(GROESSE.halle.depth);
  });

  it("Plätze rücken nach vorn, die erste Reihe bleibt", () => {
    const spot = Float32Array.from([0, 4.9, 1, 0, 13, 1, 6, 8, 1]);
    squeezeSpots(spot, 0.5);
    expect(Math.hypot(spot[0]!, spot[1]!)).toBeCloseTo(4.9);
    expect(Math.hypot(spot[3]!, spot[4]!)).toBeCloseTo(4.9 + 8.1 * 0.5);
    // Richtung bleibt
    expect(spot[6]! / spot[7]!).toBeCloseTo(6 / 8);
    expect(spot[8]).toBe(1);
    const same = Float32Array.from([3, 9, 1]);
    squeezeSpots(same, 1);
    expect([...same]).toEqual([3, 9, 1]);
  });

  it("per Adresse erzwingbar", () => {
    expect(forcedGroesse("?groesse=club")).toBe("club");
    expect(forcedGroesse("?groesse=riesig")).toBeNull();
    expect(forcedGroesse("")).toBeNull();
  });

  it("Last.fm: Hörer des Künstlers (Zahlen als Strings); unbekannt → null", async () => {
    const http = vi.fn<(url: string, signal?: AbortSignal) => Promise<Response>>(async () =>
      ok({ artist: { name: "Coldplay", stats: { listeners: "7654321", playcount: "1" } } }),
    );
    expect(await lastfmArtistListeners("K", "Coldplay", http)).toBe(7_654_321);
    expect(http.mock.calls[0]![0]).toContain("method=artist.getinfo");
    expect(await lastfmArtistListeners("K", "x", async () => ok({ error: 6, message: "x" }))).toBeNull();
    expect(await lastfmArtistListeners("K", "x", async () => ok({ artist: { name: "x" } }))).toBeNull();
  });

  it("Song-Infos tragen die Reichweite optional (ältere Stände ohne)", () => {
    expect(infoSchema.parse({ artists: {}, photos: [] }).reach).toBeUndefined();
    expect(infoSchema.parse({ artists: {}, photos: [], reach: { listeners: 12 } }).reach).toEqual({ listeners: 12 });
    expect(infoSchema.parse({ artists: {}, photos: [], reach: { fans: 5 } }).reach).toEqual({ fans: 5 });
  });

  describe("Chart-Aufsteiger füllen die Halle", () => {
    it("ein Song in den Charts hebt den Club zur Halle – nicht weiter, und ohne Reichweite ändert sich nichts", () => {
      expect(groesseFor({ listeners: 800, chartRank: 42 })).toBe("halle");
      expect(groesseFor({ fans: 23_000, chartRank: 1 })).toBe("halle");
      expect(groesseFor({ listeners: CLUB_BELOW, chartRank: 1 })).toBe("halle");
      expect(groesseFor({ listeners: 40_000_000, chartRank: 3 })).toBe("stadion");
      expect(groesseFor({ chartRank: 5 })).toBeNull();
      expect(() => infoSchema.parse({ artists: {}, photos: [], reach: { fans: 10, chartRank: 7 } })).not.toThrow();
    });

    it("liest die weltweiten Deezer-Charts (Platz aus `position`, sonst aus der Reihenfolge)", async () => {
      const http = vi.fn<(url: string) => Promise<Response>>(async () =>
        ok({
          data: [
            { id: 1, title: "Neon (Radio Edit)", title_short: "Neon", position: 1, artist: { id: 9, name: "Mira Sol" } },
            { id: 2, title: "Kaputt", artist: { id: 8, name: "Zwei" } },
            { id: 3, oops: true },
          ],
          total: 3,
        }),
      );
      const list = await deezerChartTracks(100, http);
      expect(String(http.mock.calls[0]![0])).toContain("api.deezer.com/chart/0/tracks");
      expect(list).toEqual([
        { rank: 1, title: "Neon", artist: "Mira Sol" },
        { rank: 2, title: "Kaputt", artist: "Zwei" },
      ]);
      await expect(deezerChartTracks(100, async () => ok({ error: { code: 4 } }))).rejects.toThrow("Deezer 4");
    });

    it("findet den Song nach Künstler und Titel, Zusätze im Titel zählen nicht", () => {
      const chart = [
        { rank: 3, title: "Lichterkette", artist: "Mira Sol" },
        { rank: 9, title: "Sommer in der Stadt", artist: "Die Ärzte" },
      ];
      expect(chartRankOf(chart, { artist: "Mira Sol", title: "Lichterkette (feat. Kai Vento)" })).toBe(3);
      expect(chartRankOf(chart, { artist: "die ärzte", title: "Sommer in der Stadt - Remastered 2024" })).toBe(9);
      // gleicher Titel, anderer Künstler: kein Treffer
      expect(chartRankOf(chart, { artist: "Jemand", title: "Lichterkette" })).toBeNull();
      expect(chartRankOf(chart, { artist: "Mira Sol", title: "" })).toBeNull();
    });
  });
});
