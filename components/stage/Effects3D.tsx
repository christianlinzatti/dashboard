"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  DoubleSide,
  Euler,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type Matrix4,
  PlaneGeometry,
  Quaternion,
  UniformsLib,
  UniformsUtils,
  Vector3,
  type BufferGeometry,
  type Mesh,
  type ShaderMaterial,
} from "three";
import { rng } from "@/lib/dance/rng";
import type { Palette } from "@/lib/song-context/schema";
import type { ActiveCue } from "@/lib/stage/effects";
import type { LightFrame } from "@/lib/stage/lights";
import { KONFETTI_FORMEN, type SaisonLook } from "@/lib/stage/saison";
import type { Theme } from "@/lib/stage/themes";
import { Instances, mat } from "./instances";
import { TRUSS_Y, TRUSS_Z } from "./layout";
import { useShaderArgs } from "./shader-args";

/**
 * Schaum und Konfetti als echte 3D-Körper statt Bildpunkten: instanzierte Kugeln bzw. Papierschnipsel, im Vertex-Shader
 * aus (Alter des Einsatzes, Zufallswerten) bewegt – zustandslos wie die übrigen Effekte (gleiche Songzeit, gleiches Bild).
 * Beide werden vom Grundlicht der Szene und der Bühnenfarbe beleuchtet und liegen am Ende auf dem Boden.
 */

type V3 = [number, number, number];

/** Schaumkanonen: Düse und Schussrichtung (Länge = Reichweite relativ). Vorn auf Stativen ins Publikum, hinten an der Traverse über die Tänzer. */
export const FOAM_CANNONS: Array<{ nozzle: V3; aim: V3; stand: boolean }> = [
  { nozzle: [-3.4, 1.35, 2.4], aim: [-0.25, 0.45, 1], stand: true },
  { nozzle: [3.4, 1.35, 2.4], aim: [0.25, 0.45, 1], stand: true },
  { nozzle: [-1.7, TRUSS_Y - 0.32, TRUSS_Z + 0.55], aim: [0.1, -0.05, 0.8], stand: false },
  { nozzle: [1.7, TRUSS_Y - 0.32, TRUSS_Z + 0.55], aim: [-0.1, -0.05, 0.8], stand: false },
];

const CONFETTI_ORIGINS: V3[] = [
  [-3.0, 0.3, 1.0],
  [3.0, 0.3, 1.0],
  [0, 4.1, -2.4],
];

/** Lebensdauer eines Schnipsels/einer Flocke in s (Flug + Liegen); passt zu LINGER_MS in lib/stage/effects.ts */
export const CONFETTI_LIFE = 16;
export const FOAM_LIFE = 9;

const COMMON = /* glsl */ `
  attribute vec4 aRand;
  uniform float uAge, uDur, uSpawn, uLife, uSeed;
  varying vec3 vN; varying vec3 vW;
  float h(float n) { return fract(sin(n) * 43758.5453); }
  /* Boden: Bühnenpodest (Radius 4,3) auf 0, davor das Publikum tiefer */
  float floorAt(vec2 xz) { return length(xz) < 4.3 ? 0.0 : -0.25; }
  /* Rodrigues-Drehung */
  vec3 rot(vec3 v, vec3 a, float ang) { float c = cos(ang), s = sin(ang); return v * c + cross(a, v) * s + a * dot(a, v) * (1.0 - c); }
`;

const LIGHT = /* glsl */ `
  uniform vec3 uSky, uGround, uWash; uniform float uLight;
  vec3 hemi(vec3 n) { return mix(uGround, uSky, n.y * 0.5 + 0.5); }
  const vec3 KEY = vec3(0.4243, 0.7071, 0.5657); // Richtung des Grundlichts (3, 5, 4)
`;

