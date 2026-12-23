import { describe, expect, it, vi } from "vitest";
import tromsoe from "../fixtures/open-meteo/tromsoe.json";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { weatherFor as wetterFor, wetterParam } from "@/lib/stage/weather";
import type { ThemeId } from "@/lib/stage/themes";
import { openMeteo, WETTER_GILT_MS, wetterAusCode } from "@/lib/weather/open-meteo";
import { echtesWetterSchema, wetterText } from "@/lib/weather/schema";

/** Antwort von Open-Meteo (gekürzt) */
const antwort = { latitude: 48.2, longitude: 16.4, current: { time: "2026-12-23T15:00", interval: 900, weather_code: 61 } };

const song = (title: string, opts: { genres?: string[]; mood?: "ruhig" | "mittel" | "energetisch"; key?: string } = {}) => ({
  ...neonlicht,
  trackKey: opts.key ?? "t1",
  track: { ...neonlicht.track, title },
  music: { ...neonlicht.music, genres: opts.genres ?? [], mood: opts.mood },
});

const weatherFor = (s: Parameters<typeof wetterFor>[0], t: ThemeId, today: string) => wetterFor(s, t, today)?.art ?? null;

describe("Wetter", () => {
  it("Schnee bei Winter- und Weihnachtssongs, Regen bei Regen-Songs", () => {
    expect(weatherFor(song("Last Christmas"), "stadion", "2026-07-01")).toBe("schnee");
    expect(weatherFor(song("Schneeflöckchen"), "festival", "2026-07-01")).toBe("schnee");
    expect(weatherFor(song("November Rain"), "festival", "2026-07-01")).toBe("regen");
    expect(weatherFor(song("Purple Rain"), "stadion", "2026-07-01")).toBe("regen");
  });

  it("nur unter freiem Himmel; am Strand kein Schnee", () => {
    for (const t of ["club", "jazz", "lagerhalle", "kathedrale", "weltraum"] as const)
      expect(weatherFor(song("Purple Rain"), t, "2026-07-01")).toBeNull();
    expect(weatherFor(song("Last Christmas"), "strand", "2026-12-20")).toBeNull();
    expect(weatherFor(song("Rain on the Beach"), "strand", "2026-07-01")).toBe("regen");
  });

  it("keine Fehltreffer durch Wortteile", () => {
    expect(weatherFor(song("Leise Reise"), "festival", "2026-07-01")).toBeNull();
    expect(weatherFor(song("Night Train"), "festival", "2026-07-01")).toBeNull();
  });

  it("Winter: im Dezember schneit es manchmal, im Sommer nie von selbst; deterministisch", () => {
    const keys = Array.from({ length: 40 }, (_, i) => `k${i}`);
    const dec = keys.map((k) => weatherFor(song("Neonlicht", { key: k }), "stadion", "2026-12-12"));
    expect(dec.filter((w) => w === "schnee").length).toBeGreaterThan(3);
    expect(dec.filter((w) => w === "schnee").length).toBeLessThan(30);
    expect(dec).toEqual(keys.map((k) => weatherFor(song("Neonlicht", { key: k }), "stadion", "2026-12-12")));
    const jul = keys.map((k) => weatherFor(song("Neonlicht", { key: k, mood: "energetisch" }), "stadion", "2026-07-12"));
    expect(jul.every((w) => w === null)).toBe(true);
    // ruhige Songs: gelegentlich Regen
    const calm = keys.map((k) => weatherFor(song("Neonlicht", { key: k, mood: "ruhig" }), "festival", "2026-07-12"));
    expect(calm.some((w) => w === "regen")).toBe(true);
  });
});

