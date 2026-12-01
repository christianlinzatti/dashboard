// Figuren aus Quaternius-FBX-Paketen (CC0) auf das gemeinsame Avatar-Skelett übertragen – danach tanzen sie jeden
// Tanz wie die eigenen Grundmodelle.
//
//   node scripts/import-fbx-figures.mjs <FBX-Dateien oder Ordner …>
//
// Unterstützte Pakete (Dateinamen siehe FIGURES):
//  - „Ultimate Modular Men“ (Humans_Master.fbx) und „Ultimate Modular Women“ (All_together.fbx): je Figur Teile
//    „<Set>_Head“, „_Body“, „_Legs“ und „_Feet“ mit einfarbigen Materialien
//  - „Ultimate Animated Character Pack“ (Male_*.fbx, Smooth_Female_*.fbx …): ein Körper je Datei
//  - „Animated Robot“ (Robot.fbx): starre Teile an den Knochen, nur die Hände sind gewichtet
//
// Die Skelette heißen ähnlich (Hips, Abdomen, Torso, UpperArmL …), unterscheiden sich aber in Händen und Fingern –
// rigFor() leitet die Zuordnung aus den vorhandenen Knochen ab. Ablauf wie in scripts/import-quaternius.mjs:
//  1. Skelett in Bind-Pose nachbauen, Knochen für Knochen in unsere Grundhaltung drehen, Größe auf unsere Beinlänge,
//     Teile mitverformen (Skinning mit den Gewichten der Quelle).
//  2. Spender-Skelett (Tänze) übernimmt die Gelenkpositionen (scripts/avatar-donor.mjs).
//  3. Materialfarben je Eckpunkt in ein gemeinsames Material (keine Texturen: wenig Speicher auf dem Pi).
//
// Ergebnis: avatars/<id>.glb plus Eintrag in avatars/manifest.json. Danach `npm run avatars` und Vorschaubilder
// (scripts/avatars/render-previews.mjs <id> …).
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { joinPrimitives, prune, weld } from "@gltf-transform/functions";
import { Matrix3, Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { DONOR, avatarsDir, io, readDonor, rebindDonor, remapWeights } from "./avatar-donor.mjs";

export { DONOR };

const SIDES = [
  ["L", "Left"],
  ["R", "Right"],
];
const FINGERS = [
  ["Index", "Index"],
  ["Middle", "Middle"],
  ["Ring", "Ring"],
  ["Pinky", "Little"],
];

/**
 * Zuordnung für ein Quellskelett (Menge der Knochennamen): Gewichte (Quelle → unser Knochen), Gelenkpositionen
 * (Quelle → unser Knochen, der dort beginnt) und Ausrichtungspaare [Quelle, Quell-Kind, unser, unser Kind].
 * Unbekannte Knochen bleiben ohne Zuordnung – remapWeights() bricht dann mit Namen ab.
 */
export function rigFor(names) {
  const has = (n) => names.has(n);
  const weights = {};
  const positions = {};
  for (const n of ["Root", "Bone", "Body", "Hips"]) if (has(n)) weights[n] = "Hips";
  positions.Hips = "Hips";
  const chest = has("Chest") ? "Chest" : "Torso";
  Object.assign(weights, { Abdomen: "Spine", Neck: "Neck", Head: "Head" });
  weights.Torso = chest === "Torso" ? "Chest" : "Spine";
  if (has("Chest")) weights.Chest = "Chest";
  Object.assign(positions, { Abdomen: "Spine", [chest]: "Chest", Neck: "Neck", Head: "Head" });
  const aims = [
    ["Abdomen", chest, "Spine", "Chest"],
    [chest, "Neck", "Chest", "Neck"],
    ["Neck", "Head", "Neck", "Head"],
  ];
  for (const [s, side] of SIDES) {
    Object.assign(weights, {
      [`Shoulder${s}`]: `${side}Shoulder`,
      [`UpperArm${s}`]: `${side}Arm`,
      [`LowerArm${s}`]: `${side}ForeArm`,
      [`UpperLeg${s}`]: `${side}UpLeg`,
      [`LowerLeg${s}`]: `${side}Leg`,
      [`Foot${s}`]: `${side}Foot`,
    });
    Object.assign(positions, {
      [`Shoulder${s}`]: `${side}Shoulder`,
      [`UpperArm${s}`]: `${side}Arm`,
      [`LowerArm${s}`]: `${side}ForeArm`,
      [`UpperLeg${s}`]: `${side}UpLeg`,
      [`LowerLeg${s}`]: `${side}Leg`,
      [`Foot${s}`]: `${side}Foot`,
    });
    // IK-Ziele (ohne sichtbare Wirkung) an den Fuß
    for (const n of [`PT${s}`, `PoleTarget${s}`]) if (has(n)) weights[n] = `${side}Foot`;
    // Hand: Wrist (Modular), Hand (Modular Women einzeln), Palm (Character Pack), Palm1–3 (Roboter)
    const hand = [`Wrist${s}`, `Hand${s}`, `Palm${s}`, `Palm2${s}`].find(has);
    for (const n of [`Wrist${s}`, `Hand${s}`, `Palm${s}`, `Palm1${s}`, `Palm2${s}`, `Palm3${s}`, `MiddleHand${s}`])
      if (has(n)) weights[n] = `${side}Hand`;
    if (hand) positions[hand] = `${side}Hand`;
    let handChild = null;
    for (const [src, ours] of FINGERS) {
      const levels = [1, 2, 3, 4].filter((i) => has(`${src}${i}${s}`));
      const map = (i, target, pos) => {
        weights[`${src}${i}${s}`] = target;
        if (pos) positions[`${src}${i}${s}`] = target;
      };
      if (levels.includes(4)) {
        // Glied 1 = Mittelhand (beginnt am Handgelenk)
        map(1, `${side}Hand`, false);
        map(2, `${side}${ours}1`, true);
        map(3, `${side}${ours}2`, true);
        map(4, `${side}${ours}2`, false);
      } else if (levels.includes(3)) {
        map(1, `${side}${ours}1`, true);
        map(2, `${side}${ours}2`, true);
        map(3, `${side}${ours}2`, false);
      } else if (has(`${src}${s}`) || levels.length) {
        // Roboter: „IndexR“/„Index2R“ bzw. „Middle1R“/„Middle2R“
        const first = has(`${src}${s}`) ? `${src}${s}` : `${src}1${s}`;
        weights[first] = `${side}${ours}1`;
        positions[first] = `${side}${ours}1`;
        if (has(`${src}2${s}`)) {
          weights[`${src}2${s}`] = `${side}${ours}2`;
          positions[`${src}2${s}`] = `${side}${ours}2`;
        }
      }
      if (src === "Middle") handChild = levels.includes(4) ? `Middle2${s}` : levels.length ? `Middle1${s}` : handChild;
    }
    // Character Pack: alle Finger in einem Knochen
    if (has(`Fingers${s}`)) {
      weights[`Fingers${s}`] = `${side}Middle1`;
      positions[`Fingers${s}`] = `${side}Middle1`;
      handChild = `Fingers${s}`;
    }
    const thumb1 = [`Thumb1${s}`, `Thumb${s}`].find(has);
    if (thumb1) {
      weights[thumb1] = `${side}Thumb1`;
      positions[thumb1] = `${side}Thumb1`;
    }
    if (has(`Thumb2${s}`)) {
      weights[`Thumb2${s}`] = `${side}Thumb2`;
      positions[`Thumb2${s}`] = `${side}Thumb2`;
    }
    if (has(`Thumb3${s}`)) weights[`Thumb3${s}`] = `${side}Thumb2`;
    aims.push(
      [`Shoulder${s}`, `UpperArm${s}`, `${side}Shoulder`, `${side}Arm`],
      [`UpperArm${s}`, `LowerArm${s}`, `${side}Arm`, `${side}ForeArm`],
    );
    if (hand) aims.push([`LowerArm${s}`, hand, `${side}ForeArm`, `${side}Hand`]);
    if (hand && handChild) aims.push([hand, handChild, `${side}Hand`, `${side}Middle1`]);
    aims.push(
      [`UpperLeg${s}`, `LowerLeg${s}`, `${side}UpLeg`, `${side}Leg`],
      [`LowerLeg${s}`, `Foot${s}`, `${side}Leg`, `${side}Foot`],
    );
  }
  // Endknochen („…_end“) gehören zum Elternknochen
  for (const n of names) {
    const base = n.replace(/_end$/, "");
    if (n !== base && weights[base]) weights[n] = weights[base];
  }
  for (const k of Object.keys(positions)) if (!has(k)) delete positions[k];
  return { weights, positions, aims: aims.filter((a) => has(a[0]) && has(a[1])) };
}

/**
 * Figuren: Datei (Ende des Dateinamens) und Set (Teile „<set>_…“) bzw. ganze Datei (Character Pack, Roboter).
 * `heads`: abweichende Teilenamen im Paket (Tippfehler „Formad_Head“).
 */
export const FIGURES = [
  // Ultimate Modular Men
  { id: "mann-arbeiter", title: "Arbeiter Bruno", file: "Humans_Master.fbx", set: "Worker" },
  { id: "mann-swat", title: "Einsatz Rex", file: "Humans_Master.fbx", set: "Swat" },
  { id: "mann-anzug", title: "Anzug Viktor", file: "Humans_Master.fbx", set: "Suit" },
  { id: "mann-astronaut", title: "Astronaut Juri", file: "Humans_Master.fbx", set: "SpaceSuit" },
  { id: "mann-abenteurer", title: "Abenteurer Finn", file: "Humans_Master.fbx", set: "Adventurer" },
  { id: "mann-strand", title: "Strand Kai", file: "Humans_Master.fbx", set: "Beach" },
  { id: "mann-laessig", title: "Lässig Tom", file: "Humans_Master.fbx", set: "Casual" },
  { id: "mann-laessig2", title: "Lässig Jan", file: "Humans_Master.fbx", set: "Casual2" },
  { id: "mann-bauer", title: "Bauer Toni", file: "Humans_Master.fbx", set: "Farmer" },
  { id: "mann-koenig", title: "König Karl", file: "Humans_Master.fbx", set: "King" },
  { id: "mann-punk", title: "Punk Rico", file: "Humans_Master.fbx", set: "Punk" },
  // Ultimate Modular Women
  { id: "frau-abenteurerin", title: "Abenteurerin Ida", file: "All_together.fbx", set: "Adventurer" },
  { id: "frau-soldatin", title: "Soldatin Kim", file: "All_together.fbx", set: "Soldier" },
  { id: "frau-gala", title: "Gala Greta", file: "All_together.fbx", set: "Formal", heads: ["Formad_Head"] },
  { id: "frau-business", title: "Business Bea", file: "All_together.fbx", set: "Suit" },
  { id: "frau-arbeiterin", title: "Arbeiterin Olga", file: "All_together.fbx", set: "Worker" },
  { id: "frau-edeldame", title: "Edeldame Isolde", file: "All_together.fbx", set: "Medieval" },
  { id: "frau-hexe", title: "Hexe Hilda", file: "All_together.fbx", set: "Witch" },
  { id: "frau-laessig", title: "Lässig Nele", file: "All_together.fbx", set: "Casual" },
  { id: "frau-punk", title: "Punk Roxy", file: "All_together.fbx", set: "Punk" },
  { id: "frau-scifi", title: "Sci-Fi Vega", file: "All_together.fbx", set: "SciFi" },
  // Ultimate Animated Character Pack (glatte Varianten, wo es sie gibt)
  { id: "figur-paul", title: "Freizeit Paul", file: "Smooth_Male_Casual.fbx" },
  { id: "figur-lukas", title: "Langarm Lukas", file: "Male_LongSleeve.fbx" },
  { id: "figur-henri", title: "Hemd Henri", file: "Male_Shirt.fbx" },
  { id: "figur-anton", title: "Anzug Anton", file: "Male_Suit.fbx" },
  { id: "figur-pia", title: "Freizeit Pia", file: "Smooth_Female_Casual.fbx" },
  { id: "figur-alex", title: "Alternativ Alex", file: "Smooth_Female_Alternative.fbx" },
  { id: "figur-klara", title: "Kleid Klara", file: "Smooth_Female_Dress.fbx" },
  { id: "figur-tina", title: "Tanktop Tina", file: "Smooth_Female_TankTop.fbx" },
  // Animated Robot
  { id: "roboter-rob", title: "Roboter Rob", file: "Robot.fbx" },
];

/** Paketname für Manifest und Lizenz */
export function packOf(fig) {
  if (fig.file === "Humans_Master.fbx") return "Ultimate Modular Men";
  if (fig.file === "All_together.fbx") return "Ultimate Modular Women";
  if (fig.file === "Robot.fbx") return "Animated Robot";
  return "Ultimate Animated Character Pack";
}

/** Glänzende Materialien der Pakete (Metall, Gold, Visier …) */
const SHINY = /Metal|Gold|Visor|Earrings|Silver|Chrome|Glass/i;

// ---------------------------------------------------------------- FBX lesen

/** FBX mit dem FBXLoader von three lesen (braucht im Node nur ein paar Browser-Platzhalter, Texturen gibt es keine) */
async function loadFbx(file) {
  globalThis.self ??= globalThis;
  globalThis.window ??= globalThis;
  globalThis.document ??= { createElementNS: () => ({ style: {} }), createElement: () => ({ style: {} }) };
  const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
  const b = await readFile(file);
  const warn = console.warn;
  console.warn = () => {}; // „THREE.FBXLoader: … not supported“ für Kameras/Lichter
  try {
    const group = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
    group.updateMatrixWorld(true);
    return group;
  } finally {
    console.warn = warn;
  }
}

/** Sichtbare Teile einer Figur: Set-Teile („<set>_Head“ …) oder alle Körper der Datei (ohne Waffen) */
function partsOf(group, fig) {
  const out = [];
  const seen = new Set();
  group.traverse((o) => {
    if (!o.isMesh || seen.has(o.name)) return;
    if (fig.set) {
      const m = /^(.+)_(Head|Body|Legs|Pants|Feet)$/.exec(o.name);
      const ok = (m && m[1].toLowerCase() === fig.set.toLowerCase()) || fig.heads?.includes(o.name);
      if (!ok || !o.isSkinnedMesh) return;
    } else if (/Pistol|Sword|Gun|Axe|Shield/i.test(o.name)) return;
    seen.add(o.name);
    out.push(o);
  });
  if (!out.length) throw new Error(`${fig.id}: keine Teile in ${fig.file}`);
  return out;
}

// ---------------------------------------------------------------- Umrechnen

const wpos = (o) => o.getWorldPosition(new Vector3());

/** Echter Elternknochen (FBXLoader verschachtelt je gewichtetem Teil eine Kopie desselben Knochens ineinander) */
function parentBone(b) {
  let p = b.parent;
  while (p?.isBone && p.name === b.name) p = p.parent;
  return p?.isBone ? p : null;
}

/**
 * Teile in unsere Grundhaltung bringen. Das Skelett wird aus den Bind-Matrizen nachgebaut (die Knochen im FBX können
 * in einer Animationspose stehen). Liefert je Teil Eckpunkte, Normalen, Farben, Gewichte – und die neuen
 * Gelenkpositionen sowie die Zuordnung des Skeletts.
 */
export function reposeParts(group, meshes, donorRest) {
  // Knochen (je Name einmal) mit Eltern
  const bones = new Map();
  group.traverse((o) => {
    if (o.isBone && !bones.has(o.name)) bones.set(o.name, o);
  });
  const rig = rigFor(new Set(bones.keys()));
  // Bind-Pose (Welt): aus den Skeletten der gewichteten Teile, sonst die geladene Lage
  const bindWorld = new Map();
  for (const m of meshes)
    if (m.isSkinnedMesh)
      m.skeleton.bones.forEach((b, i) => {
        if (!bindWorld.has(b.name)) bindWorld.set(b.name, m.skeleton.boneInverses[i].clone().invert());
      });
  const wrapper = new Object3D();
  const tree = new Map();
  const build = (name) => {
    if (tree.has(name)) return tree.get(name);
    const b = bones.get(name);
    const p = parentBone(b);
    const o = new Object3D();
    o.name = name;
    tree.set(name, o);
    const parentObj = p ? build(p.name) : wrapper;
    if (!bindWorld.has(name)) {
      // ohne Bind-Matrix: geladene Lage relativ zum Elternknochen
      const local = p ? p.matrixWorld.clone().invert().multiply(b.matrixWorld) : b.matrixWorld.clone();
      bindWorld.set(name, p ? bindWorld.get(p.name).clone().multiply(local) : local);
    }
    const local = p ? bindWorld.get(p.name).clone().invert().multiply(bindWorld.get(name)) : bindWorld.get(name).clone();
    local.decompose(o.position, o.quaternion, o.scale);
    parentObj.add(o);
    return o;
  };
  for (const name of bones.keys()) build(name);
  wrapper.updateMatrixWorld(true);
  const bone = (n) => {
    const o = tree.get(n);
    if (!o) throw new Error(`Quellknochen ${n} fehlt`);
    return o;
  };

  // Blickrichtung: unsere linke Hand liegt bei +x; Größe: Beinlänge wie bei uns; Hüfte an dieselbe Stelle
  if (wpos(bone("UpperArmL")).x < wpos(bone("UpperArmR")).x) wrapper.rotateY(Math.PI);
  wrapper.updateMatrixWorld(true);
  const legSrc = wpos(bone("Hips")).y - wpos(bone("FootL")).y;
  const legDst = donorRest.get("Hips").y - donorRest.get("LeftFoot").y;
  wrapper.scale.multiplyScalar(legDst / legSrc);
  wrapper.updateMatrixWorld(true);
  wrapper.position.add(
    donorRest
      .get("Hips")
      .clone()
      .sub(wpos(bone("Hips"))),
  );
  wrapper.updateMatrixWorld(true);

  const dir = (a, b) => b.clone().sub(a).normalize();
  for (const [src, srcChild, ours, oursChild] of rig.aims) {
    const b = bone(src);
    wrapper.updateMatrixWorld(true);
    const cur = dir(wpos(b), wpos(bone(srcChild)));
    const want = dir(donorRest.get(ours), donorRest.get(oursChild));
    const q = new Quaternion().setFromUnitVectors(cur, want);
    const world = b.getWorldQuaternion(new Quaternion());
    const parentWorld = b.parent.getWorldQuaternion(new Quaternion());
    b.quaternion.copy(parentWorld.invert().multiply(q.multiply(world)));
  }
  wrapper.updateMatrixWorld(true);
  const posed = new Map([...tree].map(([name, o]) => [name, o.matrixWorld.clone()]));

  const parts = [];
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const n = pos.count;
    // je Eckpunkt: Liste [Knochen, Gewicht] und Matrizen (neue Lage · Bind⁻¹ · Teil → Bind-Raum)
    let names;
    let jointMats;
    let weightsOf;
    if (mesh.isSkinnedMesh) {
      names = mesh.skeleton.bones.map((b) => b.name);
      jointMats = mesh.skeleton.boneInverses.map((inv, i) => {
        const m = posed.get(names[i]);
        if (!m) throw new Error(`${mesh.name}: Knochen ${names[i]} fehlt im Skelett`);
        return m.clone().multiply(inv).multiply(mesh.bindMatrix);
      });
      const si = g.getAttribute("skinIndex");
      const sw = g.getAttribute("skinWeight");
      weightsOf = (i) => {
        const list = [];
        for (let c = 0; c < 4; c++) {
          const w = sw.getComponent(i, c);
          if (w > 0) list.push([si.getComponent(i, c), w]);
        }
        return list;
      };
    } else {
      // starres Teil am Knochen (Roboter): ganz an diesem Knochen
      let p = mesh.parent;
      while (p && !p.isBone) p = p.parent;
      if (!p) throw new Error(`${mesh.name}: weder gewichtet noch an einem Knochen`);
      const rel = p.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
      names = [p.name];
      jointMats = [posed.get(p.name).clone().multiply(rel)];
      weightsOf = () => [[0, 1]];
    }
    const mats = [mesh.material].flat();
    const groups = g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : n, materialIndex: 0 }];
    const out = {
      name: mesh.name,
      count: n,
      positions: new Float32Array(n * 3),
      normals: new Float32Array(n * 3),
      colors: new Float32Array(n * 3),
      rm: new Float32Array(n * 2),
      em: new Float32Array(n * 3),
      weights: [],
      indices: [],
    };
    const v = new Vector3();
    const nv = new Vector3();
    const m = new Matrix4();
    const nm = new Matrix3();
    for (let i = 0; i < n; i++) {
      m.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      const list = [];
      for (const [j, w] of weightsOf(i)) {
        const e = jointMats[j].elements;
        for (let t = 0; t < 16; t++) m.elements[t] += w * e[t];
        list.push([names[j], w]);
      }
      if (!list.length) throw new Error(`${mesh.name}: Eckpunkt ${i} ohne Gewichte`);
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      out.positions.set([v.x, v.y, v.z], i * 3);
      nv.fromBufferAttribute(nor, i).applyMatrix3(nm.getNormalMatrix(m)).normalize();
      out.normals.set([nv.x, nv.y, nv.z], i * 3);
      out.weights.push(list);
    }
    // Farben je Materialgruppe. Blender schreibt Materialfarben linear ins FBX, der FBXLoader rechnet sie trotzdem
    // von sRGB nach linear um (alles viel zu dunkel) – das wird hier rückgängig gemacht.
    for (const grp of groups) {
      const mat = mats[grp.materialIndex ?? 0] ?? mats[0];
      const shiny = SHINY.test(mat.name);
      const col = mat.color.clone().convertLinearToSRGB();
      const em = (mat.emissive ?? mat.color.clone().setRGB(0, 0, 0)).clone().convertLinearToSRGB();
      const k2 = mat.emissiveIntensity ?? 1;
      for (let k = grp.start; k < Math.min(grp.start + grp.count, g.index ? g.index.count : n); k++) {
        const i = g.index ? g.index.getX(k) : k;
        out.indices.push(i);
        out.colors.set([col.r, col.g, col.b], i * 3);
        out.rm.set(shiny ? [0.3, 0.6] : [0.65, 0], i * 2);
        out.em.set([em.r * k2, em.g * k2, em.b * k2], i * 3);
      }
    }
    parts.push(out);
  }
  const jointPos = new Map([...posed].map(([name, mtx]) => [name, new Vector3().setFromMatrixPosition(mtx)]));
  return { parts, jointPos, rig };
}

