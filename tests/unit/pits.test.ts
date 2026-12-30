import { describe, expect, it } from "vitest";
import { MOTION } from "@/components/stage/crowd/shared";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { crowdStyleFor } from "@/lib/stage/band";
import { crowdAt, crowdKindsAt, crowdProfile } from "@/lib/stage/crowd";
import { forcedPit, pitAt, planPits, wallPasst } from "@/lib/stage/pits";

const mitTyp = (song: SongStatic, typ: "hiphop" | "techno" | undefined): SongStatic => ({
  ...song,
  music: { ...song.music, typ },
});
const rap = planChoreography(mitTyp(fixtures.neonlicht!, "hiphop"), 124);
const pop = planChoreography(fixtures.neonlicht!, 124);
const techno = planChoreography(fixtures.instrumental!, 132);

describe("Publikum bei Rap und Techno", () => {
  it("Stil nach Songtyp, in Demos nach dem ersten Genre", () => {
    expect(rap.crowdStyle).toBe("rap");
    expect(techno.crowdStyle).toBe("techno");
    // „dance pop, german hip hop“ bleibt Pop
    expect(pop.crowdStyle).toBeNull();
    // House und EDM feiern wie Pop, eine Rap-Ballade bekommt ihr Lichtermeer
    const edm = {
      ...fixtures.instrumental!,
      music: { ...fixtures.instrumental!.music, genres: ["edm", "house"], typ: "techno" as const },
    };
    expect(crowdStyleFor(edm)).toBeNull();
    const ruhig = mitTyp({ ...fixtures.neonlicht!, music: { ...fixtures.neonlicht!.music, mood: "ruhig" } }, "hiphop");
    expect(crowdStyleFor(ruhig)).toBe("ballade");
  });

  it("Rap: schon die Strophe wippt mit einem Arm oben, im Refrain wird gesprungen", () => {
    const strophe = crowdProfile({ section: "verse", energy: 2 }, "rap");
    expect(strophe.hands).toBeGreaterThan(crowdProfile({ section: "verse", energy: 2 }, null).hands);
    expect(strophe).toMatchObject({ clap: 0, wave: 0, balls: 0 });
    expect(crowdProfile({ section: "chorus", energy: 3 }, "rap")).toMatchObject({ jump: 1, mosh: 0.7, balls: 0 });
    for (const p of rap.phrases) {
      const k = crowdKindsAt(rap, p.startMs + 1);
      expect(k.hands).toBe(4);
      expect(k.jump).toBe(p.section === "chorus" || p.energy >= 3 ? 1 : 2);
    }
  });

  it("Techno: alle stampfen, kaum Handys, kein Klatschen – auch nicht auf Anweisung der Regie", () => {
    expect(crowdKindsAt(techno, 60_000)).toEqual({ clap: 0, jump: 3, hands: 1 });
    for (const crowd of [undefined, "klatschen", "welle", "handys", "springen"] as const)
      for (const energy of [0, 1, 2, 3] as const) {
        const f = crowdProfile({ section: "instrumental", energy, crowd }, "techno");
        expect(f.phones).toBeLessThan(0.15);
        expect(f).toMatchObject({ clap: 0, wave: 0, balls: 0, mosh: 0 });
        // gesprungen wird erst ab 0,85 (Shader): das macht nur der Drop
        expect(f.jump).toBeLessThan(0.85);
      }
    expect(crowdAt(techno, 60_000, { dropMs: 59_500 }).jump).toBe(1);
  });
});

const refrains = (c: typeof rap) =>
  c.phrases.filter((p, i) => p.section === "chorus" && c.phrases[i - 1] && c.phrases[i - 1]!.section !== "chorus");
const mitGenre = (song: SongStatic, genres: string[], trackKey = song.trackKey): SongStatic => ({
  ...song,
  trackKey,
  music: { ...song.music, genres },
});

