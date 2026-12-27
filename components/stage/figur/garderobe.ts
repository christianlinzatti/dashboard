import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import type { Rumpf } from "@/components/stage/rumpf";
import type { Garderobe } from "@/lib/avatars/garderobe";
import { applyVertexPbr } from "@/lib/avatars/vertex-pbr";
import { rng } from "@/lib/dance/rng";

/**
 * Bühnenkostüme (Auswahl: lib/avatars/garderobe.ts). Zwei Sorten:
 *
 * - auf dem Stoff: Glitzerjacke und Leuchtstreifen malt der Shader auf Oberkörper und Arme, leuchtende Sohlen auf die Schuhe
 * - um den Körper: Kette, Schal, Halstuch, Federboa und Umhang werden in der Grundhaltung am gemessenen Rumpf angepasst und
 *   als ein Teil an die Figur gehängt; was herabhängt, schwingt an eigenen Knochen nach (figur/schwung.ts)
 *
 * Alles leuchtet über einen Wert je Figur (`leuchte`), der im Refrain im Takt pulst – kein Licht, höchstens ein Zeichenaufruf mehr.
 */

type Uniforms = {
  uKoLeucht: { value: number };
  uKoZeit: { value: number };
  /** 0 = nur Leuchten, 1 = Glitzer, 2 = Streifen */
  uKoArt: { value: number };
  uKoFarbe: { value: Color };
};

type KostuemTeil = { leuchte(staerke: number, tMs: number): void };

const ARME = /^(Left|Right)(Shoulder|Arm|ForeArm)$/;
const OBERKOERPER = new Set(["Chest", "Spine"]);
const FUESSE = /^(Left|Right)(Foot|Toe)/;
/** Höhe der leuchtenden Sohle (m) */
const SOHLE = 0.05;

const V = new Vector3();

/** Shader des Figurenmaterials um das Kostüm erweitern (Merkmal je Eckpunkt: `_ko`, Lage in der Grundhaltung: `_kp`) */
function kostuemShader(m: MeshStandardMaterial, uniforms: Uniforms) {
  applyVertexPbr(m);
  const basis = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    basis.call(m, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec2 _ko;\nattribute vec3 _kp;\nvarying vec2 vKo;\nvarying vec3 vKp;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKo = _ko;\nvKp = _kp;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
varying vec2 vKo;
varying vec3 vKp;
uniform float uKoLeucht;
uniform float uKoZeit;
uniform float uKoArt;
uniform vec3 uKoFarbe;
vec3 koZufall(vec3 c) {
  vec3 q = fract(c * vec3(0.1031, 0.1130, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yxx) * q.zyx);
}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
float koStoff = clamp(vKo.x, 0.0, 1.0);
float koGlitzer = koStoff * (1.0 - step(1.5, uKoArt)) * step(0.5, uKoArt);
float koStreifen = koStoff * step(1.5, uKoArt);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + uKoFarbe * 0.3, koGlitzer);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.3, koStreifen);`,
      )
      .replace("float roughnessFactor = vFigRM.x;", "float roughnessFactor = mix(vFigRM.x, 0.32, koGlitzer);")
      .replace(
        "totalEmissiveRadiance = vFigEM;",
        /* glsl */ `totalEmissiveRadiance = vFigEM * (1.0 + 0.9 * uKoLeucht);
