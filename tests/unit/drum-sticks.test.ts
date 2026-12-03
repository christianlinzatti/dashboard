import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { drumHits, drumSticks, KIT, strikePoint } from "@/lib/stage/musicians";

const c = planChoreography(fixtures.neonlicht!, 124);
const beat = c.beatMs;
// Refrain-Phrase mit Energie, ein Takt nach Beginn (kein Crash, kein Fill)
const p = c.phrases.find((x) => x.section === "chorus" && x.energy >= 1 && x.endMs - x.startMs >= 4 * c.barMs)!;
const bar = Math.ceil(p.startMs / c.barMs) * c.barMs + c.barMs;

describe("Schlagzeug: Stöcke treffen die Felle", () => {
  it("linke Hand: auf 2 und 4 liegt die Spitze auf der Snare – genau wenn die Snare aufleuchtet", () => {
    for (const b of [1, 3]) {
      const t = bar + b * beat;
      const s = drumSticks(c, t).links;
      expect(s.lift).toBeCloseTo(0, 6);
      expect(s.at).toEqual(strikePoint("snare"));
      expect(drumHits(c, t).snare).toBeCloseTo(1, 6);
    }
    // dazwischen ausgeholt
    expect(drumSticks(c, bar + 2 * beat).links.lift).toBeGreaterThan(0.5);
  });

  it("rechte Hand: Achtel auf dem Ride, dazwischen kurz ausgeholt", () => {
    for (const k of [0, 1, 2, 3]) {
      const s = drumSticks(c, bar + (k * beat) / 2).rechts;
      expect(s.lift).toBeCloseTo(0, 6);
      expect(s.at).toEqual(strikePoint("ride"));
    }
    const mid = drumSticks(c, bar + beat / 4).rechts.lift;
    expect(mid).toBeGreaterThan(0.2);
    // Achtel holen weniger weit aus als die Viertelpausen der linken Hand
    expect(mid).toBeLessThan(drumSticks(c, bar + 2 * beat).links.lift);
  });

  it("Crash zu Beginn der Phrase, Fill über die Toms in den letzten zwei Schlägen", () => {
    const n16 = beat / 4;
    const first = Math.ceil(p.startMs / n16) * n16;
    expect(drumSticks(c, first).links).toEqual({ at: strikePoint("crash"), lift: 0 });
    const pieces = new Set<string>();
    for (let t = Math.ceil((p.endMs - 2 * beat) / n16) * n16; t < p.endMs; t += n16) {
      const s = drumSticks(c, t);
      for (const hand of [s.links, s.rechts])
        if (hand.lift < 1e-6)
          for (const piece of ["tom1", "tom2", "floor", "snare"] as const)
            if (hand.at.every((v, i) => Math.abs(v - strikePoint(piece)[i]!) < 1e-9)) pieces.add(piece);
    }
    expect(pieces.has("tom1")).toBe(true);
    expect(pieces.has("floor")).toBe(true);
  });

  it("Schlagpunkte liegen auf den Fellen des Kits, gleich gerechnet bei gleicher Zeit", () => {
    const [x, y, z] = strikePoint("snare");
    expect(y).toBeCloseTo(KIT.snare.y + KIT.snare.h / 2, 9);
    expect(Math.hypot(x - KIT.snare.x, z - KIT.snare.z)).toBeLessThan(KIT.snare.r);
    expect(drumSticks(c, bar + 123)).toEqual(drumSticks(c, bar + 123));
  });
});
