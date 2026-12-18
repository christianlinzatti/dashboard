import { describe, expect, it, vi } from "vitest";
import { expectedSetlist, isNewRelease, mostPlayed, timelineByYear } from "@/lib/artist/history";
import { artistProfileFor, loadArtistProfile, sortReleases } from "@/lib/artist/profile";
import { lastSetlist, setlistHistory } from "@/lib/concerts/providers";
import { memoryCache } from "@/lib/lyrics/cache";

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const img = (w: number) => ({ url: `https://i.scdn.co/${w}.jpg`, width: w, height: w });

const setlists = {
  setlist: [
    {
      eventDate: "20-11-2026",
      url: "https://www.setlist.fm/x1",
      artist: { name: "Wanda" },
      venue: { name: "Stadthalle", city: { name: "Wien" } },
      tour: { name: "Tour 2026" },
      sets: { set: [{ song: [{ name: "Bologna" }, { name: "Columbo" }] }] },
    },
    { eventDate: "18-11-2026", artist: { name: "Wanda" }, venue: { name: "Arena", city: { name: "Graz" } } },
    { eventDate: "02-07-2025", artist: { name: "Wanda" }, sets: { set: [{ song: [{ name: "Bologna" }] }] } },
    { eventDate: "01-07-2025", artist: { name: "Wanda Jackson" }, sets: { set: [{ song: [{ name: "x" }] }] } },
  ],
};

describe("Setlist-Historie (Format laut setlist.fm-Doku)", () => {
  it("alle Konzerte des Künstlers, Namensvettern nicht; letzte mit Songs für die Kiosk-Karte", async () => {
    const http = vi.fn(async () => ok(setlists));
    const h = await setlistHistory("K", "Wanda", http as unknown as typeof fetch);
    expect(h.map((s) => s.date)).toEqual(["2026-11-20", "2026-11-18", "2025-07-02"]);
    expect(h[0]).toMatchObject({ venue: "Stadthalle", city: "Wien", tour: "Tour 2026", url: "https://www.setlist.fm/x1" });
    expect(h[1]!.songs).toEqual([]);
    const last = await lastSetlist("K", "Wanda", http as unknown as typeof fetch);
    expect(last).toMatchObject({ date: "2026-11-20", city: "Wien", tour: "Tour 2026", songs: ["Bologna", "Columbo"] });
    // Live-Statistik über alle Konzerte mit Songs (lib/show/live-wissen.ts)
    expect(last?.stats).toMatchObject({ shows: 2, songs: { bologna: { n: 2 } } });
    expect(await setlistHistory("K", "x", (async () => new Response("", { status: 404 })) as unknown as typeof fetch)).toEqual(
      [],
    );
  });

  it("Zeitleiste nach Jahr und oft gespielte Songs", () => {
    const list = [
      { date: "2025-07-02", songs: ["Bologna"] },
      { date: "2026-11-20", songs: ["Bologna", "Columbo", "bologna"] },
    ];
    expect(timelineByYear(list).map((y) => [y.year, y.items.length])).toEqual([
      ["2026", 1],
      ["2025", 1],
    ]);
    expect(mostPlayed(list)).toEqual([{ title: "Bologna", count: 2 }]);
  });
});

describe("Releases", () => {
  it("neueste zuerst, gleicher Titel nur einmal; „neu“ höchstens 90 Tage", () => {
    const r = sortReleases([
      { title: "Alt", kind: "album", date: "2019" },
      { title: "Bologna", kind: "single", date: "2026-10-01" },
      { title: "Bologna", kind: "album", date: "2026-09-01" },
    ]);
    expect(r.map((x) => [x.title, x.kind])).toEqual([
      ["Bologna", "single"],
      ["Alt", "album"],
    ]);
    expect(isNewRelease({ date: "2026-10-01" }, "2026-11-30")).toBe(true);
    expect(isNewRelease({ date: "2026-06-01" }, "2026-11-30")).toBe(false);
    expect(isNewRelease({ date: "2026" }, "2026-11-30")).toBe(false);
  });
});

