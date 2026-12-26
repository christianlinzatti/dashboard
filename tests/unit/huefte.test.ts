import { AnimationClip, Object3D, QuaternionKeyframeTrack, VectorKeyframeTrack } from "three";
import { describe, expect, it } from "vitest";
import { fuerHuefte, huefteVon } from "@/lib/dance/huefte";

/** Hüfte auf `y`, Fußgelenk 0,08 m über dem Boden */
function figur(y: number) {
  const model = new Object3D();
  const hips = new Object3D();
  const fuss = new Object3D();
  hips.name = "Hips";
  fuss.name = "LeftFoot";
  hips.position.y = y;
  fuss.position.y = 0.08 - y;
  model.scale.setScalar(1.3);
  model.add(hips.add(fuss));
  return model;
}
const clip = new AnimationClip("Tanz", 1, [
  new QuaternionKeyframeTrack("Hips.quaternion", [0], [0, 0, 0, 1]),
  new VectorKeyframeTrack("Hips.position", [0, 1], [0, 0.96, 0, 0.1, 0.52, -0.2]),
]);

describe("Hüfthöhe nachgeladener Tänze", () => {
  it("kurze Beine: die Hüfte sinkt mit, tiefe Stellen bleiben im selben Verhältnis", () => {
    const h = huefteVon(figur(0.52))!;
    expect(h.y).toBeCloseTo(0.52);
    expect(h.fuss).toBeCloseTo(0.08);
    const v = [...fuerHuefte(clip, h).tracks[1]!.values];
    [0, 0.52, 0, 0.05, 0.3, -0.1].forEach((soll, i) => expect(v[i]).toBeCloseTo(soll, 5));
    // das Original bleibt für die anderen Figuren unberührt
    expect(clip.tracks[1]!.values[1]).toBeCloseTo(0.96);
  });

  it("Figuren mit normalen Beinen bekommen den Tanz, wie er ist", () => {
    expect(fuerHuefte(clip, huefteVon(figur(0.96)))).toBe(clip);
    expect(fuerHuefte(clip, huefteVon(new Object3D()))).toBe(clip);
  });
});
