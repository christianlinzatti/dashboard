import { describe, expect, it, vi } from "vitest";
import { flickrPhotos, FLICKR_LICENSES } from "@/lib/info/flickr";
import { lastfmChartFacts } from "@/lib/info/charts";
import { aboutSentence, geniusTrivia } from "@/lib/info/genius";
import {
  discogsRemixe,
  discogsSong,
  giltFuer,
  instrumenteAus,
  mitwirkende,
  remixerAuf,
  type DiscogsFrage,
} from "@/lib/info/discogs";
import { createDiscogs, createRemixe } from "@/lib/info/discogs-service";
import { gleicheFassung, remixFakten } from "@/lib/info/remix";
import { remixImTitel } from "@/lib/song-context/remix";
import { displayUrl, rankPhotos } from "@/lib/info/photos";
import { createInfoService, lookupArtist } from "@/lib/info/service";
import { audioDbArtist, AUDIODB_TEST_KEY } from "@/lib/info/theaudiodb";
import { factAt, infoEntries, wallPhotoAt, wallPhotos } from "@/lib/info/display";
import { CACHE_TTL } from "@/lib/cache-policy";
import { memoryCache } from "@/lib/lyrics/cache";
import { derive } from "@/lib/song-context/derive";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { infoSchema, type Photo, type SongStatic } from "@/lib/song-context/schema";
import adbColdplay from "../fixtures/theaudiodb/coldplay-mb.json";
import adele from "../fixtures/discogs/adele-21.json";
import coldHeart from "../fixtures/discogs/cold-heart.json";
import adbNotFound from "../fixtures/theaudiodb/not-found.json";

const COLDPLAY_MBID = "cc197bad-dc9c-440d-a5b5-d52ba2e14234";
type Http = (url: string, init?: RequestInit) => Promise<Response>;
type Get = (url: string) => Promise<Response>;
const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

