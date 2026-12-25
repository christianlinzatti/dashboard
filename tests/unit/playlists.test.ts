import { describe, expect, it, vi } from "vitest";
import { deezerChartPlaylists, deezerPlaylistTracks, deezerSearchPlaylists } from "@/lib/music/deezer";
import { findPlaylistByName, parsePlaylistLink, playlistRefSchema } from "@/lib/playlists/schema";
import {
  findOnSpotify,
  libraryPlaylists,
  playError,
  spotifyPlaylistInfo,
  spotifyPlaylistTracks,
  warteschlange,
} from "@/lib/playlists/spotify";
import { createPlaylistService, DEEZER_PLAY_MAX } from "@/lib/playlists/service";
import { memoryCache } from "@/lib/lyrics/cache";
import { handleAlexa, type AlexaRequest } from "@/lib/alexa/handler";
import { programmAnswer } from "@/lib/alexa/answers";
import { runCommand } from "@/lib/live/run-command";
import { commandSchema, type Command, type CommandInput, type Snapshot } from "@/lib/song-context/snapshot";
import sprachmodell from "../../alexa/de-DE.json";
import chart from "../fixtures/deezer/chart-playlists.json";
import radar from "../fixtures/deezer/playlist-tracks-radar-weekly.json";
import notFound from "../fixtures/deezer/not-found.json";

type Http = (url: string, init?: RequestInit) => Promise<Response>;
type Call = (path: string, init?: RequestInit) => Promise<Response>;
const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const UID = "meinkonto";

describe("Playlist-Links und Namen", () => {
  it("Spotify- und Deezer-Links, auch mit Sprachpfad und ?si=…; anderes nicht", () => {
    expect(parsePlaylistLink("https://open.spotify.com/playlist/37i9dQZEVXcJZyENOWUFo7?si=abc123")).toBe(
      "spotify:playlist:37i9dQZEVXcJZyENOWUFo7",
    );
    expect(parsePlaylistLink(" https://open.spotify.com/intl-de/playlist/37i9dQZF1DX4JAvHpjipBk ")).toBe(
      "spotify:playlist:37i9dQZF1DX4JAvHpjipBk",
    );
    expect(parsePlaylistLink("spotify:playlist:37i9dQZF1DX4JAvHpjipBk")).toBe("spotify:playlist:37i9dQZF1DX4JAvHpjipBk");
    expect(parsePlaylistLink("spotify:user:spotify:playlist:37i9dQZF1DX4JAvHpjipBk")).toBe(
      "spotify:playlist:37i9dQZF1DX4JAvHpjipBk",
    );
    expect(parsePlaylistLink("https://www.deezer.com/de/playlist/1282495565")).toBe("deezer:playlist:1282495565");
    expect(parsePlaylistLink("https://open.spotify.com/album/37i9dQZF1DX4JAvHpjipBk")).toBeNull();
    expect(parsePlaylistLink("https://example.com/playlist/37i9dQZF1DX4JAvHpjipBk")).toBeNull();
    expect(parsePlaylistLink("javascript:alert(1)")).toBeNull();
    expect(parsePlaylistLink("Neuheiten")).toBeNull();
  });

  it("gesprochener Name: genau, enthalten, gemeinsame Wörter; Akzente und „meine Playlist“ egal", () => {
    const list = [{ name: "Radar Weekly" }, { name: "Austropop Klassiker" }, { name: "Discover Weekly" }];
    expect(findPlaylistByName(list, "radar weekly")?.name).toBe("Radar Weekly");
    expect(findPlaylistByName(list, "meine Playlist Austropop")?.name).toBe("Austropop Klassiker");
    expect(findPlaylistByName(list, "die Klassiker aus Österreich")?.name).toBe("Austropop Klassiker");
    expect(findPlaylistByName([{ name: "Ö3 Hörerhits" }], "oe3 hoererhits")).toBeNull();
    expect(findPlaylistByName([{ name: "Café del Mar" }], "cafe del mar")?.name).toBe("Café del Mar");
    expect(findPlaylistByName(list, "Heavy Metal")).toBeNull();
    expect(findPlaylistByName(list, "meine playlist")).toBeNull();
  });

  it("gespeicherte Bilder nur über https", () => {
    const base = { id: "deezer:playlist:1", name: "x" };
    expect(playlistRefSchema.safeParse({ ...base, imageUrl: "http://example.com/a.jpg" }).success).toBe(false);
    expect(playlistRefSchema.safeParse({ ...base, imageUrl: "https://cdn-images.dzcdn.net/a.jpg" }).success).toBe(true);
    expect(playlistRefSchema.safeParse({ ...base, id: "spotify:album:1234567890" }).success).toBe(false);
  });
});