// Pailletten: jede Zelle spiegelt in ihre eigene Richtung und blitzt auf, wenn die Figur sich dreht
if (koGlitzer > 0.01) {
  vec3 koZelle = floor(vKp * 62.0);
  vec3 koRnd = koZufall(koZelle);
  vec3 koN = normalize(normal + (koRnd - 0.5) * 1.5);
  vec3 koH = normalize(normalize(vViewPosition) + vec3(0.25, 0.6, 0.35));
  float koBlitz = pow(clamp(dot(koN, koH), 0.0, 1.0), 12.0);
  float koPunkt = 1.0 - smoothstep(0.3, 0.62, length(fract(vKp * 62.0) - 0.5));
  float koTakt = 0.55 + 0.45 * sin(uKoZeit * 4.0 + koRnd.x * 6.283);
  totalEmissiveRadiance += mix(uKoFarbe, vec3(1.0), 0.45) * koGlitzer * koPunkt * koTakt * (koBlitz * (1.1 + 2.2 * uKoLeucht) + 0.05 + 0.2 * uKoLeucht);
}
// Leuchtstreifen: Ringe um Körper und Arme, eine helle Welle läuft hinauf
if (koStreifen > 0.01) {
  float koL = abs(fract(vKp.y * 9.0) - 0.5);
  float koWelle = 0.5 + 0.5 * sin(vKp.y * 9.0 - uKoZeit * 5.0);
  totalEmissiveRadiance += uKoFarbe * koStreifen * (1.0 - smoothstep(0.07, 0.12, koL)) * (0.35 + 1.5 * uKoLeucht * (0.4 + 0.6 * koWelle));
}
// Sohlen
totalEmissiveRadiance += uKoFarbe * smoothstep(0.35, 0.65, vKo.y) * (0.3 + 1.6 * uKoLeucht);`,
      );
  };
  m.customProgramCacheKey = () => "figur-kostuem";
  m.needsUpdate = true;
}

type Kette = { parent: Object3D; knochen: number[]; punkte: Vector3[] };
type Gewichte = Array<readonly [number, number]>;

/** Sammelt die Formen eines Kostüms mit Farbe und Knochen je Eckpunkt */
class Schneider {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private rm: number[] = [];
  private em: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private idx: number[] = [];
  readonly knochen: Bone[] = [];
  private nr = 90;

  constructor(private readonly brust: Bone) {
    this.knochen.push(brust);
  }

  /** lose Kette an der Brust: erster Punkt = Ansatz, letzter = Spitze */
  kette(art: string, punkte: Vector3[]): Kette {
    const nr = this.nr++;
    const knochen: number[] = [];
    let davor: Object3D = this.brust;
    punkte.forEach((p, i) => {
      const b = new Bone();
      b.name = `Schwung_${art}_${nr}_${i}`;
      b.position.copy(p);
      b.updateMatrixWorld(true);
      davor.attach(b);
      knochen.push(this.knochen.push(b) - 1);
      davor = b;
    });
    return { parent: this.brust, knochen, punkte };
  }

  /** Form (Weltmaße in der Grundhaltung) anfügen; ohne Kette hängt sie fest an der Brust */
  add(geo: BufferGeometry, farbe: Color, o: { rau?: number; metall?: number; leucht?: Color; kette?: Kette } = {}) {
    const p = geo.getAttribute("position");
    const n = geo.getAttribute("normal");
    const ab = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i);
      this.pos.push(V.x, V.y, V.z);
      const g = o.kette ? gewichte(o.kette, V) : ([[0, 1]] as Gewichte);
      for (let k = 0; k < 4; k++) {
        this.si.push(g[k]?.[0] ?? 0);
        this.sw.push(g[k]?.[1] ?? 0);
      }
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(farbe.r, farbe.g, farbe.b);
      this.rm.push(o.rau ?? 0.7, o.metall ?? 0.05);
      this.em.push(o.leucht?.r ?? 0, o.leucht?.g ?? 0, o.leucht?.b ?? 0);
    }
    const index = geo.getIndex();
    for (let k = 0; k < (index?.count ?? p.count); k++) this.idx.push(ab + (index ? index.getX(k) : k));
    geo.dispose();
  }

  fertig(model: Object3D, uniforms: Uniforms): { geo: BufferGeometry; material: Material } | null {
    if (!this.pos.length) return null;
    const geo = new BufferGeometry();
    const f = (a: number[], n: number) => new BufferAttribute(new Float32Array(a), n);
    geo.setAttribute("position", f(this.pos, 3));
    geo.setAttribute("normal", f(this.nor, 3));
    geo.setAttribute("color", f(this.col, 3));
    geo.setAttribute("_rm", f(this.rm, 2));
    geo.setAttribute("_em", f(this.em, 3));
    geo.setAttribute("_ko", new BufferAttribute(new Float32Array((this.pos.length / 3) * 2), 2));
    geo.setAttribute("_kp", f(this.pos, 3));
    geo.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(this.si), 4));
    geo.setAttribute("skinWeight", f(this.sw, 4));
    geo.setIndex(this.idx);
    const material = new MeshStandardMaterial({ color: "#ffffff", side: DoubleSide });
    kostuemShader(material, uniforms);
    const mesh = new SkinnedMesh(geo, material);
    mesh.name = "Kostüm";
    mesh.userData.kostuem = true;
    mesh.castShadow = true;
    // die Formen stehen in Weltmaßen der Grundhaltung: Teil ohne eigene Lage binden, dann unter die (skalierte) Figur hängen
    mesh.updateMatrixWorld(true);
    model.updateMatrixWorld(true);
    mesh.bind(new Skeleton(this.knochen), mesh.matrixWorld.clone());
    model.attach(mesh);
    return { geo, material };
  }
}

/** Gewichte eines Punkts entlang einer Kette: am Ansatz fest an der Brust, an den Gelenken weich zum nächsten Glied */
function gewichte(k: Kette, p: Vector3): Gewichte {
  let best = Infinity;
  let s = 0;
  const ab = new Vector3();
  const ap = new Vector3();
  for (let i = 0; i < k.punkte.length - 1; i++) {
    ab.subVectors(k.punkte[i + 1]!, k.punkte[i]!);
    ap.subVectors(p, k.punkte[i]!);
    const t = Math.min(Math.max(ap.dot(ab) / ab.lengthSq(), 0), 1);
    const d = ap.addScaledVector(ab, -t).length();
    if (d < best - 1e-9) {
      best = d;
      s = i + t;
    }
  }
  const j = Math.min(Math.round(s), k.punkte.length - 2);
  const u = Math.min(Math.max(j === 0 ? s / 0.35 : (s - j + 0.35) / 0.7, 0), 1);
  const w = u * u * (3 - 2 * u);
  return [
    [j === 0 ? 0 : k.knochen[j - 1]!, 1 - w],
    [k.knochen[j]!, w],
  ];
}

/** Band oder Röhre entlang eines Wegs: `breit` quer (links–rechts am Körper), `dick` vom Körper weg */
function roehre(weg: Vector3[], breit: (t: number) => number, dick: (t: number) => number, seiten = 8): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const t = new Vector3();
  const quer = new Vector3();
  const ab = new Vector3();
  const mitte = weg.reduce((m, p) => m.add(p), new Vector3()).divideScalar(weg.length);
  weg.forEach((p, i) => {
    t.subVectors(weg[Math.min(i + 1, weg.length - 1)]!, weg[Math.max(i - 1, 0)]!).normalize();
    // „weg vom Körper“: waagrecht von der Mitte nach außen
    ab.set(p.x - mitte.x * 0.2, 0, p.z).normalize();
    quer.crossVectors(ab, t).normalize();
    ab.crossVectors(t, quer).normalize();
    const u = i / (weg.length - 1);
    for (let k = 0; k < seiten; k++) {
      const a = (2 * Math.PI * k) / seiten;
      const [c, s] = [Math.cos(a) * breit(u), Math.sin(a) * dick(u)];
      pos.push(p.x + quer.x * c + ab.x * s, p.y + quer.y * c + ab.y * s, p.z + quer.z * c + ab.z * s);
      if (i) {
        const [o, n] = [(i - 1) * seiten, i * seiten];
        const l = (k + 1) % seiten;
        idx.push(o + k, o + l, n + k, n + k, o + l, n + l);
      }
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Rasterweite der vermessenen Vorderseite (m) */
const RASTER = 0.01;
const VORDERSEITE = /^(Hips|Spine|Chest|Neck|(Left|Right)Shoulder)$/;

/**
 * Vorderseite des Oberkörpers als Höhenkarte: je Zentimeter (x, y) das vorderste z der Dreiecke. Genauer als die Ellipsen
 * des Rumpfs – fertige Figuren haben Brust, Kragen und Gürtel, in denen Kette und Boa sonst verschwänden.
 */
function vorderseite(model: Object3D): (x: number, y: number) => number {
  const karte = new Map<number, number>();
  const feld = (i: number, j: number) => i * 4096 + j;
  const ecken = [new Vector3(), new Vector3(), new Vector3()];
  const [a, b, c] = ecken as [Vector3, Vector3, Vector3];
  model.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    const index = m.geometry.getIndex();
    const vorne = m.skeleton.bones.map((k) => VORDERSEITE.test(k.name));
    const dabei = (i: number) => {
      let w = 0;
      for (let k = 0; k < 4; k++) if (vorne[skinIndex!.getComponent(i, k)]) w += skinWeight!.getComponent(i, k);
      return w > 0.5;
    };
    const n = index?.count ?? position!.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const ids = [t, t + 1, t + 2].map((k) => (index ? index.getX(k) : k));
      if (!ids.every(dabei)) continue;
      ids.forEach((id, k) => m.getVertexPosition(id, ecken[k]!).applyMatrix4(m.matrixWorld));
      const flaeche = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (Math.abs(flaeche) < 1e-9) continue;
      const von = (k: "x" | "y") => Math.ceil(Math.min(a[k], b[k], c[k]) / RASTER);
      const bis = (k: "x" | "y") => Math.floor(Math.max(a[k], b[k], c[k]) / RASTER);
      for (let i = von("x"); i <= bis("x"); i++)
        for (let j = von("y"); j <= bis("y"); j++) {
          const [x, y] = [i * RASTER, j * RASTER];
          const u = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / flaeche;
          const v = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / flaeche;
          if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
          const z = a.z + (b.z - a.z) * u + (c.z - a.z) * v;
          const k = feld(i, j);
          if (z > (karte.get(k) ?? -Infinity)) karte.set(k, z);
        }
    }
  });
  return (x, y) => {
    let z = -Infinity;
    const [i, j] = [Math.round(x / RASTER), Math.round(y / RASTER)];
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) z = Math.max(z, karte.get(feld(i + di, j + dj)) ?? -Infinity);
    return z;
  };
}

/** Maße des Oberkörpers in der Grundhaltung (Welt, m) */
function masse(model: Object3D, rumpf: Rumpf, minY: number) {
  const ort = (n: string) => model.getObjectByName(n)?.getWorldPosition(new Vector3());
  const hals = ort("Neck") ?? rumpf.ruhe.brust.ort.clone();
  const schulter = ort("LeftArm") ?? hals.clone().add(new Vector3(0.18, -0.05, 0));
  const { x: hx, y: hy, z: hz } = rumpf.ruhe.huefte.ort;
  const scheibe = (y: number) => {
    const s = Math.min(Math.max((y - rumpf.y0) / 0.05 + 2, 0), rumpf.scheiben.length - 1.001);
    const i = Math.floor(s);
    const [a, b] = [rumpf.scheiben[i]!, rumpf.scheiben[i + 1] ?? rumpf.scheiben[i]!];
    return [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * (s - i)) as [number, number, number];
  };
  const vorderste = vorderseite(model);
  /** Vorderseite des Oberkörpers an der Stelle (x, y) */
  const vorn = (x: number, y: number) => {
    const [rx, v] = scheibe(y);
    const u = Math.min(Math.abs(x - hx) / Math.max(rx, 0.05), 0.95);
    return Math.max(hz + v * Math.sqrt(1 - u * u), vorderste(x, y));
  };
  // Hals und Schultern: Umfang knapp über dem Ansatz, dann wie hoch der Körper gleich daneben ist (dort liegt alles auf)
  const r: number[] = [];
  const punkte: Vector3[] = [];
  model.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    const koerper = m.skeleton.bones.map((b) => OBERKOERPER.has(b.name) || ARME.test(b.name));
    for (let i = 0; i < position!.count; i++) {
      m.getVertexPosition(i, V).applyMatrix4(m.matrixWorld);
      if (Math.abs(V.y - hals.y - 0.03) < 0.03 && Math.abs(V.x - hx) < 0.16) r.push(Math.hypot(V.x - hals.x, V.z - hals.z));
      if (skinWeight!.getX(i) > 0.5 && koerper[skinIndex!.getX(i)] && Math.abs(V.x - hx) < 0.2) punkte.push(V.clone());
    }
  });
  r.sort((a, b) => a - b);
  const halsR = Math.min(Math.max(r[Math.floor(r.length * 0.6)] ?? 0.08, 0.06), 0.12);
  // nur seitlich neben dem Hals: Brust und Rücken liegen dort tiefer
  const neben = punkte.filter((p) => Math.abs(p.z - hals.z) < 0.045 && Math.abs(Math.abs(p.x - hx) - halsR - 0.02) < 0.03);
  hals.y = Math.min(hals.y, Math.max(...neben.map((p) => p.y), hals.y - 0.08));
  return { hals, halsR, vorderste, schulter: Math.abs(schulter.x - hx), hx, hy, hz, minY, laenge: hals.y - hy, scheibe, vorn };
}
type Masse = ReturnType<typeof masse>;

const stufe = (a: number, b: number, x: number) => {
  const u = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return u * u * (3 - 2 * u);
};

/** Weg um den Hals: hinten herum im Ring, vorn beide Seiten hinunter bis `unten` (Abstand `luft` vom Körper) */
function umDenHals(m: Masse, unten: number, luft: number, innen: number, n = 40): Vector3[] {
  const r = m.halsR + luft;
  const oben = m.hals.y + luft * 0.5 - 0.005;
  const seite = (s: 1 | -1) =>
    Array.from({ length: n }, (_, i) => {
      const u = i / (n - 1);
      const y = oben - (oben - unten) * u;
      const x = m.hx + s * (r + (innen - r) * stufe(0, 1, u));
      // oben neben dem Hals, dann über die Schulter nach vorn auf die Brust
      const z = Math.max(m.hals.z + (m.vorn(x, y) + luft - m.hals.z) * stufe(0, 0.22, u), m.vorderste(x, y) + luft);
      return new Vector3(x, y, z);
    });
  const ring = Array.from({ length: 15 }, (_, i) => {
    const a = (Math.PI * (i + 1)) / 16;
    return new Vector3(m.hx - r * Math.cos(a), oben + 0.02 * Math.sin(a), m.hals.z - r * Math.sin(a));
  });
  return [...seite(-1).reverse(), ...ring, ...seite(1)];
}

/** Punkte in gleichem Abstand auf dem Weg */
function verteilt(weg: Vector3[], abstand: number): Vector3[] {
  const out: Vector3[] = [weg[0]!.clone()];
  let rest = abstand;
  for (let i = 1; i < weg.length; i++) {
    let von = weg[i - 1]!.clone();
    let l = von.distanceTo(weg[i]!);
    while (l >= rest) {
      von = von.lerp(weg[i]!, rest / l);
      out.push(von.clone());
      l = von.distanceTo(weg[i]!);
      rest = abstand;
    }
    rest -= l;
  }
  return out;
}

type Farben = { haupt: Color; zweit: Color };
const GOLD = new Color("#f2c14e");

function goldkette(s: Schneider, m: Masse, { haupt }: Farben) {
  const unten = m.hals.y - m.laenge * 0.5;
  const weg = umDenHals(m, unten, 0.018, 0.0);
  const glut = GOLD.clone().multiplyScalar(0.12);
  for (const p of verteilt(weg, 0.024))
    s.add(new IcosahedronGeometry(0.0145, 0).translate(p.x, p.y, p.z), GOLD, { rau: 0.22, metall: 0.55, leucht: glut });
  // Anhänger: Goldscheibe mit leuchtendem Stein, baumelt
  const at = new Vector3(m.hx, unten, m.vorn(m.hx, unten) + 0.03);
  const kette = s.kette("schal", [at, at.clone().add(new Vector3(0, -0.11, 0.005))]);
  const y = at.y - 0.055;
  s.add(new CylinderGeometry(0.055, 0.055, 0.016, 8).rotateX(Math.PI / 2).translate(at.x, y, at.z), GOLD, {
    rau: 0.2,
    metall: 0.55,
    leucht: glut,
    kette,
  });
  s.add(new IcosahedronGeometry(0.028, 0).scale(1, 1, 0.6).translate(at.x, y, at.z + 0.01), haupt, {
    rau: 0.2,
    leucht: haupt.clone().multiplyScalar(0.6),
    kette,
  });
}

/** Stoffring um den Hals (Schal, Halstuch) */
function halsring(s: Schneider, m: Masse, farbe: Color, dick: number) {
  const r = m.halsR + dick * 0.75;
  const weg = Array.from({ length: 25 }, (_, i) => {
    const a = (2 * Math.PI * i) / 24;
    return new Vector3(m.hx + r * Math.sin(a), m.hals.y + 0.012 - 0.02 * Math.cos(a), m.hals.z + r * Math.cos(a));
  });
  s.add(
    roehre(
      weg,
      () => dick * 1.15,
      () => dick * 0.8,
    ),
    farbe,
    { rau: 0.85 },
  );
}

function schal(s: Schneider, m: Masse, { haupt, zweit }: Farben) {
  halsring(s, m, haupt, 0.04);
  for (const [seite, lang] of [
    [-1, 0.95],
    [1, 0.72],
  ] as const) {
    const unten = m.hals.y - m.laenge * lang;
    const weg = Array.from({ length: 19 }, (_, i) => {
      const y = m.hals.y - 0.02 - (m.hals.y - 0.02 - unten) * (i / 18);
      const x = m.hx + seite * (0.055 + 0.035 * (i / 18));
      return new Vector3(x, y, Math.max(m.vorn(x, y), m.hals.z + m.halsR * 0.8) + 0.034);
    });
    const kette = s.kette("schal", [weg[2]!, weg[8]!, weg[13]!, weg[18]!]);
    // Querstreifen: abwechselnd Haupt- und Zweitfarbe
    for (let i = 0; i < 18; i += 3)
      s.add(
        roehre(
          weg.slice(i, i + 4),
          () => 0.05,
          () => 0.012,
        ),
        i % 6 ? zweit : haupt,
        { rau: 0.85, kette },
      );
    // Fransen
    const e = weg[18]!;
    for (let k = -3; k <= 3; k++)
      s.add(new ConeGeometry(0.007, 0.055, 4).rotateX(Math.PI).translate(e.x + k * 0.014, e.y - 0.026, e.z), haupt, {
        rau: 0.9,
        kette,
      });
  }
}

function halstuch(s: Schneider, m: Masse, { haupt }: Farben) {
  halsring(s, m, haupt, 0.03);
  const y0 = m.hals.y - 0.005;
  const at = new Vector3(m.hx, y0, Math.max(m.vorn(m.hx, y0), m.hals.z + m.halsR) + 0.025);
  const unten = y0 - Math.min(m.laenge * 0.4, 0.2);
  const spitze = new Vector3(m.hx, unten, m.vorn(m.hx, unten) + 0.03);
  const kette = s.kette("schal", [at, at.clone().lerp(spitze, 0.5), spitze]);
  const weg = Array.from({ length: 9 }, (_, i) => {
    const p = at.clone().lerp(spitze, i / 8);
    const breit = 0.09 * (1 - i / 8);
    return p.setZ(Math.max(p.z, ...[-breit, 0, breit].map((dx) => m.vorn(p.x + dx, p.y) + 0.022)));
  });
  s.add(
    roehre(
      weg,
      (t) => 0.115 * (1 - t) + 0.004,
      () => 0.01,
      10,
    ),
    haupt,
    { rau: 0.85, kette },
  );
}

function federboa(s: Schneider, m: Masse, { haupt, zweit }: Farben) {
  const wuerfel = rng("federboa");
  const unten = m.hy - 0.02;
  const weg = verteilt(umDenHals(m, unten, 0.05, 0.12), 0.023);
  const ketten = ([-1, 1] as const).map((seite) => {
    const teil = weg.filter((p) => (p.x - m.hx) * seite > 0 && p.y < m.hals.y - m.laenge * 0.25 && p.z > m.hals.z);
    teil.sort((a, b) => b.y - a.y);
    const at = (u: number) => teil[Math.round(u * (teil.length - 1))]!;
    return s.kette("schal", [at(0), at(0.35), at(0.7), at(1)]);
  });
  const grenze = m.hals.y - m.laenge * 0.25;
  const farbe = new Color();
  for (const p of weg) {
    const kette = p.y < grenze && p.z > m.hals.z ? ketten[p.x < m.hx ? 0 : 1] : undefined;
    for (let k = 0; k < 9; k++) {
      // Feder: schmaler Kegel in eine zufällige Richtung
      const a = wuerfel.next() * Math.PI * 2;
      const h = wuerfel.next() * 2 - 1;
      const q = Math.sqrt(1 - h * h);
      const lang = 0.045 + 0.03 * wuerfel.next();
      V.set(q * Math.cos(a), h, q * Math.sin(a));
      const geo = new ConeGeometry(0.024, lang, 4, 1, true).translate(0, lang / 2, 0);
      const ziel = new Vector3().copy(V);
      const blick = new Bone();
      blick.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), ziel);
      geo.applyQuaternion(blick.quaternion).translate(p.x, p.y, p.z);
      farbe
        .copy(haupt)
        .lerp(zweit, wuerfel.next() * 0.45)
        .multiplyScalar(0.75 + 0.4 * wuerfel.next());
      s.add(geo, farbe, { rau: 0.9, leucht: haupt.clone().multiplyScalar(0.1), ...(kette && { kette }) });
    }
  }
}

function umhang(s: Schneider, m: Masse, { haupt, zweit }: Farben) {
  const oben = m.hals.y + 0.02;
  const unten = m.minY + (m.hy - m.minY) * 0.3;
  const reihen = 14;
  const spalten = 20;
  const ruecken = m.scheibe(m.hals.y - m.laenge * 0.35)[2];
  const punkte = [0, 0.3, 0.62, 1].map((t) => new Vector3(m.hx, oben - (oben - unten) * t, m.hz - ruecken - 0.05));
  const kette = s.kette("umhang", punkte);
  const lage = (t: number, u: number, innen: number) => {
    // u −1 … 1 um den Rücken herum; oben eng um den Hals, dann über die Schultern, unten weit mit Falten
    const auf = stufe(-0.02, 0.11, t);
    const w = u * (1.75 - 0.25 * t);
    const falten = 0.018 * Math.sin(u * 15) * stufe(0.15, 1, t);
    const rx = m.halsR + 0.03 + (m.schulter + 0.05 - m.halsR) * auf + 0.1 * t + falten - innen;
    const rz = m.halsR + 0.03 + (ruecken + 0.05 - m.halsR - 0.03) * auf + 0.13 * t + falten - innen;
    return new Vector3(m.hx + rx * Math.sin(w), oben - (oben - unten) * t, m.hz - rz * Math.cos(w));
  };
  const flaeche = (innen: number, t0: number, t1: number, n: number) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++)
      for (let k = 0; k <= spalten; k++) {
        const p = lage(t0 + ((t1 - t0) * i) / n, -1 + (2 * k) / spalten, innen);
        pos.push(p.x, p.y, p.z);
        if (i && k) {
          const [a, b] = [(i - 1) * (spalten + 1) + k, i * (spalten + 1) + k];
          if (innen) idx.push(a - 1, b - 1, a, a, b - 1, b);
          else idx.push(a - 1, a, b - 1, a, b, b - 1);
        }
      }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  const stoff = zweit.clone().lerp(haupt, 0.25).multiplyScalar(0.7);
  s.add(flaeche(0, 0, 1, reihen), stoff, { rau: 0.6, kette });
  s.add(flaeche(0.008, 0, 1, reihen), haupt.clone().multiplyScalar(0.6), {
    rau: 0.5,
    leucht: haupt.clone().multiplyScalar(0.06),
    kette,
  });
  // leuchtender Saum und Schließe vorn
  s.add(flaeche(-0.004, 0.955, 1, 1), haupt, { leucht: haupt.clone().multiplyScalar(0.8), kette });
  for (const x of [-1, 1]) {
    const p = lage(0.06, x, 0);
    s.add(new IcosahedronGeometry(0.024, 1).translate(p.x, p.y, p.z), GOLD, { rau: 0.25, metall: 0.55 });
  }
}

const FORMEN = { goldkette, schal, halstuch, federboa, umhang } as const;

/**
 * Kostüm anlegen: Figur steht fertig skaliert in der Grundhaltung, Gitter mit `_ko` zusammengelegt (`mergeSkinnedParts(model, …)`).
 * Muss vor `captureRest` und `schwungVon` laufen (neue Knochen).
 */
export function legeGarderobeAn(
  model: Object3D,
  kostuem: Garderobe,
  o: { rumpf: Rumpf | null; farbe: string; zweit: string },
  aufraeumen: { geometries: BufferGeometry[]; materials: Material[] },
): KostuemTeil {
  const { stueck, schuhe } = kostuem;
  const haupt = new Color(o.farbe);
  const uniforms: Uniforms = {
    uKoLeucht: { value: 0 },
    uKoZeit: { value: 0 },
    uKoArt: { value: stueck === "glitzerjacke" ? 1 : stueck === "leuchtstreifen" ? 2 : 0 },
    uKoFarbe: { value: haupt },
  };
  model.updateMatrixWorld(true);
  const gitter: SkinnedMesh[] = [];
  model.traverse((x) => {
    const m = x as SkinnedMesh;
    if (m.isSkinnedMesh && m.geometry.getAttribute("_ko")) gitter.push(m);
  });
  const minY = markiere(gitter, schuhe);
  const formen = stueck && stueck in FORMEN ? FORMEN[stueck as keyof typeof FORMEN] : null;
  const brust = model.getObjectByName("Chest") as Bone | undefined;
  if (formen && o.rumpf && brust) {
    const s = new Schneider(brust);
    formen(s, masse(model, o.rumpf, minY), { haupt, zweit: new Color(o.zweit) });
    const fertig = s.fertig(model, uniforms);
    if (fertig) {
      aufraeumen.geometries.push(fertig.geo);
      aufraeumen.materials.push(fertig.material);
    }
  }
  for (const m of gitter) kostuemShader(m.material as MeshStandardMaterial, uniforms);
  return {
    leuchte(staerke, tMs) {
      uniforms.uKoLeucht.value = staerke;
      // Songzeit, klein gehalten für die Rechengenauigkeit im Shader
      uniforms.uKoZeit.value = (tMs / 1000) % 628.3185;
    },
  };
}

/** Farbabstand, unter dem ein Eckpunkt als Haut gilt */
const HAUT = 0.05;

/** `_ko` je Eckpunkt fertigstellen (x: Stoff an Oberkörper und Armen, y: Sohle), `_kp` = Lage in der Grundhaltung; gibt die Bodenhöhe zurück */
function markiere(gitter: SkinnedMesh[], schuhe: boolean): number {
  let minY = Infinity;
  const lagen = gitter.map((m) => {
    const p = m.geometry.getAttribute("position");
    const kp = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      m.getVertexPosition(i, V).applyMatrix4(m.matrixWorld);
      V.toArray(kp, i * 3);
      minY = Math.min(minY, V.y);
    }
    return kp;
  });
  gitter.forEach((m, g) => {
    const { _ko: ko, color, skinIndex, skinWeight, _em: em } = m.geometry.attributes;
    const kp = lagen[g]!;
    const namen = m.skeleton.bones.map((b) => b.name);
    const stoff = namen.map((n) => OBERKOERPER.has(n) || ARME.test(n));
    const fuss = namen.map((n) => FUESSE.test(n));
    const hand = namen.map((n) => /^(Left|Right)Hand/.test(n));
    const n = ko!.count;
    // Figuren ohne eigenes Anzug-Material (fertige Pakete): alles am Oberkörper, was nicht die Farbe der Hände hat
    let anzug = false;
    for (let i = 0; i < n && !anzug; i++) anzug = ko!.getX(i) > 0;
    const haut = new Color(0, 0, 0);
    if (!anzug) {
      let z = 0;
      for (let i = 0; i < n; i++)
        if (hand[skinIndex!.getX(i)] && skinWeight!.getX(i) > 0.8) {
          haut.r += color!.getX(i);
          haut.g += color!.getY(i);
          haut.b += color!.getZ(i);
          z++;
        }
      haut.multiplyScalar(1 / Math.max(z, 1));
    }
    for (let i = 0; i < n; i++) {
      let ws = 0;
      let wf = 0;
      for (let k = 0; k < 4; k++) {
        const b = skinIndex!.getComponent(i, k);
        const w = skinWeight!.getComponent(i, k);
        if (stoff[b]) ws += w;
        if (fuss[b]) wf += w;
      }
      const istHaut =
        Math.abs(color!.getX(i) - haut.r) + Math.abs(color!.getY(i) - haut.g) + Math.abs(color!.getZ(i) - haut.b) < HAUT;
      const istStoff = anzug ? ko!.getX(i) > 0 : !istHaut && em!.getX(i) + em!.getY(i) + em!.getZ(i) < 0.05;
      ko!.setXY(i, ws > 0.5 && istStoff ? 1 : 0, schuhe && wf > 0.5 && kp[i * 3 + 1]! < minY + SOHLE ? 1 : 0);
    }
    ko!.needsUpdate = true;
    m.geometry.setAttribute("_kp", new BufferAttribute(kp, 3));
  });
  return minY;
}
