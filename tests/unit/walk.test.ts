import { describe, expect, it } from "vitest";
import { runwayDistance, runwayPoint } from "@/lib/stage/staging";
import { walkTime, WALK_CLIP_METERS, WALK_CLIP_SECONDS } from "@/lib/dance/evaluate";

describe("Gehen ohne Rutschen", () => {
  it("Laufsteg: Weg entlang des Pfads stimmt mit den Punkten überein", () => {
    const from: [number, number] = [1.6, 0.4];
    let walked = 0;
    let prev = runwayPoint(from, 0);
    for (let i = 1; i <= 200; i++) {
      const p = runwayPoint(from, i / 200);
      walked += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      prev = p;
      expect(runwayDistance(from, i / 200)).toBeCloseTo(walked, 6);
    }
  });
  it("Clipzeit aus dem Weg: ein Clip-Durchlauf je WALK_CLIP_METERS", () => {
    expect(walkTime(WALK_CLIP_METERS)).toBeCloseTo(WALK_CLIP_SECONDS);
    expect(walkTime(0)).toBe(0);
    expect(walkTime(-1)).toBe(0);
  });
});
