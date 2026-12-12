import { describe, expect, it, vi } from "vitest";
import { deezerArtistByIsrc, deezerRelated } from "@/lib/music/deezer";
import { createDiscoverService } from "@/lib/music/discover-service";
import { CACHE_TTL } from "@/lib/cache-policy";
import { memoryCache } from "@/lib/lyrics/cache";
import { discoverCardAt, formatFans } from "@/lib/discover/display";
import { CONCERT_WINDOW_MS } from "@/lib/concerts/display";
import { tickerFacts } from "@/lib/info/display";
import { similarAnswer } from "@/lib/alexa/answers";
import { derive } from "@/lib/song-context/derive";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { Derived, SongStatic } from "@/lib/song-context/schema";
import type { Snapshot } from "@/lib/song-context/snapshot";
import track from "../fixtures/deezer/track-one-more-time.json";
import related from "../fixtures/deezer/related-daft-punk.json";
import notFound from "../fixtures/deezer/not-found.json";

type Http = (url: string, init?: RequestInit) => Promise<Response>;
const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const ISRC = "GBDUW0000059";

describe("Deezer: Künstler zum Song und verwandte Künstler (echte Antworten)", () => {
  it("Künstler über die ISRC", async () => {
    const http = vi.fn<Http>(async () => ok(track));
    expect(await deezerArtistByIsrc(ISRC, http)).toEqual({ id: 27, name: "Daft Punk" });
    expect(http.mock.calls[0]![0]).toBe(`https://api.deezer.com/track/isrc:${ISRC}`);
    expect(await deezerArtistByIsrc("XXINVALID000", async () => ok(notFound))).toBeNull();
    expect(await deezerArtistByIsrc("kaputt", http)).toBeNull();
  });
  it("verwandte Künstler mit Fans und Link; Kontingent → Ausnahme", async () => {
    const http = vi.fn<Http>(async () => ok(related));
    const list = await deezerRelated(27, 12, http);
    expect(list.map((a) => a.name)).toEqual(["Justice", "Cassius", "Fatboy Slim", "The Chemical Brothers"]);
    expect(list[0]).toMatchObject({ id: 6404, link: "https://www.deezer.com/artist/6404" });
    expect(list[0]!.fans).toBeGreaterThan(0);
    expect(http.mock.calls[0]![0]).toBe("https://api.deezer.com/artist/27/related?limit=12");
    await expect(deezerRelated(27, 12, async () => ok({ error: { code: 4, message: "Quota" } }))).rejects.toThrow("4");
    expect(await deezerRelated(27, 12, async () => ok(notFound))).toEqual([]);
  });
});

/** Spotify-Attrappe: zuletzt gehört, Suche (Bild nur für Justice) und „folge ich?“ */
function spotify(opts: { recent: string[]; followed: string[] }) {
  const ids: Record<string, string> = {
    Justice: "1gR0gsQYfi6joyO1dlp76N",
    Cassius: "0KR5kGNlr3OKuInoGdi4Q1",
    "Fatboy Slim": "4Y7tXHSEejGu1vQ9bwDdXW",
    "The Chemical Brothers": "1GhPHrq36VKCY3ucVaZCfo",
  };
  return vi.fn(async (path: string) => {
    if (path.startsWith("/me/player/recently-played"))
      return ok({ items: opts.recent.map((n) => ({ track: { name: "x", artists: [{ name: n }] } })) });
    if (path.startsWith("/search?")) {
      const q = new URLSearchParams(path.slice(8)).get("q")!;
      const id = ids[q];
      return ok({
        artists: {
          items: id
            ? [
                {
                  id,
                  name: q.toUpperCase(), // Groß/klein egal
                  ...(q === "Justice" ? { images: [{ url: "https://i.scdn.co/image/justice", width: 160 }] } : {}),
                },
              ]
            : [],
        },
      });
    }
    if (path.startsWith("/me/library/contains")) {
      const uris = decodeURIComponent(path.split("uris=")[1]!).split(",");
      return ok(uris.map((u) => opts.followed.some((n) => u.endsWith(ids[n]!))));
    }
    return ok({}, 404);
  });
}

