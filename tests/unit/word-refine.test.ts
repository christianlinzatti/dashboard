import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyRefinements,
  blendStarts,
  goodEnough,
  loadRefinements,
  refineStarts,
  saveRefinement,
  SyllableOnsets,
} from "@/lib/lyrics/word-refine";

const words = [
  { startMs: 1000, endMs: 1300, text: "Ich" },
  { startMs: 1400, endMs: 1700, text: "seh" },
  { startMs: 1800, endMs: 2100, text: "das" },
  { startMs: 2200, endMs: 2600, text: "Licht" },
];

describe("Wort-Timings verfeinern", () => {
  it("Silben-Einsätze: deutlicher Anstieg, nicht zu dicht", () => {
    const d = new SyllableOnsets();
    const hits = [
      [0.05, 0],
      [0.4, 20],
      [0.3, 60],
      [0.45, 100], // zu dicht am vorigen
      [0.2, 200],
      [0.5, 260],
    ]
      .filter(([l, t]) => d.push(l!, t!))
      .map(([, t]) => t);
    expect(hits).toEqual([20, 260]);
  });

  it("Wortanfänge rücken zu nahen Einsätzen, erstes Wort und Reihenfolge bleiben", () => {
    const r = refineStarts(words, [990, 1530, 1790, 2500, 9000]);
    expect(r.starts).toEqual([1000, 1530, 1790, 2200]); // 2500 liegt zu weit weg
    expect(r.matched).toBe(2);
    expect(goodEnough(r.matched, words.length)).toBe(true);
    expect(goodEnough(1, words.length)).toBe(false);
  });

  it("Mitteln mit der gemerkten Messung; anwenden nur, wenn es passt", () => {
    expect(blendStarts([1000, 1500], [1000, 1600])).toEqual([1000, 1550]);
    expect(blendStarts([1, 2, 3], [4, 5])).toEqual([4, 5]);
    const line = { startMs: 1000, endMs: 2600, text: "Ich seh das Licht", words };
    const [out] = applyRefinements([line], { 0: [1000, 1530, 1790, 2200] });
    expect(out!.words!.map((w) => w.startMs)).toEqual([1000, 1530, 1790, 2200]);
    expect(out!.words![1]!.endMs).toBeLessThanOrEqual(1790 - 30);
    // falsche Länge oder Reihenfolge → unverändert
    expect(applyRefinements([line], { 0: [1000, 1500] })[0]).toBe(line);
    expect(applyRefinements([line], { 0: [1000, 1800, 1700, 2200] })[0]).toBe(line);
  });

  describe("Speicher", () => {
    beforeEach(() => {
      const data = new Map<string, string>();
      vi.stubGlobal("localStorage", {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
        clear: () => data.clear(),
      });
    });
    it("je Song und Zeile, gemittelt, höchstens 40 Songs", () => {
      saveRefinement("t1", 2, [1000, 1500], 1);
      saveRefinement("t1", 2, [1000, 1600], 2);
      expect(loadRefinements("t1")).toEqual({ 2: [1000, 1550] });
      for (let i = 0; i < 45; i++) saveRefinement(`s${i}`, 0, [1], 10 + i);
      expect(loadRefinements("t1")).toEqual({});
      expect(loadRefinements("s44")).toEqual({ 0: [1] });
    });
  });
});
