import { afterEach, describe, expect, it, vi } from "vitest";
import {
  frischer,
  kontoFuerSong,
  kontoVerlauf,
  kontoWoche,
  listenbrainzKonto,
  meistgehoert,
  mitListenbrainz,
  nochNeu,
  pruefeKonto,
  songSchluessel,
} from "@/lib/personal/listenbrainz-konto";
import { widmungFor } from "@/lib/show/widmung";
import { magstDu, type UserInfo } from "@/lib/song-context/schema";

const TAG = 24 * 3600;
const JETZT = 1_790_600_000_000;
const jetztS = JETZT / 1000;
const STATISTIK_BIS = jetztS - TAG;
const MBID = "d3654b5e-160f-4a96-bacf-aea5242a2df0";

const kuenstlerFeld = (n: string[]) =>
  n.map((artist_credit_name) => ({ artist_credit_name, artist_mbid: MBID, join_phrase: "" }));
const zaehlt = (titel: string, kuenstler: string[], n: number) => ({
  track_name: titel,
  artist_name: kuenstler.join(" feat. "),
  artists: kuenstlerFeld(kuenstler),
  listen_count: n,
});
const gehoert = (um: number, titel: string, kuenstler: string[], zugeordnet = true) => ({
  listened_at: um,
  track_metadata: {
    track_name: titel,
    artist_name: kuenstler.join(", "),
    release_name: "Album",
    additional_info: {},
    mbid_mapping: zugeordnet ? { artists: kuenstlerFeld(kuenstler), caa_id: 42, caa_release_mbid: MBID } : null,
  },
});