describe("„Neu für dich“-Dienst", () => {
  it("filtert Song-Künstler, zuletzt Gehörte und Gefolgte, höchstens drei, mit Spotify-ID und Bild", async () => {
    const cache = memoryCache();
    const http = vi.fn<Http>(async (u) => ok(u.includes("/related") ? related : track));
    const svc = createDiscoverService({ cache, fetch: http as typeof fetch });
    const call = spotify({ recent: ["Cassius"], followed: ["Fatboy Slim"] });
    const r = await svc({ isrc: ISRC, names: ["Daft Punk"] }, call);
    expect(r.artists).toEqual([
      expect.objectContaining({
        name: "Justice",
        spotifyId: "1gR0gsQYfi6joyO1dlp76N",
        imageUrl: "https://i.scdn.co/image/justice",
        deezerUrl: "https://www.deezer.com/artist/6404",
      }),
      expect.objectContaining({ name: "The Chemical Brothers", spotifyId: "1GhPHrq36VKCY3ucVaZCfo" }),
    ]);
    // Deezer-Teil und Spotify-Suche gecacht (unabhängig vom Konto)
    const searches = () => call.mock.calls.filter(([p]) => p.startsWith("/search?")).length;
    expect(searches()).toBe(3);
    await svc({ isrc: ISRC, names: ["Daft Punk"] }, call);
    expect(http).toHaveBeenCalledTimes(2);
    expect(searches()).toBe(3);
  });
  it("Song unbekannt → leer, kürzer gecacht; Spotify-Fehler filtern nur weniger", async () => {
    const cache = memoryCache();
    const set = vi.spyOn(cache, "set");
    const svc = createDiscoverService({ cache, fetch: (async () => ok(notFound)) as typeof fetch });
    expect(await svc({ isrc: "XXINVALID000", names: ["A"] }, spotify({ recent: [], followed: [] }))).toEqual({ artists: [] });
    expect(set).toHaveBeenCalledWith("neu-fuer-dich:v1:XXINVALID000", { related: [] }, CACHE_TTL.discoverMissing);

    const svc2 = createDiscoverService({
      cache: memoryCache(),
      fetch: (async (u: string) => ok(u.includes("/related") ? related : track)) as typeof fetch,
    });
    const down = async () => ok({}, 503);
    const r = await svc2({ isrc: ISRC, names: ["Justice"] }, down);
    expect(r.artists.map((a) => a.name)).toEqual(["Cassius", "Fatboy Slim", "The Chemical Brothers"]);
    expect(r.artists[0]!.spotifyId).toBeUndefined();
  });
});

const fresh = [
  { name: "Justice", spotifyId: "1gR0gsQYfi6joyO1dlp76N", fans: 821_923 },
  { name: "Cassius", fans: 1_250_000 },
];

describe("Karte „Neu für dich“", () => {
  const d = { lineActive: false } as Derived;
  const song = (extra: Partial<SongStatic>): SongStatic => ({ ...neonlicht, discover: fresh, ...extra });
  const end = neonlicht.track.durationMs;

  it("ohne Konzerte im Konzertfenster, mit Konzerten direkt davor; nicht während gesungen wird", () => {
    const solo = song({ concerts: [] });
    expect(discoverCardAt(solo, d, end - 10_000)).toEqual(fresh);
    expect(discoverCardAt(solo, d, end - 3_000)).toBeNull();
    expect(discoverCardAt(solo, { lineActive: true } as Derived, end - 10_000)).toBeNull();
    expect(discoverCardAt(solo, d, end - 30_000)).toBeNull();

    const withConcert = song({}); // Demo hat Konzerte
    expect(withConcert.concerts?.length).toBeGreaterThan(0);
    expect(discoverCardAt(withConcert, d, end - 10_000)).toBeNull();
    expect(discoverCardAt(withConcert, d, end - CONCERT_WINDOW_MS - 5_000)).toEqual(fresh);
    expect(discoverCardAt({ ...neonlicht, discover: [] }, d, end - 10_000)).toBeNull();
  });

  it("Demo ohne Daten: keine Karte, Fans lesbar", () => {
    expect(discoverCardAt(neonlicht, derive(neonlicht, end - 10_000), end - 10_000)).toBeNull();
    expect(formatFans(821_923)).toBe("822 Tsd. Fans");
    expect(formatFans(1_250_000)).toBe("1,3 Mio. Fans");
    expect(formatFans(12)).toBe("12 Fans");
  });

  it("Ticker-Tipp ohne Last.fm aus den Deezer-Treffern", () => {
    const s = { ...neonlicht, user: { artists: {} }, discover: fresh };
    expect(tickerFacts(s)).toContain(`Neu für dich, ähnlich wie ${neonlicht.artists[0]!.name} · Justice, Cassius`);
  });

  it("Alexa nennt sie, wenn Last.fm fehlt", () => {
    const snap = { title: "Neonlicht", artists: [{ name: "Mira Sol" }], discover: ["Justice", "Cassius"] } as unknown as Snapshot;
    expect(similarAnswer(snap)).toBe(
      "Ähnlich wie Mira Sol und neu für dich: Justice und Cassius. Die Karte am Songende zeigt sie dir.",
    );
  });
});

