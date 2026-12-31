import { describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/contracts";
import { memoryCache } from "@/lib/lyrics/cache";
import { deezerArtistByName } from "@/lib/music/deezer";
import { hauptKuenstler, mitRichtung, richtungAus, type Werk } from "@/lib/playlists/richtung";
import { createRichtungen } from "@/lib/playlists/richtungen";
import { createPlaylistService } from "@/lib/playlists/service";

const POP = 132;
const RAP = 116;
const ROCK = 152;
const ELEKTRO = 106;
const werke = (...teile: [genre: number, titel: string, n: number][]): Werk[] =>
  teile.flatMap(([genre, titel, n]) => Array.from({ length: n }, () => ({ genre, titel })));
const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

describe("Musikrichtung aus den Alben", () => {
  it("Techno, Rap auf Deutsch und Englisch, Deutschrock; alles andere bleibt draußen", () => {
    expect(richtungAus(werke([ELEKTRO, "Doppler", 5], [113, "Overdrive", 4], [POP, "Radio Edit", 1]))).toBe("techno");
    expect(richtungAus(werke([RAP, "Zeit für Legenden", 2], [RAP, "Mixtape", 8]))).toBe("deutschrap");
    expect(richtungAus(werke([ROCK, "Nichts bleibt für immer", 6], [POP, "Live", 4]))).toBe("deutschrock");
    // englischer Rock, deutscher Schlager, Pop
    expect(richtungAus(werke([ROCK, "Back in Black", 10]))).toBeNull();
    expect(richtungAus(werke([-1, "Dein Herz und ich", 10]))).toBeNull();
    expect(richtungAus([])).toBeNull();
  });

  it("englische Wörter, die auch deutsch sind, zählen nicht („Ready to Die“, „I Am“)", () => {
    const biggie = werke([RAP, "Ready to Die", 4], [RAP, "I Am", 3], [RAP, "Born Again", 3]);
    expect(richtungAus(biggie, ["Nas", "2Pac"])).toBe("hiphop");
  });

  it("Grenzfälle entscheiden die verwandten Künstler – gefragt nur, wenn es nötig ist", () => {
    const englischeTitel = werke([RAP, "Exotic", 10]);
    expect(richtungAus(englischeTitel)).toBe("nachfrage");
    expect(richtungAus(englischeTitel, ["Samra", "Nimo"])).toBe("deutschrap");
    expect(richtungAus(englischeTitel, ["Drake"])).toBe("hiphop");
    const alsPop = werke([POP, "Wir reiten in den Untergang", 10]);
    expect(richtungAus(alsPop)).toBe("nachfrage");
    expect(richtungAus(alsPop, ["Kärbholz", "Böhse Onkelz"])).toBe("deutschrock");
    expect(richtungAus(alsPop, ["Kraftklub", "Mark Forster"])).toBeNull();
  });

  it("Hauptkünstler und Name des Konzerts", () => {
    expect(hauptKuenstler("Kontra K, RAF Camora")).toBe("Kontra K");
    expect(hauptKuenstler("Tyler, The Creator, Kali Uchis")).toBe("Tyler, The Creator");
    expect(mitRichtung("Meistgehört", [])).toBe("Meistgehört");
    expect(mitRichtung("Meistgehört", ["techno", "deutschrap"])).toBe("Meistgehört: Techno und Deutschrap");
    expect(mitRichtung("x".repeat(200), ["techno"])).toHaveLength(200);
  });

  it("gleicher Name bei Deezer: der mit den meisten Fans", async () => {
    const data = [
      { id: 1, name: "Massiv", nb_fan: 29 },
      { id: 2, name: "Massiv", nb_fan: 132_529 },
      { id: 3, name: "Massive Attack", nb_fan: 1_205_192 },
    ];
    expect(
      (
        await deezerArtistByName(
          "Massiv",
          (a, b) => a === b,
          async () => ok({ data }),
        )
      )?.id,
    ).toBe(2);
  });
});

const KUENSTLER = ["Techno Eins", "Techno Zwei", "Rapper", "Popstar"];
const GENRE: Record<string, [number, string]> = {
  "Techno Eins": [ELEKTRO, "Acid"],
  "Techno Zwei": [ELEKTRO, "Rave"],
  Rapper: [RAP, "Mein Viertel"],
  Popstar: [POP, "Love"],
};
/** Deezer mit vier Künstlern; nach `frei` Abfragen ist das Kontingent erschöpft (Status 200, Code 4) */
const deezer = (kontingent = { frei: Infinity }) =>
  vi.fn(async (url: string) => {
    if (kontingent.frei-- <= 0) return ok({ error: { code: 4, message: "Quota limit exceeded" } });
    const u = new URL(url);
    if (u.pathname.endsWith("/search/artist")) {
      const i = KUENSTLER.findIndex((k) => k.toLowerCase() === u.searchParams.get("q")!.toLowerCase());
      return ok({ data: i < 0 ? [] : [{ id: i + 1, name: KUENSTLER[i], nb_fan: 5 }] });
    }
    const i = Number(/artist\/(\d+)\/albums/.exec(u.pathname)?.[1]);
    const [genre_id, title] = GENRE[KUENSTLER[i - 1]!]!;
    return ok({ data: [{ genre_id, title }] });
  });

describe("Musikrichtungen nachschlagen", () => {
  it("jeden Künstler einmal, auch unbekannte bleiben gemerkt", async () => {
    const cache = memoryCache();
    const http = deezer();
    const frage = () => createRichtungen({ cache, http })([...KUENSTLER, "techno eins", "Niemand"]);
    const r = await frage();
    expect([...KUENSTLER, "Niemand"].map(r.von)).toEqual(["techno", "techno", "deutschrap", null, null]);
    expect(r.offen).toBe(0);
    const vorher = http.mock.calls.length;
    expect((await frage()).von("Rapper")).toBe("deutschrap");
    expect(http).toHaveBeenCalledTimes(vorher);
  });

  it("Kontingent erschöpft: offen statt unbekannt, der Rest kommt beim nächsten Mal", async () => {
    const cache = memoryCache();
    const kontingent = { frei: 0 };
    const r = createRichtungen({ cache, http: deezer(kontingent) });
    expect((await r(KUENSTLER)).offen).toBe(4);
    kontingent.frei = Infinity;
    const danach = await r(KUENSTLER);
    expect(danach.offen).toBe(0);
    expect(danach.von("Techno Zwei")).toBe("techno");
  });

  it("Konzert nur mit der gewählten Richtung", async () => {
    const LISTE = "b".repeat(22);
    const items = Array.from({ length: 12 }, (_, i) => ({
      item: {
        id: String(i).padStart(22, "x"),
        type: "track",
        name: `Song ${i}`,
        duration_ms: 200_000,
        artists: [{ id: "x", name: KUENSTLER[i % 4] }],
        album: { name: "A", images: [] },
      },
    }));
    const call = vi.fn(async () => ok({ items, total: 12 }));
    const kontingent = { frei: Infinity };
    const dz = deezer(kontingent);
    const http = vi.fn(async (url: string) => (url.includes("deezer") ? dz(url) : ok({ content: [] })));
    const plane = (richtungen: ("techno" | "deutschrap")[]) =>
      createPlaylistService({ cache: memoryCache(), fetch: http }).konzertOf([`spotify:playlist:${LISTE}`], "ich", call, {
        minuten: 0,
        seed: "a",
        richtungen,
      });
    expect((await plane([]))?.songs).toHaveLength(12);
    expect(dz).not.toHaveBeenCalled();
    const techno = await plane(["techno"]);
    expect(techno?.songs).toHaveLength(6);
    expect(new Set(techno?.songs.map((s) => s.artist))).toEqual(new Set(["Techno Eins", "Techno Zwei"]));
    expect((await plane(["techno", "deutschrap"]))?.songs).toHaveLength(9);
    kontingent.frei = 0;
    expect(await plane(["techno"])).toMatchObject({ songs: [], offen: 4 });
  });

  it("von Hand zugeordnet geht vor, auch „keine davon“; alle Künstler stehen zum Zuordnen dabei", async () => {
    const namen = ["Popstar", "Popstar", "Techno Eins", "Techno Zwei, Popstar"];
    const items = namen.map((name, i) => ({
      item: {
        id: String(i).padStart(22, "x"),
        type: "track",
        name: `Song ${i}`,
        duration_ms: 200_000,
        artists: [{ id: "x", name }],
        album: { name: "A", images: [] },
      },
    }));
    const kontingent = { frei: Infinity };
    const dz = deezer(kontingent);
    const http = async (url: string) => (url.includes("deezer") ? dz(url) : ok({ content: [] }));
    const plane = () =>
      createPlaylistService({ cache: memoryCache(), fetch: http }).konzertOf(
        [`spotify:playlist:${"c".repeat(22)}`],
        "ich",
        async () => ok({ items, total: 4 }),
        {
          minuten: 0,
          seed: "a",
          richtungen: ["techno"],
          eigene: [
            { name: "POPSTAR", richtung: "techno" },
            { name: "Techno Eins", richtung: "keine" },
          ],
        },
      );
    const plan = await plane();
    expect(plan?.songs.map((s) => s.artist).sort()).toEqual(["Popstar", "Popstar", "Techno Zwei, Popstar"]);
    expect(plan?.kuenstler).toEqual([
      { name: "Popstar", songs: 2, automatisch: null, eigen: "techno" },
      { name: "Techno Eins", songs: 1, automatisch: "techno", eigen: "keine" },
      { name: "Techno Zwei", songs: 1, automatisch: "techno" },
    ]);
    // Deezer fällt aus: was du gesagt hast, gilt trotzdem; Unbekanntes steht nicht als „keine davon“ in der Liste
    kontingent.frei = 0;
    const ohne = await plane();
    expect(ohne?.songs.map((s) => s.artist)).toEqual(["Popstar", "Popstar"]);
    expect(ohne?.kuenstler?.map((k) => k.name)).toEqual(["Popstar", "Techno Eins"]);
  });

  it("Zuordnung im Konto: setzen, ändern, aufheben", async () => {
    let prefs: { richtungen?: unknown; radiusKm: number } = { radiusKm: 50 };
    vi.resetModules();
    vi.doMock("@/lib/server/prefs-store", () => ({
      RICHTUNGEN_MAX: 2,
      prefsStore: () => ({ get: async () => prefs, set: async (_: string, v: typeof prefs) => void (prefs = v) }),
    }));
    vi.doMock("@/lib/server/spotify-route", () => ({
      json: (d: unknown, status = 200) => Response.json(d, { status }),
      withSpotify: (fn: (call: unknown, s: { uid: string }) => unknown) => fn(null, { uid: "ich" }),
    }));
    const { POST } = await import("@/app/api/playlists/richtung/route");
    const setze = async (name: string, richtung: string | null) =>
      (
        await POST(
          new Request("http://localhost/api/playlists/richtung", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, richtung }),
          }),
        )
      ).status;
    expect(await setze("Westernhagen", "techno")).toBe(200);
    expect(await setze("westernhagen", "deutschrock")).toBe(200);
    expect(prefs).toEqual({ radiusKm: 50, richtungen: [{ name: "westernhagen", richtung: "deutschrock" }] });
    expect(await setze("Popstar", "keine")).toBe(200);
    expect(await setze("Noch einer", "keine")).toBe(400);
    expect(await setze("Westernhagen", null)).toBe(200);
    expect(prefs.richtungen).toEqual([{ name: "Popstar", richtung: "keine" }]);
    expect(await setze("Popstar", "schlager")).toBe(400);
    vi.doUnmock("@/lib/server/prefs-store");
    vi.doUnmock("@/lib/server/spotify-route");
  });

  it("Anfrage: Liste mit Komma, Unbekanntes abgelehnt", () => {
    const q = api.playlistKonzert.query;
    const basis = { id: "spotify:collection", seed: "a" };
    expect(q.parse({ ...basis, richtungen: "techno,hiphop" }).richtungen).toEqual(["techno", "hiphop"]);
    expect(q.safeParse({ ...basis, richtungen: "schlager" }).success).toBe(false);
  });
});
