import { describe, expect, it } from "vitest";
import { MOTION } from "@/components/stage/crowd/shared";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { crowdStyleFor } from "@/lib/stage/band";
import { crowdAt, crowdKindsAt, crowdProfile } from "@/lib/stage/crowd";
import { forcedMoshkreis, moshkreisAt, planMoshkreis } from "@/lib/stage/moshkreis";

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

describe("Moshkreis", () => {
  const { barMs, beatMs } = rap;

  it("öffnet sich im Rap vor dem zweiten und letzten Refrain, sonst nie", () => {
    const refrains = rap.phrases.filter((p, i) => p.section === "chorus" && rap.phrases[i - 1]?.section !== "chorus");
    expect(rap.moshkreis?.map((k) => k.sprungMs)).toEqual(refrains.slice(1).map((p) => p.startMs));
    expect(pop.moshkreis).toBeUndefined();
    expect(techno.moshkreis).toBeUndefined();
    // nur an den Plan angehängt: die Tänze bleiben dieselben
    const ohne = planChoreography(fixtures.neonlicht!, 124, { moshkreis: true });
    expect(ohne.moshkreis).toHaveLength(2);
    expect(ohne.phrases).toEqual(pop.phrases);
  });

  it("steht zwei Takte nach Beginn offen und geht mit dem ersten Schlag des Refrains zu", () => {
    const k = rap.moshkreis![0]!;
    expect(moshkreisAt(rap, k.startMs - 1)).toBeNull();
    expect(moshkreisAt(rap, k.startMs)!.offen).toBe(0);
    expect(moshkreisAt(rap, k.startMs + 2 * barMs)).toEqual({ offen: 1, mosh: 0 });
    expect(moshkreisAt(rap, k.sprungMs - 1)).toEqual({ offen: 1, mosh: 0 });
    expect(moshkreisAt(rap, k.sprungMs + beatMs)).toEqual({ offen: 0, mosh: 1 });
    expect(moshkreisAt(rap, k.endMs)).toBeNull();
    // davor warten alle, danach springen sie
    expect(crowdAt(rap, k.sprungMs - 1).jump).toBeLessThan(0.2);
    expect(crowdAt(rap, k.sprungMs + beatMs).jump).toBe(1);
  });

  it("die Kamera zeigt ihn von oben, einen Takt nach dem Sprung geht es zurück auf die Bühne", () => {
    for (const k of rap.moshkreis!) {
      expect(shotAt(rap, k.sprungMs - barMs)).toBe("moshkreis");
      expect(shotAt(rap, k.sprungMs + beatMs)).toBe("moshkreis");
      expect(shotAt(rap, k.sprungMs + barMs + 1)).not.toBe("moshkreis");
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
    expect(planMoshkreis(phrasen, 2000).map((k) => k.sprungMs)).toEqual([48_000, 112_000]);
    expect(planMoshkreis(phrasen, 2000, { busy: [{ startMs: 44_000, endMs: 48_000 }] }).map((k) => k.sprungMs)).toEqual([
      80_000, 112_000,
    ]);
    // was erst mit dem Refrain beginnt, stört nicht
    expect(planMoshkreis(phrasen, 2000, { busy: [{ startMs: 48_000, endMs: 60_000 }] })).toHaveLength(2);
    // ein einziger Refrain ist auch der letzte
    expect(planMoshkreis(phrasen.slice(0, 2), 2000)).toHaveLength(1);
  });

  it("Schalter ?moshkreis=1 und Shader", () => {
    expect(forcedMoshkreis("?moshkreis=1")).toBe(true);
    expect(forcedMoshkreis("?demo=x")).toBe(false);
    expect(MOTION).toContain("uKreis");
  });
});
