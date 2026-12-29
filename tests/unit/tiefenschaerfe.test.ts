import { describe, expect, it } from "vitest";
import { cameraAt, fitAspect, type Cam } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { PRESETS, qualities } from "@/lib/stage/quality";
import { forcedSchaerfe, schaerfeAus, unschaerfeBei } from "@/lib/stage/tiefenschaerfe";

const NAH: Cam = { pos: [0, 1.55, 2.3], target: [0, 1.42, 0], fov: 36 };
const TOTALE: Cam = { pos: [0, 2.2, 10.2], target: [0, 0.62, 0], fov: 24 };

describe("Tiefenschärfe", () => {
  it("nah: die Figur bleibt scharf, dahinter immer unschärfer; weit: alles scharf", () => {
    const s = schaerfeAus(NAH, 1.6);
    expect(unschaerfeBei(s, 2.3)).toBe(0);
    expect(unschaerfeBei(s, 2.8)).toBe(0);
    expect(unschaerfeBei(s, 4.5)).toBeGreaterThan(0.003);
    expect(unschaerfeBei(s, 8)).toBeGreaterThan(unschaerfeBei(s, 4.5));
    expect(unschaerfeBei(s, 1000)).toBeLessThan(0.03);
    expect(schaerfeAus(TOTALE, 1.6).radius).toBe(0);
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