describe("Deezer-Playlists (echte Antworten)", () => {
  it("beliebte Playlists: Redaktion erkannt, Bild und Anzahl", async () => {
    const http = vi.fn<Http>(async () => ok(chart));
    const list = await deezerChartPlaylists(20, http);
    expect(http.mock.calls[0]![0]).toBe("https://api.deezer.com/chart/0/playlists?limit=20");
    expect(list.map((p) => [p.name, p.editorial])).toEqual([
      ["Radar Weekly", true],
      ["80s Hits", true],
      ["Lofi Girl - beats to relax/study to", false],
    ]);
    expect(list[0]).toMatchObject({ id: 1282495565, tracks: 75, owner: "Laeti - Deezer Pop Editor" });
    expect(list[0]!.imageUrl).toMatch(/^https:\/\/cdn-images\.dzcdn\.net\//);
  });

  it("Suche: Redaktion zuerst, dann mehr Songs; Mini-Listen fallen weg", async () => {
    const data = [
      { id: 1, title: "Neuheiten", nb_tracks: 2, user: { name: "jemand" } },
      { id: 2, title: "Neuheiten", nb_tracks: 80, user: { name: "jemand" } },
      { id: 3, title: "New Releases", nb_tracks: 40, user: { name: "Yannick - Deezer Deutschland Editor" } },
      { id: 4, title: "Privat", nb_tracks: 50, public: false, user: { name: "x" } },
    ];
    const http = vi.fn<Http>(async () => ok({ data }));
    expect((await deezerSearchPlaylists("neuheiten", 20, http)).map((p) => p.id)).toEqual([3, 2]);
    expect(http.mock.calls[0]![0]).toBe("https://api.deezer.com/search/playlist?q=neuheiten&limit=40");
  });

  it("Songs einer Playlist mit ISRC und Cover; unbekannt → null", async () => {
    const tracks = await deezerPlaylistTracks(1282495565, 50, async () => ok(radar));
    expect(tracks?.[0]).toEqual({
      title: "The Night's Coming (feat. Djo)",
      artist: "Justice",
      isrc: "FR6P12602520",
      imageUrl: expect.stringMatching(/^https:\/\/cdn-images\.dzcdn\.net\/images\/cover\//),
      durationMs: 258_000,
    });
    expect(await deezerPlaylistTracks(1, 50, async () => ok(notFound))).toBeNull();
    await expect(deezerPlaylistTracks(1, 50, async () => ok({ error: { code: 4 } }))).rejects.toThrow();
  });
});

describe("Spotify-Playlists", () => {
  const playlist = (id: string, owner: string, extra: object = {}) => ({
    id,
    name: `Liste ${id}`,
    images: [
      { url: "https://mosaic.scdn.co/640/abc", width: 640 },
      { url: "https://mosaic.scdn.co/300/abc", width: 300 },
      { url: "https://mosaic.scdn.co/60/abc", width: 60 },
    ],
    owner: { id: owner, display_name: owner === UID ? "Ich" : "Spotify" },
    ...extra,
  });

  it("Bibliothek: eigene und gemeinsame lesbar, fremde nur abspielbar; Anzahl aus items (neu) oder tracks (alt)", async () => {
    const call = vi.fn<Call>(async () =>
      ok({
        items: [
          playlist("aaaaaaaaaaaaaaaaaaaaa1", UID, { items: { total: 12 } }),
          playlist("aaaaaaaaaaaaaaaaaaaaa2", "spotify", { tracks: { total: 50 } }),
          playlist("aaaaaaaaaaaaaaaaaaaaa3", "freund", { collaborative: true }),
          { kaputt: true },
        ],
        next: null,
      }),
    );
    const list = await libraryPlaylists(call, UID);
    expect(list).toEqual([
      {
        id: "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa1",
        name: "Liste aaaaaaaaaaaaaaaaaaaaa1",
        imageUrl: "https://mosaic.scdn.co/300/abc",
        owner: "Ich",
        tracks: 12,
        readable: true,
      },
      expect.objectContaining({ id: "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa2", tracks: 50, readable: false }),
      expect.objectContaining({ id: "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa3", readable: true }),
    ]);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("alte Anmeldung ohne Berechtigung → neu anmelden", async () => {
    expect(await libraryPlaylists(async () => ok({}, 403), UID)).toBe("neu-anmelden");
  });

  it("Link auf eine Spotify-eigene Playlist (404 im Entwicklungsmodus) → null; Songs gesperrt → null", async () => {
    expect(await spotifyPlaylistInfo(async () => ok({}, 404), "37i9dQZEVXcJZyENOWUFo7", UID)).toBeNull();
    expect(await spotifyPlaylistTracks(async () => ok({}, 403), "37i9dQZEVXcJZyENOWUFo7")).toBeNull();
  });

  it("Songs: neues Feld „item“ und altes „track“; Podcasts fallen weg", async () => {
    const track = (id: string) => ({
      id,
      type: "track",
      name: `Song ${id}`,
      duration_ms: 200_000,
      artists: [{ id: "x", name: "Wanda" }],
      album: { name: "A", images: [{ url: "https://i.scdn.co/a", width: 300 }] },
    });
    const call = vi.fn<Call>(async () =>
      ok({
        items: [
          { item: track("bbbbbbbbbbbbbbbbbbbbb1") },
          { track: track("bbbbbbbbbbbbbbbbbbbbb2") },
          { item: { type: "episode" } },
        ],
      }),
    );
    const liste = await spotifyPlaylistTracks(call, "aaaaaaaaaaaaaaaaaaaaa1");
    expect(call.mock.calls[0]![0]).toBe("/playlists/aaaaaaaaaaaaaaaaaaaaa1/items?limit=50");
    expect(liste?.tracks.map((t) => [t.title, t.uri])).toEqual([
      ["Song bbbbbbbbbbbbbbbbbbbbb1", "spotify:track:bbbbbbbbbbbbbbbbbbbbb1"],
      ["Song bbbbbbbbbbbbbbbbbbbbb2", "spotify:track:bbbbbbbbbbbbbbbbbbbbb2"],
    ]);
  });

  it("Deezer-Song bei Spotify: zuerst per ISRC, gecacht; ohne ISRC nur mit passendem Künstler", async () => {
    const found = (uri: string, artist: string) => ok({ tracks: { items: [{ uri, artists: [{ name: artist }] }] } });
    const call = vi.fn<Call>(async (path) => {
      const q = new URLSearchParams(path.slice(8)).get("q")!;
      if (q === "isrc:FR6P12602520") return found("spotify:track:ccccccccccccccccccccc1", "Justice");
      return found("spotify:track:ccccccccccccccccccccc2", "Cover-Band");
    });
    const cache = memoryCache();
    const t = { title: "The Night's Coming", artist: "Justice", isrc: "FR6P12602520" };
    expect(await findOnSpotify(call, t, cache)).toBe("spotify:track:ccccccccccccccccccccc1");
    expect(await findOnSpotify(call, t, cache)).toBe("spotify:track:ccccccccccccccccccccc1");
    expect(call).toHaveBeenCalledTimes(1);
    expect(await findOnSpotify(call, { title: "Irgendwas", artist: "Justice" })).toBeNull();
    expect(new URLSearchParams(call.mock.calls[1]![0].slice(8)).get("q")).toBe('track:"Irgendwas" artist:"Justice"');
  });

  it("Meldungen beim Abspielen", () => {
    expect(playError(new Response(null, { status: 204 }))).toBeNull();
    expect(playError(new Response(null, { status: 404 }))?.error).toMatch(/Kein aktives Spotify-Gerät/);
    expect(playError(new Response(null, { status: 403 }))?.status).toBe(403);
  });
});

describe("Was als Nächstes kommt (Spotify-Warteschlange)", () => {
  const song = (n: number) => ({
    id: `${n}`.padStart(22, "x"),
    type: "track",
    name: `Lied ${n}`,
    duration_ms: 200_000,
    artists: [{ id: "a", name: "Band" }],
    album: { name: "Album", images: [] },
  });
  const titel = async (jetzt: unknown, queue: unknown[], max = 5) =>
    (await warteschlange(async () => ok({ currently_playing: jetzt, queue }), max)).map((t) => t.title);

  it("höchstens so viele wie gewünscht, Podcasts fallen weg", async () => {
    expect(await titel(song(1), [song(2), { type: "episode", name: "Folge 7" }, song(3), song(4)], 2)).toEqual([
      "Lied 2",
      "Lied 3",
    ]);
  });

  it("nach dem letzten Song kommt nichts, auch wenn Spotify ihn wiederholt aufzählt", async () => {
    expect(await titel(song(9), [song(9), song(9), song(9)])).toEqual([]);
  });

  it("kurze Playlist auf Wiederholung: jeder Song einmal", async () => {
    expect(await titel(song(1), [song(2), song(3), song(1), song(2)])).toEqual(["Lied 2", "Lied 3"]);
    expect(await titel(null, [song(2), song(2)])).toEqual(["Lied 2"]);
  });

  it("ohne Gerät (204) oder bei Störung leer", async () => {
    expect(await warteschlange(async () => new Response(null, { status: 204 }), 5)).toEqual([]);
    expect(await warteschlange(async () => ok({}, 500), 5)).toEqual([]);
  });
});

describe("Dienst: Deezer-Playlist auf Spotify abspielen", () => {
  it("sucht höchstens die ersten Songs, zählt nicht gefundene, Songs gecacht", async () => {
    const many = {
      data: Array.from({ length: 40 }, (_, i) => ({
        ...radar.data[0],
        title: `Song ${i}`,
        isrc: `FR6P1260${String(2500 + i).padStart(4, "0")}`,
      })),
    };
    const http = vi.fn<Http>(async () => ok(many));
    const svc = createPlaylistService({ cache: memoryCache(), fetch: http as typeof fetch });
    const call = vi.fn<Call>(async (path) => {
      const q = new URLSearchParams(path.slice(8)).get("q")!;
      if (!q.startsWith("isrc:")) return ok({ tracks: { items: [] } });
      // jeder fünfte fehlt bei Spotify
      const n = Number(q.slice(-4)) - 2500;
      return ok({
        tracks: {
          items:
            n % 5 === 4
              ? []
              : [{ uri: `spotify:track:${"d".repeat(18)}${String(n).padStart(4, "0")}`, artists: [{ name: "Justice" }] }],
        },
      });
    });
    const r = await svc.spotifySongsFor(1282495565, call);
    expect(r.songs).toHaveLength(DEEZER_PLAY_MAX - 5);
    expect(r.missing).toBe(5);
    expect(r.songs[0]).toMatchObject({ title: "Song 0", uri: `spotify:track:${"d".repeat(18)}0000` });
    await svc.tracksOf("deezer:playlist:1282495565", UID, call);
    expect(http).toHaveBeenCalledTimes(1);
  });
});

describe("Alexa: „spiel meine Playlist …“", () => {
  const intent = (name: string, value?: string) =>
    ({
      version: "1.0",
      request: {
        type: "IntentRequest",
        requestId: "r",
        timestamp: new Date().toISOString(),
        intent: { name, ...(value ? { slots: { name: { name: "name", value } } } : {}) },
      },
    }) as unknown as AlexaRequest;
  const playlists = [
    { id: "deezer:playlist:1282495565", name: "Radar Weekly" },
    { id: "spotify:playlist:37i9dQZEVXcJZyENOWUFo7", name: "Discover Weekly" },
  ];
  const text = (r: unknown) => JSON.stringify(r);

  it("spielt die passende gemerkte Playlist über den Kiosk", async () => {
    const pushCommand = vi.fn(async (c: CommandInput) => c);
    const r = await handleAlexa(intent("PlaylistIntent", "discover weekly"), {
      getSnapshot: async () => null,
      pushCommand,
      getPlaylists: async () => playlists,
    });
    expect(pushCommand).toHaveBeenCalledWith({ type: "playlist", playlistId: "spotify:playlist:37i9dQZEVXcJZyENOWUFo7" });
    expect(text(r)).toContain("Das Dashboard startet gleich Discover Weekly.");
  });

  it("als Konzert: eigener Satz oder im Namen mitgehört; ohne lesbare Songs ganz normal", async () => {
    const pushCommand = vi.fn(async (c: CommandInput) => c);
    const deps = { getSnapshot: async () => null, pushCommand, getPlaylists: async () => playlists };
    const radar = { type: "playlist", playlistId: "deezer:playlist:1282495565", konzert: true };
    expect(text(await handleAlexa(intent("PlaylistKonzertIntent", "radar weekly"), deps))).toContain(
      "aus Radar Weekly gleich ein Konzert",
    );
    expect(pushCommand).toHaveBeenLastCalledWith(radar);
    await handleAlexa(intent("PlaylistIntent", "radar weekly als Konzert"), deps);
    expect(pushCommand).toHaveBeenLastCalledWith(radar);
    expect(commandSchema.safeParse(radar).success).toBe(true);
    // sehr viele Leerzeichen bremsen nicht (CodeQL: Laufzeit wuchs quadratisch)
    const start = performance.now();
    await handleAlexa(intent("PlaylistIntent", `radar${"\t".repeat(100_000)}weekly`), deps);
    expect(performance.now() - start).toBeLessThan(1000);

    const gesperrt = { ...deps, getPlaylists: async () => playlists.map((p) => ({ ...p, readable: false })) };
    expect(text(await handleAlexa(intent("PlaylistKonzertIntent", "discover weekly"), gesperrt))).toContain("ganz normal");
    expect(pushCommand).toHaveBeenLastCalledWith({ type: "playlist", playlistId: "spotify:playlist:37i9dQZEVXcJZyENOWUFo7" });
  });

  it("„Wie viele Songs kommen noch?“: Platz, Rest und nächster Song – nie eine geratene Nummer", () => {
    const programm = {
      id: "spotify:playlist:37i9dQZEVXcJZyENOWUFo7",
      art: "playlist",
      name: "Sommer 2026",
      nr: 5,
      von: 24,
    } as const;
    const upNext = { title: "Funkenflug", artist: "Die Laternen" };
    const antwort = (s: Partial<Snapshot>) => programmAnswer(s as Snapshot);
    expect(antwort({ programm, upNext })).toBe(
      "Das ist Song 5 von 24 aus der Playlist Sommer 2026. Danach kommen noch 19. Als Nächstes kommt Funkenflug von Die Laternen.",
    );
    expect(antwort({ programm: { ...programm, nr: 23, art: "konzert" } })).toBe(
      "Das ist Song 23 von 24 aus dem Konzert Sommer 2026. Danach kommt noch einer.",
    );
    expect(antwort({ programm: { ...programm, nr: 24, letzter: true }, upNext })).toBe(
      "Das ist der letzte Song aus der Playlist Sommer 2026.",
    );
    expect(antwort({ programm: { ...programm, nr: null } })).toContain("an welcher Stelle wir sind, weiß ich nicht");
    expect(antwort({ upNext })).toBe("Als Nächstes kommt Funkenflug von Die Laternen.");
    expect(antwort({})).toContain("keine Playlist");
  });

  it("jeder Satz im Sprachmodell hat eine Antwort, kein Satz steht zweimal", async () => {
    const { intents } = sprachmodell.interactionModel.languageModel;
    const deps = { getSnapshot: async () => null, pushCommand: async () => undefined, getPlaylists: async () => playlists };
    // „Fallback“ ist genau für Unverstandenes da
    for (const { name } of intents.filter((i) => i.name !== "AMAZON.FallbackIntent"))
      expect(text(await handleAlexa(intent(name), deps)), name).not.toContain("Das kann ich noch nicht");
    const saetze = intents.flatMap((i) => ("samples" in i ? (i.samples as string[]) : []).map((x) => x.toLowerCase()));
    expect(saetze.filter((x, i) => saetze.indexOf(x) !== i)).toEqual([]);
  });

  it("unbekannt oder ohne Namen: zählt die gemerkten auf und fragt nach; keine gemerkt: sagt, wo das geht", async () => {
    const pushCommand = vi.fn(async (c: CommandInput) => c);
    const deps = { getSnapshot: async () => null, pushCommand, getPlaylists: async () => playlists };
    expect(text(await handleAlexa(intent("PlaylistIntent", "heavy metal"), deps))).toContain(
      "Gemerkt sind: Radar Weekly und Discover Weekly.",
    );
    expect(text(await handleAlexa(intent("PlaylistsIntent"), deps))).toContain(
      "Deine Playlists: Radar Weekly und Discover Weekly. Welche soll ich spielen?",
    );
    expect(pushCommand).not.toHaveBeenCalled();
    expect(text(await handleAlexa(intent("PlaylistsIntent"), { ...deps, getPlaylists: async () => [] }))).toContain(
      "Seite Playlists",
    );
  });

  it("der Kiosk spielt sie über die eigene API", async () => {
    expect(commandSchema.safeParse({ type: "playlist", playlistId: "spotify:album:37i9dQZEVXcJZyENOWUFo7" }).success).toBe(false);
    const fetchImpl = vi.fn<typeof fetch>(async () => ok({ ok: true }));
    const c: Command = { type: "playlist", playlistId: "deezer:playlist:1282495565", id: "befehl-1", createdAt: 0 };
    expect(await runCommand(c, fetchImpl)).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/playlists/abspielen",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ id: "deezer:playlist:1282495565" }) }),
    );
  });
});
