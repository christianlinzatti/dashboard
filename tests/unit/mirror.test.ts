import { describe, expect, it } from "vitest";
import {
  AnimationClip,
  AnimationMixer,
  Euler,
  Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from "three";
import { readFileSync } from "node:fs";
import { mirrorClip, mirrorName, mirrorSkeleton, type MirrorBone } from "@/lib/dance/mirror";
import { unpackClip, type PackedClip } from "@/lib/dance/clip-pack";

/**
 * Künstliches Skelett: Knochen liegen spiegelbildlich (Weltpositionen), haben aber beliebige, links und rechts
 * verschiedene lokale Achsen – wie die echten Figuren. Unter einer gedrehten „Armature“.
 */
type Spec = { name: string; parent: string | null; pos: [number, number, number]; rot: [number, number, number] };
const SPECS: Spec[] = [
  { name: "Hips", parent: null, pos: [0, 1, 0], rot: [0.3, 0.2, -0.1] },
  { name: "Spine", parent: "Hips", pos: [0, 1.3, 0], rot: [-0.4, 0.1, 0.5] },
  { name: "Head", parent: "Spine", pos: [0, 1.7, 0.05], rot: [1.1, -0.3, 0.2] },
  { name: "LeftArm", parent: "Spine", pos: [0.2, 1.45, 0], rot: [0.2, 1.4, -0.7] },
  { name: "LeftForeArm", parent: "LeftArm", pos: [0.45, 1.4, 0.05], rot: [-1.2, 0.4, 0.9] },
  { name: "LeftHand", parent: "LeftForeArm", pos: [0.7, 1.35, 0.15], rot: [0.5, 0.5, 0.5] },
  { name: "RightArm", parent: "Spine", pos: [-0.2, 1.45, 0], rot: [2.1, -0.6, 0.3] },
  { name: "RightForeArm", parent: "RightArm", pos: [-0.45, 1.4, 0.05], rot: [0.1, -1.3, 2.2] },
  { name: "RightHand", parent: "RightForeArm", pos: [-0.7, 1.35, 0.15], rot: [-0.9, 0.2, -0.4] },
];
const ARMATURE = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));

function build() {
  const model = new Object3D();
  const armature = new Object3D();
  armature.quaternion.copy(ARMATURE);
  model.add(armature);
  const nodes = new Map<string, Object3D>();
  const world = new Map<string, { p: Vector3; q: Quaternion }>();
  world.set("", { p: new Vector3(), q: ARMATURE.clone() });
  for (const s of SPECS) {
    const o = new Object3D();
    o.name = s.name;
    const parentWorld = world.get(s.parent ?? "")!;
    const wq = new Quaternion().setFromEuler(new Euler(...s.rot));
    const wp = new Vector3(...s.pos);
    const inv = parentWorld.q.clone().invert();
    o.quaternion.copy(inv.clone().multiply(wq));
    o.position.copy(wp.clone().sub(parentWorld.p).applyQuaternion(inv));
    world.set(s.name, { p: wp, q: wq });
    (s.parent ? nodes.get(s.parent)! : armature).add(o);
    nodes.set(s.name, o);
  }
  const bones: MirrorBone[] = SPECS.map((s) => ({ name: s.name, parent: s.parent, rest: nodes.get(s.name)!.quaternion.clone() }));
  return { model, nodes, bones };
}

/** Ein Tanz-Clip: Arme, Kopf und Hüfte bewegen sich unsymmetrisch, die Hüfte wandert nach links */
function dance(bones: MirrorBone[]) {
  const times = [0, 0.5, 1];
  const wiggle = (b: MirrorBone, k: number) =>
    b.rest.clone().multiply(new Quaternion().setFromEuler(new Euler(0.4 * k * (b.name.length % 3), -0.3 * k, 0.7 * k)));
  const tracks = bones
    .filter((b) => b.name !== "RightHand") // ein Knochen ohne Spur: das Gegenstück bewegt sich trotzdem
    .map(
      (b) =>
        new QuaternionKeyframeTrack(
          `${b.name}.quaternion`,
          times,
          times.flatMap((t) => wiggle(b, t).toArray()),
        ),
    );
  const hips = new VectorKeyframeTrack("Hips.position", times, [0, 0, 1, 0.3, 0.1, 1, 0.5, -0.2, 1.1]);
  return new AnimationClip("tanz", 1, [...tracks, hips]);
}