describe("Künstlerprofil", () => {
  const spotify = vi.fn(async (path: string) => {
    if (path.startsWith("/search"))
      return ok({
        artists: { items: [{ id: "0123456789abcdefghij", name: "Wanda", genres: ["austropop"], images: [img(640), img(160)] }] },
      });
    if (path.includes("/top-tracks"))
      return ok({ tracks: [{ name: "Bologna", uri: "spotify:track:1", album: { name: "Amore", images: [img(640), img(64)] } }] });
    if (path.includes("/albums"))
      return ok({
        items: [
          { name: "Amore", album_type: "album", release_date: "2014-10-03", total_tracks: 11, images: [img(300)] },
          { name: "Neu", album_type: "single", release_date: "2026-11-01", images: [] },
        ],
      });
    return ok({}, 404);
  });

  it("Spotify (Suche über den Namen), Top-Songs, Releases, Setlists", async () => {
    const http = vi.fn(async () => ok(setlists));
    const p = await loadArtistProfile({ name: "wanda" }, { call: spotify, http, setlistKey: "K" });
    expect(p.artist).toMatchObject({ id: "0123456789abcdefghij", name: "Wanda", genres: ["austropop"], imageUrl: img(640).url });
    expect(p.topSource).toBe("spotify");
    expect(p.topTracks[0]).toMatchObject({ title: "Bologna", album: "Amore", imageUrl: img(64).url, uri: "spotify:track:1" });
    expect(p.releases.map((r) => r.title)).toEqual(["Neu", "Amore"]);
    expect(p.setlists).toHaveLength(3);
    expect(p.issues).toEqual([]);
    expect(p.partial).toBeUndefined();
  });

  it("ohne Spotify-Top-Songs: Last.fm; fehlender Schlüssel ist kein Ausfall", async () => {
    const call = vi.fn(async (path: string) =>
      path.includes("/top-tracks")
        ? ok({}, 403)
        : path.includes("/albums")
          ? ok({ items: [] })
          : ok({ id: "0123456789abcdefghij", name: "Wanda" }),
    );
    const http = vi.fn<(url: string) => Promise<Response>>(async () =>
      ok({ toptracks: { track: [{ name: "Bologna", playcount: "123456", url: "https://www.last.fm/x" }] } }),
    );
    const p = await loadArtistProfile({ id: "0123456789abcdefghij", name: "Wanda" }, { call, http, lastfmKey: "L" });
    expect(p.topSource).toBe("lastfm");
    expect(p.topTracks).toEqual([{ title: "Bologna", plays: 123456, url: "https://www.last.fm/x" }]);
    expect(String(http.mock.calls[0]![0])).toContain("method=artist.gettoptracks");
    expect(p.issues).toEqual(["Setlist-Historie: SETLISTFM_API_KEY fehlt"]);
    expect(p.partial).toBeUndefined();
  });

  it("gestörte Quelle → nur kurz gecacht; vollständiges Profil kommt aus dem Cache", async () => {
    const cache = memoryCache();
    const set = vi.spyOn(cache, "set");
    const broken = vi.fn(async () => {
      throw new Error("weg");
    });
    const p = await artistProfileFor({ name: "Wanda" }, { cache, call: broken, http: vi.fn() });
    expect(p.partial).toBe(true);
    expect(set.mock.calls[0]![2]).toBeLessThan(3600);
    const http = vi.fn(async () => ok(setlists));
    await artistProfileFor({ name: "Bilderbuch" }, { cache, call: spotify, http, setlistKey: "K" });
    const again = await artistProfileFor({ name: "Bilderbuch" }, { cache, call: broken, http });
    expect(again.partial).toBeUndefined();
  });
});

describe("Erwartete Setlist", () => {
  const show = (date: string, songs: string[], tour?: string) => ({ date, songs, ...(tour ? { tour } : {}) });
  it("Songs der aktuellen Tour ab 30 %, in typischer Reihenfolge", () => {
    const e = expectedSetlist(
      [
        show("2026-11-20", ["Intro", "Bologna", "Columbo", "Zugabe"], "Tour 2026"),
        show("2026-11-18", ["Intro", "Columbo", "Bologna", "Zugabe"], "Tour 2026"),
        show("2026-11-15", ["Intro", "Bologna", "Rarität", "Zugabe"], "Tour 2026"),
        show("2026-11-10", ["Intro", "Bologna", "Zugabe"], "Tour 2026"),
        show("2025-06-01", ["Alte Tour"], "Tour 2025"),
      ],
      "2026-11-30",
    )!;
    expect(e.basedOn).toBe(4);
    expect(e.tour).toBe("Tour 2026");
    expect(e.songs.map((s) => s.title)).toEqual(["Intro", "Bologna", "Columbo", "Zugabe"]);
    expect(e.songs.find((s) => s.title === "Bologna")!.share).toBe(1);
    expect(e.songs.find((s) => s.title === "Columbo")!.share).toBe(0.5);
    expect(e.songs.some((s) => s.title === "Rarität")).toBe(false); // nur 25 %
  });
  it("zu wenig oder zu alte Konzerte → nichts", () => {
    expect(expectedSetlist([show("2026-11-20", ["A"])], "2026-11-30")).toBeNull();
    expect(expectedSetlist([show("2024-01-01", ["A"]), show("2024-01-02", ["A"])], "2026-11-30")).toBeNull();
  });
});
