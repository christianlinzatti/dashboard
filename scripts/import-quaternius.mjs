// Fremde Figuren mit Unreal-Skelett (Quaternius „Universal Base Characters“, CC0) auf das gemeinsame Avatar-Skelett
// übertragen – danach können sie jeden Tanz wie die eigenen Grundmodelle.
//
//   node scripts/import-quaternius.mjs <Ordner des entpackten Pakets>
//
// Ablauf je Figur:
//  1. Quell-Skelett (pelvis, spine_01 …, upperarm_l …) in die Grundhaltung unseres Skeletts drehen – Knochen für
//     Knochen zeigt dann in dieselbe Richtung wie bei uns (Arme, Beine, Wirbelsäule) – und den Körper mitverformen
//     (Skinning mit den Gewichten der Quelle). Größe auf unsere Beinlänge angeglichen.
//  2. Das Skelett des Spender-Grundmodells (Knochen, alle Tanz-Clips) übernimmt die Gelenkpositionen der Figur; die
//     Drehungen in Ruhelage bleiben, darum passen alle Clips. Gewichte werden auf unsere Knochen umgeschrieben.
//  3. Farben aus der Textur je Eckpunkt (unsere Figuren kommen ohne Texturen aus: weniger Speicher auf dem Pi).
//
// Ergebnis: avatars/<id>.glb plus Eintrag in avatars/manifest.json (wie ein eigenes Grundmodell). Danach
// `npm run avatars` (Komprimieren, Katalog) und Vorschaubilder (scripts/avatars/render-previews.mjs).
import { createHash } from "node:crypto";
import { copyFile, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { joinPrimitives, prune } from "@gltf-transform/functions";
import sharp from "sharp";
import { Matrix3, Matrix4, Object3D, Quaternion, Vector3 } from "three";

// liegt bewusst außerhalb von scripts/avatars: sonst änderten sich die Versionen aller erzeugten Figuren
const root = path.resolve(import.meta.dirname, "..");
const avatarsDir = path.join(root, "avatars");
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** Spender: Skelett und Tänze (alle menschlichen Grundmodelle teilen dasselbe Skelett) */
export const DONOR = "sol-groove";

/** Unreal-Knochen → unsere Knochen (Gewichte); Finger 3/4 und Zehen gehen an den nächsten vorhandenen Knochen */
export const WEIGHT_MAP = (() => {
  const m = {
    root: "Hips",
    pelvis: "Hips",
    spine_01: "Spine",
    spine_02: "Spine",
    spine_03: "Chest",
    neck_01: "Neck",
    Head: "Head",
  };
  for (const [s, side] of [
    ["l", "Left"],
    ["r", "Right"],
  ]) {
    Object.assign(m, {
      [`clavicle_${s}`]: `${side}Shoulder`,
      [`upperarm_${s}`]: `${side}Arm`,
      [`lowerarm_${s}`]: `${side}ForeArm`,
      [`hand_${s}`]: `${side}Hand`,
      [`thigh_${s}`]: `${side}UpLeg`,
      [`calf_${s}`]: `${side}Leg`,
      [`foot_${s}`]: `${side}Foot`,
      [`ball_${s}`]: `${side}Foot`,
      [`ball_leaf_${s}`]: `${side}Foot`,
    });
    for (const [ue, ours] of [
      ["index", "Index"],
      ["middle", "Middle"],
      ["ring", "Ring"],
      ["pinky", "Little"],
      ["thumb", "Thumb"],
    ]) {
      m[`${ue}_01_${s}`] = `${side}${ours}1`;
      m[`${ue}_02_${s}`] = `${side}${ours}2`;
      m[`${ue}_03_${s}`] = `${side}${ours}2`;
      m[`${ue}_04_leaf_${s}`] = `${side}${ours}2`;
    }
  }
  return m;
})();

/** Gelenkpositionen: unser Knochen sitzt dort, wo dieser Quellknochen beginnt */
export const POSITION_MAP = Object.fromEntries(
  Object.entries(WEIGHT_MAP).filter(([ue, ours]) => !/^(root|spine_02|ball|.*_03_|.*_04_leaf_)/.test(ue) && ours),
);
POSITION_MAP.pelvis = "Hips";

/** Ausrichtung: [Quellknochen, Quell-Kind, unser Knochen, unser Kind] – Eltern vor Kindern */
export const AIM_PAIRS = [
  ["spine_01", "spine_03", "Spine", "Chest"],
  ["spine_03", "neck_01", "Chest", "Neck"],
  ["neck_01", "Head", "Neck", "Head"],
  ...["l", "r"].flatMap((s) => {
    const side = s === "l" ? "Left" : "Right";
    return [
      [`clavicle_${s}`, `upperarm_${s}`, `${side}Shoulder`, `${side}Arm`],
      [`upperarm_${s}`, `lowerarm_${s}`, `${side}Arm`, `${side}ForeArm`],
      [`lowerarm_${s}`, `hand_${s}`, `${side}ForeArm`, `${side}Hand`],
      [`hand_${s}`, `middle_01_${s}`, `${side}Hand`, `${side}Middle1`],
      [`thigh_${s}`, `calf_${s}`, `${side}UpLeg`, `${side}Leg`],
      [`calf_${s}`, `foot_${s}`, `${side}Leg`, `${side}Foot`],
    ];
  }),
];

/** Figuren aus dem kostenlosen Paket: Körper, Hautvariante (Textur), Frisuren (am Kopf angebunden) */
/**
 * Bühnenanzug: Kopf bleibt Haut; Hals unter dem Rollkragen und Rumpf, Arme, Beine sind Anzug. Die Handschuhe leuchten
 * in der Künstlerfarbe (wie die Leuchtstreifen der eigenen Figuren), die Füße tragen Stiefel. Die Übergänge liegen so an
 * Kinn, Handgelenk und Knöchel, wo Zacken der Dreiecke kaum auffallen.
 */
const SKIN_BONES = /^Head$/;
const GLOVE_BONES = /^((Left|Right)(Hand|Index\d|Middle\d|Ring\d|Little\d|Thumb\d))$/;
const BOOT_BONES = /^(Left|Right)Foot$/;

/** Hex → lineare Farbe (glTF rechnet linear) */
const linear = (hex) => [1, 3, 5].map((i) => srgbToLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

export const FIGURES = [
  {
    id: "held-max",
    title: "Held Max",
    body: "Superhero_Male_FullBody",
    outfit: { file: "Male_Peasant" },
    skin: null,
    hair: ["Hair_SimpleParted"],
    hairColor: "#2b1a10",
    suit: "#1f3fae",
    shirt: "#e9e6df",
    pants: "#2d4a7a",
    armor: "#d8dde8",
  },
  {
    id: "held-ben",
    title: "Held Ben",
    body: "Superhero_Male_FullBody",
    outfit: { file: "Male_Ranger" },
    skin: "T_Superhero_Male_Ligh.png",
    hair: ["Hair_Buzzed", "Hair_Beard"],
    hairColor: "#8a5a2b",
    suit: "#a3201f",
    shirt: "#24242a",
    pants: "#1c1c22",
    armor: "#2a2a30",
  },
  {
    id: "heldin-lea",
    title: "Heldin Lea",
    body: "Superhero_Female_FullBody",
    outfit: { file: "Female_Ranger", texture: "T_Ranger_3_BaseColor.png" },
    skin: null,
    hair: ["Hair_Long"],
    hairColor: "#141014",
    suit: "#6a2bb0",
    shirt: "#f2efe8",
    pants: "#1b1b24",
    armor: "#f0d27a",
  },
  {
    id: "heldin-mia",
    title: "Heldin Mia",
    body: "Superhero_Female_FullBody",
    outfit: { file: "Female_Peasant", texture: "T_Peasant_2_BaseColor.png" },
    skin: "T_Superhero_Female_Light_BaseColor.png",
    hair: ["Hair_Buns"],
    hairColor: "#c9873a",
    suit: "#14806a",
    shirt: "#f6e7c8",
    pants: "#3d4a5c",
    armor: "#f4f4f6",
  },
];

// ---------------------------------------------------------------- Laden (fehlende Texturnamen im Paket reparieren)

async function findFile(dir, name) {
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true }))
    if (e.isFile() && e.name === name) return path.join(e.parentPath ?? e.path, e.name);
  return null;
}

