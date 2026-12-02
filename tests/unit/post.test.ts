import { describe, expect, it } from "vitest";
import { CUT_ABERRATION, CUT_DECAY_MS, cutAberration, GRAIN_FPS, grainSeed, shotOf } from "@/lib/stage/post";

describe("Bildnachbearbeitung (lib/stage/post.ts)", () => {
  it("Filmkorn: aus der Songzeit, 24 Bilder je Sekunde, gleiche Zeit → gleiches Korn", () => {
    const frame = 1000 / GRAIN_FPS;
    expect(grainSeed(1000)).toBe(grainSeed(1000));
    expect(grainSeed(1000)).toBe(grainSeed(1000 + frame * 0.5));
    expect(grainSeed(1000)).not.toBe(grainSeed(1000 + frame * 1.01));
    expect(grainSeed(-50)).toBe(grainSeed(0));
  });

  it("Farbversatz nur im Moment des Schnitts, klingt schnell ab", () => {
    expect(cutAberration(null)).toBe(0);
    expect(cutAberration(-10)).toBe(0);
    expect(cutAberration(0)).toBeCloseTo(CUT_ABERRATION);
    expect(cutAberration(CUT_DECAY_MS)).toBeCloseTo(CUT_ABERRATION / Math.E);
    expect(cutAberration(1000)).toBe(0);
  });

  it("Drehbühne ist kein Schnitt: nur die Einstellung zählt", () => {
    expect(shotOf("nah+drehbuehne")).toBe("nah");
    expect(shotOf("totale")).toBe("totale");
    expect(shotOf(undefined)).toBe("");
  });
});
