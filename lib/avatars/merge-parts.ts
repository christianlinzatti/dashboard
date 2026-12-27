import {
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SkinnedMesh,
  type Bone,
  type Material,
  type Object3D,
} from "three";
import { applyVertexPbr } from "./vertex-pbr";

/**
 * Teile einer Figur zur Laufzeit zusammenlegen: weniger Zeichenaufrufe, gleiches Bild.
 *
 * Eine Figur besteht aus mehreren Teilen, je eines pro Material (Anzug, Rüstung, Leuchtstreifen, Haut …), damit die
 * App sie je Künstler umfärben kann. Jedes Teil kostet einen Zeichenaufruf – und die Live-Bildschirme filmen die Figur
 * ein zweites Mal. Nach dem Umfärben stehen die Farben fest: Sie wandern hier wie in scripts/avatar-merge.mjs in die
 * Eckpunkte (Farbe, Rauheit/Metall, Leuchten), und alle Teile passen in ein Teil mit einem Material
 * (lib/avatars/vertex-pbr.ts). Teile mit Texturen, Transparenz oder Morph-Zielen bleiben, wie sie sind.
 */

type Std = MeshStandardMaterial;

/** Material lässt sich in Werte je Eckpunkt übersetzen (keine Texturen, undurchsichtig) */
function bakeable(m: Material): m is Std {
  const s = m as Std;
  if (!s.isMeshStandardMaterial) return false;
  if (s.map || s.emissiveMap || s.normalMap || s.roughnessMap || s.metalnessMap || s.alphaMap || s.aoMap || s.lightMap)
    return false;
  return !s.transparent && s.opacity >= 1 && !s.alphaTest && !s.wireframe;
}

const isVertexPbr = (m: Material) => !!m.userData?.vertexPBR || !!m.userData?.vertexPbrApplied;

/** Werte je Eckpunkt eines Teils: aus dem Material bzw. (gemeinsames Figurenmaterial) aus den Attributen */
type Baked = { color: Float32Array; rm: Float32Array; em: Float32Array; ko: Float32Array };

function bake(
  geo: BufferGeometry,
  materials: Std[],
  groups: Array<{ start: number; count: number; materialIndex: number }>,
  jacke?: (name: string) => boolean,
): Baked {
  const n = geo.getAttribute("position").count;
  const color = new Float32Array(n * 3);
  const rm = new Float32Array(n * 2);
  const em = new Float32Array(n * 3);
  const ko = new Float32Array(jacke ? n * 2 : 0);
  const vc = geo.getAttribute("color");
  const vrm = geo.getAttribute("_rm");
  const vem = geo.getAttribute("_em");
  const index = geo.getIndex();
  for (const g of groups) {
    const m = materials[g.materialIndex]!;
    const own = isVertexPbr(m);
    const anzug = jacke?.(m.name);
    const end = Math.min(g.start + g.count, index ? index.count : n);
    for (let k = g.start; k < end; k++) {
      const i = index ? index.getX(k) : k;
      if (anzug) ko[i * 2] = 1;
      const tint = vc && (own || m.vertexColors) ? [vc.getX(i), vc.getY(i), vc.getZ(i)] : [1, 1, 1];
      color[i * 3] = m.color.r * tint[0]!;
      color[i * 3 + 1] = m.color.g * tint[1]!;
      color[i * 3 + 2] = m.color.b * tint[2]!;
      if (own && vrm && vem) {
        rm[i * 2] = vrm.getX(i);
        rm[i * 2 + 1] = vrm.getY(i);
        em.set([vem.getX(i), vem.getY(i), vem.getZ(i)], i * 3);
      } else {
        rm[i * 2] = m.roughness;
        rm[i * 2 + 1] = m.metalness;
        const k2 = m.emissiveIntensity;
        em.set([m.emissive.r * k2, m.emissive.g * k2, m.emissive.b * k2], i * 3);
      }
    }
  }
  return { color, rm, em, ko };
}

