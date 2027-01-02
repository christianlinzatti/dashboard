import { describe, expect, it } from "vitest";
import { songtypVon } from "@/lib/song-context/charakter";
import { fixtures } from "@/lib/song-context/fixtures";
import { mitOberbegriff } from "@/lib/song-context/genres";
import { bandKindOf, crowdStyleFor } from "@/lib/stage/band";
import { showPatch } from "@/components/show/useShowLoader";
import type { SongStatic } from "@/lib/song-context/schema";

/** Genre-Namen, die ihr Genre nicht im Klartext nennen (Deutschrap, Neue Deutsche Härte, Schranz) */
describe("Oberbegriffe zu Genre-Namen", () => {
  it.each([
    ["deutschrap", "hip hop"],
    ["straßenrap", "hip hop"],
    ["strassenrap", "hip hop"],
    ["gangstarap", "hip hop"],
    ["boom bap", "hip hop"],
    ["g-funk", "hip hop"],
    ["neue deutsche härte", "metal"],
    ["neue deutsche haerte", "metal"],
    ["ndh", "metal"],
    ["schranz", "techno"],
    ["hardtekk", "techno"],
    ["tekk", "techno"],
    ["gabber", "techno"],
    ["rave", "techno"],
  ])("%s → %s, gleich dahinter", (name, dazu) => {
    expect(mitOberbegriff(["german", name, "live"])).toEqual(["german", name, dazu, "live"]);
  });

  it.each([
    ["tekkno", "hardtekk"],
    ["hardtek", "hardtekk"],
    ["hard tek", "hardtekk"],
    ["uptempo hardcore", "gabber"],
  ])("%s → %s → techno", (name, dazu) => {
    expect(mitOberbegriff(["german", name, "live"])).toEqual(["german", name, dazu, "techno", "live"]);
  });

  it("lässt alles andere, wie es ist", () => {
    for (const g of [
      ["deutschrap", "german hip hop"],
      ["gangsta rap"],
      ["trap"],
      ["trap latino"],
      ["deutschrock", "punk rock"],
      ["gravel road"],
      ["hardcore punk"],
      ["uptempo soul"],
      ["architecture"],
      ["acid jazz"],
      ["neue deutsche härte", "industrial metal"],
      ["schranz", "hard techno"],
      ["neue deutsche welle"],
      [],
    ])
      expect(mitOberbegriff(g)).toEqual(g);
  });

  it("Songtyp und Band kommen damit richtig heraus", () => {
    const song = fixtures.hoshizora!;
    const mit = (genre: string) => {
      const neutral = {
        ...song,
        lyrics: undefined,
        artists: song.artists.map((a) => ({ ...a, genres: [] })),
        music: { genres: [] },
      } as SongStatic;
      const antwort = { genres: [genre], source: {} } as unknown as Parameters<typeof showPatch>[1];
      return { ...neutral, ...showPatch(neutral, antwort, true) } as SongStatic;
    };
    const typ = (g: string) => mit(g).music.typ;
    expect([typ("deutschrap"), typ("neue deutsche härte"), typ("schranz")]).toEqual(["hiphop", "metal", "techno"]);
    expect(["deutschrap", "neue deutsche härte", "schranz", "deutschrock"].map((g) => bandKindOf(mit(g)))).toEqual([
      "dj",
      "rock",
      "dj",
      "rock",
    ]);
    expect(["deutschrap", "schranz", "deutschrock"].map((g) => crowdStyleFor(mit(g)))).toEqual(["rap", "techno", "rock"]);
    // ohne den Oberbegriff kennt der Songtyp diese Namen nicht
    expect(songtypVon({ genres: ["deutschrap"] }, null)).toBeUndefined();
  });
});
