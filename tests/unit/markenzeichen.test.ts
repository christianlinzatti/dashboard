import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { MARK_BEATS, markAt, markenzeichen, markenzeichenOf, markSpin, planMarkenzeichen } from "@/lib/dance/markenzeichen";
import { avatars } from "@/lib/avatars/catalog";

const CHARACTER_IDS = avatars.map((a) => a.id);

const songs = Object.values(fixtures).map((f) => planChoreography(f!, f!.music.bpmHint ?? 120));

describe("Markenzeichen je Figur", () => {
  it("jede Figur hat ein oder zwei verschiedene, immer dieselben", () => {
    for (const id of CHARACTER_IDS) {
      const m = markenzeichenOf(id);
      expect(m.length).toBeGreaterThanOrEqual(1);
      expect(m.length).toBeLessThanOrEqual(2);
      expect(new Set(m).size).toBe(m.length);
      expect(markenzeichenOf(id)).toEqual(m);
    }
  });

  it("die Figuren unterscheiden sich (alle Markenzeichen kommen vor)", () => {
    const all = new Set(CHARACTER_IDS.flatMap(markenzeichenOf));
    expect([...all].sort()).toEqual([...markenzeichen].sort());
  });

  it("je Song höchstens einmal je Figur, nur aus ihren eigenen, nie zwei im selben Takt", () => {
    let total = 0;
    for (const c of songs) {
      const plan = planMarkenzeichen(c);
      const starts = [...plan.values()].map((s) => s.atMs);
      expect(new Set(starts).size).toBe(starts.length);
      for (const [id, s] of plan) {
        expect(c.order).toContain(id);
        expect(markenzeichenOf(id)).toContain(s.motif);
        total++;
      }
    }
    expect(total).toBeGreaterThan(5);
  });

  it("nur im freien Tanz mit Energie – nicht im Gleichtakt, nicht in ruhigen Teilen", () => {
    for (const c of songs)
      for (const s of planMarkenzeichen(c).values()) {
        const end = s.atMs + MARK_BEATS * c.beatMs;
        const p = c.phrases.find((q) => s.atMs >= q.startMs && end <= q.endMs);
        expect(p).toBeDefined();
        expect(p!.sync).toBe(false);
        expect(p!.moment).toBe("frei");
        expect(p!.energy).toBeGreaterThanOrEqual(1);
        expect(["intro", "bridge", "outro"]).not.toContain(p!.section);
      }
  });

  it("verändert den Planer nicht (eigener Zufallsstrom)", () => {
    const f = fixtures.neonlicht!;
    const a = planChoreography(f, f.music.bpmHint ?? 120);
    planMarkenzeichen(a);
    expect(planChoreography(f, f.music.bpmHint ?? 120)).toEqual(a);
  });

  it("läuft genau MARK_BEATS Schläge, rein und raus weich", () => {
    const slot = { motif: "salut" as const, atMs: 1000 };
    expect(markAt(slot, 999, 500)).toBeNull();
    expect(markAt(slot, 1000, 500)!.amount).toBe(0);
    expect(markAt(slot, 1500, 500)!.amount).toBe(1);
    expect(markAt(slot, 1000 + MARK_BEATS * 500, 500)).toBeNull();
    expect(markAt(undefined, 1500, 500)).toBeNull();
  });

  it("Drehung: einmal ganz herum in der ersten Hälfte, danach wieder zum Publikum", () => {
    expect(markSpin(0)).toBe(0);
    expect(markSpin(0.25)).toBeCloseTo(Math.PI);
    expect(markSpin(0.5)).toBeCloseTo(2 * Math.PI);
    expect(markSpin(0.9)).toBeCloseTo(2 * Math.PI);
  });
});
