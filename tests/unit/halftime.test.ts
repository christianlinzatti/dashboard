import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { layersAt } from "@/lib/dance/evaluate";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { grooveAt } from "@/lib/stage/groove";
import { clipBeatAt, isHalftime, moveParts } from "@/lib/dance/bewegung";

// Neonlicht tanzt die Bridge als Solo (die Crew hält still, kein Halftime) – ein Song mit getanzter Bridge
const songs = Array.from({ length: 40 }, (_, i) => planChoreography({ ...neonlicht, trackKey: `halftime-${i}` }, 124));
const c = songs.find((s) => s.phrases.some((p) => p.section === "bridge" && p.moment !== "solo"))!;
const bridge = c.phrases.find((p) => p.section === "bridge" && p.moment !== "solo")!;
const beat = c.beatMs;

describe("Halftime in der Bridge (KONZEPT Stufe 19, neue Gruppenmuster)", () => {
  it("getanzte Bridge: alle Clips halb so schnell – Solo-Bridge und alle anderen Abschnitte nicht", () => {
    expect(c).toBeDefined();
    for (const s of songs)
      for (const p of s.phrases) {
        const want = p.section === "bridge" && p.moment !== "solo";
        expect(isHalftime(p)).toBe(want);
        // im Kontrast tanzt nur die Crew halb so schnell (tests/unit/contrast.test.ts)
        for (const [id, m] of Object.entries(p.moves))
          for (const { part } of moveParts(m, p.startMs, p.endMs))
            expect(!!part.half).toBe(want || (p.moment === "kontrast" && id !== s.order[0]));
      }
    expect(isHalftime(planChoreography(neonlicht, 124).phrases.find((p) => p.section === "bridge")!)).toBe(false);
  });

  it("der Clip läuft im Raster halb so schnell: ein Clip-Schlag je zwei Song-Schläge", () => {
    const m = { clipStartMs: 1000, offsetBeats: 3 };
    expect(clipBeatAt(m, 1000 + 4 * 500, 1)).toBe(7);
    expect(clipBeatAt({ ...m, half: true }, 1000 + 4 * 500, 1)).toBe(5);
    // in der Bridge: über zwei Schläge rückt die Clip-Zeit um einen Clip-Schlag (0,5 s) vor
    const id = c.order[0]!;
    const t = bridge.startMs + 4 * beat;
    const a = layersAt(c, id, t).at(-1)!;
    const b = layersAt(c, id, t + 2 * beat).at(-1)!;
    expect(a.clip).toBe(b.clip);
    expect(b.time - a.time).toBeCloseTo(0.5, 6);
  });

  it("Wechsel an den Grenzen: kein Clip läuft mit voller Geschwindigkeit in die Bridge oder halb hinaus weiter", () => {
    const i = c.phrases.indexOf(bridge);
    for (const id of c.order) {
      expect(bridge.moves[id]!.clipStartMs).toBe(bridge.startMs);
      const next = c.phrases[i + 1];
      if (next && !isHalftime(next)) expect(next.moves[id]!.half).toBeUndefined();
    }
  });

  it("Groove im Halftime: Federn auf jedem zweiten Schlag, Wiegen über vier Schläge", () => {
    const on = Math.ceil(bridge.startMs / (2 * beat)) * 2 * beat + 4 * beat;
    const g0 = grooveAt(c, on + 1);
    const g1 = grooveAt(c, on + beat + 1);
    expect(g0.squash).toBeGreaterThan(0);
    // einen Schlag später noch nicht neu eingefedert
    expect(g1.squash).toBeLessThan(g0.squash / 2);
    expect(grooveAt(c, on + 2 * beat + 1).squash).toBeCloseTo(g0.squash, 6);
  });
});