async function buildFigure(fig, group) {
  const meshes = partsOf(group, fig);
  const donor = await readDonor();
  const { doc, r, buffer, named, index, restOld } = donor;
  const { parts, jointPos, rig } = reposeParts(group, meshes, restOld);

  const target = new Map();
  for (const [src, ours] of Object.entries(rig.positions))
    if (jointPos.has(src) && named.has(ours)) target.set(ours, jointPos.get(src));
  rebindDonor(donor, target);

  const material = doc
    .createMaterial("Figur (Werte je Eckpunkt)")
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(0.6)
    .setMetallicFactor(0)
    .setExtras({ vertexPBR: true });
  const meshNode = r.listNodes().find((nd) => nd.getMesh() && nd.getSkin());
  const old = meshNode.getMesh();
  const mesh = doc.createMesh(`${fig.title} Body`);
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  let triangles = 0;
  for (const p of parts) {
    const { jArr, wArr } = remapWeights(p.weights, rig.weights, index, `${fig.id}/${p.name}`);
    triangles += p.indices.length / 3;
    mesh.addPrimitive(
      doc
        .createPrimitive()
        .setMaterial(material)
        .setIndices(acc("SCALAR", p.count > 65535 ? new Uint32Array(p.indices) : new Uint16Array(p.indices)))
        .setAttribute("POSITION", acc("VEC3", p.positions))
        .setAttribute("NORMAL", acc("VEC3", p.normals))
        .setAttribute("JOINTS_0", acc("VEC4", jArr))
        .setAttribute("WEIGHTS_0", acc("VEC4", wArr))
        .setAttribute("COLOR_0", acc("VEC3", p.colors))
        .setAttribute("_RM", acc("VEC2", p.rm))
        .setAttribute("_EM", acc("VEC3", p.em)),
    );
  }
  // ein Material → ein Teil (ein Zeichenaufruf je Figur)
  const prims = mesh.listPrimitives();
  if (prims.length > 1) {
    const joined = joinPrimitives(prims);
    for (const p of prims) {
      mesh.removePrimitive(p);
      p.dispose();
    }
    mesh.addPrimitive(joined);
  }
  meshNode.setMesh(mesh).setName(`${fig.title} Body`);
  old.dispose();
  for (const m of r.listMaterials()) if (m !== material) m.dispose();
  r.listScenes()[0].listChildren()[0]?.setName(`${fig.title} Rig`);
  await doc.transform(weld(), prune());
  const glb = Buffer.from(await io.writeBinary(doc));
  await writeFile(path.join(avatarsDir, `${fig.id}.glb`), glb);
  return { glb, triangles, joints: donor.joints.length };
}

