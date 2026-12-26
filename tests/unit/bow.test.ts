import { describe, expect, it } from "vitest";
import { BOW_JUMP_HEIGHT, bowAngleAt, bowJumpAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { curtainRaiseAt } from "@/lib/dance/gestures";
import { fixtures } from "@/lib/song-context/fixtures";
import { BOW_STYLES, type BowStyle } from "@/lib/dance/typen";

const base = planChoreography(fixtures.neonlicht!, 124);
const as = (bow: BowStyle) => ({ ...base, bow });
const end = base.durationMs;
const lead = base.order[0]!;
const other = base.order[1]!;
/** Zeitpunkte über den letzten Takt */
const times = Array.from({ length: 200 }, (_, i) => end - base.barMs + (i / 200) * base.barMs);
const peakAt = (f: (t: number) => number) => times.reduce((a, b) => (f(b) > f(a) ? b : a));

describe("Fassungen der Verbeugung", () => {
  it("ohne Angabe verbeugen sich alle gemeinsam (Demos unverändert)", () => {
    expect(base.bow).toBe("gemeinsam");
    for (const t of times) {
      expect(bowAngleAt(base, t, { id: other, rank: 0 })).toBe(bowAngleAt(base, t));
      expect(bowAngleAt(base, t, { id: lead, rank: 1 })).toBe(bowAngleAt(base, t));
    }
  });

  it("Welle: von links nach rechts nacheinander, jeder gleich tief", () => {
    const c = as("welle");
    const left = (t: number) => bowAngleAt(c, t, { id: other, rank: 0 });
    const mid = (t: number) => bowAngleAt(c, t, { id: lead, rank: 0.5 });
    const right = (t: number) => bowAngleAt(c, t, { id: other, rank: 1 });
    expect(peakAt(left)).toBeLessThan(peakAt(mid));
    expect(peakAt(mid)).toBeLessThan(peakAt(right));
    expect(right(peakAt(right))).toBeCloseTo(left(peakAt(left)), 2);
    expect(right(end - base.barMs + 0.3 * base.barMs)).toBe(0);
  });

  it("nur der Lead verbeugt sich tief, die anderen nicken mit", () => {
    const c = as("lead");
    const t = peakAt((x) => bowAngleAt(base, x));
    expect(bowAngleAt(c, t, { id: lead })).toBeCloseTo(bowAngleAt(base, t), 6);
    expect(bowAngleAt(c, t, { id: other })).toBeGreaterThan(0.1);
    expect(bowAngleAt(c, t, { id: other })).toBeLessThan(0.3 * bowAngleAt(base, t));
  });

  it("jede Fassung ist aufgerichtet, wenn die Reihe die Hände hochreißt", () => {
    const t = end - 0.5 * base.beatMs;
    expect(curtainRaiseAt(base, t)).toBeGreaterThan(0.4);
    for (const bow of BOW_STYLES)
      for (const rank of [0, 0.5, 1]) expect(bowAngleAt(as(bow), t, { id: other, rank })).toBeLessThan(0.15);
  });

  it("Sprung statt Verbeugung: kurz in die Knie, dann alle zugleich in die Luft – gelandet, bevor die Hände hochgehen", () => {
    const jump = as("sprung");
    const top = peakAt((t) => bowJumpAt(jump, t));
    expect(bowJumpAt(jump, top)).toBeCloseTo(BOW_JUMP_HEIGHT, 2);
    // Absprung vorbereiten: leicht vor, deutlich weniger als eine Verbeugung, und vor dem Sprung
    const crouch = peakAt((t) => bowAngleAt(jump, t, { id: other, rank: 0 }));
    expect(bowAngleAt(jump, crouch, { id: other, rank: 0 })).toBeLessThan(0.4);
    expect(crouch).toBeLessThan(top);
    // alle gleichzeitig, ohne Sprung bei den anderen Fassungen
    expect(bowJumpAt(jump, top)).toBe(bowJumpAt({ ...jump, order: [...jump.order].reverse() }, top));
    for (const bow of BOW_STYLES.filter((b) => b !== "sprung")) expect(bowJumpAt(as(bow), top)).toBe(0);
    // gelandet, wenn die Reihe die Hände hochreißt; vor dem letzten Takt am Boden
    expect(bowJumpAt(jump, end - 0.75 * base.beatMs)).toBe(0);
    expect(bowJumpAt(jump, end - base.barMs - 10)).toBe(0);
  });
});