describe("TheAudioDB (echte Antwort)", () => {
  it("per MusicBrainz-ID: Fanart 16:9, Logo, Fakten auf Deutsch, Biografie gekürzt", async () => {
    const http = vi.fn<Get>(async () => ok(adbColdplay));
    const a = (await audioDbArtist({ mbid: COLDPLAY_MBID, name: "Coldplay" }, http))!;
    expect(http.mock.calls[0]![0]).toBe(
      `https://www.theaudiodb.com/api/v1/json/${AUDIODB_TEST_KEY}/artist-mb.php?i=${COLDPLAY_MBID}`,
    );
    expect(a.facts).toEqual(["Alternative Rock", "4 Mitglieder", "Herkunft: Vereinigtes Königreich"]);
    expect(a.logo).toMatch(/^https:\/\/r2\.theaudiodb\.com\/images\/media\/artist\/logo\//);
    expect(a.photos.map((p) => p.kind)).toEqual(["fanart", "fanart", "fanart", "fanart", "fanart", "thumb"]);
    expect(a.photos[0]).toMatchObject({ width: 1280, height: 720, source: "theaudiodb", credit: "TheAudioDB" });
    expect(a.bioDe!.startsWith("Coldplay ist eine britische Pop-Rock-Band")).toBe(true);
    expect(a.bioDe!.length).toBeLessThanOrEqual(322);
  });
  it("falsche MBID, unbekannter Name, 404 → null; Namenssuche prüft exakt", async () => {
    expect(await audioDbArtist({ mbid: "andere-id", name: "Coldplay" }, async () => ok(adbColdplay))).toBeNull();
    expect(await audioDbArtist({ name: "Gibtsnicht" }, async () => ok(adbNotFound))).toBeNull();
    expect(await audioDbArtist({ name: "Coldplay" }, async () => ok({ Message: "Not found" }, 404))).toBeNull();
    expect(await audioDbArtist({ name: "coldplay" }, async () => ok(adbColdplay))).not.toBeNull();
    expect(await audioDbArtist({ name: "Coldplay Tribute" }, async () => ok(adbColdplay))).toBeNull();
    await expect(audioDbArtist({ name: "X" }, async () => ok({}, 500))).rejects.toThrow("500");
  });
});

describe("Flickr (Format laut API-Doku)", () => {
  const photo = (p: Record<string, unknown>) => ({
    id: "1",
    owner: "12@N00",
    secret: "s",
    server: "65535",
    farm: 66,
    title: "Coldplay live in Wien",
    ispublic: 1,
    license: "4",
    ownername: "Fotografin A",
    tags: "coldplay concert vienna",
    url_l: "https://live.staticflickr.com/65535/1_s_b.jpg",
    height_l: 683,
    width_l: 1024,
    ...p,
  });
  it("alle Lizenzen (mit Angabe), groß genug, Name in Titel oder Tags", async () => {
    const http = vi.fn<Get>(async () =>
      ok({
        photos: {
          page: 1,
          pages: 1,
          perpage: 30,
          total: 5,
          photo: [
            photo({}),
            photo({ id: "2", license: "3" }), // CC BY-NC-ND
            photo({ id: "3", license: "0" }), // alle Rechte vorbehalten
            photo({ id: "7", license: "99" }), // unbekannte Lizenz-Nummer
            photo({ id: "4", width_l: "500" }), // zu klein
            photo({ id: "5", title: "Konzertabend", tags: "coldplay" }), // Tag passt
            photo({ id: "6", title: "Sonnenuntergang", tags: "sunset" }), // passt nicht
          ],
        },
        stat: "ok",
      }),
    );
    const out = await flickrPhotos("Coldplay", "KEY", http);
    const url = new URL(http.mock.calls[0]![0]);
    expect(url.searchParams.has("license")).toBe(false); // kein Lizenzfilter
    expect(out.map((p) => p.sourceUrl.split("/").at(-1))).toEqual(["1", "2", "3", "7"]); // höchstens 4 Fotos
    expect(out.map((p) => p.license)).toEqual(["CC BY 2.0", "CC BY-NC-ND 2.0", FLICKR_LICENSES["0"], "Lizenz unbekannt"]);
    expect(out[0]).toMatchObject({ width: 1024, height: 683, credit: "Fotografin A", source: "flickr" });
    // zu klein (4) und ohne Namensbezug (6) fallen weg
    const all = await flickrPhotos("Coldplay", "KEY", http, undefined, 10);
    expect(all.map((p) => p.sourceUrl.split("/").at(-1))).toEqual(["1", "2", "3", "7", "5"]);
  });
  it("Fehlermeldung von Flickr → Ausnahme", async () => {
    await expect(
      flickrPhotos("X", "bad", async () => ok({ stat: "fail", code: 100, message: "Invalid API Key" })),
    ).rejects.toThrow("Invalid API Key");
  });
});

describe("Last.fm-Charts (Format laut API-Doku: Zahlen als Strings)", () => {
  it("Hörer und Plays; unbekannt oder kaum gehört → null", async () => {
    const http = vi.fn<(url: string, signal?: AbortSignal) => Promise<Response>>(async () =>
      ok({ track: { name: "Yellow", listeners: "1834512", playcount: "21000000" } }),
    );
    expect(await lastfmChartFacts("K", { artist: "Coldplay", title: "Yellow" }, http)).toEqual([
      { kind: "charts", text: "1,8 Mio. Hörer und 21 Mio. Plays auf Last.fm" },
    ]);
    expect(http.mock.calls[0]![0]).toContain("method=track.getinfo");
    expect(await lastfmChartFacts("K", { artist: "a", title: "b" }, async () => ok({ error: 6, message: "x" }))).toBeNull();
    expect(await lastfmChartFacts("K", { artist: "a", title: "b" }, async () => ok({ track: { listeners: "12" } }))).toBeNull();
  });
});

describe("Genius (Format laut API-Doku)", () => {
  const search = {
    meta: { status: 200 },
    response: {
      hits: [
        { type: "song", result: { id: 9, title: "Neonlicht (Remix)", url: "u9", primary_artist: { name: "Andere" } } },
        {
          type: "song",
          result: {
            id: 1,
            title: "Neonlicht (feat. Kai Vento)",
            url: "https://genius.com/x",
            primary_artist: { name: "Mira Sol" },
          },
        },
      ],
    },
  };
  const song = {
    meta: { status: 200 },
    response: {
      song: {
        id: 1,
        url: "https://genius.com/x",
        producer_artists: [{ name: "Max Martin" }, { name: "Shellback" }, { name: "Dritter" }],
        writer_artists: [{ name: "Mira Sol" }, { name: "Kai Vento" }, { name: "Max Martin" }],
        song_relationships: [
          { relationship_type: "samples", songs: [{ title: "Blue Monday", primary_artist: { name: "New Order" } }] },
          {
            relationship_type: "sampled_in",
            songs: [
              { title: "a", primary_artist: { name: "b" } },
              { title: "c", primary_artist: { name: "d" } },
            ],
          },
          { relationship_type: "cover_of", songs: [] },
        ],
      },
    },
  };
  it("Produzenten, fremde Songwriter, Samples; Token im Header", async () => {
    const http = vi.fn<Http>(async (url) => ok(url.includes("/search") ? search : song));
    const t = (await geniusTrivia(
      { title: "Neonlicht", artist: "Mira Sol", artists: ["Mira Sol", "Kai Vento"] },
      "TOKEN",
      http,
    ))!;
    expect(new Headers(http.mock.calls[0]![1]?.headers).get("authorization")).toBe("Bearer TOKEN");
    expect(http.mock.calls[1]![0]).toBe("https://api.genius.com/songs/1?text_format=plain");
    expect(t.trivia).toEqual([
      "Produziert von Max Martin, Shellback u. a.",
      "Mitgeschrieben von Max Martin",
      "Sampelt „Blue Monday“ von New Order",
      "Wurde in 2 Songs gesampelt",
    ]);
    expect(t.facts.map((f) => f.kind)).toEqual(["songwriting", "songwriting", "samples", "samples"]);
  });
  it("„About“ als Trivia, Aufrufe als Charts", async () => {
    const extra = {
      response: {
        song: {
          ...song.response.song,
          description: { plain: "Neonlicht entstand in einer einzigen Nacht in Wien. Danach kam lange nichts." },
          stats: { pageviews: 2_345_678 },
        },
      },
    };
    const t = (await geniusTrivia({ title: "Neonlicht", artist: "Mira Sol" }, "T", async (url) =>
      ok(String(url).includes("/search") ? search : extra),
    ))!;
    expect(t.facts[0]).toEqual({ kind: "trivia", text: "Neonlicht entstand in einer einzigen Nacht in Wien." });
    expect(t.facts.at(-1)).toEqual({ kind: "charts", text: "2,3 Mio. Aufrufe auf Genius" });
    expect(aboutSentence("?")).toBeNull();
    expect(aboutSentence("Kurz.")).toBeNull();
  });
  it("kein passender Treffer → null; Fehler → Ausnahme", async () => {
    expect(await geniusTrivia({ title: "Anders", artist: "Mira Sol" }, "T", async () => ok(search))).toBeNull();
    await expect(geniusTrivia({ title: "x", artist: "y" }, "T", async () => ok({}, 401))).rejects.toThrow("401");
  });
});

describe("Fotoauswahl", () => {
  const p = (x: Partial<Photo>): Photo => ({ url: x.url ?? "u", credit: "c", license: "l", sourceUrl: "s", ...x });
  const commonsPortrait = p({ url: "commons", width: 800, height: 1200, source: "commons", kind: "photo" });
  const fanart = p({ url: "fanart", width: 1280, height: 720, source: "theaudiodb", kind: "fanart" });
  const thumb = p({ url: "thumb", width: 700, height: 700, source: "theaudiodb", kind: "thumb" });
  const flickr = p({ url: "flickr", width: 1024, height: 683, source: "flickr", kind: "photo" });
  it("Wand: Bühnenbild im Querformat vor Konzertfoto vor Porträt", () => {
    expect(rankPhotos([commonsPortrait, thumb, flickr, fanart], "wall").map((x) => x.url)).toEqual([
      "fanart",
      "flickr",
      "thumb",
      "commons",
    ]);
  });
  it("Karte: quadratisch/Porträt zuerst", () => {
    expect(rankPhotos([fanart, flickr, commonsPortrait, thumb], "card")[0]!.url).toBe("thumb");
    expect(rankPhotos([fanart, commonsPortrait], "card")[0]!.url).toBe("commons");
  });
  it("Fremd-Hosts über den Bildoptimierer, sonst unverändert", () => {
    expect(displayUrl("https://r2.theaudiodb.com/images/a.jpg")).toBe(
      "/_next/image?url=https%3A%2F%2Fr2.theaudiodb.com%2Fimages%2Fa.jpg&w=1280&q=75",
    );
    expect(displayUrl("https://live.staticflickr.com/1.jpg", 640)).toContain("w=640");
    expect(displayUrl("https://upload.wikimedia.org/x.jpg")).toBe("https://upload.wikimedia.org/x.jpg");
    expect(displayUrl("/demo/mira-sol.svg")).toBe("/demo/mira-sol.svg");
    expect(displayUrl("http://r2.theaudiodb.com/x.jpg")).toBe("http://r2.theaudiodb.com/x.jpg");
  });
});

describe("Anzeige mit mehreren Fotos und Trivia", () => {
  const extra: SongStatic = {
    ...neonlicht,
    info: {
      ...neonlicht.info!,
      artists: {
        ...neonlicht.info!.artists,
        "demo-mira": { ...neonlicht.info!.artists["demo-mira"]!, logo: "https://r2.theaudiodb.com/images/logo.png" },
      },
      photos: [
        ...neonlicht.info!.photos,
        {
          url: "https://r2.theaudiodb.com/images/fanart.jpg",
          width: 1280,
          height: 720,
          kind: "fanart",
          source: "theaudiodb",
          credit: "TheAudioDB",
          license: "TheAudioDB-Community",
          sourceUrl: "s",
          artistId: "demo-mira",
        },
      ],
      song: { trivia: ["Produziert von Max Martin"], url: "https://genius.com/x" },
    },
  };
  it("Wand wechselt je Abschnitt durch die Fotos aller Artists, Lead zuerst", () => {
    expect(wallPhotos(extra).map((x) => x.artistId)).toEqual(["demo-mira", "demo-mira", "demo-kai"]);
    const urls = extra.lyrics!.sections.map((s) => wallPhotoAt(extra, s.startMs)!.url);
    expect(new Set(urls).size).toBe(3);
    expect(wallPhotoAt(extra, 0)!.url).toContain("fanart"); // bestes Querformat zuerst
    expect(wallPhotoAt({ ...extra, lyrics: undefined }, 61_000)!.url).toBe(wallPhotos(extra)[1]!.url);
  });
  it("Logo und Trivia im Fakten-Ticker", () => {
    expect(infoEntries(extra)[0]!.logo).toContain("logo.png");
    const shown = new Set<string>();
    for (let t = 1000; t < extra.track.durationMs; t += 24_000) {
      const f = factAt(extra, derive(extra, t), t);
      if (f) shown.add(f);
    }
    expect(shown).toContain("Neonlicht · Produziert von Max Martin");
    expect(() => infoSchema.parse(extra.info)).not.toThrow();
  });
});

describe("Info-Service mit allen Quellen", () => {
  const MBID = COLDPLAY_MBID;
  const mb = { artists: [{ id: MBID, name: "Coldplay", score: 100, type: "Group", "life-span": { begin: "1996" } }] };
  const fake = (over: Record<string, () => Response> = {}) => {
    const calls: string[] = [];
    const http = vi.fn(async (url: string) => {
      calls.push(url);
      for (const [k, v] of Object.entries(over)) if (url.includes(k)) return v();
      if (url.includes("musicbrainz.org/ws/2/artist?")) return ok(mb);
      if (url.includes(`musicbrainz.org/ws/2/artist/${MBID}`))
        return ok({ id: MBID, name: "Coldplay", type: "Group", "life-span": { begin: "1996" }, relations: [] });
      if (url.includes("theaudiodb.com")) return ok(adbColdplay);
      return new Response("nicht gefunden", { status: 404 });
    });
    return { http, calls };
  };

  it("ohne Wikipedia: deutscher Text von TheAudioDB, Fotos und Logo", async () => {
    const info = (await lookupArtist("Coldplay", fake().http))!;
    expect(info.textSource).toBe("theaudiodb");
    expect(info.summary.startsWith("Coldplay ist eine britische")).toBe(true);
    expect(info.logo).toBeDefined();
    expect(info.photos).toHaveLength(6);
    expect(info.facts[0]).toBe("Gegründet 1996");
  });

  it("Wikipedia drosselt (429) → TheAudioDB-Fotos und -Text bleiben, Ergebnis nur 2 h gecacht", async () => {
    const withWiki = (over: Record<string, () => Response>) =>
      fake({
        [`musicbrainz.org/ws/2/artist/${MBID}`]: () =>
          ok({
            id: MBID,
            name: "Coldplay",
            type: "Group",
            relations: [{ type: "wikidata", url: { resource: "https://www.wikidata.org/wiki/Q45188" } }],
          }),
        ...over,
      });
    const f = withWiki({ "wikidata.org": () => new Response("zu viele", { status: 429 }) });
    const info = (await lookupArtist("Coldplay", f.http))!;
    expect(info.partial).toBe(true);
    expect(info.failed).toEqual([expect.stringMatching(/^Wikidata: .*429/)]);
    expect(info.photos).toHaveLength(6);
    expect(info.textSource).toBe("theaudiodb");
    const cache = memoryCache();
    const set = vi.spyOn(cache, "set");
    const res = await createInfoService({ cache, http: f.http })([{ id: "sp", name: "Coldplay" }]);
    expect(set).toHaveBeenCalledWith("info:v3:coldplay|sp", expect.anything(), CACHE_TTL.infoPartial);
    expect(res.issues).toEqual([expect.stringMatching(/^Coldplay – Wikidata: .*429/)]);
    // alles ausgefallen: nicht als „gibt es nicht“ cachen
    const dead = withWiki({ "wikidata.org": () => new Response("", { status: 429 }), "theaudiodb.com": () => ok({}, 503) });
    const cache2 = memoryCache();
    const set2 = vi.spyOn(cache2, "set");
    const r = await createInfoService({ cache: cache2, http: dead.http })([{ id: "sp", name: "Coldplay" }]);
    expect(r.complete).toBe(false);
    expect(set2).not.toHaveBeenCalled();
  });

  it("TheAudioDB ausgefallen und sonst nichts → nicht cachen (neuer Versuch); abschaltbar", async () => {
    const f = fake({ "theaudiodb.com": () => ok({}, 503) });
    const cache = memoryCache();
    const set = vi.spyOn(cache, "set");
    const svc = createInfoService({ cache, http: f.http });
    expect((await svc([{ id: "sp", name: "Coldplay" }])).complete).toBe(false);
    expect(set).not.toHaveBeenCalled();
    const off = fake();
    await lookupArtist("Coldplay", off.http, undefined, { audioDb: null });
    expect(off.calls.some((c) => c.includes("theaudiodb"))).toBe(false);
  });

  it("Genius-Trivia je Song, gecacht", async () => {
    const g = vi.fn<Http>(async (url) =>
      ok(
        url.includes("/search")
          ? {
              response: {
                hits: [{ type: "song", result: { id: 1, title: "Yellow", url: "u", primary_artist: { name: "Coldplay" } } }],
              },
            }
          : { response: { song: { url: "https://genius.com/yellow", producer_artists: [{ name: "Ken Nelson" }] } } },
      ),
    );
    const svc = createInfoService({ cache: memoryCache(), http: fake().http, genius: { token: "T", fetch: g as typeof fetch } });
    const r = await svc([{ id: "sp", name: "Coldplay" }], undefined, { title: "Yellow" });
    expect(r.info.song).toEqual({
      trivia: ["Produziert von Ken Nelson"],
      facts: [{ kind: "songwriting", text: "Produziert von Ken Nelson" }],
      url: "https://genius.com/yellow",
    });
    await svc([{ id: "sp", name: "Coldplay" }], undefined, { title: "Yellow" });
    expect(g).toHaveBeenCalledTimes(2); // Suche + Song, danach aus dem Cache
    const broken = createInfoService({
      cache: memoryCache(),
      http: fake().http,
      genius: { token: "T", fetch: (async () => ok({}, 500)) as typeof fetch },
    });
    expect((await broken([{ id: "sp", name: "Coldplay" }], undefined, { title: "Yellow" })).complete).toBe(false);
  });
});

describe("Discogs (echte Antworten, gekürzt)", () => {
  const Q = { title: "Someone Like You", artist: "Adele", album: "21" };
  const server = (over: Partial<typeof adele> = {}) =>
    vi.fn<Http>(async (url) => {
      const a = { ...adele, ...over };
      if (url.includes("/database/search")) return ok(a.search);
      if (url.includes("/versions")) return ok(a.versions);
      return ok(a.releases[url.split("/").at(-1) as keyof typeof a.releases]);
    });

  const discogsFacts = async (q: DiscogsFrage, token: string, http: Http) => (await discogsSong(q, token, http))?.facts ?? null;

  it("Produzenten, Autoren, Musiker, Studio und Ausgaben über das Album", async () => {
    const http = server();
    expect(await discogsFacts({ ...Q, album: "21 (Deluxe Edition)" }, "T", http)).toEqual([
      { kind: "songwriting", text: "Produziert von Adele und Dan Wilson" },
      { kind: "songwriting", text: "Mitgeschrieben von Dan Wilson" },
      { kind: "songwriting", text: "Es spielt Dan Wilson (Klavier)" },
      { kind: "trivia", text: "Album aufgenommen in: Harmony Studios, Serenity Sound u. a." },
      { kind: "trivia", text: "Album in 115 Ausgaben erschienen" },
    ]);
    const [url, init] = http.mock.calls[0]!;
    expect(new URL(url).searchParams.get("release_title")).toBe("21");
    expect(url).not.toContain("T&"); // der Schlüssel steht nur im Header
    expect(new Headers(init!.headers).get("Authorization")).toBe("Discogs token=T");
    expect(http).toHaveBeenCalledTimes(5); // Suche, drei Ausgaben, Zahl der Ausgaben
  });

  it("fremdes Album, fremder Künstler oder Song nicht drauf → null, Störung wirft", async () => {
    expect(await discogsFacts({ ...Q, title: "Hello" }, "T", server())).toBeNull();
    expect(await discogsFacts({ ...Q, artist: "Adele Tribute" }, "T", server())).toBeNull();
    expect(await discogsFacts({ ...Q, album: "25" }, "T", server())).toBeNull();
    await expect(discogsFacts(Q, "T", async () => ok({}, 429))).rejects.toThrow("Discogs 429");
  });

  it("Angaben für einzelne Titel: Bereiche nach der Titelliste, Hilfsarbeiten fallen weg", () => {
    const alle = ["A1", "A2", "A3", "B1", "B2", "B3"];
    expect(alle.filter((p) => giltFuer("A2 to B1, B3", p, alle))).toEqual(["A2", "A3", "B1", "B3"]);
    expect(giltFuer("1, 5, 11 to 13", "12", ["1", "5", "11", "12", "13"])).toBe(true);
    expect(giltFuer("X1 to X9", "A1", alle)).toBe(false);
    const c = (name: string, role: string, tracks = "") => ({ name, role, tracks });
    const release = {
      tracklist: ["Eins", "Zwei (Live)"].map((title, i) => ({ position: `A${i + 1}`, title, extraartists: [], sub_tracks: [] })),
      extraartists: [
        c("Anna (2)", "Drums, Percussion [Shaker, Bells]", "A2"),
        c("Ben", "Bass", "A1"),
        c("Cara", "Producer [Additional], Mixed By"),
      ],
      companies: [],
    };
    expect(mitwirkende(release, "Zwei")).toEqual({
      song: [
        { name: "Anna", role: "Drums" },
        { name: "Anna", role: "Percussion" },
      ],
      album: [{ name: "Cara", role: "Mixed By" }],
    });
  });

  it("Band: Musiker beim Song gehen vor, sonst die Band des Albums", async () => {
    expect((await discogsSong(Q, "T", server()))!.instrumente).toEqual(["klavier"]);
    const c = (...rollen: string[]) => rollen.map((role) => ({ name: "x", role }));
    // Norah Jones: eine Ausgabe nennt nur die Band des Albums, die nächste die Musiker des Songs
    const album = { song: [], album: c("Accordion", "Drums", "Electric Guitar") };
    expect(instrumenteAus([album, { song: c("Bass"), album: c("Piano", "Mixed By") }])).toEqual(["klavier", "bass"]);
    expect(instrumenteAus([{ song: c("Written-By"), album: [] }, album])).toEqual(["gitarre", "schlagzeug"]); // Peter Fox
    expect(instrumenteAus([{ song: c("Drum Programming", "Bass Vocals", "Guitar Technician"), album: [] }])).toEqual([]);
  });

  it("im Info-Dienst: gecacht, ergänzt Genius ohne Doppeltes, ohne Album keine Abfrage", async () => {
    const http = server();
    const genius = async (url: string) =>
      ok(
        url.includes("/search")
          ? {
              response: {
                hits: [{ type: "song", result: { id: 1, title: Q.title, url: "u", primary_artist: { name: "Adele" } } }],
              },
            }
          : { response: { song: { url: "https://genius.com/x", producer_artists: [{ name: "Dan Wilson" }] } } },
      );
    const svc = createInfoService({
      cache: memoryCache(),
      http: async () => ok({}, 404),
      genius: { token: "T", fetch: genius as typeof fetch },
      discogs: createDiscogs({ cache: memoryCache(), token: "T", fetch: http as typeof fetch }),
    });
    const wer = [{ id: "sp", name: "Adele" }];
    const texte = (await svc(wer, undefined, Q)).info.song!.facts!.map((f) => f.text);
    expect(texte.filter((t) => t.startsWith("Produziert"))).toEqual(["Produziert von Dan Wilson"]);
    expect(texte).toContain("Es spielt Dan Wilson (Klavier)");
    await svc(wer, undefined, Q);
    expect(http).toHaveBeenCalledTimes(5);
    await svc(wer, undefined, { title: Q.title });
    expect(http).toHaveBeenCalledTimes(5);
  });
});

describe("Remixe", () => {
  const server = () =>
    vi.fn<Http>(async (url) =>
      url.includes("/database/search")
        ? ok(coldHeart.search)
        : ok(coldHeart.releases[url.split("/").at(-1) as keyof typeof coldHeart.releases]),
    );
  const texte = (title: string, artists: string[], credits: Parameters<typeof remixFakten>[1] = []) =>
    remixFakten({ title, artists }, credits).map((f) => f.text);

  it("Titel: wer remixt hat, ohne Beiwerk; reine Fassungen sind keine Remixe", () => {
    const name = (t: string) => remixImTitel(t)?.name;
    expect(name("Cold Heart - PNAU Remix")).toBe("PNAU");
    expect(name("Levitating (The Blessed Madonna Remix) [feat. Madonna]")).toBe("The Blessed Madonna");
    expect(name("Du Hast (Remix By Clawfinger)")).toBe("Clawfinger");
    expect(name("X (Chew Fu Extended Remix)")).toBe("Chew Fu");
    expect(name("Paradise (Mark Sherry's Coldburst Remix)")).toBe("Mark Sherry");
    for (const t of ["X - Remix", "X (Official Remix)", "X (2023 Remix)", "X (The Remixes)", "X (Extended Club Remix)"])
      expect(remixImTitel(t), t).not.toHaveProperty("name");
    for (const t of ["Savage Remix", "X - Radio Mix", "X (2023 Mix)", "Ignition (Remastered)", "X (Radio Edit)"])
      expect(remixImTitel(t), t).toBeNull();
    expect(gleicheFassung("Cold Heart - PNAU Remix", "Cold Heart (Pnau Extended Remix)")).toBe(true);
    expect(gleicheFassung("Cold Heart - PNAU Remix", "Cold Heart")).toBe(false);
  });

  it("nur belegte Namen: aus Discogs oder der Künstlerliste, sonst die Fassung", () => {
    expect(texte("Cold Heart - PNAU Remix", ["Elton John", "Dua Lipa", "Pnau"])).toEqual(["Remix von Pnau"]);
    expect(texte("X (Summer Remix)", ["Y"])).toEqual(["Zu hören ist ein Remix: „Summer Remix“"]);
    expect(texte("X - Remix", ["Y"])).toEqual([]);
    expect(texte("X", ["Y"])).toEqual([]);
    // Discogs kennt den bürgerlichen Mitstreiter zum Remix im Titel; eigene Remixe zählen nicht
    const c = [{ name: "Santos", zusatz: "Timo Maas Remix" }, { name: "Timo Maas", zusatz: "Timo Maas Remix" }, { name: "Y" }];
    expect(texte("X (Timo Maas Remix)", ["Y"], c)).toEqual(["Remix von Santos und Timo Maas"]);
    expect(texte("X", ["Y"], c)).toEqual(["Remixe von Santos und Timo Maas"]);
  });

  it("Discogs (echte Antwort, gekürzt): Singles ohne Bootlegs, jeder Remix einmal, der laufende zuerst", async () => {
    const http = server();
    const r = await discogsRemixe({ title: "Cold Heart - PNAU Remix", artist: "Elton John" }, "T", http);
    expect(texte("Cold Heart - PNAU Remix", ["Elton John", "Dua Lipa", "PNAU"], r)).toEqual([
      "Remix von PNAU",
      "Weitere Remixe von Claptone, PS1 und The Blessed Madonna",
    ]);
    expect(new URL(http.mock.calls[0]![0]).searchParams.get("release_title")).toBe("Cold Heart");
    expect(http).toHaveBeenCalledTimes(5); // Suche und vier Singles
    const boot = coldHeart.search.results.filter((x) => x.format.includes("Unofficial Release")).map((x) => `/${x.id}`);
    expect(boot.length).toBeGreaterThan(0);
    expect(http.mock.calls.some(([u]) => boot.some((b) => u.endsWith(b)))).toBe(false);
    expect(await discogsRemixe({ title: "Cold Heart", artist: "Coldplay" }, "T", server())).toEqual([]);
    await expect(discogsRemixe({ title: "X", artist: "Y" }, "T", async () => ok({}, 429))).rejects.toThrow("Discogs 429");
  });

  it("Remixer der B-Seite und Hilfsarbeiten zählen nicht", () => {
    const t = (position: string, title: string, ...namen: string[]) => ({
      position,
      title,
      sub_tracks: [],
      extraartists: namen.map((name) => ({ name, role: "Remix", tracks: "" })),
    });
    const release = {
      tracklist: [
        t("1", "Haus Am See"),
        t("2", "Haus Am See (Santos Remix)"),
        t("3", "Kopf Verloren (Timo Maas Remix)", "Timo Maas"),
      ],
      extraartists: [
        { name: "Santos (2)", role: "Remix, Producer [Additional]", tracks: "" },
        { name: "Hilfe", role: "Remix [Assistant]", tracks: "" },
        { name: "Ziggy", role: "Remix", tracks: "3" },
      ],
      companies: [],
    };
    expect(remixerAuf(release, "Haus am See")).toEqual([{ name: "Santos", zusatz: "Santos Remix" }]);
    expect(remixerAuf(release, "Stadtaffe")).toEqual([]);
  });

  it("läuft ein Remix, gelten vom Original auf dem Album nur die Autoren", () => {
    const c = (name: string, role: string) => ({ name, role, tracks: "" });
    const credits = [c("Anna", "Written-By"), c("Ben", "Piano"), c("Cara", "Producer")];
    const song = (title: string) => ({ position: "1", title, extraartists: credits, sub_tracks: [] });
    const wer = (tracks: string[], title: string) =>
      mitwirkende({ tracklist: tracks.map(song), extraartists: [c("Dora", "Drums")], companies: [] }, title);
    expect(wer(["Eins"], "Eins - Z Remix")).toEqual({ song: [{ name: "Anna", role: "Written-By" }], album: [] });
    expect(wer(["Eins"], "Eins")!.song).toHaveLength(3);
    expect(wer(["Eins (Z Remix)"], "Eins - Z Remix")!.song).toHaveLength(3); // der Remix selbst ist auf dem Album
  });

  it("im Info-Dienst: gecacht, je Fassung eigener Eintrag, Störung nennt trotzdem den Künstler aus dem Titel", async () => {
    const wer = ["Elton John", "Dua Lipa", "PNAU"].map((name) => ({ id: name, name }));
    const dienst = (http: Http) =>
      createInfoService({
        cache: memoryCache(),
        http: async () => ok({}, 404),
        remixe: createRemixe({ cache: memoryCache(), token: "T", fetch: http as typeof fetch }),
      });
    const http = server();
    const svc = dienst(http);
    const facts = async (title: string) => (await svc(wer, undefined, { title })).info.song!.facts;
    expect((await facts("Cold Heart - PNAU Remix"))![0]).toEqual({ kind: "songwriting", text: "Remix von PNAU" });
    await facts("Cold Heart - PNAU Remix");
    expect(http).toHaveBeenCalledTimes(5);
    expect((await facts("Cold Heart (Claptone Remix)"))![0]!.text).toBe("Remix von Claptone");
    expect(http).toHaveBeenCalledTimes(10);
    const gestoert = await dienst(async () => ok({}, 503))(wer, undefined, { title: "Cold Heart - PNAU Remix" });
    expect(gestoert.complete).toBe(false);
    expect(gestoert.info.song!.facts).toEqual([{ kind: "songwriting", text: "Remix von PNAU" }]);
  });
});

describe("Bild-Proxy", () => {
  it("jede angefragte Breite und jeder Proxy-Host ist in next.config.ts erlaubt", async () => {
    const { default: config } = await import("@/next.config");
    const { PROXIED_IMAGE_HOSTS, PROXY_WIDTHS } = await import("@/lib/info/photos");
    const widths = [...(config.images?.deviceSizes ?? []), ...(config.images?.imageSizes ?? [])];
    for (const w of PROXY_WIDTHS) expect(widths, `Breite ${w}`).toContain(w);
    const hosts = (config.images?.remotePatterns ?? []).map((p) => ("hostname" in p ? p.hostname : ""));
    for (const h of PROXIED_IMAGE_HOSTS) expect(hosts, h).toContain(h);
  });

  it("Last.fm-Cover laufen über den Proxy; der graue Platzhalter-Stern wird weggelassen", async () => {
    const { coverOf } = await import("@/lib/personal/lastfm");
    const url = "https://lastfm.freetls.fastly.net/i/u/300x300/abc123.jpg";
    expect(displayUrl(url, 128)).toBe(`/_next/image?url=${encodeURIComponent(url)}&w=128&q=75`);
    expect(coverOf([{ "#text": "klein.jpg" }, { "#text": url }, { "#text": "" }])).toBe(url);
    expect(
      coverOf([{ "#text": "https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png" }]),
    ).toBeUndefined();
    expect(coverOf([])).toBeUndefined();
  });
});

describe("Fotos in passender Größe", () => {
  const commons =
    "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Queen_A_Night_At_The_Opera.jpg/1280px-Queen_A_Night_At_The_Opera.jpg";
  it("Wikimedia-Vorschaubilder in Standardgröße, nie größer als geliefert", async () => {
    const { displayUrl } = await import("@/lib/info/photos");
    expect(displayUrl(commons, 640)).toBe(commons.replace("/1280px-", "/960px-"));
    expect(displayUrl(commons, 128)).toBe(commons.replace("/1280px-", "/250px-"));
    expect(displayUrl(commons)).toBe(commons);
    const small = commons.replace("/1280px-", "/800px-");
    expect(displayUrl(small, 1280)).toBe(small);
    // Original ohne Vorschau-Pfad bleibt unverändert
    expect(displayUrl("https://upload.wikimedia.org/wikipedia/commons/a/a5/X.jpg", 640)).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/a/a5/X.jpg",
    );
  });
  it("Wandfoto: 640 px auf dem Pi-Bildschirm, 1280 px auf großen und in „hoch“ überall außer in kleinen Fenstern", async () => {
    const { wallPhotoWidth } = await import("@/lib/info/photos");
    expect(wallPhotoWidth("mittel", 1280)).toBe(640);
    expect(wallPhotoWidth("niedrig", 1024)).toBe(640);
    expect(wallPhotoWidth("hoch", 1024)).toBe(1280);
    expect(wallPhotoWidth("mittel", 1920)).toBe(1280);
    // Handy hochkant (412 px, 1,5-fach)
    expect(wallPhotoWidth("hoch", 618)).toBe(640);
    expect(wallPhotoWidth("hoch", 700)).toBe(1280);
  });
});