type Antworten = { songs?: unknown[]; gesamt?: number; kuenstler?: unknown[]; herzen?: unknown[]; verlauf?: unknown[] };
/** ListenBrainz nachgestellt; `undefined` in `songs` und `kuenstler` heißt: noch keine Statistik (204) */
function dienst(a: Antworten) {
  return vi.fn<typeof fetch>(async (url) => {
    const u = new URL(String(url));
    if (u.pathname.endsWith("/recordings"))
      return a.songs
        ? Response.json({
            payload: { recordings: a.songs, to_ts: STATISTIK_BIS, total_recording_count: a.gesamt ?? a.songs.length },
          })
        : new Response(null, { status: 204 });
    if (u.pathname.endsWith("/artists"))
      return a.kuenstler
        ? Response.json({
            payload: { artists: a.kuenstler, to_ts: STATISTIK_BIS, total_artist_count: a.gesamt ?? a.kuenstler.length },
          })
        : new Response(null, { status: 204 });
    if (u.pathname.endsWith("/get-feedback")) return Response.json({ feedback: a.herzen ?? [] });
    const ab = Number(u.searchParams.get("min_ts") ?? 0);
    const listens = ((a.verlauf ?? []) as Array<{ listened_at: number }>).filter((l) => l.listened_at > ab);
    return Response.json({ payload: { listens: listens.slice(0, 1000) } });
  });
}
const pfade = (f: ReturnType<typeof dienst>) => f.mock.calls.map(([u]) => String(u).replace(/^.*\/1\//, ""));

const LEER: UserInfo = { artists: {} };
const lied = (title: string, ...namen: string[]) => ({ title, artists: namen.map((name, i) => ({ id: `id${i}`, name })) });
let nr = 0;
/** jedes Mal ein anderes Konto: der letzte Stand wird sonst weiterverwendet */
const konto = () => `Test ${++nr}`;

afterEach(() => vi.useRealTimers());

describe("Song unabhängig von der Schreibweise", () => {
  const gleich: Array<[string, string]> = [
    ["Neonlicht - Remastered 2011", "Neonlicht (Remastered 2011)"],
    ["Neonlicht (feat. Kai Vento)", "Neonlicht"],
    ["Pulsar - XY Remix", "Pulsar (XY remix)"],
    ["Pulsar - Original Mix", "Pulsar"],
  ];
  it.each(gleich)("%s = %s", (a, b) => expect(songSchluessel(a, "Mira Sol")).toBe(songSchluessel(b, "mira sol")));

  it("ein Remix ist ein anderer Song, ebenso derselbe Titel von anderen", () => {
    expect(songSchluessel("Pulsar - XY Remix", "A")).not.toBe(songSchluessel("Pulsar", "A"));
    expect(songSchluessel("Pulsar", "A")).not.toBe(songSchluessel("Pulsar", "B"));
  });
});

describe("Hörzahlen aus ListenBrainz", () => {
  const daten: Antworten = {
    songs: [
      zaehlt("Neonlicht", ["Mira Sol", "Kai Vento"], 90),
      zaehlt("Neonlicht (Remastered)", ["Mira Sol"], 7),
      zaehlt("Pulsar", ["Andere"], 60),
    ],
    kuenstler: [
      { artist_name: "Mira Sol", listen_count: 480 },
      { artist_name: "Andere", listen_count: 60 },
    ],
    herzen: [{ score: 1, ...gehoert(0, "Pulsar", ["Andere"]) }, { track_metadata: null }],
    verlauf: [
      gehoert(jetztS - 600, "Neonlicht", ["Mira Sol", "Kai Vento"]),
      gehoert(jetztS - 3 * 3600, "Neonlicht", ["Mira Sol", "Kai Vento"], false),
      // schon in der Statistik
      gehoert(STATISTIK_BIS - 60, "Neonlicht", ["Mira Sol"]),
      { kaputt: true },
    ],
  };

  it("zählt Fassungen zusammen und dazu, was seit der Statistik lief", async () => {
    const f = dienst(daten);
    const k = await listenbrainzKonto(konto(), { fetch: f, jetzt: JETZT });
    const u = mitListenbrainz(LEER, lied("Neonlicht", "Mira Sol", "Kai Vento"), k);
    expect(u).toEqual({ trackPlays: 99, topRank: 1, artists: { id0: { plays: 482 }, id1: { plays: 2 } } });
    // das hier ist also das 100. Mal
    expect(widmungFor({ artists: [], user: u })).toEqual({ kind: "song", nth: 100 });
    expect(mitListenbrainz(LEER, lied("Pulsar", "Andere"), k)).toMatchObject({
      trackPlays: 60,
      topRank: 2,
      lovedOnListenbrainz: true,
    });
    // nie gehört: die Statistik ist vollständig, also wirklich 0
    expect(mitListenbrainz(LEER, lied("Neu", "Wer"), k)).toEqual({ trackPlays: 0, artists: { id0: { plays: 0 } } });
  });

  it("ist die Statistik abgeschnitten, bleibt eine fehlende Zahl unbekannt", async () => {
    const k = await listenbrainzKonto(konto(), { fetch: dienst({ ...daten, gesamt: 5000 }), jetzt: JETZT });
    expect(mitListenbrainz(LEER, lied("Neu", "Wer"), k)).toEqual(LEER);
    expect(mitListenbrainz(LEER, lied("Neonlicht", "Mira Sol"), k).trackPlays).toBe(99);
  });

  it("lässt andere Angaben stehen; kennt Last.fm mehr, gilt das", async () => {
    const k = await listenbrainzKonto(konto(), { fetch: dienst(daten), jetzt: JETZT });
    const user: UserInfo = { trackSaved: true, trackPlays: 300, topRank: 4, artists: { id0: { following: true, plays: 5 } } };
    expect(mitListenbrainz(user, lied("Neonlicht", "Mira Sol"), k)).toEqual({
      ...user,
      artists: { id0: { following: true, plays: 482 } },
    });
    expect(mitListenbrainz(user, lied("Neonlicht", "Mira Sol"), null)).toBe(user);
    expect(magstDu({ artists: {}, lovedOnListenbrainz: true })).toBe(true);
    expect(magstDu(LEER)).toBe(false);
  });

  it("neues Konto ohne Statistik: zählt den Verlauf, macht aus wenigen Malen aber keinen Lieblingssong", async () => {
    const verlauf = Array.from({ length: 9 }, (_, i) => gehoert(jetztS - 60 * (i + 1), "Pulsar", ["Andere"]));
    const k = await listenbrainzKonto(konto(), { fetch: dienst({ verlauf }), jetzt: JETZT });
    expect(mitListenbrainz(LEER, lied("Pulsar", "Andere"), k)).toEqual({ trackPlays: 9, artists: { id0: { plays: 9 } } });
    // mehr als tausend Einträge: der Anfang fehlt, die Zahl wäre falsch
    const viele = Array.from({ length: 1200 }, (_, i) => gehoert(jetztS - 60 * (i + 1), "Pulsar", ["Andere"]));
    const k2 = await listenbrainzKonto(konto(), { fetch: dienst({ verlauf: viele }), jetzt: JETZT });
    expect(mitListenbrainz(LEER, lied("Pulsar", "Andere"), k2).trackPlays).toBeUndefined();
  });

  it("holt die Statistik selten, bei jedem Song nur das Neue – auch, was verspätet ankommt", async () => {
    const verlauf = [gehoert(jetztS - 600, "Neonlicht", ["Mira Sol"])];
    const f = dienst({ ...daten, verlauf });
    const name = konto();
    await listenbrainzKonto(name, { fetch: f, jetzt: JETZT });
    expect(pfade(f)).toHaveLength(4);
    expect(pfade(f)[0]).toContain(`user/${encodeURIComponent(name)}/recordings?range=all_time`);
    await listenbrainzKonto(name, { fetch: f, jetzt: JETZT + 20_000 });
    expect(pfade(f)).toHaveLength(4);
    verlauf.unshift(gehoert(jetztS + 100, "Pulsar", ["Andere"]));
    verlauf.push(gehoert(jetztS - 900, "Neonlicht", ["Mira Sol"]));
    const k = await listenbrainzKonto(name, { fetch: f, jetzt: JETZT + 200_000 });
    expect(pfade(f).slice(4)).toEqual([expect.stringContaining(`min_ts=${jetztS - 600 - 3600}`)]);
    expect(k!.verlauf.map((g) => g.um)).toEqual([jetztS + 100, jetztS - 600, jetztS - 900]);
    expect(mitListenbrainz(LEER, lied("Neonlicht", "Mira Sol"), k).trackPlays).toBe(99);
    await listenbrainzKonto(name, { fetch: f, jetzt: JETZT + 7 * 3600_000 });
    expect(pfade(f)).toHaveLength(9);
  });
});

describe("Meistgehörte Songs", () => {
  it("häufigste zuerst, seit der Statistik Gehörtes zählt mit, einmal Gehörtes nicht", async () => {
    const f = dienst({
      songs: [
        zaehlt("Oben", ["Andere"], 9),
        zaehlt("Aufsteiger (Remastered)", ["Mira Sol", "Gast"], 8),
        zaehlt("Einmal", ["X"], 1),
      ],
      kuenstler: [],
      verlauf: [
        ...[60, 120].map((s) => gehoert(jetztS - s, "Aufsteiger", ["Mira Sol"])),
        ...[180, 240].map((s) => gehoert(jetztS - s, "Ganz neu", ["Y"])),
        gehoert(jetztS - 300, "Nur kurz", ["Z"]),
      ],
    });
    const k = (await listenbrainzKonto(konto(), { fetch: f, jetzt: JETZT }))!;
    expect(meistgehoert(k, 10)).toEqual([
      { title: "Aufsteiger (Remastered)", artist: "Mira Sol" },
      { title: "Oben", artist: "Andere" },
      { title: "Ganz neu", artist: "Y" },
    ]);
    expect(meistgehoert(k, 1)).toHaveLength(1);
  });
});

describe("„Neu für dich“ nach der Hörhistorie", () => {
  const liste = ["Oft Gehört", "Zweimal", "Nie", "Gerade Entdeckt", "Auch Neu"].map((name) => ({ name }));
  const namen = (k: Awaited<ReturnType<typeof listenbrainzKonto>>, max = 6) => nochNeu(liste, k, max).map((a) => a.name);

  it("lässt weg, wen du schon hörst – auch, wen du erst seit der letzten Statistik hörst", async () => {
    const f = dienst({
      songs: [],
      kuenstler: [
        { artist_name: "oft gehört", listen_count: 40 },
        { artist_name: "Zweimal", listen_count: 2 },
        { artist_name: "Gerade Entdeckt", listen_count: 1 },
      ],
      gesamt: 5000,
      verlauf: [60, 120].map((s) => gehoert(jetztS - s, "Lied", ["Hauptact", "Gerade Entdeckt"])),
    });
    const k = await listenbrainzKonto(konto(), { fetch: f, jetzt: JETZT });
    expect(namen(k)).toEqual(["Zweimal", "Nie", "Auch Neu"]);
    expect(namen(k, 2)).toEqual(["Zweimal", "Nie"]);
  });

  it("ohne Konto bleibt die Reihenfolge, wie sie ist", () => {
    expect(namen(null, 3)).toEqual(["Oft Gehört", "Zweimal", "Nie"]);
  });
});

describe("Wenn ListenBrainz nicht mitspielt", () => {
  const pruefung = async () =>
    new Response("<!DOCTYPE html><title>Verifying</title>", { headers: { "content-type": "text/html" } });

  it("Browser-Prüfung statt Daten: nichts anzeigen, zehn Minuten Ruhe, dann neu versuchen", async () => {
    const f = vi.fn<typeof fetch>(pruefung);
    const name = konto();
    expect(await listenbrainzKonto(name, { fetch: f, jetzt: JETZT })).toBeNull();
    const n = f.mock.calls.length;
    expect(await listenbrainzKonto(name, { fetch: f, jetzt: JETZT + 5 * 60_000 })).toBeNull();
    expect(f.mock.calls).toHaveLength(n);
    const gut = dienst({ songs: [zaehlt("Pulsar", ["Andere"], 20)], kuenstler: [] });
    const k = await listenbrainzKonto(name, { fetch: gut, jetzt: JETZT + 11 * 60_000 });
    expect(mitListenbrainz(LEER, lied("Pulsar", "Andere"), k).trackPlays).toBe(20);
    // fällt es danach aus, gilt der letzte Stand weiter
    const spaeter = await listenbrainzKonto(name, { fetch: f, jetzt: JETZT + 9 * 3600_000 });
    expect(mitListenbrainz(LEER, lied("Pulsar", "Andere"), spaeter).trackPlays).toBe(20);
  });

  it("ein Song wartet höchstens kurz", async () => {
    vi.useFakeTimers();
    const name = konto();
    void listenbrainzKonto(name, { fetch: () => new Promise(() => undefined), jetzt: JETZT });
    const r = kontoFuerSong(name, 4000);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await r).toBeNull();
    expect(await listenbrainzKonto("")).toBeNull();
  });

  it("prüft einen Benutzernamen", async () => {
    const f = vi.fn<typeof fetch>(async () => Response.json({ payload: { count: 1234 } }));
    expect(await pruefeKonto("Jörg M.", { fetch: f })).toMatchObject({ ok: true, data: 1234 });
    expect(String(f.mock.calls[0]![0])).toBe("https://api.listenbrainz.org/1/user/J%C3%B6rg%20M./listen-count");
    expect(f.mock.calls[0]![1]).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
    expect(await pruefeKonto("x", { fetch: async () => new Response("{}", { status: 404 }) })).toMatchObject({ status: 404 });
  });
});

describe("Startbildschirm", () => {
  it("Verlauf mit Cover und Herz, Woche aus den letzten sieben Tagen", async () => {
    const k = (await listenbrainzKonto(konto(), {
      fetch: dienst({
        // ohne Statistik reicht der Verlauf weiter zurück als eine Woche
        herzen: [gehoert(0, "Pulsar", ["Andere"])],
        verlauf: [
          gehoert(jetztS - 60, "Pulsar", ["Andere", "Gast"]),
          gehoert(jetztS - 120, "Neonlicht", ["Mira Sol"]),
          gehoert(jetztS - 180, "Pulsar", ["Andere"]),
          gehoert(jetztS - 8 * TAG, "Alt", ["Lange her"]),
        ],
      }),
      jetzt: JETZT,
    }))!;
    expect(kontoVerlauf(k, 2)).toEqual([
      expect.objectContaining({
        title: "Pulsar",
        artist: "Andere, Gast",
        playedAt: jetztS - 60,
        loved: true,
        imageUrl: `https://coverartarchive.org/release/${MBID}/42-250.jpg`,
      }),
      expect.objectContaining({ title: "Neonlicht", loved: false }),
    ]);
    expect(kontoWoche(k, JETZT)).toEqual([
      { name: "Andere", plays: 2 },
      { name: "Mira Sol", plays: 1 },
    ]);
  });

  it("nimmt lieber Spotify, wenn ListenBrainz nicht mitzählt", () => {
    const um = (playedAt?: number) => [{ title: "a", artist: "b", playedAt, nowPlaying: false, loved: false }];
    expect(frischer(um(jetztS - 1200), um(jetztS))).toBe(true);
    expect(frischer(um(jetztS - 2 * TAG), um(jetztS))).toBe(false);
    expect(frischer([], [])).toBe(false);
    expect(frischer(um(jetztS - 2 * TAG), [])).toBe(true);
  });
});
