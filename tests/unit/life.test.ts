import { describe, expect, it } from "vitest";
import { BLINK_MS, blinkAt, breathAt, GAZE_MAX, gazeAt, lifeSeed, microAt } from "@/lib/dance/life";

const STEP = 10;
const minute = (f: (t: number) => number) => Array.from({ length: 60_000 / STEP }, (_, i) => f(i * STEP));

describe("Lebendigkeit der Figuren (lib/dance/life.ts)", () => {
  it("blinzeln: 9–25 Lidschläge pro Minute, jeder ~150 ms, je Figur zu anderen Zeiten", () => {
    for (const id of ["sol-groove", "aurora-synth", "mann-arbeiter", "frau-hexe"]) {
      const seed = lifeSeed(id);
      const v = minute((t) => blinkAt(seed, 120_000 + t));
      let blinks = 0;
      let longest = 0;
      let run = 0;
      v.forEach((x, i) => {
        if (x > 0 && (i === 0 || v[i - 1] === 0)) blinks++;
        run = x > 0 ? run + STEP : 0;
        longest = Math.max(longest, run);
      });
      expect(blinks, id).toBeGreaterThanOrEqual(9);
      expect(blinks, id).toBeLessThanOrEqual(25);
      expect(longest, id).toBeLessThanOrEqual(BLINK_MS + STEP);
      expect(Math.max(...v), id).toBeGreaterThan(0.9); // die Augen gehen ganz zu
    }
    const a = minute((t) => blinkAt(lifeSeed("sol-groove"), t));
    const b = minute((t) => blinkAt(lifeSeed("aurora-synth"), t));
    expect(a).not.toEqual(b);
    expect(blinkAt(0.3, 12_345)).toBe(blinkAt(0.3, 12_345));
  });

  it("atmen: 14–28 Atemzüge pro Minute, schneller mit Energie", () => {
    const rate = (energy: number) => {
      const v = minute((t) => breathAt(0.4, t, energy));
      return v.filter((x, i) => i > 0 && v[i - 1]! < 0.5 && x >= 0.5).length;
    };
    expect(rate(0)).toBeGreaterThanOrEqual(14);
    expect(rate(0)).toBeLessThanOrEqual(19);
    expect(rate(1)).toBeGreaterThan(rate(0));
    expect(rate(1)).toBeLessThanOrEqual(29);
  });

  it("Mikrobewegungen bleiben klein und werden bei Energie kleiner", () => {
    const peak = (energy: number) =>
      Math.max(...minute((t) => Math.max(...Object.values(microAt(0.7, t, energy)).map(Math.abs))));
    expect(peak(0)).toBeLessThan(0.13);
    expect(peak(0)).toBeGreaterThan(0.03);
    expect(peak(1)).toBeLessThan(peak(0));
  });

  it("Blick zum Lead: höchstens GAZE_MAX, im Mittel etwa die Hälfte der Zeit hingewandt", () => {
    const v = minute((t) => gazeAt(0.2, t, 1.2));
    expect(Math.max(...v)).toBeLessThanOrEqual(GAZE_MAX);
    const looking = v.filter((x) => x > GAZE_MAX * 0.8).length / v.length;
    expect(looking).toBeGreaterThan(0.2);
    expect(looking).toBeLessThan(0.8);
    expect(gazeAt(0.2, 5000, -2)).toBeGreaterThanOrEqual(-GAZE_MAX);
  });
});