const foamVertex = /* glsl */ `
  ${COMMON}
  uniform float uSpeed, uSpread, uDrag, uSize;
  uniform vec3 uO0, uO1, uO2, uO3, uD0, uD1, uD2, uD3;
  #include <fog_pars_vertex>
  void main() {
    // Klumpen: gemeinsamer Start und Richtung, die Kugeln eines Klumpens liegen dicht beieinander
    float cl = floor(aRand.x * 220.0);
    float c1 = h(cl * 1.13 + uSeed); float c2 = h(cl * 2.71 + uSeed); float c3 = h(cl * 4.37 + uSeed);
    float e = floor(h(cl * 5.9 + uSeed) * 4.0);
    vec3 origin = e < 0.5 ? uO0 : e < 1.5 ? uO1 : e < 2.5 ? uO2 : uO3;
    vec3 aim = e < 0.5 ? uD0 : e < 1.5 ? uD1 : e < 2.5 ? uD2 : uD3;
    float phase = c1 * uSpawn;
    float n = floor(max(uAge - phase, 0.0) / uLife);
    float tb = phase + n * uLife;
    float age = uAge - tb;
    float alive = step(phase, uAge) * step(tb, uDur);

    vec3 fwd = normalize(aim);
    vec3 side = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(side, fwd);
    float th = c2 * 6.2831; float rad = uSpread * sqrt(c3);
    vec3 dir = (fwd + (side * cos(th) + up * sin(th) * 0.6) * rad) * length(aim) * (0.75 + 0.25 * h(cl * 9.1 + uSeed));
    vec3 p = origin + dir * uSpeed * (1.0 - exp(-uDrag * age)) / uDrag;
    vec3 off = (aRand.yzw - 0.5) * (0.12 + 0.3 * min(age, 1.5));
    p += off;
    p.y -= 1.1 * age;
    p.x += sin(age * 1.3 + c2 * 6.28) * 0.15;
    // liegt als Teppich: auf der Bühne flacher, im Publikum bis zur Hüfte
    float heap = floorAt(p.xz) + 0.06 + 0.35 * h(cl * 3.3 + uSeed) + off.y * 0.6;
    float landed = step(p.y, heap);
    p.y = max(p.y, heap);

    float l01 = clamp(age / uLife, 0.0, 1.0);
    float r = uSize * (0.55 + 0.9 * aRand.y) * (1.0 + 0.6 * min(age, 2.0) / 2.0);
    r *= smoothstep(0.0, 0.25, age) * (1.0 - smoothstep(0.72, 1.0, l01)) * alive;
    // Kugeln nah an der Kamera: kleiner und weg, damit kein Schaum die Linse zudeckt
    float dist = length(cameraPosition - p);
    r = min(r, 0.045 * dist) * smoothstep(1.6, 2.8, dist);

    // unregelmäßige Oberfläche (gleiche Ecke → gleicher Wert, also keine Risse)
    vec3 nrm = normalize(position);
    float lump = 1.0 + 0.1 * (h(dot(nrm, vec3(12.9, 78.2, 37.7)) + aRand.z * 17.0) - 0.5);
    vec3 local = position * r * lump;
    local.y *= mix(1.0, 0.7, landed);
    vec3 wp = p + local;
    vN = nrm; vW = wp;
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const foamFragment = /* glsl */ `
  varying vec3 vN; varying vec3 vW;
  ${LIGHT}
  #include <fog_pars_fragment>
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vW);
    // Schaum streut Licht: weiches Umgreifen statt harter Schattenkante, heller Rand im Gegenlicht
    float wrap = max((dot(n, KEY) + 0.55) / 1.55, 0.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
    // nasse Bläschen: kleiner Glanzpunkt
    float spec = pow(max(dot(n, normalize(KEY + v)), 0.0), 28.0) * 0.3;
    vec3 c = vec3(0.93, 0.95, 0.98) * (0.42 * hemi(n) + 0.58 * wrap) + uWash * (0.18 + 0.4 * rim) + spec;
    gl_FragColor = vec4(c * uLight, 1.0);
    #include <fog_fragment>
  }