function pose(clip: AnimationClip, t: number) {
  const { model, nodes } = build();
  const mixer = new AnimationMixer(model);
  mixer.clipAction(clip).play();
  mixer.setTime(t);
  model.updateMatrixWorld(true);
  return new Map(
    [...nodes].map(([n, o]) => [n, { p: o.getWorldPosition(new Vector3()), q: o.getWorldQuaternion(new Quaternion()) }]),
  );
}

describe("Spiegel-Clips (Gruppenmuster Paare, lib/dance/mirror.ts)", () => {
  it("Gegenstücke: Left ↔ Right, _l ↔ _r, .L ↔ .R – Mitte bleibt", () => {
    expect(mirrorName("LeftForeArm")).toBe("RightForeArm");
    expect(mirrorName("RightUpLeg")).toBe("LeftUpLeg");
    expect(mirrorName("upperarm_l")).toBe("upperarm_r");
    expect(mirrorName("thigh_r")).toBe("thigh_l");
    expect(mirrorName("hand.L")).toBe("hand.R");
    expect(mirrorName("Spine")).toBe("Spine");
    expect(mirrorName("Hips")).toBe("Hips");
  });

  it("jede Gelenkposition liegt spiegelbildlich zu der ihres Gegenstücks im Original – zu jeder Zeit", () => {
    const { bones } = build();
    const clip = dance(bones);
    const mirrored = mirrorClip(clip, bones, ARMATURE);
    for (const t of [0, 0.25, 0.5, 0.8]) {
      const a = pose(clip, t);
      const b = pose(mirrored, t);
      for (const s of SPECS) {
        const orig = a.get(mirrorName(s.name))!.p;
        const mir = b.get(s.name)!.p;
        expect(mir.x).toBeCloseTo(-orig.x, 4);
        expect(mir.y).toBeCloseTo(orig.y, 4);
        expect(mir.z).toBeCloseTo(orig.z, 4);
      }
    }
  });

  it("auch die Drehung um die eigene Achse ist gespiegelt (nicht nur die Richtung der Knochen)", () => {
    const { bones } = build();
    const clip = dance(bones);
    const a = pose(clip, 0.6);
    const b = pose(mirrorClip(clip, bones, ARMATURE), 0.6);
    // ein Punkt neben dem Handgelenk (in den lokalen Achsen der Hand) landet spiegelbildlich
    const restOf = (n: string) => new Quaternion().setFromEuler(new Euler(...SPECS.find((s) => s.name === n)!.rot));
    for (const side of ["LeftHand", "RightHand"]) {
      const twin = mirrorName(side);
      const offset = new Vector3(0.05, 0.02, 0.08);
      const orig = offset.clone().applyQuaternion(restOf(twin).invert()).applyQuaternion(a.get(twin)!.q);
      const local = orig.clone().setX(-orig.x);
      const mir = offset.clone().setX(-offset.x).applyQuaternion(restOf(side).invert()).applyQuaternion(b.get(side)!.q);
      expect(mir.distanceTo(local)).toBeLessThan(1e-4);
    }
  });

  it("die Ruhehaltung bleibt die Ruhehaltung; Länge und Name bleiben erkennbar", () => {
    const { bones, nodes } = build();
    const still = new AnimationClip(
      "still",
      1,
      bones.map((b) => new QuaternionKeyframeTrack(`${b.name}.quaternion`, [0, 1], [...b.rest.toArray(), ...b.rest.toArray()])),
    );
    const m = mirrorClip(still, bones, ARMATURE);
    expect(m.duration).toBe(1);
    expect(m.name).toBe("still:gespiegelt");
    for (const tr of m.tracks) {
      const n = tr.name.split(".")[0]!;
      const q = new Quaternion().fromArray(tr.values, 0);
      expect(Math.abs(q.dot(nodes.get(n)!.quaternion))).toBeCloseTo(1, 5);
    }
  });
});

