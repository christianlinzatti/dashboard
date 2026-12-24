import { describe, expect, it, vi } from "vitest";
import { CACHE_TTL } from "@/lib/cache-policy";
import { createPoliteFetch, type PoliteInit } from "@/lib/info/http";
import { createInfoService } from "@/lib/info/service";
import { memoryCache } from "@/lib/lyrics/cache";
import { createDiscoverService } from "@/lib/music/discover-service";
import {
  createListenbrainz,
  hoechstens,
  listenbrainzGenres,
  listenbrainzListeners,
  listenbrainzSimilar,
} from "@/lib/music/listenbrainz";
import { createShowService } from "@/lib/show/service";
import { collectTags } from "@/lib/show/tags";
import { infoSchema } from "@/lib/song-context/schema";
import { loadArtistMeta } from "@/lib/spotify/artist-meta";
import { CLUB_LB_BELOW, groesseFor, HALLE_LB_BELOW } from "@/lib/stage/groesse";
import meta from "../fixtures/listenbrainz/metadata-artist.json";
import popularity from "../fixtures/listenbrainz/popularity-artist.json";
import radio from "../fixtures/listenbrainz/lb-radio-artist.json";

type Http = (url: string, signal?: AbortSignal, init?: PoliteInit) => Promise<Response>;
const ok = (b: unknown, status = 200) => Response.json(b, { status });
const COLDPLAY = "cc197bad-dc9c-440d-a5b5-d52ba2e14234";
const RAMMSTEIN = "b2d122f9-eadb-4930-a196-8f221eeb0c66";
/** so antwortet ListenBrainz manchmal: Status 200, aber HTML */
const pruefung = async () =>
  new Response("<!DOCTYPE html><title>Verifying your browser</title>", {
    headers: { "content-type": "text/html; charset=utf-8" },
  });