`;

const confettiVertex = /* glsl */ `
  ${COMMON}
  uniform float uSpeed, uSpread, uDrag, uSize, uOriginCount;
  uniform vec3 uO0, uO1, uO2;
  varying float vPick; varying float vFoil; varying vec2 vQ;
  #include <fog_pars_vertex>
  void main() {
    vec4 r = fract(aRand + uSeed * vec4(0.1371, 0.2719, 0.7193, 0.3331));
    float o = floor(r.w * uOriginCount);
    vec3 origin = o < 0.5 ? uO0 : o < 1.5 ? uO1 : uO2;
    float phase = r.x * uSpawn;
    float n = floor(max(uAge - phase, 0.0) / uLife);
    float tb = phase + n * uLife;
    float age = uAge - tb;
    float alive = step(phase, uAge) * step(tb, uDur);

    float th = r.z * 6.2831; float rad = uSpread * sqrt(r.y);
    vec3 dir = normalize(vec3(-sign(origin.x + 0.001) * 0.3 + cos(th) * rad, 1.0, 0.3 + sin(th) * rad));
    dir *= 0.72 + 0.28 * h(r.x * 91.0 + r.y);
    // Papier sinkt verschieden schnell (Sinkgeschwindigkeit im Gleichgewicht mit dem Luftwiderstand); Folie ist steifer
    // und fällt etwas schneller. Landezeit näherungsweise aus der Höhe (der Ausstoß ist dann längst abgeklungen).
    float foil = step(0.7, h(r.x * 3.3 + r.y));
    float fall = (0.5 + 0.3 * h(r.y * 13.0)) * (1.0 + 0.25 * foil);
    vec3 at = origin + dir * uSpeed / uDrag;
    float ground = floorAt(at.xz);
    float tLand = max((at.y - ground) / fall, 0.5);
    float t = min(age, tLand);
    vec3 p = origin + dir * uSpeed * (1.0 - exp(-uDrag * t)) / uDrag;
    // Fallendes Blatt: der Schnipsel pendelt seitlich hin und her; am Umkehrpunkt (quer zur Luft) bremst er, in der
    // Mitte der Schwingung (Kante voraus) sackt er durch – Sinken und Pendeln sind gekoppelt (doppelte Frequenz).
    // Erst nach dem Ausstoß (Abklingen des Schusses) setzt das Pendeln voll ein.
    float settle = 1.0 - exp(-uDrag * t * 0.7);
    float w = 2.2 + 1.6 * h(r.z * 5.3);
    float swing = 0.22 + 0.18 * h(r.w * 2.9);
    vec2 sway = normalize(vec2(cos(r.z * 6.28), sin(r.z * 6.28)));
    p.y -= fall * t + settle * 0.35 * fall / w * sin(2.0 * w * t);
    p.xz += sway * swing * sin(w * t) * settle;
    // leichte Luftbewegung im Raum (langsam, für alle Schnipsel ähnlich): Konfetti driftet als Wolke
    p.x += sin(t * 0.37 + uSeed * 6.28) * 0.25 * settle;
    p.z += cos(t * 0.29 + uSeed * 3.1) * 0.18 * settle;
    float landed = step(tLand, age);
    ground = floorAt(p.xz);
    p.y = mix(max(p.y, ground + 0.01), ground + 0.004 + 0.003 * r.y, landed);

    // Schnipsel wirbelt aus der Kanone schnell um eine eigene Achse, der Luftwiderstand bremst das Wirbeln auf ein
    // ruhiges Taumeln im Takt des Pendelns; gelandet liegt er flach mit zufälliger Drehung
    vec3 axis = normalize(vec3(r.y - 0.5, r.z - 0.5, r.w - 0.5) + vec3(0.001, 0.0, 0.0));
    float spin0 = 14.0 + 10.0 * r.y;
    float ang = spin0 * (1.0 - exp(-1.5 * t)) / 1.5 + w * 0.5 * t * (1.0 + foil) + r.x * 6.28;
    vec3 local = position * uSize * (0.8 + 0.4 * r.x);
    vec3 nrm = vec3(0.0, 0.0, 1.0);
    if (landed > 0.5) {
      local = rot(vec3(local.x, 0.0, -local.y), vec3(0.0, 1.0, 0.0), r.z * 6.28);
      nrm = vec3(0.0, 1.0, 0.0);
    } else {
      local = rot(local, axis, ang);
      nrm = rot(nrm, axis, ang);
    }
    float l01 = clamp(age / uLife, 0.0, 1.0);
    float dist = length(cameraPosition - p);
    local *= alive * (1.0 - smoothstep(0.9, 1.0, l01)) * smoothstep(0.6, 1.2, dist);
    vec3 wp = p + local;
    vN = nrm; vW = wp;
    vPick = h(r.z * 7.1 + r.w);
    vQ = position.xy / 0.3;
    vFoil = foil;
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const confettiFragment = /* glsl */ `
  varying vec3 vN; varying vec3 vW; varying float vPick; varying float vFoil; varying vec2 vQ;
  uniform float uShape;
  uniform vec3 uP0, uP1, uP2, uP3;
  ${LIGHT}
  #include <fog_pars_fragment>
  void main() {
    // Saison-Formen (lib/stage/saison.ts): 0 Schnipsel, 1 Stern, 2 Kreis, 3 Blüte
    if (uShape > 0.5) {
      float d = length(vQ);
      float a = atan(vQ.y, vQ.x);
      float r = uShape < 1.5 ? 0.62 + 0.38 * cos(a * 5.0 - 1.5708) : uShape < 2.5 ? 0.95 : 0.7 + 0.28 * abs(cos(a * 2.5));
      if (d > r) discard;
    }
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 v = normalize(cameraPosition - vW);
    vec3 c;
    if (vFoil > 0.5) {
      // Folie: dunkel, bis sie das Licht spiegelt – dann blitzt sie auf
      vec3 metal = vPick < 0.5 ? vec3(0.95, 0.78, 0.38) : vec3(0.85, 0.88, 0.92);
      float spec = pow(max(dot(n, normalize(KEY + v)), 0.0), 36.0);
      c = metal * (0.18 + 0.35 * abs(dot(n, KEY))) + (vec3(1.0) + uWash) * spec * 1.6;
    } else {
      // Papier: beidseitig matt, etwas durchscheinend
      vec3 base = vPick < 0.25 ? uP0 : vPick < 0.5 ? uP1 : vPick < 0.75 ? uP2 : uP3;
      c = base * (0.35 * hemi(n) + 0.75 * abs(dot(n, KEY)) + 0.25 * uWash);
    }
    gl_FragColor = vec4(c * uLight, 1.0);
    #include <fog_fragment>
  }
`;

function instanced(base: BufferGeometry, count: number, seed: string) {
  const r = rng(seed);
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  for (const [name, attr] of Object.entries(base.attributes)) g.setAttribute(name, attr);
  g.setAttribute(
    "aRand",
    new InstancedBufferAttribute(
      new Float32Array(count * 4).map(() => r.next()),
      4,
    ),
  );
  g.instanceCount = count;
  return g;
}

/** Licht-Uniforms: Grundlicht (wie SceneLights), Bühnenfarbe, Blackout */
function lightUniforms(ground: string) {
  return {
    uSky: { value: new Color("#ffffff") },
    uGround: { value: new Color(ground) },
    uWash: { value: new Color("#000000") },
    uLight: { value: 1 },
  };
}

/** Pro Frame: aktiven Einsatz übernehmen (oder ausblenden), Licht nachführen */
function applyCue(m: Mesh, cue: ActiveCue | undefined, lights: LightFrame | null | undefined, spawn: number, wash: number) {
  m.visible = !!cue;
  if (!cue) return;
  const u = (m.material as ShaderMaterial).uniforms;
  u.uAge!.value = cue.ageMs / 1000;
  u.uDur!.value = cue.durationMs / 1000;
  u.uSpawn!.value = Math.min(cue.durationMs / 1000, spawn, u.uLife!.value as number);
  u.uSeed!.value = (cue.seed % 997) / 997;
  u.uLight!.value = 1 - 0.8 * (lights?.blackout ?? 0);
  const w = u.uWash!.value as Color;
  if (lights) w.set(lights.signal.base).multiplyScalar(wash * (0.5 + 0.5 * lights.signal.brightness));
  else w.setRGB(0, 0, 0);
}

/** Anzahl der gezeichneten Instanzen (Qualitätsstufe) */
function setInstances(g: InstancedBufferGeometry, n: number) {
  g.instanceCount = n;
}

export function Foam3D({
  activeRef,
  lightsRef,
  palette,
  scale,
}: {
  activeRef: React.RefObject<ActiveCue[]>;
  lightsRef?: React.RefObject<LightFrame | null>;
  palette: Palette;
  scale: number;
}) {
  const COUNT = 1200;
  const mesh = useRef<Mesh>(null);
  const geometry = useMemo(() => instanced(new IcosahedronGeometry(1, 2), COUNT, "schaum"), []);
  const uniforms = useMemo(() => {
    const v = (p: V3) => new Vector3(...p);
    const [a, b, c, d] = FOAM_CANNONS;
    return UniformsUtils.merge([
      UniformsLib.fog,
      {
        uAge: { value: 0 },
        uDur: { value: 1 },
        uSpawn: { value: 1 },
        uLife: { value: FOAM_LIFE },
        uSeed: { value: 0 },
        uSpeed: { value: 5.5 },
        uSpread: { value: 0.35 },
        uDrag: { value: 1.1 },
        uSize: { value: 0.085 },
        uO0: { value: v(a!.nozzle) },
        uO1: { value: v(b!.nozzle) },
        uO2: { value: v(c!.nozzle) },
        uO3: { value: v(d!.nozzle) },
        uD0: { value: v(a!.aim) },
        uD1: { value: v(b!.aim) },
        uD2: { value: v(c!.aim) },
        uD3: { value: v(d!.aim) },
        ...lightUniforms(palette.dark),
      },
    ]);
  }, [palette.dark]);
  useEffect(() => setInstances(geometry, Math.round(COUNT * scale)), [geometry, scale]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    if (mesh.current)
      applyCue(
        mesh.current,
        activeRef.current.find((c) => c.kind === "schaum"),
        lightsRef?.current,
        Infinity,
        0.55,
      );
  });
  const shaderArgs1 = useShaderArgs({ vertexShader: foamVertex, fragmentShader: foamFragment, uniforms, fog: true });
  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} visible={false}>
      <shaderMaterial args={shaderArgs1} toneMapped={false} />
    </mesh>
  );
}