describe("Paket 2: Abwechslung, Ausblenden, Warteschlange, Rückblick", () => {
  const A = (name: string) => ({ name });
  const H = 3600_000;

  it("Karte: zuletzt Gezeigte rutschen nach hinten, öfter Verwandte nach vorn, sonst Deezer-Reihenfolge", async () => {
    const { pickDiscover, noteCandidates, noteShown } = await import("@/lib/discover/memory");
    const list = ["A", "B", "C", "D", "E"].map(A);
    const empty = { shown: {}, seen: {} };
    expect(pickDiscover(list, empty, 0).map((a) => a.name)).toEqual(["A", "B", "C"]);
    // A und B gerade gezeigt → D, E dazu; vor 4 h gezeigt zählt nicht mehr
    let mem = noteShown(empty, ["A", "B"], 10 * H);
    expect(pickDiscover(list, mem, 10 * H + 60_000).map((a) => a.name)).toEqual(["C", "D", "E"]);
    expect(pickDiscover(list, mem, 14 * H).map((a) => a.name)).toEqual(["A", "B", "C"]);
    // E taucht bei drei Songs auf → vorn
    mem = noteCandidates(noteCandidates(noteCandidates(empty, ["E"], 0), ["E", "D"], H), ["E"], 2 * H);
    expect(mem.seen.e?.n).toBe(3);
    expect(pickDiscover(list, mem, 2 * H).map((a) => a.name)).toEqual(["E", "D", "A"]);
    // nach 12 h vergessen
    expect(pickDiscover(list, mem, 20 * H).map((a) => a.name)).toEqual(["A", "B", "C"]);
  });

  it("Dienst: ausgeblendete Künstler fallen weg, Genres kommen mit, „zuletzt gehört“ je Konto kurz gecacht", async () => {
    const cache = memoryCache();
    const http = vi.fn<Http>(async (u) => ok(u.includes("/related") ? related : track));
    const svc = createDiscoverService({ cache, fetch: http as typeof fetch });
    const call = vi.fn(async (path: string) => {
      if (path.startsWith("/me/player/recently-played")) return ok({ items: [] });
      if (path.startsWith("/me/top/artists")) return ok({ items: [] });
      if (path.startsWith("/search?")) {
        const q = new URLSearchParams(path.slice(8)).get("q")!;
        return ok({
          artists: {
            items: [
              {
                id: `${q.replace(/\W/g, "")}xxxxxxxxxx`.slice(0, 22),
                name: q,
                genres: ["french house", "electro", "filter house"],
              },
            ],
          },
        });
      }
      return ok([false, false, false]);
    });
    const r = await svc({ isrc: ISRC, names: ["Daft Punk"], uid: "u1", hidden: ["cassius"] }, call);
    expect(r.artists.map((a) => a.name)).toEqual(["Justice", "Fatboy Slim", "The Chemical Brothers"]);
    expect(r.artists[0]!.genres).toEqual(["french house", "electro"]);
    await svc({ isrc: ISRC, names: ["Daft Punk"], uid: "u1" }, call);
    expect(call.mock.calls.filter(([p]) => p.startsWith("/me/player/recently-played"))).toHaveLength(1);
  });

  it("bekanntester Song: nur vom Künstler selbst, beliebtester zuerst", async () => {
    const { topTrackOf } = await import("@/lib/music/discover-service");
    const call = vi.fn<(path: string) => Promise<Response>>(async () =>
      ok({
        tracks: {
          items: [
            { uri: "spotify:track:aaaaaaaaaaaaaaaaaaaaaa", name: "Remix", popularity: 90, artists: [{ id: "andererxxxxxx" }] },
            {
              uri: "spotify:track:bbbbbbbbbbbbbbbbbbbbbb",
              name: "D.A.N.C.E.",
              popularity: 70,
              artists: [{ id: "justiceid123" }],
            },
            { uri: "spotify:track:cccccccccccccccccccccc", name: "Genesis", popularity: 60, artists: [{ id: "justiceid123" }] },
          ],
        },
      }),
    );
    expect(await topTrackOf(call, { id: "justiceid123", name: "Justice" })).toEqual({
      uri: "spotify:track:bbbbbbbbbbbbbbbbbbbbbb",
      title: "D.A.N.C.E.",
    });
    expect(decodeURIComponent(call.mock.calls[0]![0])).toContain('q=artist:"Justice"');
    await expect(topTrackOf(async () => ok({}, 429), { id: "x", name: "y" })).rejects.toThrow("429");
  });

  it("Wochenseite: entdeckt in 7 Tagen, neueste zuerst, jeder einmal", async () => {
    const { weekDiscoveries } = await import("@/lib/personal/week");
    const now = 100 * 24 * H;
    expect(
      weekDiscoveries(
        [
          { name: "Alt", at: now - 8 * 24 * H },
          { name: "Justice", at: now - 2 * H },
          { name: "Cassius", at: now - H },
          { name: "justice", at: now - 3 * H },
        ],
        now,
      ),
    ).toEqual(["Cassius", "Justice"]);
    expect(weekDiscoveries(undefined, now)).toEqual([]);
  });

  it("Rückblick und Alexa: zuletzt gezeigt und heute entdeckt", async () => {
    const { summarize } = await import("@/lib/show/recap");
    const { discoveredAnswer } = await import("@/lib/alexa/answers");
    const e = (i: number, extra = {}) => ({
      trackKey: `t${i}`,
      title: `S${i}`,
      artist: `K${i}`,
      durationMs: 180_000,
      at: i * 200_000,
      ...extra,
    });
    const r = summarize(
      [e(0, { shown: ["A", "B"], discovered: ["A"] }), e(1), e(2, { shown: ["C"], discovered: ["C", "A"] })],
      3 * 200_000,
    )!;
    expect(r.discovered).toEqual(["A", "C"]);
    expect(r.lastShown).toEqual(["C"]);
    const snap = {
      title: "S",
      artists: [{ name: "K" }],
      evening: { discovered: r.discovered, lastShown: r.lastShown },
    } as unknown as Snapshot;
    expect(discoveredAnswer(snap)).toBe("Zuletzt neu für dich: C. Heute entdeckt hast du A und C.");
    expect(discoveredAnswer(null)).toMatch(/noch niemand/);
  });
});

