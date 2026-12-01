import { describe, expect, it } from "vitest";
import {
  Bone,
  BoxGeometry,
  BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Texture,
  Vector3,
  type BufferGeometry,
} from "three";
import { mergeRigidChildren, mergeSkinnedParts } from "@/lib/avatars/merge-parts";

/** Kleine Figur: zwei Knochen, Teile mit eigenem Material, alle am selben Skelett */
function figure() {
  const root = new Group();
  const hips = new Bone();
  hips.name = "Hips";
  const head = new Bone();
  head.name = "Head";
  head.position.y = 1;
  hips.add(head);
  root.add(hips);
  const skeleton = new Skeleton([hips, head]);
  const skinned = (geo: BufferGeometry, mat: MeshStandardMaterial, bone: 0 | 1, sk = skeleton) => {
    const n = geo.getAttribute("position").count;
    geo.setAttribute(
      "skinIndex",
      new BufferAttribute(
        new Uint16Array(n * 4).fill(0).map((_, i) => (i % 4 === 0 ? bone : 0)),
        4,
      ),
    );
    geo.setAttribute(
      "skinWeight",
      new BufferAttribute(
        new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)),
        4,
      ),
    );
    const m = new SkinnedMesh(geo, mat);
    root.add(m);
    m.bind(sk);
    return m;
  };
  return { root, skeleton, skinned, hips, head };
}

const colorAt = (geo: BufferGeometry, i: number) => {
  const c = geo.getAttribute("color");
  return [c.getX(i), c.getY(i), c.getZ(i)].map((v) => +v.toFixed(3));
};

