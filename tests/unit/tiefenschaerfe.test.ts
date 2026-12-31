import { describe, expect, it } from "vitest";
import { cameraAt, fitAspect, PUBLIKUM_CAM } from "@/lib/dance/evaluate";
import type { Cam } from "@/lib/dance/typen";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { PRESETS, qualities } from "@/lib/stage/quality";
import { forcedSchaerfe, schaerfeAus, unschaerfeBei } from "@/lib/stage/tiefenschaerfe";

const NAH: Cam = { pos: [0, 1.55, 2.3], target: [0, 1.42, 0], fov: 36 };
const HANDY: Cam = { pos: [-3.2, 1.9, 10.6], target: [0, 1.1, 0], fov: 30 };
const UEBER_KOPF: Cam = { pos: [0.4, 0.9, 9.2], target: [0, 1.1, 0], fov: 30 };
const KRAN: Cam = { pos: [0, 4.6, 12], target: [0, 0.62, 0], fov: 24 };

describe("Tiefenschärfe", () => {
  it("nah: die Figur bleibt scharf, dahinter immer unschärfer; weit: alles scharf", () => {
    const s = schaerfeAus(NAH, 1.6);
    expect(unschaerfeBei(s, 2.3)).toBe(0);
    expect(unschaerfeBei(s, 2.8)).toBe(0);
    expect(unschaerfeBei(s, 4.5)).toBeGreaterThan(0.003);
    expect(unschaerfeBei(s, 8)).toBeGreaterThan(unschaerfeBei(s, 4.5));
    expect(unschaerfeBei(s, 1000)).toBeLessThan(0.03);
    expect(schaerfeAus(KRAN, 1.6).radius).toBe(0);
  });

  it("wächst bei einer Fahrt auf den Sänger gleichmäßig, ohne Sprung", () => {
    let vorher = 0;
    for (let z = 7; z >= 2.3; z -= 0.05) {
      const { radius } = schaerfeAus({ ...NAH, pos: [0, 1.55, z] }, 1.6);
      expect(radius).toBeGreaterThanOrEqual(vorher);
      expect(radius - vorher).toBeLessThan(0.0008);
      vorher = radius;
    }
    expect(vorher).toBeGreaterThan(0.015);
  });

  it("hochkant steht die Kamera weiter weg: gleiche Stärke im Verhältnis zur Bildbreite", () => {
    const { cam } = fitAspect(NAH, 0.6);
    const quer = schaerfeAus(NAH, 1.6);
    expect(schaerfeAus(cam, 0.6).radius / 0.6).toBeCloseTo(quer.radius / 1.6, 2);
    expect(schaerfeAus(cam, 0.6).radius).toBeGreaterThan(0);
  });

  // von oben auf den Kreis in der Menge (lib/dance/evaluate.ts)
  const MOSHKREIS: Cam = { pos: [-4.8, 5, 14.6], target: [-2.1, -0.6, 6.2], fov: 48 };

  it("mitten in der Menge verschwimmt, was dicht vor der Linse ist, die Bühne bleibt scharf", () => {
    for (const cam of [HANDY, UEBER_KOPF]) {
      const s = schaerfeAus(cam, 1.6);
      expect(s.vorn).toBe(true);
      const weg = Math.hypot(...([0, 1, 2] as const).map((i) => cam.target[i] - cam.pos[i]));
      expect(unschaerfeBei(s, 2.4)).toBeGreaterThan(0.02);
      expect(unschaerfeBei(s, 4.5)).toBeLessThan(unschaerfeBei(s, 3.5));
      for (const m of [weg - 2, weg, 1000]) expect(unschaerfeBei(s, m)).toBe(0);
    }
    // über den Köpfen, vor der Menge, und wenn die Menge selbst das Bild ist
    const scharf: Cam[] = [{ ...HANDY, pos: [-3.2, 4.5, 10.6] }, { ...UEBER_KOPF, pos: [0, 1.3, 6] }, PUBLIKUM_CAM, MOSHKREIS];
    for (const cam of scharf) expect(schaerfeAus(cam, 1.6).radius).toBe(0);
    // Handkamera vor der ersten Reihe: nur die gezeichneten Arme
    const fan: Cam = { pos: [1.1, 0.6, 5.7], target: [0, 1.4, 0], fov: 32 };
    expect(schaerfeAus(fan, 1.6).radius).toBe(0);
    expect(unschaerfeBei(schaerfeAus(fan, 1.6, true), 1.5)).toBeGreaterThan(0.02);
  });

  it("Kranfahrt aus der Menge nach oben: der Vordergrund wird ohne Sprung scharf", () => {
    let vorher = schaerfeAus(HANDY, 1.6).radius;
    for (let y = 1.9; y < 3.5; y += 0.02) {
      const { radius } = schaerfeAus({ ...HANDY, pos: [-3.2, y, 10.6] }, 1.6);
      expect(radius).toBeLessThanOrEqual(vorher + 1e-9);
      expect(vorher - radius).toBeLessThan(0.0025);
      vorher = radius;
    }
    expect(vorher).toBe(0);
  });

  it("im Demo-Song nur in einem Teil der Zeit", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const zeiten = Array.from({ length: 800 }, (_, i) => i * 250);
    const an = zeiten.filter((t) => schaerfeAus(cameraAt(c, t, [0, 0]), 1.6).radius > 0).length / zeiten.length;
    expect(an).toBeGreaterThan(0.1);
    expect(an).toBeLessThan(0.6);
  });

  it("nur in „hoch“; ?schaerfe= schaltet zum Vergleichen um", () => {
    expect(qualities.filter((q) => PRESETS[q].tiefenschaerfe)).toEqual(["hoch"]);
    expect(forcedSchaerfe("?schaerfe=0")).toBe(false);
    expect(forcedSchaerfe("?schaerfe=1")).toBe(true);
    expect(forcedSchaerfe("?demo=neonlicht")).toBeNull();
  });
});
