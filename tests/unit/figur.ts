import { readFileSync } from "node:fs";
import { Object3D } from "three";

/** Skelett einer eingecheckten Figur (avatars/*.glb) als Knochenbaum laden, ohne Gitter */
export function loadFigure(file: string) {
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