describe("Figurenteile zur Laufzeit zusammenlegen (lib/avatars/merge-parts.ts)", () => {
  it("legt Anzug, Leuchtstreifen und Haut zu einem Teil zusammen – Farben, Rauheit und Leuchten je Eckpunkt", () => {
    const { root, skinned } = figure();
    const suit = new MeshStandardMaterial({ color: "#ff0000", roughness: 0.4, metalness: 0.2 });
    const trim = new MeshStandardMaterial({ color: "#00ff00", emissive: "#00ff00", emissiveIntensity: 2 });
    skinned(new BoxGeometry(), suit, 0);
    skinned(new BoxGeometry(), trim, 1);
    const r = mergeSkinnedParts(root);
    expect([r.before, r.after]).toEqual([2, 1]);
    const parts = root.children.filter((o) => (o as SkinnedMesh).isSkinnedMesh) as SkinnedMesh[];
    expect(parts).toHaveLength(1);
    const geo = parts[0]!.geometry;
    const n = new BoxGeometry().getAttribute("position").count;
    expect(geo.getAttribute("position").count).toBe(2 * n);
    expect(colorAt(geo, 0)).toEqual([1, 0, 0]);
    expect(colorAt(geo, n)).toEqual([0, 1, 0]);
    const rm = geo.getAttribute("_rm");
    expect([rm.getX(0), rm.getY(0)].map((v) => +v.toFixed(2))).toEqual([0.4, 0.2]);
    const em = geo.getAttribute("_em");
    expect(em.getY(n)).toBeCloseTo(2);
    expect(em.getY(0)).toBe(0);
    // Knochen bleiben erhalten: zweites Teil hängt am Kopf
    expect(geo.getAttribute("skinIndex").getX(n)).toBe(1);
    expect((parts[0]!.material as MeshStandardMaterial).vertexColors).toBe(true);
    // Indizes zeigen auf das zweite Teil
    expect(Math.max(...Array.from(geo.getIndex()!.array))).toBe(2 * n - 1);
  });

  it("übernimmt Werte aus bereits zusammengelegten Teilen (gemeinsames Figurenmaterial) unverändert", () => {
    const { root, skinned } = figure();
    const geo = new BoxGeometry();
    const n = geo.getAttribute("position").count;
    geo.setAttribute("color", new BufferAttribute(new Float32Array(n * 3).fill(0.5), 3));
    geo.setAttribute("_rm", new BufferAttribute(new Float32Array(n * 2).fill(0.3), 2));
    geo.setAttribute("_em", new BufferAttribute(new Float32Array(n * 3).fill(0.1), 3));
    const shared = new MeshStandardMaterial({ color: "#ffffff" });
    shared.userData.vertexPBR = true;
    skinned(geo, shared, 0);
    skinned(new BoxGeometry(), new MeshStandardMaterial({ color: "#0000ff" }), 0);
    mergeSkinnedParts(root);
    const merged = (root.children.find((o) => (o as SkinnedMesh).isSkinnedMesh) as SkinnedMesh).geometry;
    expect(colorAt(merged, 0)).toEqual([0.5, 0.5, 0.5]);
    expect(merged.getAttribute("_rm").getX(0)).toBeCloseTo(0.3);
    expect(merged.getAttribute("_em").getZ(0)).toBeCloseTo(0.1);
  });

  it("lässt Teile mit Textur oder Transparenz und einzelne Teile in Ruhe", () => {
    const { root, skinned } = figure();
    skinned(new BoxGeometry(), new MeshStandardMaterial({ map: new Texture() }), 0);
    skinned(new BoxGeometry(), new MeshStandardMaterial({ transparent: true, opacity: 0.5 }), 0);
    skinned(new BoxGeometry(), new MeshStandardMaterial(), 0);
    const r = mergeSkinnedParts(root);
    expect([r.before, r.after]).toEqual([3, 3]);
    expect(r.geometries).toHaveLength(0);
  });

  it("rechnet Knochen-Indizes auf das gemeinsame Skelett um", () => {
    const { root, skinned, hips, head } = figure();
    skinned(new BoxGeometry(), new MeshStandardMaterial(), 0);
    // zweites Teil mit eigenem Skelett in anderer Reihenfolge (Kopf zuerst)
    skinned(new BoxGeometry(), new MeshStandardMaterial(), 0, new Skeleton([head, hips]));
    mergeSkinnedParts(root);
    const merged = root.children.find((o) => (o as SkinnedMesh).isSkinnedMesh) as SkinnedMesh;
    const n = new BoxGeometry().getAttribute("position").count;
    // Index 0 im zweiten Skelett ist der Kopf → im gemeinsamen Skelett 1
    expect(merged.geometry.getAttribute("skinIndex").getX(n)).toBe(1);
  });

  it("legt Zubehör zusammen und behält die Lage jedes Teils", () => {
    const acc = new Group();
    const a = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshStandardMaterial({ color: "#ff0000" }));
    a.position.set(1, 0, 0);
    const inner = new Group();
    inner.position.set(0, 2, 0);
    const b = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshStandardMaterial({ color: "#0000ff" }));
    b.position.set(0, 0, 3);
    inner.add(b);
    acc.add(a, inner);
    const merged = mergeRigidChildren(acc)!;
    expect(merged).not.toBeNull();
    const meshes: Mesh[] = [];
    acc.traverse((o) => (o as Mesh).isMesh && meshes.push(o as Mesh));
    expect(meshes).toEqual([merged]);
    merged.geometry.computeBoundingBox();
    const box = merged.geometry.boundingBox!;
    expect(box.min.x).toBeCloseTo(-0.05);
    expect(box.max.x).toBeCloseTo(1.05);
    expect(box.max.y).toBeCloseTo(2.05);
    expect(box.max.z).toBeCloseTo(3.05);
    const n = new BoxGeometry().getAttribute("position").count;
    expect(colorAt(merged.geometry, 0)).toEqual([1, 0, 0]);
    expect(colorAt(merged.geometry, n)).toEqual([0, 0, 1]);
    expect(new Vector3().fromBufferAttribute(merged.geometry.getAttribute("position") as BufferAttribute, n).z).toBeCloseTo(3.05);
  });
});
