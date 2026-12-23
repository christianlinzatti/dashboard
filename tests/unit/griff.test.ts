import { readdirSync, readFileSync } from "node:fs";
import { AnimationMixer, Euler, Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { folgeBrust, greifHals, handForm, MIC_KORB, micImGriff, micZumMund, schlagSaiten } from "@/components/stage/griff";
import { closeFingers, findArms, findHand, setzeGesicht } from "@/components/stage/pose";
import { unpackClip, type PackedClip } from "@/lib/dance/clip-pack";
import { gesichtOf } from "@/lib/avatars/gesicht";
import catalog from "@/lib/avatars/catalog.json";
import { loadFigure } from "./figur";

const welt = (o: Object3D) => o.getWorldPosition(new Vector3());
const clip = unpackClip(JSON.parse(readFileSync("public/animations/Mixamo_HipHop.json", "utf8")) as PackedClip);
const HOCH = new Vector3(0, 1, 0);

/** Figur in einer Gruppe auf der Bühne, gemessen in Ruhe (wie Avatar.tsx) */
function figur(file = "avatars/atlas-prism.glb", bau: (m: Object3D) => void = () => {}) {
  const { model } = loadFigure(file);
  bau(model);
  model.updateMatrixWorld(true);
  const arms = findArms(model);
  const hand = (right: boolean) => findHand(model, right)!;
  const hands = { left: hand(false), right: hand(true) };
  const form = (right: boolean) =>
    handForm(
      arms.find((a) => a.right === right)!,
      right ? hands.right : hands.left,
    )!;
  const griffe = { left: form(false), right: form(true) };
  const mic = micImGriff(griffe.right);
  const gruppe = new Object3D();
  gruppe.position.set(2, 0, -1);
  gruppe.rotation.y = 0.7;
  gruppe.add(model);
  const mixer = new AnimationMixer(model);
  mixer.clipAction(clip).play();
  const tanze = (t: number) => {
    mixer.setTime(t);
    gruppe.updateMatrixWorld(true);
  };
  tanze(0.4);
  return { model, gruppe, hands, griffe, mic, tanze };
}

describe("Mikrofon im Griff", () => {
  const korbVon = (f: ReturnType<typeof figur>) => {
    const h = f.griffe.right.arm.hand;
    return h.localToWorld(f.mic.at.clone().addScaledVector(f.mic.achse, MIC_KORB / h.getWorldScale(new Vector3()).x));
  };
  const amMund = (f: ReturnType<typeof figur>, amount = 1) => {
    const kopf = f.model.getObjectByName("Head")!;
    const blick = kopf.getWorldDirection(new Vector3());
    const oben = HOCH.clone().applyQuaternion(kopf.getWorldQuaternion(new Quaternion()));
    const mund = welt(kopf).addScaledVector(blick, 0.12).addScaledVector(oben, 0.1);
    micZumMund(f.griffe.right, mund, blick, oben, amount);
    f.gruppe.updateMatrixWorld(true);
    return { mund, blick };
  };

  it("der Korb ist mitten im Tanz dicht vor dem Mund", () => {
    for (const file of ["avatars/atlas-prism.glb", "avatars/ember-rock.glb"]) {
      const f = figur(file);
      for (const t of [0.4, 1.3, 2.2, 3.1]) {
        f.tanze(t);
        const { mund, blick } = amMund(f);
        const korb = korbVon(f);
        expect(korb.distanceTo(mund), `${file} ${t}`).toBeLessThan(0.09);
        expect(korb.clone().sub(mund).dot(blick)).toBeGreaterThan(0.04); // davor, nicht im Kopf
      }
    }
  });

  it("die Finger schließen sich um den Griff", () => {
    const f = figur();
    const griff = () => f.griffe.right.arm.hand.localToWorld(f.mic.at.clone());
    const spitze = () => welt(f.hands.right.Middle[1]!);
    closeFingers(f.hands.right, { Thumb: 0, Index: 0, Middle: 0, Ring: 0, Little: 0 });
    f.gruppe.updateMatrixWorld(true);
    const offen = spitze().distanceTo(griff());
    closeFingers(f.hands.right, { Thumb: 0.8, Index: 0.85, Middle: 0.85, Ring: 0.85, Little: 0.85 });
    f.gruppe.updateMatrixWorld(true);
    expect(spitze().distanceTo(griff())).toBeLessThan(offen);
    expect(spitze().distanceTo(griff())).toBeLessThan(0.035);
  });

  it("zu kurze Arme (Chibi) halten es vor das Gesicht, statt es in den Kopf zu stecken", () => {
    const f = figur("avatars/atlas-prism.glb", (m) => {
      for (const n of ["RightForeArm", "RightHand"]) m.getObjectByName(n)!.position.multiplyScalar(0.25);
    });
    const { arm } = f.griffe.right;
    const { mund, blick } = amMund(f);
    expect(korbVon(f).sub(welt(arm.upper)).dot(blick)).toBeGreaterThan(0.1);
    expect(korbVon(f).y).toBeLessThan(mund.y);
  });

  it("ohne Anteil bleibt die Haltung des Tanzes", () => {
    const f = figur();
    const vorher = welt(f.griffe.right.arm.hand);
    amMund(f, 0);
    expect(welt(f.griffe.right.arm.hand).distanceTo(vorher)).toBeLessThan(1e-6);
  });
});

describe("Hände an Gitarre und Bass", () => {
  const GITARRE = new Matrix4().compose(
    new Vector3(0.02, 0.05, 0.2),
    new Quaternion().setFromEuler(new Euler(0.1, 0, 0.95)),
    new Vector3(1, 1, 1),
  );

  it("Greifhand am Hals, Anschlaghand über den Saiten – auch gedreht", () => {
    const f = figur();
    const at = GITARRE.clone().setPosition(
      f.gruppe.worldToLocal(welt(f.model.getObjectByName("Chest")!)).add(new Vector3(0, -0.12, 0.2)),
    );
    for (const t of [0.4, 1.3, 2.2]) {
      f.tanze(t);
      greifHals(f.griffe.right, f.gruppe, at, 0, 0.4, 0.24);
      schlagSaiten(f.griffe.left, f.gruppe, at, 0, -0.03, 0.07);
      f.gruppe.updateMatrixWorld(true);
      const zurGitarre = f.gruppe.matrixWorld.clone().multiply(at).invert();
      const greif = welt(f.hands.right.Middle[0]!).applyMatrix4(zurGitarre);
      expect(Math.hypot(greif.x, greif.z), `Hals ${t}`).toBeLessThan(0.1);
      expect(greif.y).toBeGreaterThan(0.2);
      const schlag = welt(f.hands.left.Middle[0]!).applyMatrix4(zurGitarre);
      expect(Math.hypot(schlag.x, schlag.y + 0.03), `Saiten ${t}`).toBeLessThan(0.08);
      expect(schlag.z).toBeGreaterThan(0.05); // vor dem Korpus
    }
  });

  it("reicht der Arm nicht bis zur Lage, rutscht die Hand zum Korpus und bleibt am Hals", () => {
    const f = figur();
    const at = new Matrix4()
      .makeRotationZ(0.95)
      .setPosition(f.gruppe.worldToLocal(welt(f.model.getObjectByName("Chest")!)).add(new Vector3(0, -0.12, 0.2)));
    greifHals(f.griffe.right, f.gruppe, at, 0, 1.4, 0.24);
    f.gruppe.updateMatrixWorld(true);
    const greif = welt(f.hands.right.Middle[0]!).applyMatrix4(f.gruppe.matrixWorld.clone().multiply(at).invert());
    expect(greif.y).toBeLessThan(1.2);
    expect(Math.hypot(greif.x, greif.z)).toBeLessThan(0.1);
  });

  it("das Instrument folgt der Brust: Drehung ganz, Neigung zum Teil, Bauch nach vorn", () => {
    const raum = new Object3D();
    const brust = new Object3D();
    brust.position.set(0, 1.2, 0);
    raum.add(brust);
    raum.position.set(3, 0, 1);
    raum.rotation.y = 1;
    const u = { brust, ort: new Vector3(0, 1.2, 0), drehung: new Quaternion(), bauch: 0.1 };
    const lage = (x: number, y: number) => {
      brust.rotation.set(x, y, 0, "YXZ");
      raum.updateMatrixWorld(true);
      return new Vector3(0, 1, 0.2).applyMatrix4(folgeBrust(u, raum, new Matrix4()));
    };
    expect(lage(0, 0).distanceTo(new Vector3(0, 1, 0.3))).toBeLessThan(1e-6);
    expect(lage(0, Math.PI / 2).distanceTo(new Vector3(0.3, 1, 0))).toBeLessThan(1e-6);
    // vorgebeugt: die Gitarre kippt mit, aber weniger als die Brust
    const kipp = 1.2 - 0.2 * Math.cos(0.3) - 0.3 * Math.sin(0.3);
    expect(lage(0.5, 0).y).toBeCloseTo(kipp, 5);
  });
});

describe("Gesicht importierter Figuren", () => {
  it("jede importierte Figur hat Mund und Augen an der richtigen Stelle, eigene Figuren bleiben, wie sie sind", () => {
    for (const f of readdirSync("avatars/importiert").filter((n) => n.endsWith(".glb")))
      expect(gesichtOf(f.slice(0, -4)), f).not.toBeNull();
    for (const { id } of catalog.avatars) if (id.startsWith("chibi-")) expect(gesichtOf(id), id).toBeNull();
    for (const id of ["held-max", "held-ben", "heldin-lea", "heldin-mia"]) expect(gesichtOf(id), id).not.toBeNull();
    expect(gesichtOf("aurora-synth")).toBeNull();
  });

  it("setzt die Knochen vom Kopf aus", () => {
    const { model } = loadFigure("avatars/atlas-prism.glb");
    if (!model.getObjectByName("FaceSmile")) {
      const smile = new Object3D();
      smile.name = "FaceSmile";
      model.getObjectByName("Head")!.add(smile);
    }
    setzeGesicht(model, gesichtOf("figur-alex")!);
    const ab = welt(model.getObjectByName("FaceSmile")!).sub(welt(model.getObjectByName("Head")!));
    expect(ab.distanceTo(new Vector3(0, 0, 0.168))).toBeLessThan(1e-6);
  });
});
