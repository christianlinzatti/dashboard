import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/contracts";
import { memoryCache } from "@/lib/lyrics/cache";
import { RECCO_JE_ANFRAGE, reccoBeatsViele } from "@/lib/music/reccobeats";
import { anteile, bogenFor, energieOf, phasenFor, planeKonzert, type KonzertSong } from "@/lib/playlists/konzert";
import { danachAus, phaseAus, platzIn, programmStore, standAus, standText } from "@/lib/playlists/programm";
import {
  gemeinsamerName,
  KONZERT_MAX,
  LIEBLINGE,
  MEISTGEHOERT,
  playlistIdSchema,
  programmSchema,
  quellenOf,
  type Programm,
} from "@/lib/playlists/schema";
import { createPlaylistService } from "@/lib/playlists/service";
import { songSuche, spotifyAlbum, spotifyLieblinge, spotifyPlaylistTracks } from "@/lib/playlists/spotify";
import { eveningPhaseFor } from "@/lib/stage/setlist";

const id = (n: number) => String(n).padStart(22, "x");
const song = (n: number, energie: number | null, extra: Partial<KonzertSong> = {}): KonzertSong => ({
  title: `Song ${n}`,
  artist: `Künstler ${n}`,
  uri: `spotify:track:${id(n)}`,
  durationMs: 200_000,
  klang: energie === null ? null : { energie, akustisch: 1 - energie, heiter: 0.5 },
  bpm: 120,
  ...extra,
});
const viele = (n: number, extra?: (i: number) => Partial<KonzertSong>) =>
  Array.from({ length: n }, (_, i) => song(i, (i + 0.5) / n, extra?.(i)));