/** glTF lesen; verweist es auf Bilder, die im Paket anders heißen („…_png.png“), eine reparierte Kopie lesen */
async function readGltf(file, packs) {
  packs = [packs].flat();
  const json = JSON.parse(await readFile(file, "utf8"));
  const dir = path.dirname(file);
  const tmp = await mkdtemp(path.join(os.tmpdir(), "quaternius-"));
  for (const b of json.buffers ?? []) await copyFile(path.join(dir, b.uri), path.join(tmp, b.uri));
  for (const img of json.images ?? []) {
    let src = path.join(dir, img.uri);
    for (const pack of packs) {
      if (existsSync(src)) break;
      src = (await findFile(pack, img.uri.replace(/_png\.png$/, ".png"))) ?? (await findFile(pack, img.uri)) ?? src;
    }
    if (!src) throw new Error(`Bild ${img.uri} fehlt im Paket`);
    await copyFile(src, path.join(tmp, path.basename(img.uri)));
  }
  const patched = path.join(tmp, path.basename(file));
  await writeFile(patched, JSON.stringify(json));
  return io.read(patched);
}

// ---------------------------------------------------------------- Skelett als three-Objekte

/** Knoten-Hierarchie eines Dokuments als Object3D (Name → Objekt), unter `parent` */
function objectTree(doc, parent) {
  const map = new Map();
  const build = (node, into) => {
    const o = new Object3D();
    o.name = node.getName();
    o.position.fromArray(node.getTranslation());
    o.quaternion.fromArray(node.getRotation());
    o.scale.fromArray(node.getScale());
    into.add(o);
    map.set(node, o);
    for (const c of node.listChildren()) build(c, o);
  };
  for (const n of doc.getRoot().listScenes()[0].listChildren()) build(n, parent);
  parent.updateMatrixWorld(true);
  return map;
}