export function Confetti3D({
  activeRef,
  lightsRef,
  palette,
  theme,
  scale,
  konfetti,
}: {
  activeRef: React.RefObject<ActiveCue[]>;
  lightsRef?: React.RefObject<LightFrame | null>;
  palette: Palette;
  theme: Theme;
  scale: number;
  /** Form und Farben der Saison (lib/stage/saison.ts), sonst Schnipsel in den Songfarben */
  konfetti?: SaisonLook["konfetti"];
}) {
  const COUNT = 1100;
  const mesh = useRef<Mesh>(null);
  const geometry = useMemo(() => instanced(new PlaneGeometry(1, 0.6), COUNT, "konfetti"), []);
  const uniforms = useMemo(() => {
    const v = (p: V3) => new Vector3(...p);
    return UniformsUtils.merge([
      UniformsLib.fog,
      {
        uAge: { value: 0 },
        uDur: { value: 1 },
        uSpawn: { value: 1 },
        uLife: { value: CONFETTI_LIFE },
        uSeed: { value: 0 },
        uSpeed: { value: 9 },
        uSpread: { value: 0.6 },
        uDrag: { value: 2.8 },
        // ausgestanzte Formen verlieren Fläche: etwas größer
        uSize: { value: konfetti && konfetti.form !== "schnipsel" ? 0.12 : 0.07 },
        uShape: { value: konfetti ? KONFETTI_FORMEN.indexOf(konfetti.form) : 0 },
        uOriginCount: { value: CONFETTI_ORIGINS.length },
        uO0: { value: v(CONFETTI_ORIGINS[0]!) },
        uO1: { value: v(CONFETTI_ORIGINS[1]!) },
        uO2: { value: v(CONFETTI_ORIGINS[2]!) },
        uP0: { value: new Color(palette.accent) },
        uP1: { value: new Color(palette.dominant) },
        uP2: { value: new Color(palette.light) },
        uP3: { value: new Color(theme.colors.accent) },
        ...lightUniforms(palette.dark),
      },
    ]);
  }, [palette, theme.colors.accent, konfetti]);
  useEffect(() => setInstances(geometry, Math.round(COUNT * scale)), [geometry, scale]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  // Konfetti wird in einer halben Sekunde verschossen
  const shown = useRef<{ colors: readonly string[] | null; uniforms: typeof uniforms } | null>(null);
  useFrame(() => {
    if (!mesh.current) return;
    const cue = activeRef.current.find((c) => c.kind === "konfetti");
    applyCue(mesh.current, cue, lightsRef?.current, 0.5, 0.35);
    // Schuss mit eigenen Farben (zum Sprung: die des Leads), sonst die Bühnenpalette
    const colors = cue?.colors ?? null;
    if (colors !== shown.current?.colors || uniforms !== shown.current.uniforms) {
      shown.current = { colors, uniforms };
      const base = konfetti?.farben ?? [palette.accent, palette.dominant, palette.light, theme.colors.accent];
      ["uP0", "uP1", "uP2", "uP3"].forEach((k, i) => (uniforms[k]!.value as Color).set(colors?.[i] ?? base[i]!));
    }
  });
  const shaderArgs2 = useShaderArgs({ vertexShader: confettiVertex, fragmentShader: confettiFragment, uniforms, fog: true });
  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} visible={false}>
      <shaderMaterial args={shaderArgs2} side={DoubleSide} toneMapped={false} />
    </mesh>
  );
}

