import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import { announcementFor } from "@/lib/show/announce";
import { LINES, TON_LINES, type Anlass } from "@/lib/show/ansagen";
import { mottoFor } from "@/lib/show/motto";
import { tonOf, type Ton } from "@/lib/show/ton";
import { mitsingRuf, planZwischenrufe, zwischenrufAt } from "@/lib/show/zwischenrufe";
import { abendrot } from "@/lib/song-context/fixtures/abendrot";
import { funkenflug } from "@/lib/song-context/fixtures/funkenflug";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { SongStatic } from "@/lib/song-context/schema";
import { SIGN_TILES, signTexts } from "@/lib/stage/fan-signs";

const TOENE: Ton[] = ["rap", "deutschrock", "techno"];
const mit = (genres: string[], music: Partial<SongStatic["music"]> = {}): SongStatic => ({
  ...neonlicht,
  music: { ...neonlicht.music, genres, ...music },
});

describe("Tonfall je Musikrichtung", () => {
  it("Rap, Deutschrock und Techno; alles andere spricht wie bisher", () => {
    expect(tonOf(mit(["deutschrap", "german hip hop"], { typ: "hiphop" }))).toBe("rap");
    expect(tonOf(mit(["deutschrock"]))).toBe("deutschrock");
    // auch die Ballade einer Deutschrock-Band
    expect(tonOf(mit(["deutschrock"], { typ: "ballade", mood: "ruhig" }))).toBe("deutschrock");
    expect(tonOf(mit(["hard techno"], { typ: "techno" }))).toBe("techno");
    for (const song of [neonlicht, funkenflug, abendrot]) expect(tonOf(song)).toBeNull();
    expect(tonOf(mit(["schlager"], { typ: "schlager" }))).toBeNull();
  });

  it("Deutschrap mit einem Deutschpunk-Etikett bleibt Rap", () => {
    expect(tonOf(mit(["german hip hop", "deutschpunk"], { typ: "hiphop" }))).toBe("rap");
  });

  it("zum Ansehen: ?rap=1, ?deutschrock=1, ?typ=techno", () => {
    expect(tonOf(neonlicht, "?rap=1")).toBe("rap");
    expect(tonOf(neonlicht, "?deutschrock=1")).toBe("deutschrock");
    expect(tonOf(neonlicht, "?typ=techno")).toBe("techno");
  });
});

describe("Ansagen je Richtung", () => {
  const alle = (l: typeof LINES) => Object.values(l).flatMap((x) => [...x.mitStadt, ...x.ohne]);

  it("zu jedem Anlass, immer mit Titel, mit Stadt genau einmal, kurz genug für die Blase", () => {
    for (const ton of TOENE)
      for (const anlass of Object.keys(LINES) as Anlass[]) {
        const { mitStadt, ohne } = TON_LINES[ton][anlass];
        expect(mitStadt.length).toBeGreaterThan(0);
        for (const z of mitStadt) expect(z.split("{s}"), z).toHaveLength(2);
        for (const z of ohne) expect(z).not.toContain("{s}");
        for (const z of [...mitStadt, ...ohne]) {
          expect(z.split("{t}"), z).toHaveLength(2);
          expect(z.length, z).toBeLessThanOrEqual(90);
        }
      }
  });

  it("keine Richtung borgt sich Sätze von einer anderen", () => {
    const zeilen = [LINES, ...TOENE.map((t) => TON_LINES[t])].flatMap(alle);
    expect(new Set(zeilen).size).toBe(zeilen.length);
  });

  it("der DJ ruft nicht, und die KI-Regie geht weiter vor", () => {
    const i = { trackKey: "x", title: "Nacht", phase: "steigerung" as const, city: "Linz" };
    expect(announcementFor({ ...i, ton: "techno" })).toMatch(/^[^!]*„Nacht“\.$/);
    expect(announcementFor({ ...i, ton: "rap" })).toMatch(/Linz.*„Nacht“!$/);
    expect(announcementFor({ ...i, ton: "rap", ai: { steigerung: "Los, {s}!" } })).toBe("Los, Linz!");
    expect(announcementFor({ ...i, ton: null })).toBe(announcementFor(i));
  });

  it("Motto im Ton der Richtung, ruhige Songs behalten die leisen Worte", () => {
    const rock = mit(["deutschrock"]);
    expect(mottoFor(rock)).toMatch(/Kehle|Arm in Arm|ehrlich|Gitarren/);
    expect(mottoFor(mit(["deutschrock"], { mood: "ruhig" }))).toBe(mottoFor(mit(["pop"], { mood: "ruhig" })));
  });

  it("Schilder: je Richtung ein anderer Spruch, keins fällt wegen der Länge weg", () => {
    const sonst = signTexts(neonlicht);
    for (const ton of TOENE) {
      const s = signTexts(neonlicht, undefined, undefined, ton);
      expect(s).not.toEqual(sonst);
      expect(s).toHaveLength(sonst.length);
      expect(s.length).toBeLessThanOrEqual(SIGN_TILES);
    }
  });
});