describe("Spiegel-Clips an einer echten Figur (Skelett aus der GLB, Tanz aus public/animations)", () => {
  /** Knoten-Baum einer GLB als Object3D (Ruhehaltung), Knochen = Gelenke der Haut */
  function loadFigure(file: string) {
    const b = readFileSync(file);
    const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
      nodes: { name?: string; children?: number[]; rotation?: number[]; translation?: number[]; scale?: number[] }[];
      scenes: { nodes: number[] }[];
      skins?: { joints: number[] }[];
    };
    const objs = gltf.nodes.map((n) => {
      const o = new Object3D();
      o.name = n.name ?? "";
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.translation) o.position.fromArray(n.translation);
      if (n.scale) o.scale.fromArray(n.scale);
      return o;
    });
    gltf.nodes.forEach((n, i) => n.children?.forEach((c) => objs[i]!.add(objs[c]!)));
    const model = new Object3D();
    for (const i of gltf.scenes[0]!.nodes) model.add(objs[i]!);
    const joints = [...new Set((gltf.skins ?? []).flatMap((s) => s.joints))].map((i) => objs[i]!);
    return { model, joints };
  }
  const FIGURE = "avatars/atlas-prism.glb"; // eingecheckt; public/avatars/ entsteht erst beim Build
  const clip = unpackClip(JSON.parse(readFileSync("public/animations/Mixamo_HipHop.json", "utf8")) as PackedClip);

  function posed(c: AnimationClip, t: number) {
    const { model, joints } = loadFigure(FIGURE);
    const mixer = new AnimationMixer(model);
    mixer.clipAction(c).play();
    mixer.setTime(t);
    model.updateMatrixWorld(true);
    return new Map(joints.map((j) => [j.name, j.getWorldPosition(new Vector3())]));
  }

  it("Hände, Füße und Kopf landen spiegelbildlich zu ihren Gegenstücken (Abweichung wie in der Ruhehaltung)", () => {
    const { model, joints } = loadFigure(FIGURE);
    const sk = mirrorSkeleton(
      model,
      joints.map((j) => ({ bone: j, rest: j.quaternion.clone() })),
    );
    expect(sk.bones.length).toBeGreaterThan(15);
    const mirrored = mirrorClip(clip, sk.bones, sk.base);
    // wie unsymmetrisch ist die Figur schon in Ruhe?
    model.updateMatrixWorld(true);
    const restPos = new Map(joints.map((j) => [j.name, j.getWorldPosition(new Vector3())]));
    const gap = (a: Map<string, Vector3>, b: Map<string, Vector3>, n: string) => {
      const p = a.get(mirrorName(n))!;
      return b.get(n)!.distanceTo(new Vector3(-p.x, p.y, p.z));
    };
    const ends = ["LeftHand", "RightHand", "LeftFoot", "RightFoot", "Head", "LeftForeArm", "RightLeg"];
    for (const t of [0.4, 1.3, 2.2]) {
      const a = posed(clip, t);
      const b = posed(mirrored, t);
      for (const n of ends) {
        expect(a.has(n)).toBe(true);
        expect(gap(a, b, n)).toBeLessThan(gap(restPos, restPos, n) + 0.01);
      }
      // und der Clip bewegt sich wirklich (sonst prüft der Test nichts)
      expect(a.get("LeftHand")!.distanceTo(restPos.get("LeftHand")!)).toBeGreaterThan(0.02);
    }
  });
});