describe("Echtes Wetter am Heimatort", () => {
  const regen = { art: "regen", staerke: "leicht" } as const;
  const trocken = { art: "trocken" } as const;
  const keys = Array.from({ length: 40 }, (_, i) => `k${i}`);

  it("draußen regnet oder schneit es wie am Heimatort, drinnen nie", () => {
    for (const t of ["festival", "stadion", "strand", "synthwave"] as const)
      expect(wetterFor(song("Neonlicht"), t, "2026-07-01", regen)?.art).toBe("regen");
    expect(wetterFor(song("Neonlicht"), "club", "2026-07-01", regen)).toBeNull();
    expect(wetterFor(song("Neonlicht"), "stadion", "2026-07-01", { art: "schnee", staerke: "stark" })).toEqual({
      art: "schnee",
      menge: 1,
    });
    expect(wetterFor(song("Neonlicht"), "strand", "2026-12-20", { art: "schnee", staerke: "stark" })).toBeNull();
  });

  it("leichter Regen ist dünner als starker, nie dichter als bisher", () => {
    const menge = (staerke: "leicht" | "mittel" | "stark") =>
      wetterFor(song("Neonlicht"), "stadion", "2026-07-01", { art: "regen", staerke })!.menge;
    expect(menge("leicht")).toBeLessThan(menge("mittel"));
    expect(menge("mittel")).toBeLessThan(menge("stark"));
    expect(menge("stark")).toBe(1);
  });

  it("ist es trocken (oder lädt noch), fällt nichts aus Zufall – Songs über Regen und Schnee behalten ihr Wetter", () => {
    for (const echt of [trocken, null]) {
      for (const k of keys) {
        expect(wetterFor(song("Neonlicht", { key: k }), "stadion", "2026-12-12", echt)).toBeNull();
        expect(wetterFor(song("Neonlicht", { key: k, mood: "ruhig" }), "festival", "2026-07-12", echt)).toBeNull();
      }
      expect(wetterFor(song("Purple Rain"), "stadion", "2026-07-01", echt)).toEqual({ art: "regen", menge: 1 });
    }
    expect(wetterFor(song("Last Christmas"), "stadion", "2026-12-20", regen)?.art).toBe("schnee");
  });

  it("?wetter= mit Stärke", () => {
    expect(wetterParam("regen")).toEqual({ art: "regen", menge: 1 });
    expect(wetterParam("schnee-leicht")).toMatchObject({ art: "schnee" });
    expect(wetterParam("aus")).toBe("aus");
    for (const x of [undefined, "", "hagel", "regen-viel"]) expect(wetterParam(x)).toBeUndefined();
  });

  it("Wettercodes: Niesel, Regen, Schauer, Gewitter, Schnee; Wolken und Nebel sind trocken", () => {
    expect([51, 61, 80].map((c) => wetterText(wetterAusCode(c)))).toEqual(Array(3).fill("leichter Regen"));
    expect([65, 82, 95, 99].map((c) => wetterText(wetterAusCode(c)))).toEqual(Array(4).fill("starker Regen"));
    expect([71, 73, 75, 77, 85, 86].every((c) => wetterAusCode(c).art === "schnee")).toBe(true);
    expect([0, 1, 2, 3, 45, 48, 1234].every((c) => wetterAusCode(c).art === "trocken")).toBe(true);
    for (let c = 0; c < 100; c++) expect(echtesWetterSchema.safeParse(wetterAusCode(c)).success).toBe(true);
  });

  const ort = { lat: 48.20849, lon: 16.37208 };
  it("fragt nur mit gerundetem Ort und merkt sich die Antwort 20 Minuten", async () => {
    const http = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(antwort)));
    const frage = (o: typeof ort, jetzt: number) => openMeteo(o, { fetch: http as unknown as typeof fetch, jetzt });
    const w = wetterAusCode(antwort.current.weather_code);
    expect(await frage(ort, 0)).toMatchObject({ ok: true, data: w });
    expect(await frage({ lat: 48.21, lon: 16.4 }, WETTER_GILT_MS - 1)).toMatchObject({ ok: true, data: w });
    expect(http).toHaveBeenCalledTimes(1);
    expect(http.mock.calls[0]![0]).toBe(
      "https://api.open-meteo.com/v1/forecast?latitude=48.2&longitude=16.4&current=weather_code",
    );
    expect(http.mock.calls[0]![1]).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
    await frage(ort, WETTER_GILT_MS);
    // neuer Heimatort: sofort neu fragen
    await frage({ lat: 47.1, lon: 15.4 }, WETTER_GILT_MS + 1);
    expect(http).toHaveBeenCalledTimes(3);
  });

  it("echte Antwort (Tromsø, bewölkt) → trocken", async () => {
    const http = (async () => new Response(JSON.stringify(tromsoe))) as typeof fetch;
    expect(await openMeteo({ lat: 69.6, lon: 18.9 }, { fetch: http, jetzt: 0 })).toMatchObject({
      ok: true,
      data: { art: "trocken" },
    });
  });

  it("Kontingent verbraucht (echte Antwort) oder unbrauchbar → Fehler, nichts gemerkt", async () => {
    const oslo = { lat: 59.9, lon: 10.7 };
    const mit = (r: Response) => openMeteo(oslo, { fetch: (async () => r) as typeof fetch, jetzt: 0 });
    const voll = { reason: "Daily API request limit exceeded. Please try again tomorrow.", error: true };
    expect(await mit(new Response(JSON.stringify(voll), { status: 429 }))).toMatchObject({ ok: false, status: 429 });
    expect((await mit(new Response(JSON.stringify(voll)))).ok).toBe(false);
    expect((await mit(new Response("kaputt"))).ok).toBe(false);
    expect((await mit(new Response(JSON.stringify(antwort)))).ok).toBe(true);
  });
});
