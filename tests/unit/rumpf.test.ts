import {
  Bone,
  CylinderGeometry,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
  Float32BufferAttribute,
} from "three";
import { describe, expect, it } from "vitest";
import { handForm, MIC_KORB, micImGriff } from "@/components/stage/griff";
import { findArms, findHand } from "@/components/stage/pose";
import { ausDemRumpf, micAusDemRumpf, rumpfVon } from "@/components/stage/rumpf";
import { loadFigure } from "./figur";

/** Tonne (Radius 0,25, 0,8–1,6 m) an Hüfte und Brust – nur alle 16 cm ein Ring aus Eckpunkten */
function tonne() {
  const model = new Object3D();
  const huefte = new Bone();
  huefte.name = "Hips";
  huefte.position.y = 0.9;
  const brust = new Bone();
  brust.name = "Chest";
  brust.position.y = 0.4;
  huefte.add(brust);
  const geo = new CylinderGeometry(0.25, 0.25, 0.8, 32, 5, true);
  geo.translate(0, 1.2, 0);
  const n = geo.attributes.position!.count;
  const oben = (i: number) => (geo.attributes.position!.getY(i) > 1.2 ? 1 : 0);
  geo.setAttribute("skinIndex", new Uint16BufferAttribute(Array.from({ length: n }, (_, i) => [oben(i), 0, 0, 0]).flat(), 4));
  geo.setAttribute("skinWeight", new Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0, 0]).flat(), 4));
  const mesh = new SkinnedMesh(geo);
  mesh.add(huefte);
  model.add(mesh);
  model.updateMatrixWorld(true);
  mesh.bind(new Skeleton([huefte, brust]));
  return { model, huefte, brust, rumpf: rumpfVon(model)! };
}

describe("Rumpf", () => {
  it("schiebt Punkte im Bauch nach außen, draußen passiert nichts", () => {
    const { rumpf } = tonne();
    const p = new Vector3(0.03, 1.2, 0.15);
    const s = ausDemRumpf(rumpf, p, 0.02, new Vector3());
    expect(s.z).toBeGreaterThan(0.08);
    const neu = p.clone().add(s);
    expect(Math.hypot(neu.x, neu.z)).toBeCloseTo(0.27, 1);
    expect(ausDemRumpf(rumpf, new Vector3(0, 1.2, 0.32), 0.02, new Vector3()).length()).toBe(0);
    expect(ausDemRumpf(rumpf, new Vector3(0, 2.1, 0.05), 0.02, new Vector3()).length()).toBe(0);
  });

  it("hat keine Löcher zwischen den Ringen und keine harten Kanten", () => {
    const { rumpf } = tonne();
    const bei = (y: number, z = 0.15) => ausDemRumpf(rumpf, new Vector3(0, y, z), 0.02, new Vector3()).length();
    for (let y = 0.9; y <= 1.5; y += 0.01) expect(bei(y), `Höhe ${y.toFixed(2)}`).toBeGreaterThan(0.06);
    for (let y = 0.4; y < 2; y += 0.005) expect(Math.abs(bei(y + 0.005) - bei(y)), `Höhe ${y.toFixed(3)}`).toBeLessThan(0.02);
    for (let z = 0.1; z < 0.35; z += 0.005) expect(Math.abs(bei(1.2, z + 0.005) - bei(1.2, z))).toBeLessThan(0.02);
  });

  it("folgt der Figur, wenn sie sich dreht und bewegt", () => {
    const { model, rumpf } = tonne();
    const gruppe = new Object3D();
    gruppe.add(model);
    gruppe.position.set(3, 0.5, -1);
    gruppe.rotation.y = Math.PI / 2;
    gruppe.updateMatrixWorld(true);
    const s = ausDemRumpf(rumpf, gruppe.localToWorld(new Vector3(0, 1.2, 0.15)), 0.02, new Vector3());
    expect(s.x).toBeGreaterThan(0.08); // vorn zeigt jetzt nach +x
    expect(Math.abs(s.z)).toBeLessThan(1e-6);
  });
});

describe("Mikrofon vor dem Bauch", () => {
  const aufbau = (radius: number) => {
    const { model } = loadFigure("avatars/atlas-prism.glb");
    model.updateMatrixWorld(true);
    const arm = findArms(model).find((a) => a.right)!;
    const griff = handForm(arm, findHand(model, true))!;
    const huefte = model.getObjectByName("Hips")!;
    const brust = model.getObjectByName("Chest")!;
    const ruhe = (o: Object3D) => ({ ort: o.getWorldPosition(new Vector3()), drehung: o.getWorldQuaternion(new Quaternion()) });
    const rumpf = {
      huefte,
      brust,
      ruhe: { huefte: ruhe(huefte), brust: ruhe(brust) },
      y0: huefte.getWorldPosition(new Vector3()).y - 0.6,
      scheiben: Array.from({ length: 40 }, () => [radius, radius, radius] as const),
    };
    return { model, arm, griff, rumpf, mic: micImGriff(griff) };
  };
  const tiefe = (f: ReturnType<typeof aufbau>) => {
    const s = f.arm.hand.getWorldScale(new Vector3()).x;
    return Math.max(
      ...[-0.1, 0, MIC_KORB].map((q) =>
        ausDemRumpf(
          f.rumpf,
          f.arm.hand.localToWorld(f.mic.at.clone().addScaledVector(f.mic.achse, q / s)),
          0.01,
          new Vector3(),
        ).length(),
      ),
    );
  };

  it("rückt die Hand aus dem Körper und behält ihre Drehung", () => {
    const seite = Math.abs(aufbau(0.1).arm.hand.getWorldPosition(new Vector3()).x);
    const f = aufbau(seite - 0.04);
    const drehung = f.arm.hand.getWorldQuaternion(new Quaternion());
    expect(tiefe(f)).toBeGreaterThan(0.04);
    micAusDemRumpf(f.rumpf, f.griff, f.mic);
    f.model.updateMatrixWorld(true);
    expect(tiefe(f)).toBeLessThan(0.015);
    expect(f.arm.hand.getWorldQuaternion(new Quaternion()).angleTo(drehung)).toBeLessThan(1e-3);
  });

  it("schlanke Figuren tanzen, wie sie tanzen", () => {
    const f = aufbau(0.1);
    const vorher = f.arm.hand.getWorldPosition(new Vector3());
    micAusDemRumpf(f.rumpf, f.griff, f.mic);
    f.model.updateMatrixWorld(true);
    expect(f.arm.hand.getWorldPosition(new Vector3()).distanceTo(vorher)).toBe(0);
  });
});
