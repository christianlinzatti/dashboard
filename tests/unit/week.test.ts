import { describe, expect, it, vi } from "vitest";
import { createLastfm } from "@/lib/personal/lastfm";
import { topFromRecent, weekStats } from "@/lib/personal/week";

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const item = (artist: string) => ({ track: { artists: [{ name: artist }, { name: "Gast" }] } });

describe("Deine Woche", () => {
  it("Spotify: Hauptkünstler der letzten Songs zählen", () => {
    expect(topFromRecent({ items: [item("B"), item("A"), item("B"), item("C"), item("A"), item("B")] }, 2)).toEqual([
      { name: "B", plays: 3 },
      { name: "A", plays: 2 },
    ]);
    expect(topFromRecent({ kaputt: true })).toEqual([]);
  });

  it("Last.fm (Zahlen als Strings laut Doku) mit ähnlichen Künstlern ohne die Top-Liste", async () => {
    const http = vi.fn(async (url: string) => {
      if (url.includes("user.gettopartists"))
        return ok({
          topartists: {
            artist: [
              { name: "Queen", playcount: "42" },
              { name: "Wanda", playcount: "7" },
            ],
          },
        });
      return ok({
        similarartists: {
          artist: [
            { name: "Wanda", match: "0.9" },
            { name: "David Bowie", match: "0.8" },
          ],
        },
      });
    });
    const lastfm = createLastfm({ apiKey: "K", user: "u" }, http);
    const spotify = vi.fn();
    const s = await weekStats({ spotify, lastfm });
    expect(s).toEqual({
      source: "lastfm",
      top: [
        { name: "Queen", plays: 42 },
        { name: "Wanda", plays: 7 },
      ],
      similar: ["David Bowie"],
    });
    expect(String(http.mock.calls[0]![0])).toContain("period=7day");
    expect(spotify).not.toHaveBeenCalled();
  });

  it("Last.fm gestört → Spotify", async () => {
    const lastfm = createLastfm({ apiKey: "K", user: "u" }, async () => ok({ error: 8, message: "weg" }));
    const s = await weekStats({ spotify: async () => ok({ items: [item("X")] }), lastfm });
    expect(s).toEqual({ source: "spotify", top: [{ name: "X", plays: 1 }], similar: [] });
  });

  it("ohne Last.fm: ähnliche Künstler von Deezer, ohne die aus der Top-Liste", async () => {
    const related = vi.fn(async () => ["Y", "Z", "W", "V"]);
    const s = await weekStats({ spotify: async () => ok({ items: [item("X"), item("X"), item("Y")] }), lastfm: null, related });
    expect(related).toHaveBeenCalledWith("X");
    expect(s).toEqual({
      source: "spotify",
      top: [
        { name: "X", plays: 2 },
        { name: "Y", plays: 1 },
      ],
      similar: ["Z", "W", "V"],
    });
  });

  it("Deezer gestört → keine ähnlichen, Statistik bleibt", async () => {
    const s = await weekStats({
      spotify: async () => ok({ items: [item("X")] }),
      lastfm: null,
      related: async () => Promise.reject(new Error("Deezer 500")),
    });
    expect(s).toEqual({ source: "spotify", top: [{ name: "X", plays: 1 }], similar: [] });
  });
});