// ---------------------------------------------------------------- Ablauf

/** Eingaben (Dateien oder Ordner) → FBX-Dateien; hochgeladene Dateien dürfen einen Präfix tragen („1a2b-Robot.fbx“) */
async function fbxFiles(inputs) {
  const out = [];
  for (const p of inputs) {
    if (!existsSync(p)) throw new Error(`${p} fehlt`);
    if (statSync(p).isDirectory()) {
      for (const e of await readdir(p, { withFileTypes: true, recursive: true }))
        if (e.isFile() && /\.fbx$/i.test(e.name)) out.push(path.join(e.parentPath ?? e.path, e.name));
    } else out.push(p);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const only = args.filter((a) => a.startsWith("--nur=")).flatMap((a) => a.slice(6).split(","));
  const files = await fbxFiles(args.filter((a) => !a.startsWith("--")));
  if (!files.length) throw new Error("FBX-Dateien oder Ordner der Pakete angeben (z. B. Humans_Master.fbx)");
  const fileFor = (name) =>
    files.find((f) => path.basename(f) === name) ?? files.find((f) => path.basename(f).endsWith(`-${name}`));
  const loaded = new Map();
  const manifestPath = path.join(avatarsDir, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const donor = manifest.find((m) => m.file === `${DONOR}.glb`);
  for (const fig of FIGURES) {
    if (only.length && !only.includes(fig.id)) continue;
    const file = fileFor(fig.file);
    if (!file) {
      console.log(`– ${fig.id}: ${fig.file} nicht angegeben, übersprungen`);
      continue;
    }
    if (!loaded.has(file)) loaded.set(file, await loadFbx(file));
    const { glb, triangles, joints } = await buildFigure(fig, loaded.get(file));
    const entry = {
      file: `${fig.id}.glb`,
      motionVersion: donor.motionVersion,
      bytes: glb.length,
      sha256: createHash("sha256").update(glb).digest("hex"),
      triangles,
      joints,
      clips: donor.clips,
      source: `Quaternius – ${packOf(fig)} (CC0)`,
      // Kleidung kommt aus dem Paket: die App färbt sie nicht im Künstler-Outfit um
      fixedOutfit: true,
    };
    const at = manifest.findIndex((m) => m.file === entry.file);
    if (at >= 0) manifest[at] = entry;
    else manifest.push(entry);
    console.log(`✓ ${fig.id}: ${triangles} Dreiecke, ${(glb.length / 1e6).toFixed(2)} MB`);
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
