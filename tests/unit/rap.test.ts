import { describe, expect, it } from "vitest";
import { moveClips } from "@/lib/dance/bewegung";
import { ENERGY_CLIPS } from "@/lib/dance/clips";
import { mixamoForEnergy } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import { NUR_RAP, strassentanz, tanztRap } from "@/lib/dance/rap";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";

const mitGenre = (genres: string[], n: number, typ?: SongStatic["music"]["typ"]): SongStatic => {
  const song = [fixtures.neonlicht!, fixtures.funkenflug!][n % 2]!;
  return {
    ...song,
    trackKey: `rap-${n}`,
    artists: song.artists.map((a) => ({ ...a, genres })),
    music: { ...song.music, genres, ...(typ && { typ }) },
  };
};
const gezeigt = (song: SongStatic) =>
  new Set(planChoreography(song, 92).phrases.flatMap((p) => Object.values(p.moves).flatMap(moveClips)));

describe("Rap tanzt Hip-Hop (lib/dance/rap.ts)", () => {
  it("kein Ballett, keine Salsa, kein Ententanz – dafür kommt jeder eigene Tanz vor", () => {
    const alle = new Set(
      Array.from({ length: 16 }, (_, n) => mitGenre(["deutschrap"], n, "hiphop")).flatMap((s) => [...gezeigt(s)]),
    );
    const fremd =
      /ballet|salsa|samba|swing|charleston|chicken|macarena|ymca|hokey|jumpingjacks|jumpingtwists|standingjump|gangnam|indian|russian|waltz|jazz|silly/i;
    expect([...alle].filter((c) => fremd.test(c))).toEqual([]);
    expect(NUR_RAP.filter((c) => !alle.has(c))).toEqual([]);
    expect(alle.size).toBeGreaterThan(35);
  });

  it("in jeder Energie genug Auswahl, immer mit einem eigenen Tanz", () => {
    for (const e of [0, 1, 2, 3] as const) {
      const wahl = [...ENERGY_CLIPS[e], ...mixamoForEnergy(e, ["hip hop"])].filter(strassentanz);
      expect(wahl.length, `Energie ${e}`).toBeGreaterThanOrEqual(14);
      expect(wahl.some((c) => NUR_RAP.includes(c))).toBe(true);
    }
  });

  it("nur wenn der Song als Rap gilt: Neonlicht (Pop, Hip-Hop nur an zweiter Stelle) und andere Musik bleiben, wie sie sind", () => {
    for (const s of [mitGenre(["hip hop"], 0), mitGenre(["trap"], 1), mitGenre(["straßenrap"], 0, "hiphop")])
      expect(tanztRap(s)).toBe(true);
    for (const [name, song] of Object.entries(fixtures)) {
      expect(tanztRap(song), name).toBe(false);
      expect(
        [...gezeigt(song)].filter((c) => NUR_RAP.includes(c)),
        name,
      ).toEqual([]);
    }
  });
});