const groupsOf = (geo: BufferGeometry, materials: Material[]) =>
  materials.length > 1 && geo.groups.length
    ? geo.groups.map((g) => ({ start: g.start, count: g.count, materialIndex: g.materialIndex ?? 0 }))
    : [{ start: 0, count: geo.getIndex()?.count ?? geo.getAttribute("position").count, materialIndex: 0 }];

/** Gemeinsames Material für zusammengelegte Teile (Werte je Eckpunkt) */
function sharedMaterial(side: Material["side"], flatShading: boolean) {
  const m = new MeshStandardMaterial({ color: "#ffffff", side, flatShading });
  m.name = "Figur (zur Laufzeit zusammengelegt)";
  applyVertexPbr(m);
  return m;
}

/** Geometrien (alle mit denselben Attributen) aneinanderhängen; Indizes werden verschoben */
function concat(parts: Array<{ geo: BufferGeometry; extra: Record<string, BufferAttribute> }>, names: string[]) {
  const total = parts.reduce((s, p) => s + p.geo.getAttribute("position").count, 0);
  const out = new BufferGeometry();
  for (const name of names) {
    const first = parts[0]!.extra[name] ?? (parts[0]!.geo.getAttribute(name) as BufferAttribute);
    const size = first.itemSize;
    const Arr = name === "skinIndex" ? Uint16Array : Float32Array;
    const arr = new Arr(total * size);
    let at = 0;
    for (const p of parts) {
      const a = p.extra[name] ?? (p.geo.getAttribute(name) as BufferAttribute);
      const count = p.geo.getAttribute("position").count;
      for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) arr[(at + i) * size + c] = a.getComponent(i, c);
      at += count;
    }
    out.setAttribute(name, new BufferAttribute(arr, size));
  }
  const indices: number[] = [];
  let offset = 0;
  for (const p of parts) {
    const count = p.geo.getAttribute("position").count;
    const idx = p.geo.getIndex();
    if (idx) for (let k = 0; k < idx.count; k++) indices.push(idx.getX(k) + offset);
    else for (let k = 0; k < count; k++) indices.push(k + offset);
    offset += count;
  }
  out.setIndex(indices);
  return out;
}

type Merged = { geometries: BufferGeometry[]; materials: Material[]; before: number; after: number };

/**
 * Gewichtete Teile einer Figur (gleiches Skelett, gleicher Elternknoten) zu einem Teil zusammenlegen. Die Originale
 * werden aus dem Modell genommen (ihre Geometrien gehören dem Lade-Cache und bleiben unberührt). Mit `jacke` bekommt jeder
 * Eckpunkt ein Merkmal `_ko` (x = 1: dieses Material gehört zum Anzug oder zur Rüstung) für die Kostüme (components/stage/figur/garderobe.ts).
 */