/** Teile aller Schaumkanonen als Instanz-Matrizen (Stative, Beine, Abhängungen, Gehäuse, Düsenringe, Düsen) */
const FOAM_PARTS = (() => {
  const parts = {
    poles: [] as Matrix4[],
    legs: [] as Matrix4[],
    hangers: [] as Matrix4[],
    housings: [] as Matrix4[],
    rings: [] as Matrix4[],
    plates: [] as Matrix4[],
  };
  const up = new Vector3(0, 1, 0);
  const e = new Euler();
  for (const c of FOAM_CANNONS) {
    const [x, y, z] = c.nozzle;
    if (c.stand) {
      parts.poles.push(mat({ p: [x, (y - 0.2) / 2, z], s: [1, y - 0.2, 1] }));
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3;
        parts.legs.push(
          mat(
            { p: [x, 0, z] },
            { p: [Math.sin(a) * 0.22, 0.24, Math.cos(a) * 0.22], r: [-Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6] },
          ),
        );
      }
    } else {
      // Abhängung an der Traverse
      parts.hangers.push(mat({ p: [x, (TRUSS_Y + y) / 2, z - 0.3], s: [1, TRUSS_Y - y, 1] }));
    }
    // Gehäuse: Achse in Schussrichtung, Düse vorn an der Mündung
    e.setFromQuaternion(new Quaternion().setFromUnitVectors(up, new Vector3(...c.aim).normalize()));
    const body = { p: [x, y, z], r: [e.x, e.y, e.z] } as const;
    parts.housings.push(mat(body, { p: [0, -0.22, 0] }));
    parts.rings.push(mat(body, { p: [0, 0.005, 0], r: [Math.PI / 2, 0, 0] }));
    parts.plates.push(mat(body, { p: [0, -0.02, 0], r: [Math.PI / 2, 0, 0] }));
  }
  return parts;
})();