describe("Paket 3: Meistgehörte und Ähnliche zu den Lieblingskünstlern", () => {
  const rel = (names: string[]) => ({ data: names.map((name, i) => ({ id: 100 + i + name.length * 7, name, nb_fan: 1000 })) });
  /** Spotify-Attrappe: ohne Treffer bei der Suche, folgt niemandem; top = meistgehört (403 = alte Anmeldung) */
  const spotifyCall = (top: string[] | 403) =>
    vi.fn(async (path: string) => {
      if (path.startsWith("/me/player/recently-played")) return ok({ items: [] });
      if (path.startsWith("/me/top/artists")) return top === 403 ? ok({}, 403) : ok({ items: top.map((name) => ({ name })) });
      if (path.startsWith("/search?")) return ok({ artists: { items: [] } });
      return ok([]);
    });

  it("meistgehörte Künstler fallen weg; ohne Berechtigung (alte Anmeldung) läuft es trotzdem", async () => {
    const http = (async (u: string) => ok(u.includes("/related") ? related : track)) as typeof fetch;
    const withTop = await createDiscoverService({ cache: memoryCache(), fetch: http })(
      { isrc: ISRC, names: ["Daft Punk"], uid: "u" },
      spotifyCall(["Justice", "FATBOY SLIM"]),
    );
    expect(withTop.artists.map((a) => a.name)).toEqual(["Cassius", "The Chemical Brothers"]);
    const old = await createDiscoverService({ cache: memoryCache(), fetch: http })(
      { isrc: ISRC, names: ["Daft Punk"], uid: "u" },
      spotifyCall(403),
    );
    expect(old.artists).toHaveLength(4);
  });

  it("Ähnliche: wer zu mehreren Startkünstlern passt, zuerst; ohne Startkünstler, Ausgeschlossene, Meistgehörte", async () => {
    const http = vi.fn(async (u: string) => {
      const url = new URL(u);
      if (url.pathname === "/search/artist") {
        const q = url.searchParams.get("q")!;
        return ok({ data: q === "Unbekannt" ? [] : [{ id: q === "Wanda" ? 1 : 2, name: q.toUpperCase() }] });
      }
      if (url.pathname === "/artist/1/related")
        return ok(rel(["Voodoo Jürgens", "Bilderbuch", "Seiler und Speer", "Pizzera & Jaus"]));
      if (url.pathname === "/artist/2/related") return ok(rel(["Ankathie Koi", "Voodoo Jürgens", "Wanda", "Pizzera & Jaus"]));
      return ok({}, 404);
    });
    const svc = createDiscoverService({ cache: memoryCache(), fetch: http as typeof fetch });
    const r = await svc.similar(
      { seeds: ["Wanda", "Bilderbuch", "Unbekannt"], exclude: ["Seiler und Speer"], uid: "u", hidden: [] },
      spotifyCall(["Pizzera & Jaus"]),
    );
    expect(r.artists.map((a) => [a.name, a.because])).toEqual([
      ["Voodoo Jürgens", ["Wanda", "Bilderbuch"]],
      ["Ankathie Koi", ["Bilderbuch"]],
    ]);
    expect(http.mock.calls.some(([u]) => u.includes("/search/artist?q=Wanda&limit=5"))).toBe(true);
    // je Startkünstler gecacht
    const before = http.mock.calls.length;
    await svc.similar({ seeds: ["Wanda"], exclude: [], uid: "u" }, spotifyCall([]));
    expect(http.mock.calls.length).toBe(before);
    expect(await svc.similar({ seeds: [], exclude: [] }, spotifyCall([]))).toEqual({ artists: [] });
  });
});