describe("ListenBrainz (echte Antworten)", () => {
  it("Genres: nur echte Genres, häufigste zuerst, seltene fallen weg", async () => {
    const http = vi.fn<Http>(async () => ok(meta));
    expect(await listenbrainzGenres(COLDPLAY, http)).toEqual(["alternative rock", "pop", "pop rock"]);
    expect(http.mock.calls[0]![0]).toBe(`https://api.listenbrainz.org/1/metadata/artist/?artist_mbids=${COLDPLAY}&inc=tag`);
    expect(await listenbrainzGenres(COLDPLAY, async () => ok([]))).toEqual([]);
    expect(await listenbrainzGenres(COLDPLAY, async () => ok([{ name: "ohne Tags" }]))).toEqual([]);
  });

  it("ähnliche Künstler ohne ihn selbst", async () => {
    const names = await listenbrainzSimilar(RAMMSTEIN, async () => ok(radio));
    expect(names).toContain("Slipknot");
    expect(names).not.toContain("Rammstein");
    expect(names).toHaveLength(8);
    expect(await listenbrainzSimilar(RAMMSTEIN, async () => ok({}))).toEqual([]);
  });

  it("Hörer per POST; unbekannt → null", async () => {
    const http = vi.fn<Http>(async () => ok(popularity));
    expect(await listenbrainzListeners(COLDPLAY, http)).toBe(452_334);
    expect(http.mock.calls[0]![2]).toMatchObject({ method: "POST", body: JSON.stringify({ artist_mbids: [COLDPLAY] }) });
    const leer = [{ artist_mbid: RAMMSTEIN, total_listen_count: null, total_user_count: null }];
    expect(await listenbrainzListeners(RAMMSTEIN, async () => ok(leer))).toBeNull();
    expect(await listenbrainzListeners(RAMMSTEIN, async () => new Response(null, { status: 204 }))).toBeNull();
  });

  it("Browser-Prüfung statt Daten und Störungen werfen", async () => {
    await expect(listenbrainzGenres(COLDPLAY, pruefung)).rejects.toThrow("Browser-Prüfung");
    await expect(listenbrainzSimilar(COLDPLAY, async () => ok({}, 500))).rejects.toThrow("500");
  });

  it("der höfliche Client reicht POST samt eigener Kennung weiter", async () => {
    const f = vi.fn<typeof fetch>(async () => ok({}));
    const http = createPoliteFetch({ minIntervalMs: {}, fetch: f });
    await http("https://api.listenbrainz.org/1/x", undefined, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const init = f.mock.calls[0]![1]!;
    expect(init).toMatchObject({ method: "POST", body: "{}" });
    expect(init.headers).toMatchObject({
      "Content-Type": "application/json",
      "User-Agent": expect.stringContaining("SonicStage"),
    });
  });
});

describe("ListenBrainz nach Künstlernamen", () => {
  const search = { artists: [{ id: COLDPLAY, name: "Coldplay", score: 100 }] };
  const alles = () =>
    vi.fn<Http>(async (u) =>
      ok(u.includes("musicbrainz") ? search : u.includes("lb-radio") ? radio : u.includes("popularity") ? popularity : meta),
    );

  it("schlägt die MusicBrainz-ID einmal nach und merkt sich beides", async () => {
    const http = alles();
    const lb = createListenbrainz({ cache: memoryCache(), http });
    expect(await lb.genres({ name: "Coldplay" })).toContain("alternative rock");
    expect(await lb.genres({ name: "Coldplay" })).toContain("alternative rock");
    expect((await lb.similar({ name: "Coldplay" })).length).toBeGreaterThan(5);
    expect(await lb.listeners({ name: "Coldplay" })).toBe(452_334);
    expect(http.mock.calls.filter(([u]) => u.includes("musicbrainz"))).toHaveLength(1);
    expect(http).toHaveBeenCalledTimes(4);
  });

  it("unbekannter Künstler: leer, kürzer gemerkt; Störung: nicht gemerkt", async () => {
    const cache = memoryCache();
    const set = vi.spyOn(cache, "set");
    const lb = createListenbrainz({ cache, http: async () => ok({ artists: [] }) });
    expect(await lb.genres({ name: "Niemand" })).toEqual([]);
    expect(await lb.listeners({ name: "Niemand" })).toBeNull();
    expect(set.mock.calls.every(([, , ttl]) => ttl === CACHE_TTL.infoMissing)).toBe(true);
    set.mockClear();
    const http = vi.fn<Http>(async () => ok({ error: "busy" }));
    const busy = createListenbrainz({ cache, http, sleep: async () => {} });
    await expect(busy.genres({ name: "Coldplay" })).rejects.toThrow("busy");
    expect(http).toHaveBeenCalledTimes(4);
    expect(set).not.toHaveBeenCalled();
  });

  it("MusicBrainz erst ausgelastet, dann da; gleichzeitige Fragen schlagen nur einmal nach", async () => {
    let n = 0;
    const gut = alles();
    const lb = createListenbrainz({
      cache: memoryCache(),
      http: async (u, s, i) => (u.includes("musicbrainz") && n++ < 2 ? ok({ error: "busy" }) : gut(u, s, i)),
      sleep: async () => {},
    });
    const [genres, hoerer] = await Promise.all([lb.genres({ name: "Coldplay" }), lb.listeners({ name: "Coldplay" })]);
    expect(genres).toContain("pop");
    expect(hoerer).toBe(452_334);
    expect(n).toBe(3);
  });

  it("hoechstens: rechtzeitig, sonst Fehler", async () => {
    expect(await hoechstens(Promise.resolve(1), 50)).toBe(1);
    await expect(hoechstens(new Promise(() => {}), 5)).rejects.toThrow("5 ms");
  });
});

describe("Rückfall, wenn Last.fm fehlt oder ausfällt", () => {
  const leeresAudioDb = { artists: null };
  const fm = (antwort: () => Response) => async (u: string) => (u.includes("audioscrobbler") ? antwort() : ok(leeresAudioDb));
  const mitTags = () => ok({ toptags: { tag: [{ name: "Synthpop", count: 50 }] } });

  it("Show-Regie: ohne Schlüssel und bei Ausfall ja, mit Last.fm-Tags nein", async () => {
    const lb = vi.fn(async () => ["indie rock"]);
    const q = { title: "x", artists: ["A"] };
    const basis = { audioDbKey: "1", listenbrainz: lb };
    expect(await collectTags(q, { ...basis, http: fm(mitTags) })).toMatchObject({ genres: ["indie rock"], complete: true });
    expect(await collectTags(q, { ...basis, http: fm(() => ok({}, 503)), lastfmKey: "K" })).toMatchObject({
      genres: ["indie rock"],
      complete: false,
    });
    expect(lb).toHaveBeenCalledTimes(2);
    expect(await collectTags(q, { ...basis, http: fm(mitTags), lastfmKey: "K" })).toMatchObject({ genres: ["synthpop"] });
    expect(lb).toHaveBeenCalledTimes(2);
    const kaputt = async () => Promise.reject(new Error("weg"));
    expect(await collectTags(q, { ...basis, http: fm(mitTags), listenbrainz: kaputt })).toMatchObject({
      genres: [],
      complete: false,
    });
  });

  it("Show-Regie wartet nicht endlos; die Abfrage läuft nach der Antwort weiter", async () => {
    vi.useFakeTimers();
    try {
      const later = vi.fn();
      const show = createShowService({
        cache: memoryCache(),
        http: async () => ok(leeresAudioDb),
        audioDbKey: "1",
        listenbrainz: () => new Promise(() => {}),
        later,
      });
      const r = show({ trackKey: "t", title: "x", artists: ["A"], durationMs: 1000 });
      await vi.advanceTimersByTimeAsync(4000);
      expect((await r).genres).toEqual([]);
      expect(later).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Künstler-Genres: erst Last.fm, dann ListenBrainz", async () => {
    const lb = vi.fn(async () => ["industrial metal"]);
    const a = { id: "6wWVKhxIU2cEi0K81v7HvP", name: "Rammstein" };
    const basis = { audioDbKey: "1", listenbrainz: lb };
    expect(await loadArtistMeta(a, { ...basis, http: fm(mitTags) })).toMatchObject({
      genres: ["industrial metal"],
      source: "quellen",
    });
    expect(lb).toHaveBeenCalledWith(a);
    expect(await loadArtistMeta(a, { ...basis, http: fm(mitTags), lastfmKey: "K" })).toMatchObject({ genres: ["synthpop"] });
    expect(lb).toHaveBeenCalledTimes(1);
  });

  it("„Neu für dich“: Namen von ListenBrainz, wenn Deezer ausfällt", async () => {
    const down = (async () => ok({}, 503)) as typeof fetch;
    const spotify = async () => ok({}, 503);
    const svc = createDiscoverService({ cache: memoryCache(), fetch: down, listenbrainz: async () => ["Slipknot", "Korn"] });
    const r = await svc({ isrc: "GBDUW0000059", names: ["Rammstein", "Korn"] }, spotify);
    expect(r.artists).toEqual([{ name: "Slipknot" }]);
    const s = await svc.similar({ seeds: ["Rammstein"], exclude: ["Korn"] }, spotify);
    expect(s.artists).toEqual([{ name: "Slipknot", because: ["Rammstein"] }]);
    // beide weg: der Deezer-Fehler bleibt sichtbar
    const ohne = createDiscoverService({
      cache: memoryCache(),
      fetch: down,
      listenbrainz: async () => Promise.reject(new Error("weg")),
    });
    await expect(ohne({ isrc: "GBDUW0000059", names: ["Rammstein"] }, spotify)).rejects.toThrow("Deezer");
  });

  it("Reichweite: Deezer zuerst, sonst ListenBrainz mit eigenen Schwellen", async () => {
    const lb = vi.fn(async () => 5156);
    const deezer = (fans: boolean) => async (u: string) =>
      u.includes("api.deezer.com/search/artist")
        ? ok({ data: fans ? [{ id: 1, name: "Helene Fischer", nb_fan: 1_029_543 }] : [] })
        : ok({}, 503);
    const a = [{ id: "sp", name: "Helene Fischer" }];
    const mit = await createInfoService({ cache: memoryCache(), http: deezer(true), listenbrainz: lb })(a);
    expect(mit.info.reach).toEqual({ fans: 1_029_543 });
    expect(lb).not.toHaveBeenCalled();
    const ohne = await createInfoService({ cache: memoryCache(), http: deezer(false), listenbrainz: lb })(a);
    expect(ohne.info.reach).toEqual({ listenbrainz: 5156 });
    expect(infoSchema.parse(ohne.info).reach).toEqual({ listenbrainz: 5156 });

    expect(groesseFor({ listenbrainz: CLUB_LB_BELOW - 1 })).toBe("club");
    expect(groesseFor({ listenbrainz: 5156 })).toBe("halle");
    expect(groesseFor({ listenbrainz: HALLE_LB_BELOW })).toBe("stadion");
    expect(groesseFor({ fans: 23_000, listenbrainz: 5_000_000 })).toBe("club");
  });
});