describe("Konzert aus einer Playlist", () => {
  it("Rollen: Auftakt vorn, Durchatmen in der Mitte, Finale und Zugabe am Schluss – in jeder Länge", () => {
    expect(phasenFor(1)).toEqual(["auftakt"]);
    expect(phasenFor(3)).toEqual(["auftakt", "hoehepunkt", "zugabe"]);
    for (const n of [5, 6, 8, 12, 14, 25, 100]) {
      const p = phasenFor(n);
      expect(p).toHaveLength(n);
      expect([p[0], p[n - 2], p[n - 1]]).toEqual(["auftakt", "hoehepunkt", "zugabe"]);
      const ruhe = p.indexOf("durchatmen") / (n - 1);
      expect(ruhe).toBeGreaterThan(0.4);
      expect(ruhe).toBeLessThan(0.65);
      expect(bogenFor(p)).toHaveLength(n);
    }
  });

  it("der Bogen: wild am Höhepunkt und im Finale, leise beim Durchatmen, dazwischen steigend", () => {
    const { songs, gemessen } = planeKonzert(viele(24), { seed: "a" });
    expect(songs).toHaveLength(24);
    expect(gemessen).toBe(1);
    const mittel = (phase: string) => {
      const e = songs.filter((s) => s.phase === phase).map((s) => s.energie);
      return e.reduce((a, b) => a + b, 0) / e.length;
    };
    expect(mittel("hoehepunkt")).toBeGreaterThan(0.85);
    expect(mittel("durchatmen")).toBeLessThan(0.2);
    expect(songs[0]!.energie).toBeGreaterThan(0.5);
    expect(songs.at(-1)!.energie).toBeGreaterThan(0.75);
    const steigerung = songs.slice(songs.findLastIndex((s) => s.phase === "durchatmen") + 1, -3).map((s) => s.energie);
    expect(steigerung.at(-1)!).toBeGreaterThan(steigerung[0]!);
    // nichts verloren, nichts doppelt
    expect(new Set(songs.map((s) => s.uri)).size).toBe(24);
    // Messwerte bleiben auf dem Server
    expect(songs[0]).not.toHaveProperty("klang");
  });

  it("gleicher Seed gleiche Reihenfolge, anderer Seed ein anderer Abend", () => {
    const reihe = (seed: string) => planeKonzert(viele(30), { seed }).songs.map((s) => s.title);
    expect(reihe("a")).toEqual(reihe("a"));
    expect(reihe("a")).not.toEqual(reihe("b"));
  });

  it("derselbe Künstler nicht zweimal hintereinander, solange es geht; Doppelte nur einmal", () => {
    // jeder dritte Song von derselben Band
    const songs = [...viele(24, (i) => (i % 3 ? {} : { artist: "Wanda, Gast" })), song(3, 0.2, { artist: "Wanda" })];
    const plan = planeKonzert(songs, { seed: "x" });
    expect(plan.songs).toHaveLength(24);
    const wanda = plan.songs.map((s) => s.artist.startsWith("Wanda"));
    expect(wanda.filter((w, i) => w && wanda[i + 1])).toHaveLength(0);
  });

  it("kürzere Länge: ungefähr so viele Minuten, quer durch alle Energien", () => {
    const plan = planeKonzert(viele(60), { minuten: 45, seed: "x" });
    expect(Math.abs(plan.dauerMs / 60_000 - 45)).toBeLessThan(5);
    const e = plan.songs.map((s) => s.energie);
    expect(Math.min(...e)).toBeLessThan(0.15);
    expect(Math.max(...e)).toBeGreaterThan(0.85);
    expect(planeKonzert(viele(200), { seed: "x" }).songs).toHaveLength(KONZERT_MAX);
  });

  it("mehrere Playlists: gleich viele Songs aus jeder, doppelte nur einmal", () => {
    expect(anteile([200, 20], 16)).toEqual([8, 8]);
    expect(anteile([200, 3, 50], 15)).toEqual([6, 3, 6]);
    expect(anteile([2, 1], 10)).toEqual([2, 1]);
    const gross = viele(150, () => ({ quelle: 0 }));
    // die kleine Liste: 12 eigene Songs und zwei, die auch in der großen stehen (einer davon anders geschrieben)
    const klein = [
      ...Array.from({ length: 12 }, (_, i) => song(500 + i, i / 12, { quelle: 1 })),
      song(0, 0.1, { quelle: 1 }),
      song(1, 0.1, { quelle: 1, title: "Song 1 - Remastered" }),
    ];
    const plan = planeKonzert([...gross, ...klein], { minuten: 60, seed: "x" });
    const aus = (q: number) => plan.songs.filter((s) => s.quelle === q);
    expect(aus(0)).toHaveLength(9);
    expect(aus(1)).toHaveLength(9);
    expect(new Set(plan.songs.map((s) => s.uri)).size).toBe(18);
    // auch der Anteil der kleinen Liste reicht von leise bis wild
    const e = aus(1).map((s) => s.energie);
    expect(Math.max(...e) - Math.min(...e)).toBeGreaterThan(0.6);
    expect(planeKonzert([...gross, ...klein], { seed: "x" }).songs).toHaveLength(KONZERT_MAX);
  });

  it("Name und Quellen eines gemeinsamen Konzerts", () => {
    expect(gemeinsamerName(["Sommer"])).toBe("Sommer");
    expect(gemeinsamerName(["Sommer", "Radar"])).toBe("Sommer und Radar");
    expect(gemeinsamerName(["Sommer", "Radar", "Indie"])).toBe("Sommer und 2 weitere");
    expect(gemeinsamerName([])).toBe("Konzert");
    expect(gemeinsamerName(["x".repeat(150), "y".repeat(150)])).toHaveLength(200);
    expect(quellenOf({ id: "spotify:playlist:aaaaaaaaaa" })).toEqual(["spotify:playlist:aaaaaaaaaa"]);
  });

  it("nur Balladen: kein Höhepunkt mit Feuerwerk; nur Techno: keine Feuerzeuge; ohne Messung trotzdem ein Abend", () => {
    const ruhig = planeKonzert(
      viele(12).map((s, i) => ({ ...s, klang: { energie: 0.1 + i / 100, akustisch: 0.9, heiter: 0.2 }, bpm: 70 })),
      { seed: "x" },
    );
    expect(ruhig.songs.some((s) => s.phase === "hoehepunkt")).toBe(false);
    const wild = planeKonzert(
      viele(12).map((s, i) => ({ ...s, klang: { energie: 0.85 + i / 100, akustisch: 0, heiter: 0.5 } })),
      { seed: "x" },
    );
    expect(wild.songs.some((s) => s.phase === "durchatmen")).toBe(false);
    const blind = planeKonzert(
      viele(12).map((s) => ({ ...s, klang: null })),
      { seed: "x" },
    );
    expect(blind.gemessen).toBe(0);
    expect(blind.songs).toHaveLength(12);
  });

  it("Energie: leise und akustisch zählt wenig, auch wenn das Tempo doppelt gezählt ist", () => {
    expect(energieOf({ klang: null, bpm: 120 })).toBeNull();
    const ballade = energieOf({ klang: { energie: 0.3, akustisch: 0.9, heiter: 0.3 }, bpm: 135 })!;
    const rock = energieOf({ klang: { energie: 0.9, akustisch: 0.05, heiter: 0.6 }, bpm: 140 })!;
    expect(ballade).toBeLessThan(0.3);
    expect(rock).toBeGreaterThan(0.85);
  });
});

