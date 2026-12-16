import { describe, expect, it } from "vitest";
import { AnimationClip, AnimationMixer, Bone, Group, QuaternionKeyframeTrack, VectorKeyframeTrack } from "three";
import { forceMixerApply } from "@/lib/dance/mixer";

/** Wie Avatar.tsx: vor jedem Bild Ruhehaltung, dann Mixer bei stehender Zeit */
function frames(force: boolean) {
  const root = new Group();
  const bone = new Bone();
  bone.name = "arm";
  root.add(bone);
  const clip = new AnimationClip("wink", 1, [
    new VectorKeyframeTrack("arm.position", [0, 1], [0, 1, 0, 0, 2, 0]),
    new QuaternionKeyframeTrack("arm.quaternion", [0, 1], [0, 0, 0, 1, 0, 0, 0.7071, 0.7071]),
  ]);
  const mixer = new AnimationMixer(root);
  const a = mixer.clipAction(clip);
  a.play();
  const ys: number[] = [];
  for (let i = 0; i < 4; i++) {
    bone.position.set(0, 0, 0);
    bone.quaternion.identity();
    a.setEffectiveWeight(1);
    a.time = 0.5;
    if (force) forceMixerApply(mixer);
    mixer.update(0);
    ys.push(bone.position.y);
  }
  return { ys, q: bone.quaternion.z };
}

describe("Mixer bei stehender Zeit", () => {
  it("ohne Nachhilfe fällt die Figur ab dem dritten Bild in die Ruhehaltung (Verhalten von three)", () => {
    expect(frames(false).ys.slice(2)).toEqual([0, 0]);
  });
  it("findet die internen Felder von three (sonst stiller Rückfall in den Fehler nach einem Update)", () => {
    const mixer = new AnimationMixer(new Group()) as unknown as { _bindings: unknown; _accuIndex: unknown };
    expect(Array.isArray(mixer._bindings)).toBe(true);
    expect(typeof mixer._accuIndex).toBe("number");
  });
  it("forceMixerApply hält die Pose in jedem Bild", () => {
    const r = frames(true);
    for (const y of r.ys) expect(y).toBeCloseTo(1.5, 5);
    expect(r.q).toBeGreaterThan(0.3);
  });
});