describe("Zwischenrufe", () => {
  const rap = planChoreography(neonlicht, 124, { rap: true });
  const rock = planChoreography(neonlicht, 124, { deutschrock: true });

  it("vor „Alle runter“ und beim Sprung, vor dem Cypher und Arm in Arm", () => {
    const rufe = planZwischenrufe(rap, "rap");
    const runter = rap.pits!.find((p) => p.art === "runter")!;
    expect(zwischenrufAt(rufe, runter.startMs + 100)?.text).toMatch(/runter/i);
    expect(zwischenrufAt(rufe, runter.sprungMs + 100)?.text).toBe("Und hoch!");
    expect(zwischenrufAt(rufe, rap.cypher!.startMs - 100)?.text).toMatch(/Platz|Mitte/);
    expect(zwischenrufAt(planZwischenrufe(rock, "deutschrock"), rock.arminarm!.startMs + 100)?.text).toMatch(/Arm/);
  });

  it("heizt vor einem Refrain an, in dem sonst nichts ansteht", () => {
    const faelle: Array<[Choreography, Ton]> = [
      [{ ...rap, pits: [], cypher: undefined }, "rap"],
      [{ ...rock, arminarm: undefined }, "deutschrock"],
    ];
    for (const [c, ton] of faelle) {
      const [ruf, ...rest] = planZwischenrufe(c, ton);
      expect(rest).toEqual([]);
      // der Takt vor dem Refrain gehört dem Countdown
      const refrain = c.phrases.find((p) => p.section === "chorus" && p.startMs > ruf!.startMs)!;
      expect(refrain.startMs - ruf!.endMs).toBeGreaterThan(c.barMs);
      expect(refrain.startMs - ruf!.startMs).toBeLessThan(3 * c.barMs);
    }
    // in der Ballade brüllt niemand
    expect(planZwischenrufe({ ...rock, arminarm: undefined, crowdStyle: "ballade" }, "deutschrock")).toEqual([]);
  });

  it("nie zwei zugleich, nicht über der Ansage und nicht, während die Menge allein singt; immer dieselben", () => {
    const wall = { ...rock, pits: rap.pits!.map((p) => ({ ...p, art: "wall" as const })) };
    for (const [c, ton] of [
      [rap, "rap"],
      [rock, "deutschrock"],
      [wall, "deutschrock"],
    ] as const) {
      const rufe = planZwischenrufe(c, ton);
      expect(rufe.length).toBeGreaterThan(0);
      expect(planZwischenrufe(c, ton)).toEqual(rufe);
      rufe.forEach((r, i) => {
        expect(r.startMs).toBeGreaterThanOrEqual(15_000);
        expect(r.endMs - r.startMs).toBeGreaterThan(1000);
        if (i) expect(r.startMs).toBeGreaterThan(rufe[i - 1]!.endMs);
        if (c.singAlong) expect(r.endMs <= c.singAlong.startMs || r.startMs >= c.singAlong.endMs).toBe(true);
      });
    }
  });

  it("Techno: ein einziges Wort unter der Laserdecke; andere Richtungen: keine", () => {
    const c = planChoreography(instrumental, 132);
    const rufe = planZwischenrufe(c, "techno");
    expect(rufe).toHaveLength(1);
    const decke = c.rave!.find((r) => r.startMs < r.dropMs)!;
    expect(rufe[0]!.startMs).toBeGreaterThan(decke.startMs);
    expect(rufe[0]!.endMs).toBeLessThan(decke.dropMs);
    expect(planZwischenrufe({ ...c, rave: [] }, "techno")).toEqual([]);
    expect(planZwischenrufe(rap, null)).toEqual([]);
  });

  it("Mitsing-Einblendung je Richtung", () => {
    expect([...TOENE, null].map(mitsingRuf)).toEqual(["Jetzt nur ihr!", "Aus voller Kehle!", "Alle zusammen!", "Alle zusammen!"]);
  });
});