describe("Moshkreis und Wall of Death", () => {
  const { barMs, beatMs } = rap;

  it("Rap: vor dem zweiten und letzten Refrain; Pop und Techno nie", () => {
    expect(rap.pits?.map((k) => k.sprungMs)).toEqual(
      refrains(rap)
        .slice(1)
        .map((p) => p.startMs),
    );
    expect(rap.pits![0]!.art).toBe("kreis");
    expect(pop.pits).toBeUndefined();
    expect(techno.pits).toBeUndefined();
    // nur an den Plan angehängt: die Tänze bleiben dieselben
    const mit = planChoreography(fixtures.neonlicht!, 124, { pit: "kreis" });
    expect(mit.pits).toHaveLength(2);
    expect(mit.phrases).toEqual(pop.phrases);
  });

  it("Rap: bei etwa jedem zweiten Song wird der letzte Refrain zur Wall", () => {
    const letzte = Array.from(
      { length: 40 },
      (_, n) => planChoreography({ ...mitTyp(fixtures.neonlicht!, "hiphop"), trackKey: `rap-${n}` }, 124).pits!.at(-1)!.art,
    );
    const walls = letzte.filter((a) => a === "wall").length;
    expect(walls).toBeGreaterThan(10);
    expect(walls).toBeLessThan(30);
  });

  it("Rock: die Wall nur bei harten Spielarten, sonst der Moshkreis", () => {
    for (const g of ["deutschrock", "Deutsch Rock", "punk rock", "metalcore", "hard rock", "neue deutsche härte"])
      expect(wallPasst([g]), g).toBe(true);
    for (const g of ["rock", "indie rock", "pop rock", "scoreboard", "deutschrap"]) expect(wallPasst([g]), g).toBe(false);
    const hart = planChoreography(mitGenre(fixtures.funkenflug!, ["deutschrock"]), 132);
    expect(hart.pits!.at(-1)).toMatchObject({ art: "wall", sprungMs: refrains(hart).at(-1)!.startMs });
    expect(planChoreography(fixtures.funkenflug!, 132).pits!.at(-1)!.art).toBe("kreis");
    expect(planChoreography(mitGenre(fixtures.funkenflug!, ["deutschrock"]), 132, { phase: "durchatmen" }).pits).toBeUndefined();
  });

  it("steht zwei Takte nach Beginn offen und geht mit dem ersten Schlag des Refrains los", () => {
    for (const art of ["kreis", "wall"] as const) {
      const c = planChoreography(mitTyp(fixtures.neonlicht!, "hiphop"), 124, { pit: art });
      const k = c.pits![0]!;
      expect(pitAt(c, k.startMs - 1)).toBeNull();
      expect(pitAt(c, k.startMs)!.offen).toBe(0);
      expect(pitAt(c, k.startMs + 2 * barMs)).toEqual({ art, offen: 1, mosh: 0 });
      expect(pitAt(c, k.sprungMs - 1)).toEqual({ art, offen: 1, mosh: 0 });
      expect(pitAt(c, k.sprungMs + 1.3 * beatMs)).toEqual({ art, offen: 0, mosh: 1 });
      expect(pitAt(c, k.endMs)).toBeNull();
      // davor warten alle, danach springen sie
      expect(crowdAt(c, k.sprungMs - 1).jump).toBeLessThan(0.2);
      expect(crowdAt(c, k.sprungMs + 1.3 * beatMs).jump).toBe(1);
    }
  });

  it("die Kamera zeigt sie von oben, einen Takt danach geht es zurück auf die Bühne", () => {
    for (const k of rap.pits!) {
      expect(shotAt(rap, k.sprungMs - barMs)).toBe("pit");
      expect(shotAt(rap, k.sprungMs + beatMs)).toBe("pit");
      expect(shotAt(rap, k.sprungMs + barMs + 1)).not.toBe("pit");
    }
  });

  it("weicht anderen Momenten aus, höchstens zwei je Song", () => {
    const phrase = (section: "verse" | "chorus", n: number) => ({
      section,
      energy: 3,
      startMs: n * 16_000,
      endMs: (n + 1) * 16_000,
    });
    const phrasen = Array.from({ length: 8 }, (_, n) => phrase(n % 2 ? "chorus" : "verse", n));
    expect(planPits(phrasen, 2000).map((k) => k.sprungMs)).toEqual([48_000, 112_000]);
    expect(planPits(phrasen, 2000, { letzter: "wall" }).map((k) => k.art)).toEqual(["kreis", "wall"]);
    expect(planPits(phrasen, 2000, { busy: [{ startMs: 44_000, endMs: 48_000 }] }).map((k) => k.sprungMs)).toEqual([
      80_000, 112_000,
    ]);
    // was erst mit dem Refrain beginnt, stört nicht
    expect(planPits(phrasen, 2000, { busy: [{ startMs: 48_000, endMs: 60_000 }] })).toHaveLength(2);
    // ein einziger Refrain ist auch der letzte
    expect(planPits(phrasen.slice(0, 2), 2000)).toHaveLength(1);
  });

  it("Schalter ?pit=… und Shader", () => {
    expect(forcedPit("?pit=wall")).toBe("wall");
    expect(forcedPit("?pit=quatsch")).toBeUndefined();
    expect(forcedPit("?demo=x")).toBeUndefined();
    expect(MOTION).toContain("vec3 uKreis");
  });
});

describe("Circle Pit", () => {
  const rock = planChoreography(fixtures.funkenflug!, 132);

  it("Rock: die Menge rennt im Instrumentalteil, die Kamera schaut kurz zu und geht dann zurück zum Solo", () => {
    const pit = rock.pits!.find((k) => k.art === "circle")!;
    const teil = rock.phrases.find((p) => p.section === "instrumental")!;
    expect(pit.startMs).toBe(teil.startMs);
    expect(shotAt(rock, pit.sprungMs - 1)).toBe("solo");
    for (const t of [pit.sprungMs, pit.endMs - 1]) {
      expect(shotAt(rock, t)).toBe("pit");
      expect(crowdAt(rock, t).circle).toBeCloseTo(1);
      // kein Moshkreis zugleich
      expect(pitAt(rock, t)).toBeNull();
    }
    expect(shotAt(rock, pit.endMs + 1)).toBe("solo");
  });

  it("nicht, wenn die Regie der Menge etwas anderes sagt oder der Teil zu kurz ist", () => {
    const teil = { section: "instrumental" as const, energy: 3, startMs: 20_000, endMs: 36_000 };
    expect(planPits([teil], 2000, { circle: true })).toMatchObject([{ art: "circle", sprungMs: 24_000, endMs: 29_000 }]);
    expect(planPits([{ ...teil, crowd: "handys" }], 2000, { circle: true })).toEqual([]);
    expect(planPits([{ ...teil, endMs: 28_000 }], 2000, { circle: true })).toEqual([]);
    expect(planPits([teil], 2000)).toEqual([]);
    // ein anderer Moment auf der Bühne geht vor, danach bleibt die Kamera beim Tanz
    expect(planPits([teil], 2000, { circle: true, busy: [{ startMs: 20_000, endMs: 26_000 }] })).toEqual([]);
    const tanz = planChoreography(fixtures.funkenflug!, 132, { linedance: true });
    expect(tanz.pits?.some((k) => k.art === "circle" && k.sprungMs < tanz.linedance!.endMs)).toBeFalsy();
  });
});
