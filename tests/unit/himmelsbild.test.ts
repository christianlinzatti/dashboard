import { afterEach, describe, expect, it, vi } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { crewBildAt, einlagen } from "@/lib/stage/bild-crew";
import { withBild } from "@/lib/stage/bild-licht";
import { bildPublikumAt } from "@/lib/stage/bild-publikum";
import { blitzRichtung, hatHimmelsbild, himmelFlaeche, raketeRichtung, type Bildflaeche } from "@/lib/stage/himmelsbild";
import { lightsAt } from "@/lib/stage/lights";

const mit = (bild: string): SongStatic => {
  vi.stubGlobal("window", { location: { search: `?songbild=${bild}` } });
  return structuredClone(fixtures.neonlicht!);
};
afterEach(() => vi.unstubAllGlobals());

const c = planChoreography(fixtures.neonlicht!, 124);
const strophe = c.phrases.find((p) => p.section === "verse")!.startMs;
const refrain = c.phrases.find((p) => p.section === "chorus")!.startMs;
const FESTIVAL: Bildflaeche = { wand: true, himmel: himmelFlaeche("festival") };
const STRAND: Bildflaeche = { wand: false, himmel: himmelFlaeche("strand") };
const CLUB: Bildflaeche = { wand: true, himmel: himmelFlaeche("club") };
const bei = (song: SongStatic, t: number, flaeche: Bildflaeche, mehr = {}) => {
  const lf = lightsAt(fixtures.neonlicht!, c, 4, {
    t,
    anchorMs: null,
    dropMs: null,
    energy: 0.5,
    micActive: false,
    strobeAllowed: true,
  });
  return withBild({ ...lf, ...mehr }, song, c, { t, bpm: 124, blitzen: true, anteil: 1, flaeche }).bild;
};

describe("Wandbild am Himmel der Freiluftbühnen", () => {
  it("Gewitter und Feuerwerk nur draußen; am Tag kein Feuerwerk", () => {
    expect(himmelFlaeche("club")).toEqual([]);
    expect(himmelFlaeche("weltraum")).toEqual([]);
    for (const b of ["festival", "stadion", "strand", "synthwave"] as const)
      expect(himmelFlaeche(b)).toEqual(["gewitter", "feuerwerk"]);
    expect(himmelFlaeche("festival", "tag")).toEqual(["gewitter"]);
    expect(hatHimmelsbild(mit("stadt,feuerwerk"), FESTIVAL.himmel)).toBe(true);
    expect(hatHimmelsbild(mit("stadt,feuerwerk"), ["gewitter"])).toBe(false);
    expect(hatHimmelsbild(mit("strand,sonne"), FESTIVAL.himmel)).toBe(false);
  });

  it("steht am Himmel, was die Wand zeigt – im Club nur auf der Wand", () => {
    const song = mit("stadt,gewitter");
    expect(bei(song, strophe + 5000, FESTIVAL)!.amHimmel).toBe(1);
    expect(bei(song, strophe + 5000, CLUB)!.amHimmel).toBe(0);
    expect(bei(mit("stadt,regen"), strophe + 5000, FESTIVAL)!.amHimmel).toBe(0);
  });

  it("ohne LED-Wand zählt nur, was am Himmel steht", () => {
    expect(bei(mit("strand,sonne"), strophe + 5000, STRAND)).toBeUndefined();
    expect(bei(mit("strand,feuerwerk"), strophe + 5000, STRAND)!.raketen).toHaveLength(4);
  });

  it("geht im Refrain weiter, wenn die Wand Muster zeigt, und auch bei Stromausfall", () => {
    const song = mit("stadt,feuerwerk");
    for (let t = refrain + 1000; t < refrain + 15_000; t += 250) expect(bei(song, t, FESTIVAL)!.amHimmel).toBe(1);
    expect(bei(song, strophe + 5000, FESTIVAL, { blackout: 1 })).toMatchObject({ amHimmel: 1, level: 0 });
  });

  it("Menge und Crew sehen ohne Wand nur das Feuerwerk", () => {
    const t = strophe + 6000;
    expect(bildPublikumAt(mit("strand,regen"), t, STRAND).regen).toBe(0);
    expect(bildPublikumAt(mit("strand,regen"), t, FESTIVAL).regen).toBe(1);
    expect(bildPublikumAt(mit("strand,feuerwerk"), t, STRAND)).toMatchObject({ feuerwerk: 1, strand: 0 });
    for (const [bild, art, da] of [
      ["stadt,feuerwerk", "feuerwerk", true],
      ["stadt,regen", "schirm", false],
    ] as const) {
      const alle = einlagen(mit(bild), c);
      const e = alle.find((x) => x.art === art)!;
      const mitte = (e.startMs + e.endMs) / 2;
      expect(crewBildAt(alle, [], mitte, FESTIVAL).einlage?.art).toBe(art);
      expect(!!crewBildAt(alle, [], mitte, STRAND).einlage).toBe(da);
      expect(crewBildAt(alle, [], mitte, { wand: false, himmel: ["gewitter"] }).einlage).toBeNull();
    }
  });

  it("alles steht neben der Bühne, auf derselben Seite wie auf der Wand, und über dem Horizont", () => {
    expect(blitzRichtung({ nr: 1, x: 0.2, hell: 1 })).toBeLessThan(-0.3);
    expect(blitzRichtung({ nr: 1, x: 0.8, hell: 1 })).toBeGreaterThan(0.3);
    const song = mit("stadt,feuerwerk");
    for (let t = strophe + 2000; t < strophe + 14_000; t += 200)
      for (const r of bei(song, t, FESTIVAL)!.raketen!) {
        const { az, el } = raketeRichtung(r);
        expect(Math.sign(az)).toBe(r.x < 1.136 ? -1 : 1);
        expect(Math.abs(az)).toBeGreaterThanOrEqual(0.3);
        expect(Math.abs(az)).toBeLessThan(0.75);
        expect(el).toBeGreaterThan(0.04);
        expect(el).toBeLessThan(0.4);
      }
  });
});
