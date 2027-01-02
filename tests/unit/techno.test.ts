import { describe, expect, it } from "vitest";
import { moveClips } from "@/lib/dance/bewegung";
import { ENERGY_CLIPS } from "@/lib/dance/clips";
import { mixamoById, mixamoForEnergy, nurStilClips } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import { clubtanz, harttanz, tanztClub, tanztHart } from "@/lib/dance/techno";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";

const techno = (genres: string[], n: number): SongStatic => {
  const song = [fixtures.instrumental!, fixtures.neonlicht!][n % 2]!;
  return {
    ...song,
    trackKey: `techno-${n}`,
    artists: song.artists.map((a) => ({ ...a, genres })),
    music: { ...song.music, genres, typ: "techno" },
  };
};
/** wie lange welcher Clip in zwölf Songs läuft (Anteil) */
const zeiten = (genres: string[], bpm = 134) => {
  const zeit = new Map<string, number>();
  let alle = 0;
  for (let n = 0; n < 12; n++)
    for (const p of planChoreography(techno(genres, n), bpm).phrases)
      for (const c of Object.values(p.moves).flatMap(moveClips)) {
        zeit.set(c, (zeit.get(c) ?? 0) + p.endMs - p.startMs);
        alle += p.endMs - p.startMs;
      }
  return new Map([...zeit].map(([c, z]) => [c, z / alle]));
};

describe("Techno tanzt wie im Club (lib/dance/techno.ts)", () => {
  it("kein Breakdance, keine Turnübungen, kein Ententanz", () => {
    const gezeigt = [...zeiten(["techno"]).keys()];
    const fremd =
      /break|bboy|uprock|freeze|salsa|swing|ballet|chicken|macarena|ymca|hokey|jumpingjacks|standingjump|gangnam|^Mixamo_Jump/i;
    expect(gezeigt.filter((c) => fremd.test(c))).toEqual([]);
    // … und trotzdem Abwechslung
    expect(gezeigt.length).toBeGreaterThan(20);
  });

  it("in jeder Energie genug Auswahl, immer mit einem eigenen Tanz", () => {
    for (const e of [0, 1, 2, 3] as const) {
      const wahl = [...ENERGY_CLIPS[e], ...mixamoForEnergy(e, ["techno"])].filter(clubtanz);
      expect(wahl.length, `Energie ${e}`).toBeGreaterThanOrEqual(9);
      expect(wahl.some((c) => c.startsWith("Eigen_Rave"))).toBe(true);
    }
    for (const c of ["Mixamo_ChickenDance", "Mixamo_StandingJump", "CMU_JumpingJacks_22_16"]) {
      expect(mixamoById.has(c), c).toBe(true);
      expect(clubtanz(c), c).toBe(false);
    }
  });

  it("die eigenen Techno-Tänze bei jedem Techno, Hakken nur bei den harten Spielarten", () => {
    const techno =
      "Auftauchen|Clubschritt|Lichtfenster|Propeller|Rave|RaveBoxen|RaveHaende|RaveSprung|RaveWiegen|RunningMan|TStep|WeiteGeste"
        .split("|")
        .map((n) => `Eigen_${n}`);
    const im = (g: string) => [...nurStilClips([g])].filter((c) => c === "Eigen_Hakken" || techno.includes(c)).sort();
    for (const g of ["techno", "minimal techno", "trance", "Acid Techno"]) expect(im(g), g).toEqual(techno);
    for (const g of ["hard techno", "schranz", "hardtekk", "gabber", "hardstyle"])
      expect(im(g), g).toEqual([...techno, "Eigen_Hakken"].sort());
    for (const g of ["house", "edm", "dubstep", "drum and bass", "hip hop", "deutschrock", "hardcore punk", "pop"])
      expect(im(g), g).toEqual([]);
    // jeder kommt vor, zusammen füllen sie einen großen Teil der Songs, keiner allein mehr als ein Achtel
    const zeit = zeiten(["techno"]);
    expect(techno.filter((c) => !zeit.get(c))).toEqual([]);
    expect(techno.reduce((summe, c) => summe + zeit.get(c)!, 0)).toBeGreaterThan(0.35);
    expect(Math.max(...techno.map((c) => zeit.get(c)!))).toBeLessThan(0.125);
    expect(zeiten(["hard techno"]).get("Eigen_Hakken")).toBeGreaterThan(0.02);
  });

  const HART = "Doppelkick|EllbogenPumpen|HackenSpitze|Hakken|TekkStampfen|TekkWippen".split("|").map((n) => `Eigen_${n}`);
  const anteil = (zeit: Map<string, number>, ids: string[]) => ids.reduce((summe, c) => summe + (zeit.get(c) ?? 0), 0);

  it("die harten Tänze kennt nur harter Techno, Jumpstyle kommt bei Hardtekk dazu", () => {
    const im = (g: string) => [...nurStilClips([g])].filter((c) => HART.includes(c)).sort();
    for (const g of ["hardtekk", "tekk", "schranz", "gabber", "hardstyle", "hard techno"]) expect(im(g), g).toEqual(HART);
    for (const g of ["techno", "trance", "minimal techno", "house", "hip hop", "deutschrock", "hardcore punk", "metal"])
      expect(im(g), g).toEqual([]);
    expect(nurStilClips(["hardtekk"]).has("Eigen_Jumpstyle")).toBe(true);
    for (const g of ["hardtekk", "schranz", "Hardstyle", "hard techno"]) expect(tanztHart(techno([g], 0), [g]), g).toBe(true);
    for (const g of ["techno", "acid techno", "trance", "house"]) expect(tanztHart(techno([g], 0), [g]), g).toBe(false);
  });

  it.each([135, 155, 185, 200])(
    "Hardtekk bei %i BPM: harte Tänze füllen einen großen Teil, kein Locking, keiner allein zu viel",
    (bpm) => {
      const zeit = zeiten(["hardtekk", "techno"], bpm);
      expect([...zeit.keys()].filter((c) => /HipHopDance|Locking|HouseDancing|LiquidWave/.test(c))).toEqual([]);
      expect(anteil(zeit, [...HART, "Eigen_Jumpstyle"])).toBeGreaterThan(0.3);
      expect(HART.filter((c) => !zeit.get(c))).toEqual([]);
      expect(Math.max(...[...zeit].filter(([c]) => c.startsWith("Eigen_")).map(([, z]) => z))).toBeLessThan(0.15);
      expect(zeit.size).toBeGreaterThan(30);
    },
  );

  it("harter Techno hat in jeder Energie genug Auswahl; der übrige behält Locking und House", () => {
    for (const e of [0, 1, 2, 3] as const) {
      const wahl = [...ENERGY_CLIPS[e], ...mixamoForEnergy(e, ["hardtekk"])].filter(harttanz);
      expect(wahl.length, `Energie ${e}`).toBeGreaterThanOrEqual(14);
      expect(
        wahl.some((c) => HART.includes(c)),
        `Energie ${e}`,
      ).toBe(true);
    }
    for (const c of ["Mixamo_LockingHipHopDance", "Dance_House"]) expect([clubtanz(c), harttanz(c)], c).toEqual([true, false]);
    expect(anteil(zeiten(["techno"]), HART)).toBe(0);
  });

  it("andere Musik behält ihre Auswahl", () => {
    expect(tanztClub(fixtures.instrumental!)).toBe(true);
    for (const n of ["neonlicht", "funkenflug", "abendrot", "hoshizora"] as const) expect(tanztClub(fixtures[n]!), n).toBe(false);
  });
});