const byName = (map, name) => [...map.values()].find((o) => o.name === name);
const wpos = (o) => o.getWorldPosition(new Vector3());

// ---------------------------------------------------------------- Farbe aus Textur

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

async function textureSampler(texture) {
  if (!texture) return null;
  const { data, info } = await sharp(Buffer.from(texture.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return (u, v) => {
    const x = Math.min(info.width - 1, Math.max(0, Math.floor((((u % 1) + 1) % 1) * info.width)));
    const y = Math.min(info.height - 1, Math.max(0, Math.floor((((v % 1) + 1) % 1) * info.height)));
    const i = (y * info.width + x) * 4;
    return [srgbToLinear(data[i] / 255), srgbToLinear(data[i + 1] / 255), srgbToLinear(data[i + 2] / 255)];
  };
}

// ---------------------------------------------------------------- Umrechnen

/**
 * Quell-Teile (Körper, Frisuren) in unsere Grundhaltung bringen. Liefert je Teil Eckpunkte (Welt), Normalen, Gewichte
 * (Quellknochen-Namen), Farben, Rauheit – und die Gelenkpositionen der umgestellten Figur.
 */
async function reposeFigure(sources, donorRest, pack, skinOverride, kinds = [], outfitTexture = null) {
  const body = sources[0];
  const wrapper = new Object3D();
  const tree = objectTree(body, wrapper);
  const bone = (n) => {
    const o = byName(tree, n);
    if (!o) throw new Error(`Quellknochen ${n} fehlt`);
    return o;
  };

  // Blickrichtung: unsere linke Hand liegt bei +x – liegt sie in der Quelle auf der anderen Seite, um 180° drehen
  if (wpos(bone("upperarm_l")).x < 0) wrapper.rotateY(Math.PI);
  wrapper.updateMatrixWorld(true);
  // Größe: Beinlänge (Hüfte bis Fuß) wie bei uns; Hüfte an dieselbe Stelle
  const legSrc = wpos(bone("pelvis")).y - wpos(bone("foot_l")).y;
  const legDst = donorRest.get("Hips").y - donorRest.get("LeftFoot").y;
  wrapper.scale.setScalar(legDst / legSrc);
  wrapper.updateMatrixWorld(true);
  wrapper.position.add(
    donorRest
      .get("Hips")
      .clone()
      .sub(wpos(bone("pelvis"))),
  );
  wrapper.updateMatrixWorld(true);

  // Knochen für Knochen in unsere Richtung drehen (Eltern zuerst)
  const dir = (a, b) => b.clone().sub(a).normalize();
  for (const [ue, ueChild, ours, oursChild] of AIM_PAIRS) {
    const b = bone(ue);
    wrapper.updateMatrixWorld(true);
    const cur = dir(wpos(b), wpos(bone(ueChild)));
    const want = dir(donorRest.get(ours), donorRest.get(oursChild));
    const q = new Quaternion().setFromUnitVectors(cur, want);
    const world = b.getWorldQuaternion(new Quaternion());
    const parentWorld = b.parent.getWorldQuaternion(new Quaternion());
    b.quaternion.copy(parentWorld.invert().multiply(q.multiply(world)));
  }
  wrapper.updateMatrixWorld(true);
  const posed = new Map([...tree.values()].map((o) => [o.name, o.matrixWorld.clone()]));

  // Teile verformen (Skinning: Σ w · Gelenk_neu · Bind⁻¹ · v)
  const parts = [];
  for (const [k, doc] of sources.entries()) {
    const r = doc.getRoot();
    for (const node of r.listNodes()) {
      const mesh = node.getMesh();
      const skin = node.getSkin();
      if (!mesh || !skin) continue;
      const joints = skin.listJoints().map((j) => j.getName());
      const ibm = skin.getInverseBindMatrices().getArray();
      const jointMats = joints.map((name, i) => {
        const m = posed.get(name);
        if (!m) throw new Error(`Gelenk ${name} der Frisur fehlt im Körper`);
        return m.clone().multiply(new Matrix4().fromArray(ibm, i * 16));
      });
      // Kapuze weglassen (die Haare stächen durch)
      if (kinds[k] === "outfit" && /Hood/i.test(node.getName() + mesh.getName())) continue;
      for (const prim of mesh.listPrimitives()) {
        const mat = prim.getMaterial();
        const pos = prim.getAttribute("POSITION").getArray();
        const nor = prim.getAttribute("NORMAL")?.getArray();
        const uv = prim.getAttribute("TEXCOORD_0")?.getArray();
        const J = prim.getAttribute("JOINTS_0");
        const W = prim.getAttribute("WEIGHTS_0");
        const n = pos.length / 3;
        // Haut: andere Textur, falls die Variante eine vorgibt (nur der Körper, nicht Augen/Haare)
        let tex = mat?.getBaseColorTexture();
        if (k === 0 && skinOverride && /Superhero/.test(mat?.getName() ?? "")) {
          const file = await findFile(pack, skinOverride);
          if (!file) throw new Error(`Hauttextur ${skinOverride} fehlt`);
          const data = await readFile(file);
          tex = { getImage: () => data };
        }
        // Outfit: andere Farbvariante des Stoffs (z. B. T_Peasant_2_BaseColor.png)
        if (kinds[k] === "outfit" && outfitTexture && !/Regular/.test(mat?.getName() ?? "")) {
          const file = outfitTexture.file;
          const data = await readFile(file);
          tex = { getImage: () => data };
        }
        const sample = await textureSampler(tex);
        const factor = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
        const out = {
          body: k === 0 && /Superhero/.test(mat?.getName() ?? ""),
          hair: kinds[k] === "hair" || (k === 0 && /Hair/i.test(mat?.getName() ?? "")),
          outfit: kinds[k] === "outfit",
          outfitSkin: kinds[k] === "outfit" && /Regular/.test(mat?.getName() ?? ""),
          name: `${node.getName()} ${mat?.getName() ?? ""}`.trim(),
          count: n,
          positions: new Float32Array(n * 3),
          normals: new Float32Array(n * 3),
          colors: new Float32Array(n * 3),
          rm: new Float32Array(n * 2),
          weights: [],
          indices: prim.getIndices() ? Array.from(prim.getIndices().getArray()) : [...Array(n).keys()],
        };
        const rough = mat?.getRoughnessFactor() ?? 0.6;
        const v = new Vector3();
        const nv = new Vector3();
        const m = new Matrix4();
        const nm = new Matrix3();
        for (let i = 0; i < n; i++) {
          m.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
          const list = [];
          const ws = W.getElement(i, []);
          const js = J.getElement(i, []);
          for (let c = 0; c < 4; c++) {
            const w = ws[c];
            if (w <= 0) continue;
            const j = js[c];
            const e = jointMats[j].elements;
            for (let t = 0; t < 16; t++) m.elements[t] += w * e[t];
            list.push([joints[j], w]);
          }
          v.fromArray(pos, i * 3).applyMatrix4(m);
          out.positions.set([v.x, v.y, v.z], i * 3);
          if (nor) {
            nv.fromArray(nor, i * 3)
              .applyMatrix3(nm.getNormalMatrix(m))
              .normalize();
            out.normals.set([nv.x, nv.y, nv.z], i * 3);
          }
          const col = sample && uv ? sample(uv[i * 2], uv[i * 2 + 1]) : [1, 1, 1];
          out.colors.set([col[0] * factor[0], col[1] * factor[1], col[2] * factor[2]], i * 3);
          out.rm.set([rough, mat?.getMetallicFactor() ?? 0], i * 2);
          out.weights.push(list);
        }
        parts.push(out);
      }
    }
  }
  const jointPos = new Map([...posed].map(([name, mtx]) => [name, new Vector3().setFromMatrixPosition(mtx)]));
  return { parts, jointPos };
}

// ---------------------------------------------------------------- Kleidung aus dem Körper

/** Oberteil (Jacke mit Ärmeln) und Hose: Bereiche nach dem stärksten Knochen */
const PANTS_BONES = /^(Left|Right)(UpLeg|Leg)$/;

/** Achse, um die ein Knochenbereich geglättet wird: [Start, Ende] als Gelenknamen */
export function axisFor(bone) {
  const side = bone.startsWith("Left") ? "Left" : "Right";
  if (/Shoulder$/.test(bone)) return [`${side}Shoulder`, `${side}Arm`];
  if (/^(Hips|Spine|Chest|Neck)$/.test(bone)) return ["Hips", "Neck"];
  if (/ForeArm$/.test(bone)) return [`${side}ForeArm`, `${side}Hand`];
  if (/Arm$/.test(bone)) return [`${side}Arm`, `${side}ForeArm`];
  if (/UpLeg$/.test(bone)) return [`${side}UpLeg`, `${side}Leg`];
  return [`${side}Leg`, `${side}Foot`];
}

/**
 * Kleidungsstück als Hülle um einen Körperbereich (`axisOf`: Achse je Eckpunkt): dieselben Dreiecke, jeder Eckpunkt rund um seine Achse nach außen –
 * auf den größten Abstand in seiner Nachbarschaft (Höhe ± 3 Stufen, Winkel ± 1 Sektor) plus Stoffdicke. So fällt der
 * Stoff locker und zeichnet die Körperform nicht nach. Gewichte bleiben die des Körpers (Kleidung tanzt mit).
 */
export function shell(p, region, axisOf, jointAt, { thickness = 0.02, bins = 28, sectors = 28, reach = 3, hemY } = {}) {
  const inRegion = new Uint8Array(p.count);
  for (let v = 0; v < p.count; v++) inRegion[v] = region(v) ? 1 : 0;
  const tris = [];
  for (let t = 0; t < p.indices.length; t += 3) {
    const tri = p.indices.slice(t, t + 3);
    if (tri.filter((v) => inRegion[v]).length >= 2) tris.push(...tri);
  }
  const used = [...new Set(tris)];
  // je Eckpunkt: Achse, Lage auf der Achse (Stufe), Richtung (Sektor), Abstand
  const info = new Map();
  const maxR = new Map();
  for (const v of used) {
    const axisNames = axisOf(v);
    const [a, b] = axisNames.map(jointAt);
    const P = new Vector3().fromArray(p.positions, v * 3);
    const axis = b.clone().sub(a);
    const len = axis.length() || 1;
    axis.divideScalar(len);
    const t = Math.min(1, Math.max(0, P.clone().sub(a).dot(axis) / len));
    const foot = a.clone().addScaledVector(axis, t * len);
    const radial = P.clone().sub(foot);
    const r = radial.length();
    // Sektor: Winkel um die Achse (Bezug: Welt-z bzw. -x, je nachdem, was senkrecht zur Achse steht)
    const ref = Math.abs(axis.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    const u = ref
      .clone()
      .sub(axis.clone().multiplyScalar(ref.dot(axis)))
      .normalize();
    const w = axis.clone().cross(u);
    const ang = Math.atan2(radial.dot(w), radial.dot(u));
    const key = axisNames.join();
    const bin = Math.min(bins - 1, Math.floor(t * bins));
    const sec = ((Math.floor(((ang + Math.PI) / (2 * Math.PI)) * sectors) % sectors) + sectors) % sectors;
    info.set(v, { key, bin, sec, foot, dir: r > 1e-6 ? radial.divideScalar(r) : u, r });
    const k = `${key}|${bin}|${sec}`;
    maxR.set(k, Math.max(maxR.get(k) ?? 0, r));
  }
  // Umfang je Abschnitt: Rumpf – Stoff hängt nach unten (nur Abschnitte darüber zählen: die Brust fällt über den Bauch,
  // die Schulter aber nicht über den Hals); Ärmel/Hosenbeine – direkte Nachbarn; dazu die Nachbarsektoren
  const draped = new Map();
  const dr = (key, bin, sec) => {
    const k = `${key}|${bin}|${sec}`;
    if (draped.has(k)) return draped.get(k);
    const torso = key.endsWith(",Neck");
    const [from, to] = torso ? [0, reach] : [-1, 1];
    let R = 0;
    for (let db = from; db <= to; db++)
      for (let ds = -2; ds <= 2; ds++) R = Math.max(R, maxR.get(`${key}|${bin + db}|${(sec + ds + sectors) % sectors}`) ?? 0);
    draped.set(k, R);
    return R;
  };
  // … und weich in der Höhe gemittelt (keine Stufe unter der Brust)
  const soft = (key, bin, sec) => {
    let sum = 0;
    let n = 0;
    for (let db = -2; db <= 2; db++) {
      const R = dr(key, bin + db, sec);
      if (R <= 0) continue;
      sum += R;
      n++;
    }
    return n ? sum / n : 0;
  };
  const positions = new Float32Array(p.positions);
  for (const v of used) {
    const { key, bin, sec, foot, dir, r } = info.get(v);
    // nie enger als der Körper (sonst schaut Haut durch)
    const R = Math.max(r, soft(key, bin, sec));
    // außerhalb des Bereichs (Kragen, Bündchen): nur leicht absetzen, damit der Rand anliegt
    const out = inRegion[v] ? R + thickness : r + thickness * 0.5;
    const moved = foot.clone().addScaledVector(dir, out);
    // gerader Saum: Randpunkte unterhalb der Saumhöhe auf die Saumhöhe heben (statt Zacken entlang der Dreiecke)
    if (!inRegion[v] && hemY !== undefined && moved.y < hemY) moved.y = hemY;
    positions.set(moved.toArray(), v * 3);
  }
  return { positions, normals: vertexNormals(positions, tris), indices: tris };
}

function vertexNormals(pos, indices) {
  const n = new Float32Array(pos.length);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let t = 0; t < indices.length; t += 3) {
    const [i, j, k] = indices.slice(t, t + 3);
    a.fromArray(pos, i * 3);
    b.fromArray(pos, j * 3);
    c.fromArray(pos, k * 3);
    const f = b.clone().sub(a).cross(c.clone().sub(a));
    for (const x of [i, j, k]) for (let d = 0; d < 3; d++) n[x * 3 + d] += f.getComponent(d);
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
  return n;
}

function invert(m) {
  return new Matrix4().fromArray(m).invert().toArray();
}

async function buildFigure(fig, pack, outfitPack) {
  const baseDir = await findFile(pack, `${fig.body}.gltf`);
  if (!baseDir) throw new Error(`${fig.body}.gltf fehlt im Paket`);
  const sources = [await readGltf(baseDir, pack)];
  for (const h of fig.hair) {
    const files = [];
    for (const e of await readdir(pack, { withFileTypes: true, recursive: true }))
      if (e.isFile() && e.name === `${h}.gltf` && /Rigged to Head Bone/.test(e.parentPath ?? e.path))
        files.push(path.join(e.parentPath ?? e.path, e.name));
    if (!files[0]) throw new Error(`Frisur ${h} (am Kopf angebunden) fehlt`);
    sources.push(await readGltf(files[0], pack));
  }
  const kinds = ["body", ...fig.hair.map(() => "hair")];
  let outfitTexture = null;
  if (fig.outfit) {
    if (!outfitPack) throw new Error(`${fig.id}: Outfit-Paket fehlt (zweites Argument)`);
    const file = await findFile(outfitPack, `${fig.outfit.file}.gltf`);
    if (!file) throw new Error(`Outfit ${fig.outfit.file} fehlt`);
    sources.push(await readGltf(file, [outfitPack, pack]));
    kinds.push("outfit");
    if (fig.outfit.texture) outfitTexture = { file: await findFile(outfitPack, fig.outfit.texture) };
  }

  // Spender: Skelett + Tänze
  const doc = await io.read(path.join(avatarsDir, `${DONOR}.glb`));
  const r = doc.getRoot();
  const buffer = r.listBuffers()[0];
  const skin = r.listSkins()[0];
  const joints = skin.listJoints();
  const named = new Map(joints.map((j) => [j.getName(), j]));
  const index = new Map(joints.map((j, i) => [j.getName(), i]));
  const restOld = new Map(joints.map((j) => [j.getName(), new Vector3().fromArray(j.getWorldTranslation())]));

  const { parts, jointPos } = await reposeFigure(sources, restOld, pack, fig.skin, kinds, outfitTexture);
  // Hautstellen des Outfits (Hände …): das Paket hat nur dunkle Haut – auf den Hautton des Kopfes bringen
  if (fig.outfit) {
    const body = parts.find((p) => p.body);
    const lum = (c, i) => 0.2126 * c[i] + 0.7152 * c[i + 1] + 0.0722 * c[i + 2];
    const mean = (arr) => {
      const m = [0, 0, 0];
      for (let i = 0; i < arr.length; i += 3) for (let c = 0; c < 3; c++) m[c] += arr[i + c];
      return m.map((x) => x / (arr.length / 3));
    };
    // Kopf: Eckpunkte über der Schulterhöhe
    const neckY = jointPos.get("neck_01")?.y ?? Infinity;
    const head = [];
    for (let i = 0; i < body.count; i++)
      if (body.positions[i * 3 + 1] > neckY + 0.04) head.push(...body.colors.slice(i * 3, i * 3 + 3));
    const headMean = mean(head);
    for (const p of parts.filter((x) => x.outfitSkin)) {
      const own = mean(p.colors);
      const ownLum = lum(own, 0) || 1;
      for (let i = 0; i < p.colors.length; i += 3) {
        const k = lum(p.colors, i) / ownLum;
        for (let c = 0; c < 3; c++) p.colors[i + c] = Math.min(1, headMean[c] * k);
      }
    }
  }

  // Gelenkpositionen übernehmen (Drehungen in Ruhelage bleiben → alle Clips passen)
  const target = new Map();
  for (const [ue, ours] of Object.entries(POSITION_MAP))
    if (jointPos.has(ue) && named.has(ours)) target.set(ours, jointPos.get(ue));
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
    // nicht zugeordnete Knochen (Gesicht, Haarknoten) behalten ihren Abstand zum Elternknochen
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

  // Körper ersetzen: ein gemeinsames Material mit Werten je Eckpunkt (wie nach scripts/avatar-merge.mjs)
  const material = doc
    .createMaterial("Figur (Werte je Eckpunkt)")
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(0.6)
    .setMetallicFactor(0)
    .setExtras({ vertexPBR: true });
  // Anzug und Stiefel: eigene Materialien, die die App je Künstler umfärbt (lib/avatars/outfits.ts)
  // Jacke: Anzug-Rolle – die App färbt sie im Outfit des Künstlers; Shirt und Hose behalten ihre Farbe
  const suit = doc
    .createMaterial(`${fig.title} stage suit`)
    .setBaseColorFactor([...linear(fig.suit), 1])
    .setRoughnessFactor(0.55)
    .setMetallicFactor(0.05);
  const shirt = doc
    .createMaterial(`${fig.title} Shirt`)
    .setBaseColorFactor([...linear(fig.shirt), 1])
    .setRoughnessFactor(0.8)
    .setMetallicFactor(0);
  const pants = doc
    .createMaterial(`${fig.title} Hose`)
    .setBaseColorFactor([...linear(fig.pants), 1])
    .setRoughnessFactor(0.75)
    .setMetallicFactor(0);
  const boots = doc
    .createMaterial(`${fig.title} armor`)
    .setBaseColorFactor([...linear(fig.armor), 1])
    .setRoughnessFactor(0.35)
    .setMetallicFactor(0.3);
  // Handschuhe: Leuchtstreifen-Rolle – die App färbt sie in der Farbe des Künstlers, ohne Künstler leuchten sie dezent
  const gloves = doc
    .createMaterial(`${fig.title} luminous trim`)
    .setBaseColorFactor([...linear(fig.armor), 1])
    .setEmissiveFactor(linear(fig.armor).map((c) => c * 0.35))
    .setRoughnessFactor(0.3)
    .setMetallicFactor(0.2);
  const meshNode = r.listNodes().find((n) => n.getMesh() && n.getSkin());
  const old = meshNode.getMesh();
  const mesh = doc.createMesh(`${fig.title} Body`);
  let triangles = 0;
  for (const p of parts) {
    if (p.hair) {
      const t = linear(fig.hairColor);
      // Graustufen-Textur × Haarfarbe (etwas aufgehellt, sonst wird es auf der Bühne schwarz)
      for (let i = 0; i < p.colors.length; i += 3)
        for (let c = 0; c < 3; c++) p.colors[i + c] = Math.min(1, p.colors[i + c] * t[c] * 1.6);
    }
    const jArr = new Uint8Array(p.count * 4);
    const wArr = new Float32Array(p.count * 4);
    p.weights.forEach((list, v) => {
      const merged = new Map();
      for (const [ue, w] of list) {
        const ours = WEIGHT_MAP[ue];
        if (!ours || !index.has(ours)) throw new Error(`${fig.id}: kein Zielknochen für ${ue}`);
        merged.set(ours, (merged.get(ours) ?? 0) + w);
      }
      const top = [...merged].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = top.reduce((s, [, w]) => s + w, 0) || 1;
      top.forEach(([b, w], i) => {
        jArr[v * 4 + i] = index.get(b);
        wArr[v * 4 + i] = w / sum;
      });
    });
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
    const shared = {
      POSITION: acc("VEC3", p.positions),
      NORMAL: acc("VEC3", p.normals),
      JOINTS_0: acc("VEC4", jArr),
      WEIGHTS_0: acc("VEC4", wArr),
    };
    // Körper: Dreiecke nach dem stärksten Knochen in Haut, Anzug und Stiefel teilen
    const groups = { skin: [], suit: [], boots: [], gloves: [] };
    if (p.body) {
      const cls = (v) => {
        let best = 0;
        let k = 0;
        for (let c = 0; c < 4; c++) {
          if (wArr[v * 4 + c] <= best) continue;
          best = wArr[v * 4 + c];
          k = jArr[v * 4 + c];
        }
        const name = joints[k].getName();
        return SKIN_BONES.test(name) ? "skin" : GLOVE_BONES.test(name) ? "gloves" : BOOT_BONES.test(name) ? "boots" : "suit";
      };
      for (let t = 0; t < p.indices.length; t += 3) {
        const tri = p.indices.slice(t, t + 3);
        const c = tri.map(cls);
        // mit Outfit: vom Körper nur der Kopf (der Rest steckt in der Kleidung des Outfits)
        if (fig.outfit && c.filter((x) => x === "skin").length < 2) continue;
        const count = (k) => c.filter((x) => x === k).length;
        const win = ["skin", "gloves", "boots"].find((k) => count(k) >= 2) ?? "suit";
        groups[win].push(...tri);
      }
    } else groups.skin = p.indices;
    triangles += (groups.skin.length + groups.suit.length + groups.boots.length + groups.gloves.length) / 3;
    const idx = (list) => acc("SCALAR", p.count > 65535 ? new Uint32Array(list) : new Uint16Array(list));
    if (groups.skin.length) {
      const prim = doc
        .createPrimitive()
        .setMaterial(material)
        .setIndices(idx(groups.skin))
        .setAttribute("COLOR_0", acc("VEC3", p.colors))
        .setAttribute("_RM", acc("VEC2", p.rm))
        .setAttribute("_EM", acc("VEC3", new Float32Array(p.count * 3)));
      for (const [k, a] of Object.entries(shared)) prim.setAttribute(k, a);
      mesh.addPrimitive(prim);
    }
    for (const [key, mat] of [
      ["suit", shirt],
      ["boots", boots],
      ["gloves", gloves],
    ]) {
      if (!groups[key].length) continue;
      const prim = doc.createPrimitive().setMaterial(mat).setIndices(idx(groups[key]));
      for (const [k, a] of Object.entries(shared)) prim.setAttribute(k, a);
      mesh.addPrimitive(prim);
    }
    // Kleidung über dem Körper: Jacke (Rumpf, Arme; Saum unter der Hüfte) und Hose (Hüfte bis Knöchel) – nur ohne Outfit
    if (p.body && !fig.outfit) {
      const boneOf = (v) => {
        let best = 0;
        let k = 0;
        for (let c = 0; c < 4; c++) {
          if (wArr[v * 4 + c] <= best) continue;
          best = wArr[v * 4 + c];
          k = jArr[v * 4 + c];
        }
        return joints[k].getName();
      };
      // „HipsLow“: Rumpfachse nach unten verlängert – unter der Hüfte fällt der Jackenstoff gerade, statt sich zu bauschen
      const jointAt = (name) =>
        name === "HipsLow" ? newWorld.get("Hips").clone().lerp(newWorld.get("Neck"), -0.45) : newWorld.get(name).clone();
      const hipY = newWorld.get("Hips").y;
      const y = (v) => p.positions[v * 3 + 1];
      // Jacke: Rumpf bis zur Saumhöhe (waagerecht unter der Hüfte) und die Arme; Hose: Hüfte bis Knöchel – beide
      // überlappen sich am Saum, damit nichts durchblitzt
      const hem = hipY - 0.12;
      const torsoish = (b) => /^(Hips|Spine|Chest|(Left|Right)UpLeg)$/.test(b);
      const armish = (b) => /^(Left|Right)(Shoulder|Arm|ForeArm)$/.test(b);
      const topRegion = (v) => armish(boneOf(v)) || (torsoish(boneOf(v)) && y(v) > hem);
      const pantsRegion = (v) => PANTS_BONES.test(boneOf(v)) || (boneOf(v) === "Hips" && y(v) <= hipY + 0.06);
      const topAxis = (v) => (torsoish(boneOf(v)) ? ["HipsLow", "Neck"] : axisFor(boneOf(v)));
      const pantsAxis = (v) => axisFor(boneOf(v));
      for (const [region, axisOf, mat, opts] of [
        [pantsRegion, pantsAxis, pants, { thickness: 0.01, reach: 1 }],
        [topRegion, topAxis, suit, { thickness: 0.02, reach: 4, hemY: hem }],
      ]) {
        const g = shell(p, region, axisOf, jointAt, opts);
        if (!g.indices.length) continue;
        triangles += g.indices.length / 3;
        const prim = doc
          .createPrimitive()
          .setMaterial(mat)
          .setIndices(idx(g.indices))
          .setAttribute("POSITION", acc("VEC3", g.positions))
          .setAttribute("NORMAL", acc("VEC3", g.normals))
          .setAttribute("JOINTS_0", shared.JOINTS_0)
          .setAttribute("WEIGHTS_0", shared.WEIGHTS_0);
        mesh.addPrimitive(prim);
      }
    }
  }
  // Teile mit gleichem Material zusammenlegen (weniger Zeichenaufrufe – Haut, Augen und Haare sind ein Teil)
  const byMaterial = new Map();
  for (const p of mesh.listPrimitives()) byMaterial.set(p.getMaterial(), [...(byMaterial.get(p.getMaterial()) ?? []), p]);
  for (const group of byMaterial.values()) {
    if (group.length < 2) continue;
    const joined = joinPrimitives(group);
    for (const p of group) {
      mesh.removePrimitive(p);
      p.dispose();
    }
    mesh.addPrimitive(joined);
  }
  meshNode.setMesh(mesh).setName(`${fig.title} Body`);
  old.dispose();
  // alte Materialien und Texturen des Spenders weg
  for (const m of r.listMaterials()) if (![material, suit, shirt, pants, boots, gloves].includes(m)) m.dispose();
  r.listScenes()[0].listChildren()[0]?.setName(`${fig.title} Rig`);
  await doc.transform(prune());
  const glb = Buffer.from(await io.writeBinary(doc));
  await writeFile(path.join(avatarsDir, `${fig.id}.glb`), glb);
  return { glb, triangles, joints: joints.length };
}

// ---------------------------------------------------------------- Ablauf

if (import.meta.url === `file://${process.argv[1]}`) {
  const pack = process.argv[2];
  // optional: „Modular Character Outfits – Fantasy“ (Standard, CC0) – echte Kleidung statt der erzeugten Hülle
  const outfitPack = process.argv[3];
  if (!pack || !existsSync(pack)) throw new Error("Pfad zum entpackten Paket angeben (Universal Base Characters[Standard])");
  const manifestPath = path.join(avatarsDir, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const donor = manifest.find((m) => m.file === `${DONOR}.glb`);
  for (const fig of FIGURES) {
    const { glb, triangles, joints } = await buildFigure(fig, pack, outfitPack);
    const entry = {
      file: `${fig.id}.glb`,
      motionVersion: donor.motionVersion,
      bytes: glb.length,
      sha256: createHash("sha256").update(glb).digest("hex"),
      triangles,
      joints,
      clips: donor.clips,
      source: fig.outfit
        ? "Quaternius – Universal Base Characters + Modular Character Outfits – Fantasy (CC0)"
        : "Quaternius – Universal Base Characters (CC0)",
      // Kleidung mit eigener Textur: die App färbt sie nicht im Künstler-Outfit um
      ...(fig.outfit ? { fixedOutfit: true } : {}),
    };
    const at = manifest.findIndex((m) => m.file === entry.file);
    if (at >= 0) manifest[at] = entry;
    else manifest.push(entry);
    console.log(`✓ ${fig.id}: ${triangles} Dreiecke, ${(glb.length / 1e6).toFixed(1)} MB`);
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