describe("Klang für viele Songs", () => {
  const antwort = (url: string) => {
    const ids = new URL(url).searchParams.get("ids")!.split(",");
    return new Response(
      JSON.stringify({
        content: ids
          .filter((x) => !x.endsWith("7"))
          .map((x) => ({
            href: `https://open.spotify.com/track/${x}`,
            isrc: x.length === 12 ? x : "AT0000000000",
            tempo: 120,
            energy: 0.5,
            acousticness: 0.1,
            valence: 0.4,
          })),
      }),
    );
  };

  it("je 40 in einer Anfrage; unbekannte fehlen; fällt eine aus, bleiben die anderen", async () => {
    const http = vi.fn(async (url: string) => antwort(url));
    const ids = Array.from({ length: 90 }, (_, i) => id(i));
    const out = await reccoBeatsViele(ids, http);
    expect(http).toHaveBeenCalledTimes(Math.ceil(90 / RECCO_JE_ANFRAGE));
    expect(out.size).toBe(81);
    expect(out.get(id(1))?.klang?.energie).toBe(0.5);
    let n = 0;
    const halb = await reccoBeatsViele(ids, async (url) => (n++ === 0 ? new Response("", { status: 500 }) : antwort(url)));
    expect(halb.size).toBeGreaterThan(30);
    await expect(reccoBeatsViele(ids, async () => new Response("", { status: 500 }))).rejects.toThrow("ReccoBeats 500");
  });
});

const track = (n: number, extra: object = {}) => ({
  id: id(n),
  type: "track",
  name: `Song ${n}`,
  duration_ms: 200_000,
  artists: [{ id: "x", name: `Künstler ${n}` }],
  album: { name: "A", images: [{ url: "https://i.scdn.co/a", width: 300 }] },
  ...extra,
});
const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const LISTE = "a".repeat(22);

/** Spotify mit einer eigenen Playlist aus `n` Songs (dazu ein Podcast) */
const spotify = (n: number) =>
  vi.fn(async (path: string) => {
    if (path.startsWith(`/playlists/${LISTE}/items`)) {
      const ab = Number(new URLSearchParams(path.split("?")[1]).get("offset") ?? 0);
      const items = [...Array.from({ length: n }, (_, i) => ({ item: track(i) })), { item: { type: "episode" } }];
      return ok({ items: items.slice(ab, ab + 50), total: n + 1 });
    }
    if (path === `/playlists/${LISTE}`)
      return ok({ id: LISTE, name: "Sommer 2026", images: [], owner: { id: "ich" }, items: { total: n + 1 } });
    return ok({}, 404);
  });

