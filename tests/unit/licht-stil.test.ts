import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { rgbToHsl } from "@/lib/palette/extract";
import type { SongStatic } from "@/lib/song-context/schema";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import {
  ersteFarbe,
  forcedLichtStil,
  gegenfarbe,
  handschriftPasst,
  LICHT_FAMILIEN,
  LICHT_MUSTER,
  lichtAera,
  lichtFamilie,
  lichtFarben,
  lichtStilOf,
  type LichtStil,
} from "@/lib/stage/licht-stil";
import { lightsAt, type LightInput } from "@/lib/stage/lights";

/** Licht nach Künstler und Album (KONZEPT Stufe 20) */
const song = (over: { genres?: string[]; id?: string; releaseDate?: string; mood?: "ruhig" | "energetisch" }): SongStatic => ({
  ...neonlicht,
  show: undefined,
  track: { ...neonlicht.track, releaseDate: over.releaseDate },
  artists: [{ ...neonlicht.artists[0]!, spotifyId: over.id ?? "a", genres: over.genres ?? [] }],
  music: { ...neonlicht.music, genres: [], mood: over.mood },
});
const pal = { dominant: "#7b2cff", accent: "#ff4fd8" };
const stil = (over: Partial<LichtStil>): LichtStil => ({ familie: "pop", muster: "wechsel", ...over });

describe("Licht-Stil", () => {
  it("Familie aus dem ersten passenden Genre, ohne Genre Pop", () => {
    const cases: Array<[string[], string]> = [
      [["german hip hop"], "hiphop"],
      [["indie rock", "pop"], "rock"],
      [["techno"], "elektronik"],
      [["trap"], "hiphop"],
      [["trance"], "elektronik"],
      [["contemporary r&b"], "seele"],
      [["singer-songwriter"], "akustik"],
      [["dance pop", "german hip hop"], "pop"],
      [["k-irgendwas"], "pop"],
      [[], "pop"],
    ];
    for (const [g, f] of cases) expect(lichtFamilie(g), g.join()).toBe(f);
  });

  it("Zeit des Albums aus dem Erscheinungsdatum", () => {
    expect(lichtAera("1973-03-01")).toBe("gluehlicht");
    expect(lichtAera("1984")).toBe("neon");
    for (const d of ["1993-01-01", "2026-05-01", undefined, "", "0000"]) expect(lichtAera(d)).toBeUndefined();
  });

  it("derselbe Künstler behält sein Muster in jedem Song, verschiedene Künstler unterscheiden sich", () => {
    const of = (id: string, trackKey: string) => lichtStilOf({ ...song({ id }), trackKey }).muster;
    expect(of("kuenstler", "1")).toBe(of("kuenstler", "2"));
    expect(new Set(Array.from({ length: 30 }, (_, i) => of(`k${i}`, "1")))).toEqual(new Set(LICHT_MUSTER));
  });

  it("jede Familie leuchtet anders; Pop wie bisher in allen Farben", () => {
    const sets = LICHT_FAMILIEN.map((familie) => lichtFarben(stil({ familie }), pal, ["#00ff00"]));
    expect(new Set(sets.map((s) => s.join())).size).toBe(LICHT_FAMILIEN.length);
    expect(sets[0]).toEqual([pal.accent, pal.dominant, "#00ff00"]);
    for (const s of sets.flat()) expect(s).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("Schwarz-Weiß-Cover: weißes Licht mit einer Akzentfarbe", () => {
    const [weiss, akzent] = lichtFarben(stil({ familie: "elektronik" }), { dominant: "#777777", accent: "#ff4fd8" });
    expect(parseInt(weiss!.slice(1, 3), 16)).toBeGreaterThan(220);
    expect(akzent).toBe("#ff4fd8");
  });

  it("die Zeit tönt die Farben; Gegenfarbe liegt gegenüber", () => {
    for (const aera of ["gluehlicht", "neon"] as const)
      expect(lichtFarben(stil({ aera }), pal)).not.toEqual(lichtFarben(stil({}), pal));
    expect(gegenfarbe("#ff0000")).toBe("#00ffff");
    const h = (x: string) => rgbToHsl(...([1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)) as [number, number, number])).h;
    expect(Math.abs(h(gegenfarbe("#ff4fd8")) - h("#ff4fd8"))).toBeCloseTo(180, -1);
  });

  it("Muster: Hälften und Mitte sind symmetrisch besetzt", () => {
    const row = (m: LichtStil["muster"]) => Array.from({ length: 8 }, (_, i) => (ersteFarbe(m, i, 8) ? 1 : 0)).join("");
    expect([row("wechsel"), row("haelften"), row("mitte")]).toEqual(["10101010", "11110000", "00111100"]);
  });

  it("die Lampen übernehmen es: Soul gleitet, die Vorgabe aus der Adresse gewinnt", () => {
    const c = planChoreography(neonlicht, 124);
    const base: LightInput = { t: 96_000, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };
    const heads = (licht: LightInput["licht"]) => lightsAt(neonlicht, c, 8, { ...base, licht }).heads;
    const farben = heads({ familie: "hiphop", muster: "haelften" }).map((h) => h.color);
    expect(new Set(farben.slice(0, 4)).size).toBe(1);
    expect(new Set(farben.slice(4)).size).toBe(1);
    expect(farben[0]).not.toBe(farben[7]);
    expect(heads({ familie: "seele" }).map((h) => h.pan)).not.toEqual(heads({ familie: "pop" }).map((h) => h.pan));
    expect(forcedLichtStil("?licht=rock&aera=neon")).toEqual({ familie: "rock", aera: "neon" });
    expect(forcedLichtStil("?licht=quatsch")).toBeUndefined();
  });

  it("Handschrift passt zum Song: Balladen ruhig, Elektronik wild", () => {
    const calm = handschriftPasst(song({ genres: ["folk"], mood: "ruhig" }));
    expect(calm.ruhig).toBeGreaterThan(calm.wild * 5);
    const loud = handschriftPasst(song({ genres: ["techno"], mood: "energetisch" }));
    expect(loud.wild).toBeGreaterThan(loud.ruhig * 3);
  });
});
