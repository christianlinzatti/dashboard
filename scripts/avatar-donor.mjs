// Gemeinsamer Teil der Import-Skripte für fremde Figuren (scripts/import-*.mjs): Das Skelett eines eigenen
// Grundmodells („Spender“, mit allen Tänzen) übernimmt die Gelenkpositionen der fremden Figur. Die Drehungen in Ruhelage
// bleiben, darum passen alle Clips weiter.
//
// Liegt bewusst außerhalb von scripts/avatars: sonst änderten sich die Versionen aller erzeugten Figuren.
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { Matrix4, Quaternion, Vector3 } from "three";

export const root = path.resolve(import.meta.dirname, "..");
export const avatarsDir = path.join(root, "avatars");
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** Spender: Skelett und Tänze (alle menschlichen Grundmodelle teilen dasselbe Skelett) */
export const DONOR = "sol-groove";

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export { srgbToLinear };
/** Hex → lineare Farbe (glTF rechnet linear) */
export const linear = (hex) => [1, 3, 5].map((i) => srgbToLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

const invert = (m) => new Matrix4().fromArray(m).invert().toArray();

/** Spender-Modell lesen: Dokument, Skin, Gelenke (Name → Gelenk, Name → Index) und ihre Ruhepositionen (Welt) */
export async function readDonor() {
  const doc = await io.read(path.join(avatarsDir, `${DONOR}.glb`));
  const r = doc.getRoot();
  const skin = r.listSkins()[0];
  const joints = skin.listJoints();
  return {
    doc,
    r,
    buffer: r.listBuffers()[0],
    skin,
    joints,
    named: new Map(joints.map((j) => [j.getName(), j])),
    index: new Map(joints.map((j, i) => [j.getName(), i])),
    restOld: new Map(joints.map((j) => [j.getName(), new Vector3().fromArray(j.getWorldTranslation())])),
  };
}

/**
 * Gelenke des Spenders an neue Weltpositionen setzen (`target`: unser Knochen → Position). Nicht zugeordnete Knochen
 * (Gesicht, Haarknoten) behalten ihren Abstand zum Elternknochen; Positions-Schlüssel der Tänze werden mitgezogen; die
 * Bind-Pose wird die neue Ruhelage. Liefert die neuen Weltpositionen aller Gelenke.
 */
export function rebindDonor(donor, target) {
  const { doc, r, buffer, skin, joints, restOld } = donor;
  const depth = (j) => {
    let d = 0;
    for (let p = j.getParentNode(); p; p = p.getParentNode()) d++;
    return d;
  };
  const newWorld = new Map();
  for (const j of [...joints].sort((a, b) => depth(a) - depth(b))) {
    const name = j.getName();
    const parent = j.getParentNode();
    const pName = parent?.getName();
    const pOld = parent ? new Vector3().fromArray(parent.getWorldTranslation()) : new Vector3();
    const pNew = newWorld.get(pName) ?? pOld;
    const want = target.get(name) ?? pNew.clone().add(restOld.get(name).clone().sub(pOld));
    newWorld.set(name, want);
    const parentWorldRot = parent
      ? new Quaternion().setFromRotationMatrix(new Matrix4().fromArray(parent.getWorldMatrix()))
      : new Quaternion();
    const local = want.clone().sub(pNew).applyQuaternion(parentWorldRot.invert());
    const oldLocal = new Vector3().fromArray(j.getTranslation());
    j.setTranslation(local.toArray());
    // Positions-Schlüssel der Tänze mitziehen (Beinlänge ist angeglichen – die Bewegung bleibt gleich groß)
    for (const anim of r.listAnimations())
      for (const ch of anim.listChannels()) {
        if (ch.getTargetNode() !== j || ch.getTargetPath() !== "translation") continue;
        const s = ch.getSampler();
        const outArr = Array.from(s.getOutput().getArray());
        for (let i = 0; i < outArr.length; i += 3) {
          const key = new Vector3(outArr[i], outArr[i + 1], outArr[i + 2]);
          const moved = local.clone().add(key.sub(oldLocal));
          outArr.splice(i, 3, moved.x, moved.y, moved.z);
        }
        s.setOutput(doc.createAccessor().setType("VEC3").setArray(new Float32Array(outArr)).setBuffer(buffer));
      }
  }
  // Bind-Pose = Ruhelage
  skin.setInverseBindMatrices(
    doc
      .createAccessor()
      .setType("MAT4")
      .setArray(new Float32Array(joints.flatMap((j) => invert(j.getWorldMatrix()))))
      .setBuffer(buffer),
  );
  return newWorld;
}

/**
 * Gewichte je Eckpunkt (Liste [Quellknochen, Gewicht]) auf unsere Knochen umschreiben: höchstens vier, normiert.
 * Liefert JOINTS_0/WEIGHTS_0 als Arrays.
 */
export function remapWeights(weights, weightMap, index, label) {
  const jArr = new Uint8Array(weights.length * 4);
  const wArr = new Float32Array(weights.length * 4);
  weights.forEach((list, v) => {
    const merged = new Map();
    for (const [src, w] of list) {
      const ours = weightMap[src];
      if (!ours || !index.has(ours)) throw new Error(`${label}: kein Zielknochen für ${src}`);
      merged.set(ours, (merged.get(ours) ?? 0) + w);
    }
    const top = [...merged].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
    top.forEach(([b, w], i) => {
      jArr[v * 4 + i] = index.get(b);
      wArr[v * 4 + i] = w / sum;
    });
  });
  return { jArr, wArr };
}