describe("Songs und Programm vom Server", () => {
  it("blättert durch alle Seiten; Podcasts zählen nicht zum Programm", async () => {
    const call = spotify(120);
    const liste = await spotifyPlaylistTracks(call, LISTE, 200);
    expect(liste?.tracks).toHaveLength(120);
    expect(liste?.total).toBe(121);
    expect(call.mock.calls.map((c) => c[0])).toHaveLength(3);

    const svc = createPlaylistService({ cache: memoryCache(), fetch: vi.fn() });
    const p = await svc.programmOf(`spotify:playlist:${LISTE}`, "ich", call);
    expect(p).toMatchObject({ art: "playlist", name: "Sommer 2026", total: 120 });
    const seite = await svc.tracksOf(`spotify:playlist:${LISTE}`, "ich", call, 100);
    expect(seite).toMatchObject({ readable: true, total: 120, dauerMs: 120 * 200_000 });
    expect(seite.tracks).toHaveLength(20);
  });

  it("Konzert: ein Klang-Eintrag je Playlist, beim zweiten Planen keine neue Anfrage", async () => {
    const http = vi.fn(async () =>
      ok({
        content: Array.from({ length: 20 }, (_, i) => ({
          href: `https://open.spotify.com/track/${id(i)}`,
          tempo: 100 + i,
          energy: i / 20,
          acousticness: 0.2,
          valence: 0.5,
        })),
      }),
    );
    const cache = memoryCache();
    const svc = createPlaylistService({ cache, fetch: http });
    const call = spotify(20);
    const plan = await svc.konzertOf([`spotify:playlist:${LISTE}`], "ich", call, { minuten: 0, seed: "a" });
    expect(plan?.songs).toHaveLength(20);
    expect(plan?.gemessen).toBe(1);
    await svc.konzertOf([`spotify:playlist:${LISTE}`], "ich", call, { minuten: 45, seed: "b" });
    expect(http).toHaveBeenCalledTimes(1);
  });

  describe("Lieblingssongs", () => {
    /** Sammlung aus `n` gemerkten Songs, neueste zuerst */
    const sammlung = (n: number) =>
      vi.fn(async (path: string) => {
        if (!path.startsWith("/me/tracks?")) return ok({}, 404);
        const ab = Number(new URLSearchParams(path.split("?")[1]).get("offset") ?? 0);
        const items = Array.from({ length: Math.max(0, Math.min(50, n - ab)) }, (_, i) => ({ track: track(ab + i) }));
        return ok({ items, total: n });
      });
    const seiten = (call: ReturnType<typeof sammlung>) =>
      call.mock.calls.map(([p]) => Number(new URLSearchParams(p.split("?")[1]).get("offset") ?? 0));

    it("große Sammlung: die neuesten und drei Seiten quer durch, keine doppelt", async () => {
      const call = sammlung(2000);
      const liste = await spotifyLieblinge(call, 200, () => 0.99);
      expect(seiten(call)).toEqual([0, 1850, 1900, 1950]);
      expect(liste?.total).toBe(2000);
      expect(new Set(liste?.tracks.map((t) => t.uri)).size).toBe(200);
      const klein = sammlung(70);
      expect((await spotifyLieblinge(klein, 200, () => 0.5))?.tracks).toHaveLength(70);
      expect(seiten(klein)).toEqual([0, 50]);
      expect(
        await spotifyLieblinge(
          async () => ok({}, 403),
          200,
          () => 0,
        ),
      ).toBeNull();
    });

    it("Konzert daraus: den Tag über dieselbe Auswahl, Klang je Konto gemerkt", async () => {
      const http = vi.fn(async () => ok({ content: [] }));
      const cache = memoryCache();
      const call = sammlung(2000);
      const plane = (uid: string) =>
        createPlaylistService({ cache, fetch: http }).konzertOf([LIEBLINGE.id], uid, call, { minuten: 45, seed: "a" });
      const plan = await plane("ich");
      expect(plan?.songs.length).toBeGreaterThan(10);
      expect(call).toHaveBeenCalledTimes(4);
      const anfragen = http.mock.calls.length;
      expect(await plane("ich")).toEqual(plan);
      expect(call).toHaveBeenCalledTimes(4);
      expect(http).toHaveBeenCalledTimes(anfragen);
      // ein anderes Konto hat andere Lieblingssongs
      await plane("du");
      expect(call).toHaveBeenCalledTimes(8);
      expect(await cache.get("playlists:klang:v1:spotify:collection:ich")).toBeTruthy();
      expect(await cache.get("playlists:klang:v1:spotify:collection")).toBeNull();
    });

    it("nur als Quelle eines Konzerts gültig, nicht als gemerkte Playlist", () => {
      const songs = [{ uri: `spotify:track:${id(1)}`, title: "a", artist: "b" }];
      expect(programmSchema.safeParse({ id: LIEBLINGE.id, art: "konzert", name: "x", songs }).success).toBe(true);
      expect(api.playlistKonzert.query.parse({ id: `spotify:playlist:${LISTE}`, mit: LIEBLINGE.id, seed: "a" }).mit).toEqual([
        LIEBLINGE.id,
      ]);
      expect(playlistIdSchema.safeParse(LIEBLINGE.id).success).toBe(false);
      expect(api.playlistPlay.body.safeParse({ id: LIEBLINGE.id }).success).toBe(false);
    });
  });

  describe("Meistgehört (ListenBrainz)", () => {
    const treffer = (n: number, name: string, kuenstler: string) => ({
      ...track(n),
      name,
      artists: [{ id: id(900 + n), name: kuenstler }],
    });
    /** Spotify-Suche: kennt jeden Titel „Lied <n>“ */
    const suche = () =>
      vi.fn(async (path: string) => {
        const q = new URLSearchParams(path.split("?")[1]).get("q")!;
        const n = Number(/Lied (\d+)/.exec(q)?.[1]);
        return ok({ tracks: { items: n ? [treffer(n, `Lied ${n}`, `Band ${n}`)] : [] } });
      });
    const lieder = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Lied ${i + 1}`, artist: `Band ${i + 1}` }));

    it("nimmt nur den richtigen Song vom richtigen Künstler", async () => {
      const items = [
        treffer(1, "Pulsar", "Tribute Band"),
        treffer(2, "Pulsar Nacht", "Andere"),
        treffer(3, "Pulsar - Remastered 2011", "Andere"),
        treffer(4, "Völlig anders", "Andere"),
      ];
      const call = vi.fn(async (path: string) => ok({ tracks: { items: path.includes("Leer") ? [items[3]] : items } }));
      expect((await songSuche(call, { title: 'Pulsar "Remastered"', artist: "Andere" }))?.uri).toBeUndefined();
      expect((await songSuche(call, { title: "Pulsar (feat. X)", artist: "Andere" }))?.uri).toBe(`spotify:track:${id(3)}`);
      expect(await songSuche(call, { title: "Leer", artist: "Andere" })).toBeNull();
      expect(new URLSearchParams(call.mock.calls[1]![0].split("?")[1]).get("q")).toBe('track:"Pulsar" artist:"Andere"');
    });

    it("sucht jeden Song einmal je Konto; neue kommen dazu, unbekannte fehlen", async () => {
      const cache = memoryCache();
      const call = suche();
      const plane = (songs: { title: string; artist: string }[], uid = "ich") =>
        createPlaylistService({ cache, fetch: vi.fn(async () => ok({ content: [] })) }).konzertOf([MEISTGEHOERT.id], uid, call, {
          minuten: 0,
          seed: "a",
          meistgehoert: songs,
        });
      const plan = await plane([...lieder(8), { title: "Gibt es nicht", artist: "Niemand" }]);
      expect(plan?.songs).toHaveLength(8);
      expect(plan?.songs.every((s) => s.uri)).toBe(true);
      expect(call).toHaveBeenCalledTimes(9);
      expect((await plane(lieder(10)))?.songs).toHaveLength(10);
      expect(call).toHaveBeenCalledTimes(11);
      await plane(lieder(10), "du");
      expect(call).toHaveBeenCalledTimes(21);
    });

    it("Spotify am Limit: spielt, was schon gefunden ist, und sucht den Rest beim nächsten Mal", async () => {
      const cache = memoryCache();
      const gut = suche();
      let frei = 6;
      const call = vi.fn(async (path: string) => (frei-- > 0 ? gut(path) : ok({}, 429)));
      const svc = createPlaylistService({ cache, fetch: vi.fn(async () => ok({ content: [] })) });
      const plane = () => svc.konzertOf([MEISTGEHOERT.id], "ich", call, { minuten: 0, seed: "a", meistgehoert: lieder(30) });
      expect((await plane())?.songs).toHaveLength(6);
      expect(call.mock.calls.length).toBeLessThan(15);
      frei = 100;
      expect((await plane())?.songs).toHaveLength(30);
      expect(gut).toHaveBeenCalledTimes(30);
      frei = 0;
      await expect(
        svc.konzertOf([MEISTGEHOERT.id], "neu", call, { minuten: 0, seed: "a", meistgehoert: lieder(5) }),
      ).rejects.toThrow("429");
    });

    it("nur als Quelle eines Konzerts gültig", () => {
      const songs = [{ uri: `spotify:track:${id(1)}`, title: "a", artist: "b" }];
      expect(programmSchema.safeParse({ id: MEISTGEHOERT.id, art: "konzert", name: "x", songs }).success).toBe(true);
      expect(playlistIdSchema.safeParse(MEISTGEHOERT.id).success).toBe(false);
    });
  });

  it("gemeinsames Konzert: Spotify und Deezer; eine nicht lesbare Playlist fehlt einfach", async () => {
    const http = vi.fn(async (url: string) =>
      url.includes("deezer")
        ? ok({
            data: Array.from({ length: 6 }, (_, i) => ({
              id: 900 + i,
              title: `Deezer ${i}`,
              duration: 200,
              artist: { id: i, name: `Band ${i}` },
            })),
            total: 6,
          })
        : ok({ content: [] }),
    );
    const eigene = spotify(10);
    const call = vi.fn(async (path: string) => {
      if (!path.startsWith("/search")) return path.startsWith("/playlists/privat") ? ok({}, 403) : eigene(path);
      const n = Number(/Deezer(?:%20|\+| )(\d)/.exec(path)?.[1] ?? 9);
      // zwei Songs gibt es bei Spotify nicht
      const items =
        n < 4
          ? [
              track(700 + n, {
                uri: `spotify:track:${id(700 + n)}`,
                name: `Deezer ${n}`,
                artists: [{ id: "x", name: `Band ${n}` }],
              }),
            ]
          : [];
      return ok({ tracks: { items } });
    });
    const svc = createPlaylistService({ cache: memoryCache(), fetch: http });
    const wer = { minuten: 0, seed: "a" };
    const plan = await svc.konzertOf(
      [`spotify:playlist:${LISTE}`, "spotify:playlist:privatprivat", "deezer:playlist:77"],
      "ich",
      call,
      wer,
    );
    const anzahl = [0, 1, 2].map((q) => plan!.songs.filter((s) => s.quelle === q).length);
    expect(anzahl).toEqual([10, 0, 4]);
    expect(plan!.songs.every((s) => s.uri)).toBe(true);
    expect(await svc.konzertOf(["spotify:playlist:privatprivat"], "ich", call, wer)).toBeNull();
  });

  it("Klang-Quelle ausgefallen: Konzert trotzdem, und die Songs gelten nicht als unbekannt", async () => {
    let da = false;
    const http = vi.fn(async () => (da ? ok({ content: [] }) : ok({}, 500)));
    const svc = createPlaylistService({ cache: memoryCache(), fetch: http });
    const plan = await svc.konzertOf([`spotify:playlist:${LISTE}`], "ich", spotify(10), { minuten: 0, seed: "a" });
    expect(plan).toMatchObject({ gemessen: 0 });
    da = true;
    await svc.konzertOf([`spotify:playlist:${LISTE}`], "ich", spotify(10), { minuten: 0, seed: "a" });
    expect(http).toHaveBeenCalledTimes(2);
  });

  it("Album als Programm", async () => {
    const p = await spotifyAlbum(
      async () =>
        ok({
          name: "Amore",
          images: [{ url: "https://i.scdn.co/b", width: 300 }],
          artists: [{ name: "Wanda" }],
          total_tracks: 2,
          tracks: { items: [{ id: id(1), name: "Bologna", duration_ms: 1000, artists: [] }] },
        }),
      LISTE,
    );
    expect(p).toMatchObject({ art: "album", name: "Amore", total: 2, songs: [{ title: "Bologna", artist: "Wanda" }] });
    expect(await spotifyAlbum(async () => ok({}, 404), LISTE)).toBeNull();
  });
});

describe("Programm auf der Bühne", () => {
  const programm = (n: number, extra: Partial<Programm> = {}): Programm => ({
    id: `spotify:playlist:${LISTE}`,
    art: "playlist",
    name: "Sommer 2026",
    songs: Array.from({ length: n }, (_, i) => ({ uri: `spotify:track:${id(i)}`, title: `Song ${i}`, artist: `Künstler ${i}` })),
    ...extra,
  });
  const spiele = (n: number) => programmStore.getState().spiele({ trackKey: id(n), title: `Song ${n}`, artist: `Künstler ${n}` });
  const stand = () => standAus(programmStore.getState())!;
  beforeEach(() => programmStore.getState().leeren());

  it("zählt mit, kennt den letzten Song und was danach kommt", () => {
    spiele(0);
    programmStore.getState().lade(programm(3));
    expect(standText(stand())).toBe("Song 1 von 3");
    expect(stand().erster).toBe(true);
    expect(danachAus(programmStore.getState(), 5).map((s) => s.title)).toEqual(["Song 1", "Song 2"]);
    spiele(1);
    expect(phaseAus(programmStore.getState(), id(1))).toBeNull();
    spiele(2);
    expect(standText(stand())).toBe("Letzter Song");
    expect(phaseAus(programmStore.getState(), id(2))).toEqual({ phase: "hoehepunkt", fest: false });
    // für einen anderen Song gilt nichts davon
    expect(phaseAus(programmStore.getState(), id(1))).toBeNull();
  });

  it("andere Ausgabe desselben Songs: über Titel und Künstler", () => {
    expect(platzIn(programm(3), { trackKey: "anders", title: "Song 2", artist: "Künstler 2, Gast" })).toBe(2);
    expect(platzIn(programm(3), { trackKey: "anders", title: "Song 2", artist: "Coverband" })).toBe(-1);
  });

  it("Wunsch dazwischen: kein Platz, danach geht es weiter", () => {
    spiele(0);
    programmStore.getState().lade(programm(4));
    spiele(99);
    expect(stand().nr).toBeNull();
    expect(standText(stand())).toBe("4 Songs");
    spiele(1);
    expect(standText(stand())).toBe("Song 2 von 4");
    expect(programmStore.getState().gemischt).toBe(false);
  });

  it("gemischt: an der Reihenfolge erkannt, keine geratene Nummer, letzter Song wenn alle liefen", () => {
    spiele(0);
    programmStore.getState().lade(programm(4));
    spiele(3);
    expect(programmStore.getState().gemischt).toBe(true);
    expect(standText(stand())).toBe("4 Songs, gemischt");
    expect(danachAus(programmStore.getState(), 3)).toEqual([]);
    spiele(1);
    expect(stand().letzter).toBe(false);
    spiele(2);
    expect(stand().letzter).toBe(true);
    // von vorn: neue Runde
    spiele(3);
    expect(stand().letzter).toBe(false);
  });

  it("Warteschlange geht vor (Wünsche der Gäste); neu geladen bleibt der Stand", () => {
    spiele(0);
    programmStore.getState().lade(programm(3), { gemischt: false, naechste: [{ title: "Wunsch", artist: "Gast" }] });
    expect(danachAus(programmStore.getState(), 1)[0]?.title).toBe("Wunsch");
    spiele(1);
    expect(danachAus(programmStore.getState(), 1)[0]?.title).toBe("Song 2");
    programmStore.getState().lade(programm(3));
    expect(programmStore.getState().gehoert).toEqual([0, 1]);
  });

  it("geplantes Konzert: die Rolle gilt fest – nur eine gerufene Zugabe geht vor; das Finale einer Playlist weicht jeder", () => {
    spiele(1);
    const p = programm(3, { art: "konzert" });
    p.songs[1]!.phase = "durchatmen";
    programmStore.getState().lade(p);
    const vorgabe = phaseAus(programmStore.getState(), id(1))!;
    expect(vorgabe).toEqual({ phase: "durchatmen", fest: true });
    const davor = { trackKey: "davor", finished: true, liked: true } as const;
    expect(eveningPhaseFor([davor], id(1), undefined)).toBe("zugabe");
    expect(eveningPhaseFor([davor], id(1), undefined, vorgabe)).toBe("durchatmen");
    expect(eveningPhaseFor([{ ...davor, encoreAsked: true }], id(1), undefined, vorgabe)).toBe("zugabe");
    expect(eveningPhaseFor([davor], id(1), undefined, { phase: "hoehepunkt", fest: false })).toBe("zugabe");
    expect(eveningPhaseFor([{ trackKey: "davor" }], id(1), undefined, { phase: "hoehepunkt", fest: false })).toBe("hoehepunkt");
  });
});