/**
 * Die Schaumkanonen selbst: Gehäuse mit Düsenring, vorn auf Dreibein-Stativen, hinten an der Traverse. Gleiche Teile
 * aller Kanonen liegen je in einem instancedMesh (6 statt 26 Zeichenaufrufe – doppelt gespart mit den Live-Schirmen).
 */
export function FoamCannons({ accent }: { accent: string }) {
  const metal = <meshStandardMaterial color="#26262c" metalness={0.7} roughness={0.4} />;
  return (
    <group>
      <Instances matrices={FOAM_PARTS.poles}>
        <cylinderGeometry args={[0.03, 0.03, 1, 8]} />
        {metal}
      </Instances>
      <Instances matrices={FOAM_PARTS.legs}>
        <cylinderGeometry args={[0.02, 0.02, 0.55, 6]} />
        {metal}
      </Instances>
      <Instances matrices={FOAM_PARTS.hangers}>
        <boxGeometry args={[0.04, 1, 0.04]} />
        {metal}
      </Instances>
      <Instances matrices={FOAM_PARTS.housings}>
        <cylinderGeometry args={[0.2, 0.17, 0.44, 20]} />
        {metal}
      </Instances>
      <Instances matrices={FOAM_PARTS.rings}>
        <torusGeometry args={[0.17, 0.025, 8, 24]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </Instances>
      <Instances matrices={FOAM_PARTS.plates}>
        <circleGeometry args={[0.16, 20]} />
        <meshStandardMaterial color="#d9dde3" roughness={0.9} side={DoubleSide} />
      </Instances>
    </group>
  );
}
