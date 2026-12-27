import {
  Bone,
  Float32BufferAttribute,
  Object3D,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { armeAusDemKopf, ausDemKopf, grosskopfVon, zeigGesicht } from "@/components/stage/grosskopf";
import type { Arm } from "@/components/stage/pose";

/** Figur mit Kugelkopf (Radius, Mitte 1,3 m) und einem rechten Arm: Schulter – Ellbogen – Hand */
function figur(radius: number) {
  const model = new Object3D();
  const kopf = new Bone();
  kopf.name = "Head";
  kopf.position.y = 1.3;
  const geo = new SphereGeometry(radius, 32, 24);
  geo.translate(0, 1.3, 0);
  const n = geo.attributes.position!.count;
  geo.setAttribute("skinIndex", new Uint16BufferAttribute(new Array(n * 4).fill(0), 4));
  geo.setAttribute("skinWeight", new Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4));
  const mesh = new SkinnedMesh(geo);
  mesh.add(kopf);
  model.add(mesh);
  const upper = new Object3D();
  upper.position.set(0.3, 0.95, 0);
  const fore = new Object3D();
  fore.position.set(0.2, 0.2, 0);
  const hand = new Object3D();
  model.add(upper);
  upper.add(fore);
  fore.add(hand);
  model.updateMatrixWorld(true);
  mesh.bind(new Skeleton([kopf]));
  const arm = { upper, fore, hand, right: true } as Arm;
  /** Hand in Weltkoordinaten setzen */
  const setze = (x: number, y: number, z: number) => {
    hand.position.copy(fore.worldToLocal(new Vector3(x, y, z)));
    model.updateMatrixWorld(true);
  };
  return { model, arm, hand, setze };
}

describe("Arme bei großem Kopf", () => {
  it("misst nur große Köpfe", () => {
    expect(grosskopfVon(figur(0.15).model)).toBeNull();
    const k = grosskopfVon(figur(0.4).model)!;
    expect(k.halb.x).toBeGreaterThan(0.33);
    expect(k.mitte.length()).toBeLessThan(0.02);
  });

  it("eine Hand im Kopf kommt heraus, eine daneben bleibt, wo sie ist", () => {
    const f = figur(0.4);
    const k = grosskopfVon(f.model)!;
    f.setze(0.25, 1.3, 0.05);
    const vorher = f.hand.getWorldPosition(new Vector3());
    expect(ausDemKopf(k, vorher, new Vector3()).length()).toBeGreaterThan(0.1);
    armeAusDemKopf(k, [f.arm]);
    const nachher = f.hand.getWorldPosition(new Vector3());
    expect(ausDemKopf(k, nachher, new Vector3()).length()).toBeLessThan(0.05);

    f.setze(0.7, 1.0, 0.2);
    const frei = f.hand.getWorldPosition(new Vector3());
    armeAusDemKopf(k, [f.arm]);
    expect(f.hand.getWorldPosition(new Vector3()).distanceTo(frei)).toBeLessThan(1e-6);
  });

  it("beginnt an der Oberfläche ohne Sprung", () => {
    const k = grosskopfVon(figur(0.4).model)!;
    const out = new Vector3();
    let vorher = 0;
    for (let x = 0.6; x > 0.1; x -= 0.005) {
      const l = ausDemKopf(k, new Vector3(x, 1.3, 0), out).length();
      expect(Math.abs(l - vorher)).toBeLessThan(0.01);
      vorher = l;
    }
    expect(vorher).toBeGreaterThan(0.2);
  });

  it("zeigt das Gesicht: ein tief geneigter Kopf hebt sich, ein leicht geneigter und einer mit Blick nach oben bleiben", () => {
    const { model } = figur(0.4);
    const k = grosskopfVon(model)!;
    const neige = (x: number, y = 0) => {
      k.knochen.rotation.set(x, y, 0, "YXZ");
      zeigGesicht(k);
      const blick = new Vector3(0, 0, 1).applyQuaternion(k.knochen.getWorldQuaternion(k.knochen.quaternion.clone()));
      return Math.asin(-blick.y);
    };
    expect(neige(0.1)).toBeCloseTo(0.1);
    expect(neige(-0.5)).toBeCloseTo(-0.5);
    for (const y of [0, 1.2, 3]) {
      expect(neige(0.8, y)).toBeLessThan(0.35);
      expect(neige(0.8, y)).toBeGreaterThan(neige(0.4, y));
    }
  });
});