export function mergeSkinnedParts(model: Object3D, jacke?: (material: string) => boolean): Merged {
  const result: Merged = { geometries: [], materials: [], before: 0, after: 0 };
  const buckets = new Map<string, SkinnedMesh[]>();
  model.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh || !m.visible) return;
    result.before++;
    const mats = [m.material].flat();
    const geo = m.geometry;
    if (!mats.every(bakeable) || Object.keys(geo.morphAttributes).length || !geo.getAttribute("normal")) return;
    if (!geo.getAttribute("skinIndex") || !geo.getAttribute("skinWeight")) return;
    const side = (mats[0] as Std).side;
    const flat = (mats[0] as Std).flatShading;
    if (mats.some((x) => (x as Std).side !== side || (x as Std).flatShading !== flat)) return;
    const key = `${m.parent?.uuid}|${m.matrix.elements.join(",")}|${m.bindMatrix.elements.join(",")}|${side}|${flat}`;
    buckets.set(key, [...(buckets.get(key) ?? []), m]);
  });
  let merged = 0;
  for (const meshes of buckets.values()) {
    if (meshes.length < (jacke ? 1 : 2)) continue;
    const ref = meshes[0]!;
    const bones = ref.skeleton.bones;
    const boneIndex = new Map<Bone, number>(bones.map((b, i) => [b, i]));
    // alle Knochen der anderen Teile müssen im Skelett des ersten stecken
    if (!meshes.every((m) => m.skeleton.bones.every((b) => boneIndex.has(b)))) continue;
    const parts = meshes.map((m) => {
      const mats = [m.material].flat() as Std[];
      const baked = bake(m.geometry, mats, groupsOf(m.geometry, mats), jacke);
      // Knochen-Indizes auf das gemeinsame Skelett umrechnen
      const si = m.geometry.getAttribute("skinIndex");
      const remapped = new Uint16Array(si.count * 4);
      for (let i = 0; i < si.count; i++)
        for (let c = 0; c < 4; c++) remapped[i * 4 + c] = boneIndex.get(m.skeleton.bones[si.getComponent(i, c)]!) ?? 0;
      return {
        geo: m.geometry,
        extra: {
          color: new BufferAttribute(baked.color, 3),
          _rm: new BufferAttribute(baked.rm, 2),
          _em: new BufferAttribute(baked.em, 3),
          ...(jacke && { _ko: new BufferAttribute(baked.ko, 2) }),
          skinIndex: new BufferAttribute(remapped, 4),
        },
      };
    });
    const geo = concat(parts, ["position", "normal", "skinIndex", "skinWeight", "color", "_rm", "_em", ...(jacke ? ["_ko"] : [])]);
    geo.computeBoundingSphere();
    const firstMat = [ref.material].flat()[0] as Std;
    const material = sharedMaterial(firstMat.side, firstMat.flatShading);
    const mesh = new SkinnedMesh(geo, material);
    mesh.name = `${ref.name}_zusammengelegt`;
    mesh.matrix.copy(ref.matrix);
    mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.frustumCulled = ref.frustumCulled;
    mesh.castShadow = meshes.some((m) => m.castShadow);
    mesh.receiveShadow = meshes.some((m) => m.receiveShadow);
    mesh.renderOrder = ref.renderOrder;
    mesh.bind(ref.skeleton, ref.bindMatrix);
    ref.parent!.add(mesh);
    for (const m of meshes) m.removeFromParent();
    result.geometries.push(geo);
    result.materials.push(material);
    merged += meshes.length - 1;
  }
  result.after = result.before - merged;
  return result;
}

const M = new Matrix4();

/**
 * Starre Teile unter einem Knoten (Zubehör: Hut, Kopfhörer, Brille, Mikrofon) zu einem Teil zusammenlegen. Die
 * Lage jedes Teils (relativ zum Knoten) wandert in die Eckpunkte. Gibt das neue Teil zurück (oder null).
 */
export function mergeRigidChildren(group: Object3D): Mesh | null {
  const meshes: Mesh[] = [];
  group.updateMatrix();
  group.traverse((o) => {
    const m = o as Mesh;
    if (m !== group && m.isMesh && !(m as SkinnedMesh).isSkinnedMesh && [m.material].flat().every(bakeable)) meshes.push(m);
  });
  if (meshes.length < 2) return null;
  const sides = new Set(meshes.map((m) => ([m.material].flat()[0] as Std).side));
  if (sides.size > 1) return null;
  const parts = meshes.map((m) => {
    // Lage relativ zur Gruppe (Teile können verschachtelt sein)
    M.identity();
    for (let o: Object3D | null = m; o && o !== group; o = o.parent) {
      o.updateMatrix();
      M.premultiply(o.matrix);
    }
    const geo = m.geometry.clone().applyMatrix4(M);
    const mats = [m.material].flat() as Std[];
    const baked = bake(geo, mats, groupsOf(geo, mats));
    return {
      geo,
      extra: {
        color: new BufferAttribute(baked.color, 3),
        _rm: new BufferAttribute(baked.rm, 2),
        _em: new BufferAttribute(baked.em, 3),
      },
    };
  });
  const geo = concat(parts, ["position", "normal", "color", "_rm", "_em"]);
  for (const p of parts) p.geo.dispose();
  geo.computeBoundingSphere();
  const mesh = new Mesh(geo, sharedMaterial([...sides][0]!, false));
  mesh.name = "Zubehör (zusammengelegt)";
  for (const m of meshes) m.removeFromParent();
  group.add(mesh);
  return mesh;
}
