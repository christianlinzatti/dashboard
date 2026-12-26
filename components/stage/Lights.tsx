"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Euler,
  DoubleSide,
  FrontSide,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  Object3D,
  Quaternion,
  Vector3,
  type Group,
  type Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type PointLight,
  SRGBColorSpace,
  type Points,
  type ShaderMaterial,
  type SpotLight,
  type SpriteMaterial,
} from "three";
import {
  besideWriting,
  LASER_FAN,
  LASER_POINT,
  SPARK_COUNT,
  spotSpark,
  cupSparkAt,
  STAR_BURST_RAYS,
  STAR_GLITTER_PER_RAY,
  starGlitter,
  starBurstRays,
  heartCrumble,
  heartOutline,
  heartOutlineAt,
  sparkPulseAt,
  SPARK_PULSE_GROW,
  laserStrokes,
  leadFrameSegs,
  strokesOf,
} from "@/lib/stage/lights";
import { songContext } from "@/lib/song-context/store";
import { Instances, mat } from "./instances";
import { NOT_ON_SCREENS, TRUSS_Y, TRUSS_Z } from "./layout";
import { useShaderArgs } from "./shader-args";
import { flareStrength } from "@/lib/stage/post";
import type { LightFrame } from "@/lib/stage/typen";

const BEAM_LENGTH = 7;
const BEAM_TOP = 0.06;
const BEAM_BOTTOM = 0.9;
/** Staubteilchen je Lichtkegel */
const DUST = 70;

/** Wert-Rauschen in 3D (für Dunst, der durch die Kegel zieht) */
const NOISE = /* glsl */ `
  float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise3(vec3 p) {
    vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

/**
 * Gobo-Muster im Querschnitt des Kegels (Winkel a, Abstand r = 0 Mitte … 1 Rand): 1 Speichen, 2 Punktkranz mit Mitte,
 * 3 Breakup, 4 die Form des Leitmotivs (uGoboForm). Rein rechnerisch – keine Textur, ein paar Rechenschritte je Pixel.
 */
const GOBO = /* glsl */ `
  uniform float uGoboForm;
  // Umriss des Leitmotivs in Polarkoordinaten (Außenradius 1, Spitze oben) – wie leitmotivRadius in lib/stage/leitmotiv.ts
  float motifRadius(float form, float phi) {
    float a = phi - 1.5707963;
    if (form < 0.5) return 1.0;
    if (form < 1.5) return 1.0 / (abs(cos(phi)) + abs(sin(phi)));
    if (form < 2.5) { float n = 2.0943951; return 0.5 / cos(mod(a, n) - n * 0.5); }
    if (form < 3.5) { float n = 1.2566371; return 0.45 + 0.55 * abs(mod(a, n) - n * 0.5) / (n * 0.5); }
    return 0.65 + 0.35 * cos(5.0 * a);
  }
  float gobo(float kind, float a, float r) {
    if (kind < 0.5) return 1.0;
    if (kind < 1.5) return 0.15 + 0.85 * smoothstep(-0.1, 0.45, cos(a * 6.0));
    if (kind < 2.5) {
      float da = (fract(a * 8.0 / 6.2831853 + 0.5) - 0.5) * 0.785 * max(r, 0.3);
      float dot8 = smoothstep(0.17, 0.09, length(vec2(da, r - 0.62)));
      return 0.1 + 0.9 * clamp(dot8 + smoothstep(0.2, 0.12, r), 0.0, 1.0);
    }
    if (kind < 3.5) return 0.12 + 0.88 * smoothstep(-0.05, 0.3, sin(a * 5.0 + r * 9.0) * sin(a * 3.0 - r * 13.0 + 1.3) + 0.15);
    // Leitmotiv: die Form gefüllt, mit hellem Rand (im Dunst: Schäfte, wo die Form über den Schnitt reicht)
    float edge = 0.78 * motifRadius(uGoboForm, a);
    float fill = smoothstep(edge + 0.03, edge - 0.03, r);
    float rim = smoothstep(0.08, 0.0, abs(r - edge + 0.04));
    return 0.08 + 0.92 * clamp(0.55 * fill + 0.6 * rim, 0.0, 1.0);
  }
`;

/**
 * Volumetrischer Lichtkegel (Fake): additiver Kegel, zum Ende und zu den Rändern ausblendend. Der Dunst darin ist nicht
 * gleichmäßig: zwei Lagen Rauschen im Weltraum ziehen langsam durch (wie Hazer-Nebel), nahe der Lampe ist der Kern heller.
 */
const beamShader = {
  vertexShader: /* glsl */ `
    varying float vLen; varying vec3 vNormalV; varying vec3 vView; varying vec3 vWorld; varying vec2 vLocal;
    void main() {
      vLen = uv.y;
      vLocal = position.xz;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vNormalV = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uIntensity, uTime, uHaze, uLean, uGobo, uGoboSpin;
    varying float vLen; varying vec3 vNormalV; varying vec3 vView; varying vec3 vWorld; varying vec2 vLocal;
    ${NOISE}
    ${GOBO}
    void main() {
      float edge = pow(abs(dot(vNormalV, vView)), 1.6);
      float fall = pow(vLen, 1.8);
      float density = 1.0;
      // sparsam (schwache Grafik): ohne das Rauschen – das sind 16 Zufallswerte je Pixel
      if (uLean < 0.5) {
        vec3 q = vWorld * 0.9 + vec3(uTime * 0.12, uTime * 0.05, -uTime * 0.08);
        float haze = noise3(q) * 0.65 + noise3(q * 2.3 + 7.1) * 0.35;
        density = mix(1.0, 0.35 + 1.1 * haze, uHaze);
      }
      float core = 1.0 + 1.4 * pow(vLen, 8.0);
      // Gobo: im Dunst Lichtschäfte entlang des Kegels (Mittelwert ≈ gleich hell wie offen)
      float shafts = mix(1.0, gobo(uGobo, atan(vLocal.y, vLocal.x) + uGoboSpin, 0.62) * 1.6, step(0.5, uGobo));
      // einseitig gezeichnet fehlt die Rückwand des Kegels: etwas heller, damit er gleich hell wirkt
      gl_FragColor = vec4(uColor * edge * fall * density * core * shafts * uIntensity * 0.55 * (1.0 + 0.7 * uLean), 1.0);
    }
  `,
};

/** Staub im Lichtkegel: Teilchen treiben langsam und funkeln, wenn sie das Licht treffen (im Raum der Lampe). */
const dustShader = {
  vertexShader: /* glsl */ `
    attribute vec4 aRand;
    uniform float uTime, uPx;
    varying float vTw;
    void main() {
      float y = -0.4 - aRand.x * ${(BEAM_LENGTH - 0.6).toFixed(1)};
      float r = mix(${BEAM_TOP.toFixed(2)}, ${BEAM_BOTTOM.toFixed(2)}, -y / ${BEAM_LENGTH.toFixed(1)}) * sqrt(aRand.y) * 0.9;
      float a = aRand.z * 6.2831 + uTime * (0.05 + 0.1 * aRand.w);
      vec3 p = vec3(cos(a) * r, y + sin(uTime * 0.3 + aRand.w * 20.0) * 0.15, sin(a) * r);
      vTw = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.5 + aRand.w * 3.0) + aRand.z * 40.0), 4.0);
      // zum Ende des Kegels schwächer (wie der Kegel selbst)
      vTw *= pow(1.0 + y / ${BEAM_LENGTH.toFixed(1)}, 1.5);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = 0.022 * uPx / max(-mv.z, 0.3);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uIntensity;
    varying float vTw;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.5) * vTw * uIntensity * smoothstep(0.5, 0.0, d), 1.0);
    }
  `,
};

/** Lichtfleck auf dem Boden, wo der Kegel auftrifft (weicher Rand) */
const poolShader = {
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uIntensity, uFade, uGobo, uGoboSpin; varying vec2 vUv;
    ${GOBO}
    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      float d = length(p);
      // Lichtverteilung wie ein echter Scheinwerfer: heller Kern (Hotspot), weiches Feld, schmaler Streulichtsaum
      float field = smoothstep(1.0, 0.7, d) * (0.5 + 0.5 * exp(-d * d * 5.0)) + 0.08 * smoothstep(1.15, 0.9, d);
      float g = gobo(uGobo, atan(p.y, p.x) + uGoboSpin, d);
      gl_FragColor = vec4(uColor * uIntensity * uFade * field * g * 0.55, 1.0);
    }
  `,
};

const ORIGIN = new Vector3();
const DIR = new Vector3();
const HIT = new Vector3();
/** Bühnenpodest (Radius) und Höhen der Böden: Podest oben, Publikum davor tiefer */
const STAGE_R = 4.25;

/**
 * Lichtfleck dorthin legen, wo die Kegelachse den Boden trifft (Podest oder Boden davor); als Ellipse, je flacher der
 * Strahl, desto länger. Gibt die Helligkeit zurück (weiter weg → schwächer).
 */
function placePool(m: Mesh, yoke: Group, on: boolean): number {
  yoke.updateWorldMatrix(true, false);
  ORIGIN.setFromMatrixPosition(yoke.matrixWorld);
  DIR.set(0, -1, 0).transformDirection(yoke.matrixWorld);
  m.visible = false;
  if (!on || DIR.y > -0.15 || !m.parent) return 0;
  let floor = 0.012;
  let d = (floor - ORIGIN.y) / DIR.y;
  HIT.copy(ORIGIN).addScaledVector(DIR, d);
  if (Math.hypot(HIT.x, HIT.z) > STAGE_R) {
    floor = -0.248;
    d = (floor - ORIGIN.y) / DIR.y;
    HIT.copy(ORIGIN).addScaledVector(DIR, d);
  }
  if (d > BEAM_LENGTH + 0.3) return 0;
  const r = BEAM_TOP + ((BEAM_BOTTOM - BEAM_TOP) * Math.max(d - 0.3, 0)) / BEAM_LENGTH;
  const stretch = Math.min(1 / -DIR.y, 3);
  m.parent.updateWorldMatrix(true, false);
  m.position.copy(m.parent.worldToLocal(HIT));
  m.rotation.set(-Math.PI / 2, 0, Math.atan2(-DIR.x, -DIR.z));
  m.scale.set(r, r * stretch, 1);
  m.visible = true;
  return 1 - (0.6 * d) / BEAM_LENGTH;
}

function dustGeometry(seed: number) {
  const g = new BufferGeometry();
  let s = seed * 7919 + 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.setAttribute("position", new BufferAttribute(new Float32Array(DUST * 3), 3));
  g.setAttribute("aRand", new BufferAttribute(Float32Array.from({ length: DUST * 4 }, rnd), 4));
  return g;
}

const HOUSING_OFFSET = new Matrix4().makeTranslation(0, -0.18, 0);
const LENS_OFFSET = mat({ p: [0, -0.312, 0], r: [Math.PI / 2, 0, 0] });

/** Moving Heads an der Traverse: Schwenk/Neigung/Farbe/Helligkeit aus dem LightDirector. */
export function MovingHeads({
  count,
  realLights,
  dust = true,
  lean = false,
  flares = false,
  lightsRef,
}: {
  count: number;
  realLights: number;
  /** Linsenreflex, wenn eine Lampe in die Kamera leuchtet (ab mittlerer Qualität) */
  flares?: boolean;
  /** Staub in den Kegeln (ab mittlerer Qualität) */
  dust?: boolean;
  /** sparsam: Kegel einseitig und ohne Rauschen (schwache Grafik) */
  lean?: boolean;
  lightsRef: React.RefObject<LightFrame | null>;
}) {
  const xs = useMemo(
    () => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * (9 / Math.max(count - 1, 1))),
    [count],
  );
  // Gehäuse aller Lampen: Sockel, Kopf und Linse (schwenken mit), Seile der Hängung – je ein Zeichenaufruf
  const bases = useMemo(() => xs.map((x) => mat({ p: [x, 0, 0] })), [xs]);
  const baseMesh = useRef<InstancedMesh>(null);
  const cables = useRef<InstancedMesh>(null);
  /** aktuelle Hängehöhe je Lampe (weich nachgeführt: hoch schnell, runter langsam) */
  const ys = useRef<number[]>([]);
  const stretch = useMemo(() => new Vector3(), []);
  const start = useMemo(() => xs.map(() => new Matrix4()), [xs]);
  const lensColors = useMemo(() => xs.map(() => new Color(0, 0, 0)), [xs]);
  const housings = useRef<InstancedMesh>(null);
  const lenses = useRef<InstancedMesh>(null);
  const yoke = useMemo(() => new Object3D(), []);
  const m = useMemo(() => new Matrix4(), []);
  const c = useMemo(() => new Color(), []);
  const rig = useRef<Group>(null);
  useFrame(() => {
    // ganze Traverse samt Lampen hoch bzw. runter (Lagerhalle)
    if (rig.current) rig.current.position.y = TRUSS_Y - 0.2 + (lightsRef.current?.rig ?? 0);
    const heads = lightsRef.current?.heads;
    const hm = housings.current;
    const lm = lenses.current;
    if (!heads || !hm || !lm) return;
    const bm = baseMesh.current;
    const cm = cables.current;
    xs.forEach((x, i) => {
      const h = heads[i];
      if (!h) return;
      const prev = ys.current[i];
      const y = (ys.current[i] = prev === undefined ? h.y : prev + (h.y - prev) * (h.y > prev ? 0.16 : 0.045));
      bm?.setMatrixAt(i, m.makeTranslation(x, y, 0));
      // Seil von der Traverse bis zum Sockel (oben: nicht sichtbar)
      cm?.setMatrixAt(i, y < -0.02 ? m.makeTranslation(x, y / 2 + 0.09, 0).scale(stretch.set(1, -y, 1)) : m.makeScale(0, 0, 0));
      yoke.position.set(x, y, 0);
      yoke.rotation.set(h.tilt, h.pan, 0, "YXZ");
      yoke.updateMatrix();
      hm.setMatrixAt(i, m.multiplyMatrices(yoke.matrix, HOUSING_OFFSET));
      // Linse leuchtet in der Strahlfarbe (Bloom macht den Lichthof); aus = nicht sichtbar (Größe 0)
      const on = h.intensity > 0.01;
      lm.setMatrixAt(i, on ? m.multiplyMatrices(yoke.matrix, LENS_OFFSET) : m.makeScale(0, 0, 0));
      lm.setColorAt(i, c.set(h.color).multiplyScalar(0.4 + 1.6 * h.intensity));
    });
    hm.instanceMatrix.needsUpdate = true;
    lm.instanceMatrix.needsUpdate = true;
    for (const mesh of [bm, cm]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    if (lm.instanceColor) lm.instanceColor.needsUpdate = true;
    hm.computeBoundingSphere();
    lm.computeBoundingSphere();
  });
  return (
    <group ref={rig} position={[0, TRUSS_Y - 0.2, TRUSS_Z + 0.25]}>
      <Instances matrices={bases} meshRef={baseMesh}>
        <boxGeometry args={[0.32, 0.18, 0.32]} />
        <meshStandardMaterial color="#15151b" metalness={0.7} roughness={0.4} />
      </Instances>
      <Instances matrices={start} meshRef={cables}>
        <cylinderGeometry args={[0.012, 0.012, 1, 4]} />
        <meshStandardMaterial color="#2a2a30" metalness={0.8} roughness={0.4} />
      </Instances>
      <Instances matrices={start} meshRef={housings}>
        <cylinderGeometry args={[0.12, 0.16, 0.26, 16]} />
        <meshStandardMaterial color="#1d1d24" metalness={0.6} roughness={0.4} />
      </Instances>
      <Instances matrices={start} colors={lensColors} meshRef={lenses}>
        <circleGeometry args={[0.11, 20]} />
        <meshBasicMaterial toneMapped={false} side={DoubleSide} />
      </Instances>
      {flares && <LensFlares xs={xs} ysRef={ys} lightsRef={lightsRef} rigRef={rig} />}
      {xs.map((x, i) => (
        <Head
          key={i}
          index={i}
          x={x}
          real={i >= (count - realLights) / 2 && i < (count + realLights) / 2}
          dustOn={dust}
          lean={lean}
          lightsRef={lightsRef}
          ysRef={ys}
        />
      ))}
    </group>
  );
}

function Head({
  index,
  x,
  real,
  dustOn,
  lean,
  lightsRef,
  ysRef,
}: {
  index: number;
  x: number;
  real: boolean;
  dustOn: boolean;
  lean: boolean;
  lightsRef: React.RefObject<LightFrame | null>;
  /** Hängehöhe je Lampe (MovingHeads) */
  ysRef: React.RefObject<number[]>;
}) {
  const yoke = useRef<Group>(null);
  const hang = useRef<Group>(null);
  const beam = useRef<Mesh>(null);
  const light = useRef<SpotLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const mat = useRef<ShaderMaterial>(null);
  // Kegel, Staub, Bodenfleck und Linse teilen Farbe/Helligkeit
  const uniforms = useMemo(
    () => ({
      uColor: { value: new Color() },
      uIntensity: { value: 0 },
      uTime: { value: 0 },
      uHaze: { value: 1 },
      uPx: { value: 500 },
      uFade: { value: 1 },
      uLean: { value: 0 },
      uGobo: { value: 0 },
      uGoboSpin: { value: 0 },
      uGoboForm: { value: 0 },
    }),
    [],
  );
  const dust = useMemo(() => dustGeometry(index + 1), [index]);
  const dustRef = useRef<Points>(null);
  const pool = useRef<Mesh>(null);
  // Staub und Lichtfleck am Boden: zu fein für die Live-Bildschirme – dort nicht mitgefilmt
  useLayoutEffect(() => {
    dustRef.current?.layers.set(NOT_ON_SCREENS);
    pool.current?.layers.set(NOT_ON_SCREENS);
  }, []);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  useEffect(() => () => dust.dispose(), [dust]);

  useFrame(({ camera }) => {
    const h = lightsRef.current?.heads[index];
    if (!h || !yoke.current) return;
    if (hang.current) hang.current.position.y = ysRef.current[index] ?? h.y;
    yoke.current.rotation.set(h.tilt, h.pan, 0, "YXZ");
    const u = mat.current?.uniforms;
    if (u) {
      u.uLean!.value = lean ? 1 : 0;
      (u.uColor!.value as Color).set(h.color);
      u.uIntensity!.value = h.intensity;
      u.uGobo!.value = h.gobo ?? 0;
      u.uGoboSpin!.value = h.goboSpin ?? 0;
      u.uGoboForm!.value = h.goboForm ?? 0;
      u.uTime!.value = songContext.getState().positionMs / 1000;
      u.uHaze!.value = 0.6 + 0.4 * (lightsRef.current?.fog ?? 0.6);
      const fov = "fov" in camera ? (camera.fov as number) : 36;
      u.uPx!.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360));
    }
    const on = h.intensity > 0.01;
    if (beam.current) beam.current.visible = on;
    if (dustRef.current) dustRef.current.visible = on && dustOn;
    if (pool.current && u) u.uFade!.value = placePool(pool.current, yoke.current, on);
    if (light.current) {
      light.current.color.set(h.color);
      light.current.intensity = h.intensity * 80;
      // Ziel entlang der Strahlrichtung
      yoke.current.updateWorldMatrix(true, false);
      target.position.set(0, -BEAM_LENGTH, 0).applyMatrix4(yoke.current.matrixWorld);
      target.updateMatrixWorld();
    }
  });

  const shaderArgs1 = useShaderArgs({ ...poolShader, uniforms });
  const shaderArgs2 = useShaderArgs({ ...dustShader, uniforms });
  const shaderArgs3 = useShaderArgs({ ...beamShader, uniforms });
  return (
    <group position-x={x} ref={hang}>
      <mesh ref={pool} visible={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          args={shaderArgs1}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      {/* Sockel, Gehäuse und Linse: gemeinsam für alle Lampen in MovingHeads */}
      <group ref={yoke}>
        {/* Staub: zu fein für die Live-Bildschirme – dort nicht mitgefilmt */}
        <points ref={dustRef} geometry={dust} frustumCulled={false}>
          <shaderMaterial args={shaderArgs2} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </points>
        <mesh ref={beam} position-y={-0.3 - BEAM_LENGTH / 2}>
          {/* Spitze oben (uv.y = 1 an der Basis des Zylinders → hell an der Lampe) */}
          <cylinderGeometry args={[BEAM_TOP, BEAM_BOTTOM, BEAM_LENGTH, 24, 1, true]} />
          <shaderMaterial
            ref={mat}
            args={shaderArgs3}
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
            side={lean ? FrontSide : DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
      {real && (
        <>
          <primitive object={target} />
          <spotLight ref={light} target={target} angle={0.22} penumbra={0.5} distance={14} intensity={0} />
        </>
      )}
    </group>
  );
}

/** Laser-Ziffer auf der Rückwand: so groß (m je Einheit, Ziffer 1 × 2) und so weit hinter der Traverse */
const DIGIT_UNIT = 1.05;
const DIGIT_Z = -0.42;
/** Mitte der Ziffer, relativ zur Traverse (die Rückwand hat ihre Mitte auf 2,3 m) */
const DIGIT_Y = 2.3 - (TRUSS_Y - 0.1);
const UP_AXIS = new Vector3(0, -1, 0);
const AIM = new Vector3();
const SCALE = new Vector3();
const AT = new Vector3();
const Q = new Quaternion();
const FAN_DIR = new Vector3();
const POINT = new Vector3();
/** Lichtfleck am Treffpunkt der Strahlen: Durchmesser (m) von Kern und Hof */
const SPOT_CORE = 1.0;
const SPARK_COLOR = new Color();
/** Umriss des Funken-Herzens: so viele Striche */
const HEART_SEGS = 40;
const SPOT_HALO = 3.6;

/** weicher runder Lichtpunkt (Mitte hell, nach außen auslaufend) für den Fleck am Treffpunkt der Strahlen */
function softDotTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}
const FAN_EULER = new Euler();
const MAX_STROKES = 16;
/** Abstand (m) des Ausrufezeichens hinter dem Namen */
const BANG_GAP = 0.3;
/** Ausrufezeichen: halbe Breite und Höhe auf der Wand (m), für den Rahmen um Name und „!“ */
const BANG_HALF = 0.08 * DIGIT_UNIT;
const BANG_HEIGHT = 0.9 * DIGIT_UNIT;
const STROKE_WHITE = new Color("#ffffff");
/** Farben der Sternstrahlen (je Instanz) */
const TINT = new Color();
const BAND = new Color();

/**
 * Laser-Fächer von der Traverse – nur bei hoher Energie (Refrain, Drop). Im Countdown eines bekannten Breaks zeichnen
 * sie die Ziffer auf die Rückwand: die Strahlen laufen auf Punkte der gezeichneten Striche, die Striche leuchten.
 */
/** Breite des Songtitels auf der Rückwand (m), höchstens so hoch */
const TITLE_WIDTH = 5.6;
const TITLE_MAX_HEIGHT = 0.9;

/** Titel als leuchtende Umrissschrift (weiß, die Farbe kommt vom Material); Breite/Höhe in Metern */
function titleTexture(title: string): { texture: CanvasTexture; width: number; height: number } | null {
  if (typeof document === "undefined" || !title.trim()) return null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const font = "bold 96px system-ui, sans-serif";
  ctx.font = font;
  const textW = Math.ceil(ctx.measureText(title).width) + 32;
  canvas.width = Math.min(2048, textW);
  canvas.height = 128;
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  // zu lange Titel schmaler setzen statt abschneiden
  const squeeze = Math.min(1, canvas.width / textW);
  ctx.setTransform(squeeze, 0, 0, 1, canvas.width / 2, canvas.height / 2);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.strokeText(title, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const aspect = canvas.width / canvas.height;
  const height = Math.min(TITLE_MAX_HEIGHT, TITLE_WIDTH / aspect);
  return { texture, width: height * aspect, height };
}

export function Lasers({
  count,
  lightsRef,
  title = "",
  lead = "",
  guest = "",
  winner = "",
}: {
  count: number;
  lightsRef: React.RefObject<LightFrame | null>;
  /** Songtitel: schreiben die Laser zum Einsatz nach dem Break auf die Rückwand */
  title?: string;
  /** Name des Leads: schreiben die Laser zum Schlussakkord auf die Rückwand */
  lead?: string;
  /** Name des Gasts (Gastauftritt): schreiben die Laser zu seinem Einsatz */
  guest?: string;
  /** Titel des Siegers der Zugabe-Abstimmung (lib/stage/sieger-laser.ts) */
  winner?: string;
}) {
  const group = useRef<Group>(null);
  const titleMesh = useRef<Mesh>(null);
  const titleMaterial = useRef<MeshBasicMaterial>(null);
  const titleTex = useMemo(() => titleTexture(title), [title]);
  useEffect(() => () => titleTex?.texture.dispose(), [titleTex]);
  const leadTex = useMemo(() => titleTexture(lead), [lead]);
  useEffect(() => () => leadTex?.texture.dispose(), [leadTex]);
  const guestTex = useMemo(() => (guest ? titleTexture(guest) : null), [guest]);
  useEffect(() => () => guestTex?.texture.dispose(), [guestTex]);
  const winnerTex = useMemo(() => (winner ? titleTexture(winner) : null), [winner]);
  useEffect(() => () => winnerTex?.texture.dispose(), [winnerTex]);
  const beams = useRef<InstancedMesh>(null);
  const strokes = useRef<InstancedMesh>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const strokeMaterial = useRef<MeshBasicMaterial>(null);
  const spot = useRef<Group>(null);
  const spotCore = useRef<SpriteMaterial>(null);
  const spotHalo = useRef<SpriteMaterial>(null);
  const dot = useMemo(() => softDotTexture(), []);
  // Funken aus den Händen unter dem Lichtfleck (Welt-Raum, außerhalb der drehbaren Laser-Gruppe)
  const sparks = useRef<Points>(null);
  const sparkGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3));
    return g;
  }, []);
  useEffect(() => () => sparkGeo.dispose(), [sparkGeo]);
  // Umriss des Funken-Herzens, von den Lasern zum Herzschlag nachgezeichnet (Welt-Raum, dünne Striche)
  const outline = useRef<InstancedMesh>(null);
  const outlineMaterial = useRef<MeshBasicMaterial>(null);
  const cupSpark = useRef<InstancedMesh>(null);
  // Flitter aus dem zerplatzten Stern, der auf die Köpfe rieselt (Welt-Raum, leuchtende Punkte)
  const glitter = useRef<Points>(null);
  const glitterGeo = useMemo(() => {
    const g = new BufferGeometry();
    const n = STAR_BURST_RAYS * STAR_GLITTER_PER_RAY;
    g.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  }, []);
  useEffect(() => () => glitterGeo.dispose(), [glitterGeo]);
  const cupMaterial = useRef<MeshBasicMaterial>(null);
  useEffect(() => () => dot?.dispose(), [dot]);
  const pivot = useMemo(() => new Object3D(), []);
  const m = useMemo(() => new Matrix4(), []);
  // Drehpunkt an der Traverse, Strahl nach unten/vorn: Strahlmitte 7 m unter dem Drehpunkt
  const down = useMemo(() => new Matrix4().makeTranslation(0, -7, 0), []);
  const start = useMemo(() => Array.from({ length: count }, () => new Matrix4()), [count]);
  const strokeStart = useMemo(() => Array.from({ length: MAX_STROKES }, () => new Matrix4()), []);
  useFrame(() => {
    const l = lightsRef.current?.lasers;
    if (!l || !group.current) return;
    group.current.visible = l.on;
    if (sparks.current && !l.on) sparks.current.visible = false;
    if (!l.on) return;
    group.current.rotation.z = l.rotation;
    const b = beams.current;
    const fig = l.figure ? laserStrokes(l.figure.digit, l.figure.draw) : null;
    // Songtitel oder Name des Leads: von links nach rechts aufgedeckt, die Strahlen treffen die „Feder“ (rechte Kante)
    const tex =
      l.title?.text === "lead"
        ? leadTex
        : l.title?.text === "gast"
          ? guestTex
          : l.title?.text === "sieger"
            ? winnerTex
            : titleTex;
    // Stern und Ausrufezeichen dürfen neben dem Namen stehen – dann teilen sich Figur und Schrift die Strahlen
    const written = (!fig?.length || besideWriting(l.figure?.digit)) && l.title && tex ? l.title : null;
    // das Ausrufezeichen steht rechts hinter dem Namen
    const figX = l.figure?.digit === "ausruf" && written && tex ? tex.width / 2 + BANG_GAP : (l.figure?.x ?? 0);
    const toWall = (x: number, y: number) => AT.set((x - 0.5) * DIGIT_UNIT + figX, DIGIT_Y + (y - 1) * DIGIT_UNIT, DIGIT_Z);
    // zum Songende: Rahmen um den Namen (und das „!“ dahinter), in Metern um die Schriftmitte
    const bangRight = l.figure?.digit === "ausruf" && fig?.length ? figX + BANG_HALF : null;
    const frame =
      written?.frame && tex
        ? strokesOf(leadFrameSegs(tex.width, Math.max(tex.height, BANG_HEIGHT), bangRight), written.frame)
        : [];
    const pen = written?.frame !== undefined && written.frame < 1 ? frame.at(-1) : undefined;
    const flash = frame.length ? (written?.flash ?? 0) : 0;
    const tm = titleMesh.current;
    if (tm) {
      tm.visible = !!written;
      if (written && tex) {
        const mat = titleMaterial.current;
        if (mat && mat.map !== tex.texture) mat.map = tex.texture;
        const shown = Math.max(written.draw, 0.001);
        tm.scale.set(tex.width * shown, tex.height, 1);
        tm.position.set(-tex.width / 2 + (tex.width * shown) / 2, DIGIT_Y, DIGIT_Z);
        tex.texture.repeat.set(shown, 1);
      }
    }
    if (b) {
      for (let i = 0; i < count; i++) {
        if (written && tex && !(fig?.length && i % 2 === 0)) {
          const v = count > 1 ? i / (count - 1) - 0.5 : 0;
          // während der Rahmen entsteht, laufen die Strahlen der Schrift auf seine Spitze
          if (pen) AT.set(pen[2], DIGIT_Y + pen[3], DIGIT_Z);
          else AT.set(-tex.width / 2 + tex.width * written.draw, DIGIT_Y + v * tex.height * 0.7, DIGIT_Z);
          let len = AT.length();
          AIM.copy(AT).normalize();
          // nach dem Aufblitzen des Rahmens: die Strahlen lösen sich von der Wand und fächern weit übers Publikum
          const fan = written.fan ?? 0;
          if (fan > 0) {
            FAN_DIR.copy(UP_AXIS).applyEuler(
              FAN_EULER.set(-LASER_FAN.tilt, 0, v * 2 * LASER_FAN.spread + (written.sweep ?? 0) * LASER_FAN.sweep),
            );
            AIM.lerp(FAN_DIR, fan).normalize();
            len += (14 - len) * fan;
          }
          // zum letzten Ton: alle auf einen Punkt mitten im Publikum (Raum der Laser-Gruppe an der Traverse)
          const collapse = written.collapse ?? 0;
          if (collapse > 0) {
            POINT.set(LASER_POINT[0], LASER_POINT[1] - (TRUSS_Y - 0.1), LASER_POINT[2] - TRUSS_Z);
            len += (POINT.length() - len) * collapse;
            AIM.lerp(POINT.normalize(), collapse).normalize();
          }
          Q.setFromUnitVectors(UP_AXIS, AIM);
          m.compose(AIM.set(0, 0, 0), Q, SCALE.set(1, len / 14, 1));
          b.setMatrixAt(i, m.multiply(down));
        } else if (fig?.length) {
          // Strahl auf einen Punkt der gezeichneten Striche (gleichmäßig verteilt, der letzte auf der Spitze)
          const s = fig[Math.min(fig.length - 1, Math.floor(((i + 0.5) / count) * fig.length))]!;
          const u = i === count - 1 ? 1 : ((i + 0.5) / count) * fig.length - Math.floor(((i + 0.5) / count) * fig.length);
          toWall(s[0] + (s[2] - s[0]) * u, s[1] + (s[3] - s[1]) * u);
          const len = AT.length();
          Q.setFromUnitVectors(UP_AXIS, AIM.copy(AT).normalize());
          m.compose(AIM.set(0, 0, 0), Q, SCALE.set(1, len / 14, 1));
          b.setMatrixAt(i, m.multiply(down));
        } else {
          pivot.rotation.set(-0.35, 0, ((i / Math.max(count - 1, 1)) * 2 - 1) * l.spread);
          pivot.updateMatrix();
          b.setMatrixAt(i, m.multiplyMatrices(pivot.matrix, down));
        }
      }
      b.instanceMatrix.needsUpdate = true;
      b.computeBoundingSphere();
    }
    const st = strokes.current;
    if (st) {
      // Striche auf der Wand in Metern: erst die Figur, dann der Rahmen um den Namen
      const wall: [number, number, number, number][] = [];
      for (const s of fig ?? []) {
        const [x0, y0] = [toWall(s[0], s[1]).x, AT.y];
        wall.push([x0, y0, toWall(s[2], s[3]).x, AT.y]);
      }
      for (const s of frame) wall.push([s[0], DIGIT_Y + s[1], s[2], DIGIT_Y + s[3]]);
      st.visible = wall.length > 0;
      if (wall.length) {
        for (let i = 0; i < MAX_STROKES; i++) {
          const s = wall[i];
          if (!s) {
            st.setMatrixAt(i, m.makeScale(0, 0, 0));
            continue;
          }
          const dx = s[2] - s[0];
          const dy = s[3] - s[1];
          AT.set((s[0] + s[2]) / 2, (s[1] + s[3]) / 2, DIGIT_Z);
          Q.setFromAxisAngle(AIM.set(0, 0, 1), Math.atan2(dy, dx) - Math.PI / 2);
          // geschlossen blitzt der Rahmen auf: die Striche werden kurz breiter
          st.setMatrixAt(i, m.compose(AT, Q, SCALE.set(1 + 1.5 * flash, Math.max(Math.hypot(dx, dy), 0.001), 1)));
        }
        st.instanceMatrix.needsUpdate = true;
        st.computeBoundingSphere();
      }
    }
    // Lichtfleck, wo die Strahlen zusammenfallen (kein echtes Licht: nur zwei leuchtende Sprites)
    const glow = written?.spot ?? 0;
    if (spot.current) {
      spot.current.visible = glow > 0.005;
      if (glow > 0.005) {
        spot.current.position.set(LASER_POINT[0], LASER_POINT[1] - (TRUSS_Y - 0.1), LASER_POINT[2] - TRUSS_Z);
        // zum Herzschlag der Funken blitzt der Fleck weiß auf
        const beat = written?.pulse ?? 0;
        // (nur der Kern wird weiß und etwas größer – ein weißer Hof überstrahlt im Nachglühen das ganze Bild)
        spotCore.current?.color.set(l.color).lerp(STROKE_WHITE, 0.7 + 0.3 * beat);
        if (spotCore.current) spotCore.current.opacity = Math.min(1, glow * (1 + 0.8 * beat));
        spotHalo.current?.color.set(l.color).lerp(STROKE_WHITE, 0.25 * beat);
        if (spotHalo.current) spotHalo.current.opacity = 0.6 * glow;
        spot.current.scale.setScalar(1 + 0.15 * beat);
      }
    }
    // … und aus den Händen darunter steigen Funken auf (ab dem Zusammenfallen der Strahlen), die sich zum Herz sammeln
    const since = written?.collapseMs ?? null;
    if (sparks.current) {
      sparks.current.visible = since !== null && since >= 0;
      if (since !== null && since >= 0) {
        const pos = sparkGeo.getAttribute("position") as BufferAttribute;
        const col = sparkGeo.getAttribute("color") as BufferAttribute;
        SPARK_COLOR.set(l.color).lerp(STROKE_WHITE, 0.6).multiplyScalar(1.6);
        for (let i = 0; i < SPARK_COUNT; i++) {
          const p = spotSpark(i, since, written?.windowMs);
          pos.setXYZ(i, p.x, p.y, p.z);
          col.setXYZ(i, SPARK_COLOR.r * p.glow, SPARK_COLOR.g * p.glow, SPARK_COLOR.b * p.glow);
        }
        pos.needsUpdate = true;
        col.needsUpdate = true;
      }
    }
    // zum Herzschlag zeichnen die Laser den Umriss des Herzens nach (Strich für Strich), danach zerfällt er in Funken
    const ol = outline.current;
    if (ol) {
      const w = since !== null && written?.windowMs ? since / written.windowMs : -1;
      const heart = heartOutlineAt(w);
      const shown = Math.round(heart.draw * HEART_SEGS);
      ol.visible = shown > 0 && heart.glow > 0.01;
      if (ol.visible) {
        const pts = heartOutline(HEART_SEGS, 1 + SPARK_PULSE_GROW * sparkPulseAt(w));
        for (let i = 0; i < shown; i++) {
          const [x0, y0, z0] = pts[i]!;
          const [x1, y1] = pts[(i + 1) % HEART_SEGS]!;
          // nach dem Herzschlag: jeder Strich schrumpft zum Funken und rieselt in die Menge
          const bit = heartCrumble(i, heart.crumble);
          AT.set((x0 + x1) / 2 + bit.dx, (y0 + y1) / 2 + bit.dy, z0);
          Q.setFromAxisAngle(AIM.set(0, 0, 1), Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2);
          ol.setMatrixAt(i, m.compose(AT, Q, SCALE.set(1, Math.hypot(x1 - x0, y1 - y0) * 1.05 * bit.len, 1)));
        }
        ol.count = shown;
        ol.instanceMatrix.needsUpdate = true;
        outlineMaterial.current?.color.set(l.color).lerp(STROKE_WHITE, 0.5);
        if (outlineMaterial.current) outlineMaterial.current.opacity = heart.glow;
      }
      // zum letzten Ton steigt aus den Händen-Schalen darunter ein einzelner Funke senkrecht auf und zerplatzt oben
      // in einen kleinen Stern (Instanz 0 der Funke, danach die Strahlen – ein Zeichenaufruf)
      const rise = cupSpark.current;
      const up = cupSparkAt(w);
      if (rise) {
        rise.visible = !!up && up.glow > 0.01;
        if (up) {
          Q.identity();
          // der Funke selbst: ein kurzer senkrechter Strich, beim Zerplatzen nur noch ein Punkt
          rise.setMatrixAt(0, m.compose(AT.set(up.x, up.y, up.z), Q, SCALE.set(1, 0.28 * (1 - 0.8 * up.burst), 1)));
          const rays = starBurstRays(up.burst);
          rays.forEach((ray, i) => {
            const dx = Math.sin(ray.angle);
            const dy = Math.cos(ray.angle);
            Q.setFromAxisAngle(AIM.set(0, 0, 1), -ray.angle);
            AT.set(up.x + (dx * ray.length) / 2, up.y + (dy * ray.length) / 2, up.z);
            rise.setMatrixAt(i + 1, m.compose(AT, Q, SCALE.set(0.6, ray.length, 0.6)));
            // reihum in den Farben der Armbänder im Publikum (wie dort: Wand-Farbe B, Signal, Wand-Farbe A)
            const lf = lightsRef.current;
            const band = lf ? [lf.wall.colorB, lf.signal.base, lf.wall.colorA][ray.band]! : l.color;
            rise.setColorAt(i + 1, TINT.set(l.color).lerp(STROKE_WHITE, 0.6).lerp(BAND.set(band), ray.tint));
          });
          rise.setColorAt(0, TINT.set(l.color).lerp(STROKE_WHITE, 0.6));
          rise.count = 1 + rays.length;
          rise.instanceMatrix.needsUpdate = true;
          if (rise.instanceColor) rise.instanceColor.needsUpdate = true;
          if (cupMaterial.current) cupMaterial.current.opacity = up.glow;
        }
      }
      // … dessen Flitter lösen sich von den Strahlspitzen und rieseln funkelnd auf die Köpfe
      const gl = glitter.current;
      if (gl) {
        const bits = up ? starGlitter(up.burst) : [];
        gl.visible = bits.length > 0;
        if (up && bits.length) {
          const pos = glitterGeo.getAttribute("position") as BufferAttribute;
          const col = glitterGeo.getAttribute("color") as BufferAttribute;
          const lf = lightsRef.current;
          bits.forEach((b, i) => {
            pos.setXYZ(i, up.x + b.dx, up.y + b.dy, up.z);
            const band = lf ? [lf.wall.colorB, lf.signal.base, lf.wall.colorA][b.band]! : l.color;
            TINT.set(l.color)
              .lerp(STROKE_WHITE, 0.6)
              .lerp(BAND.set(band), b.tint)
              .multiplyScalar(b.fade * (0.35 + 0.65 * b.sparkle));
            col.setXYZ(i, TINT.r, TINT.g, TINT.b);
          });
          glitterGeo.setDrawRange(0, bits.length);
          pos.needsUpdate = true;
          col.needsUpdate = true;
        }
      }
    }
    // alle Strahlen in derselben Farbe: ein Material, ein Zeichenaufruf
    material.current?.color.set(l.color);
    // … und erlöschen zum Schluss
    if (material.current) material.current.opacity = l.intensity * 0.8 * (1 - (written?.out ?? 0));
    // die Striche etwas heller als die Strahlen (dort trifft der Laser die Wand)
    strokeMaterial.current?.color.set(l.color).lerp(STROKE_WHITE, 0.35 + 0.6 * flash);
    // das Herz blendet zum Schluss aus
    if (strokeMaterial.current)
      strokeMaterial.current.opacity = Math.max(flash, Math.min(l.figure?.level ?? 1, frame.length ? (written?.level ?? 1) : 1));
    if (written && titleMaterial.current) {
      titleMaterial.current.color.set(l.color).lerp(STROKE_WHITE, 0.35);
      titleMaterial.current.opacity = written.level;
    }
  });
  return (
    <>
      {/* Funken: leuchtende Punkte (kein Licht), additiv – schwarz = unsichtbar */}
      <points ref={sparks} geometry={sparkGeo} visible={false} frustumCulled={false}>
        <pointsMaterial
          size={0.2}
          map={dot ?? undefined}
          vertexColors
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </points>
      {/* Umriss des Funken-Herzens: dünne leuchtende Laser-Striche (kein Licht) */}
      <instancedMesh ref={outline} args={[undefined, undefined, HEART_SEGS]} visible={false} frustumCulled={false}>
        <boxGeometry args={[0.03, 1, 0.01]} />
        <meshBasicMaterial ref={outlineMaterial} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </instancedMesh>
      {/* Flitter aus dem Stern: leuchtende Punkte (kein Licht), additiv – schwarz = unsichtbar */}
      <points ref={glitter} geometry={glitterGeo} visible={false} frustumCulled={false}>
        <pointsMaterial
          size={0.2}
          map={dot ?? undefined}
          vertexColors
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </points>
      {/* einzelner Funke aus den Händen-Schalen: kurzer leuchtender Strich, oben ein Stern aus Strahlen (kein Licht) */}
      <instancedMesh ref={cupSpark} args={[undefined, undefined, 1 + STAR_BURST_RAYS]} visible={false} frustumCulled={false}>
        <boxGeometry args={[0.05, 1, 0.05]} />
        <meshBasicMaterial ref={cupMaterial} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </instancedMesh>
      <group ref={group} position={[0, TRUSS_Y - 0.1, TRUSS_Z]}>
        <Instances matrices={start} meshRef={beams}>
          <boxGeometry args={[0.025, 14, 0.025]} />
          <meshBasicMaterial ref={material} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </Instances>
        {/* gezeichnete Ziffer: dünne leuchtende Striche (Länge 1 je Instanz, skaliert) – nur im Countdown sichtbar */}
        <Instances matrices={strokeStart} meshRef={strokes}>
          <boxGeometry args={[0.07, 1, 0.02]} />
          <meshBasicMaterial ref={strokeMaterial} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </Instances>
        {/* Lichtfleck am Treffpunkt der Strahlen zum letzten Ton */}
        {dot && (
          <group ref={spot} visible={false}>
            <sprite scale={SPOT_HALO}>
              <spriteMaterial
                ref={spotHalo}
                map={dot}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
                toneMapped={false}
              />
            </sprite>
            <sprite scale={SPOT_CORE}>
              <spriteMaterial
                ref={spotCore}
                map={dot}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
                toneMapped={false}
              />
            </sprite>
          </group>
        )}
        {/* Songtitel / Name des Leads auf der Rückwand – nur zum Einsatz nach dem Break und zum Schluss sichtbar */}
        {(titleTex ?? leadTex) && (
          <mesh ref={titleMesh} visible={false}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial
              ref={titleMaterial}
              map={(titleTex ?? leadTex)!.texture}
              transparent
              depthWrite={false}
              blending={AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
        )}
      </group>
    </>
  );
}

const BLINDER_X = [-3.6, -1.2, 1.2, 3.6];
const BLINDER_BOXES = BLINDER_X.map((x) => mat({ p: [x, 0, 0] }));
/** vier Glühlampen je Blinder */
const BLINDER_BULBS = BLINDER_X.flatMap((x) =>
  [-0.11, 0.11].flatMap((dx) => [-0.09, 0.09].map((dy) => mat({ p: [x + dx, dy, 0.072] }))),
);
const WARM = new Color("#ffb45a");

/** Lichthof um einen Blinder (zur Kamera gedreht) */
const flareShader = {
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uLevel; varying vec2 vUv;
    void main() {
      vec2 q = vUv - 0.5;
      float d = length(q) * 2.0;
      // runder Hof plus waagrechter Streifen (wie auf Konzertfotos)
      float glow = pow(max(1.0 - d, 0.0), 2.5) + 0.35 * pow(max(1.0 - abs(q.y) * 18.0, 0.0), 2.0) * max(1.0 - abs(q.x) * 2.0, 0.0);
      gl_FragColor = vec4(uColor * glow * uLevel, 1.0);
    }
  `,
};

/** Helligkeit der Blinder: Glühlampen (glimmen auch aus leicht) und Lichthof */
function setBlinderLevel(bulbs: MeshBasicMaterial, flare: { uLevel: { value: number } }, b: number) {
  bulbs.color.copy(WARM).multiplyScalar(0.08 + 2.2 * b);
  flare.uLevel.value = b * 1.4;
}

/**
 * Blinder: vier warme Fluter auf der Traverse, die beim Einsatz eines Höhepunkts ins Publikum (und in die Kamera)
 * aufblitzen, dazu ein warmes Licht von vorn auf die Tänzer.
 */
export function Blinders({
  lightsRef,
  frontLight = true,
}: {
  lightsRef: React.RefObject<LightFrame | null>;
  /** warmes Licht von vorn auf die Tänzer (ein echtes Licht – kostet in jedem Pixel, siehe QualityPreset.blinderLight) */
  frontLight?: boolean;
}) {
  const flares = useRef<Array<Mesh | null>>([]);
  const front = useRef<PointLight>(null);
  const bulbs = useMemo(() => new MeshBasicMaterial({ color: WARM, toneMapped: false }), []);
  const uniforms = useMemo(() => ({ uColor: { value: WARM.clone() }, uLevel: { value: 0 } }), []);
  useEffect(() => () => bulbs.dispose(), [bulbs]);
  useFrame(({ camera }) => {
    const b = lightsRef.current?.blinders ?? 0;
    setBlinderLevel(bulbs, uniforms, b);
    for (const f of flares.current) {
      if (!f) continue;
      f.visible = b > 0.01;
      f.quaternion.copy(camera.quaternion);
    }
    if (front.current) front.current.intensity = b * 40;
  });
  const shaderArgs4 = useShaderArgs({ ...flareShader, uniforms });
  return (
    <group position={[0, TRUSS_Y + 0.24, TRUSS_Z + 0.3]}>
      {/* Gehäuse und Glühlampen aller Blinder: je ein Zeichenaufruf */}
      <Instances matrices={BLINDER_BOXES}>
        <boxGeometry args={[0.5, 0.42, 0.14]} />
        <meshStandardMaterial color="#17171c" metalness={0.6} roughness={0.45} />
      </Instances>
      <Instances matrices={BLINDER_BULBS}>
        <circleGeometry args={[0.085, 16]} />
        <primitive object={bulbs} attach="material" />
      </Instances>
      {BLINDER_X.map((x, i) => (
        <group key={x} position-x={x}>
          <mesh ref={(m) => void (flares.current[i] = m)} position-z={0.12} visible={false}>
            <planeGeometry args={[2.4, 2.4]} />
            <shaderMaterial args={shaderArgs4} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {frontLight && <pointLight ref={front} position={[0, -1.2, 5.5]} color={WARM} intensity={0} distance={14} decay={1.5} />}
    </group>
  );
}

const lensFlareShader = {
  vertexShader: /* glsl */ `
    attribute vec4 aFlare;
    varying vec4 vFlare; varying vec2 vUv;
    void main() {
      vFlare = aFlare; vUv = uv;
      // Billboard: Mittelpunkt aus der Instanz, Fläche in Blickrichtung (Streifen dreimal so breit wie hoch)
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float size = 0.25 + 0.55 * aFlare.a;
      mv.xy += position.xy * vec2(3.0, 1.0) * size;
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec4 vFlare; varying vec2 vUv;
    void main() {
      if (vFlare.a <= 0.001) discard;
      vec2 q = (vUv - 0.5) * vec2(3.0, 1.0);
      float r = length(q);
      float glow = exp(-r * r * 9.0);
      float streak = exp(-abs(q.y) * 40.0) * exp(-abs(q.x) * 1.4);
      float ring = exp(-pow((r - 0.32) * 22.0, 2.0)) * 0.12;
      vec3 col = mix(vFlare.rgb, vec3(1.0), 0.55) * (glow * 1.2 + ring) + mix(vFlare.rgb, vec3(1.0), 0.3) * streak * 0.9;
      gl_FragColor = vec4(col * vFlare.a, 1.0);
    }
  `,
};

/** feste Parameter (auch die leeren Uniforms): ein neues Objekt je Rendern ließe useShaderArgs endlos neu setzen */
const LENS_FLARE_PARAMS = { ...lensFlareShader, uniforms: {} };
const FLARE_DOWN = new Vector3();
const FLARE_POS = new Vector3();
const FLARE_CAM = new Vector3();

/**
 * Linsenreflexe (ein Zeichenaufruf für alle Lampen): nur, wenn eine Lampe fast genau in die Kamera leuchtet
 * (`flareStrength` in lib/stage/post.ts) – sonst unsichtbar. Rein aus Lichtbild und Kamera (reproduzierbar).
 */
function LensFlares({
  xs,
  ysRef,
  lightsRef,
  rigRef,
}: {
  xs: number[];
  ysRef: React.RefObject<number[]>;
  lightsRef: React.RefObject<LightFrame | null>;
  rigRef: React.RefObject<Group | null>;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(1, 1);
    g.setAttribute("aFlare", new InstancedBufferAttribute(new Float32Array(xs.length * 4), 4));
    return g;
  }, [xs.length]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const yoke = useMemo(() => new Object3D(), []);
  const m = useMemo(() => new Matrix4(), []);
  const c = useMemo(() => new Color(), []);
  useFrame(({ camera }) => {
    const heads = lightsRef.current?.heads;
    const fm = mesh.current;
    const rig = rigRef.current;
    if (!heads || !fm || !rig) return;
    const attr = geometry.getAttribute("aFlare") as InstancedBufferAttribute;
    // Kamera im Raum der Traverse (die Traverse ist nur verschoben, nicht gedreht)
    rig.worldToLocal(FLARE_CAM.copy(camera.position));
    xs.forEach((x, i) => {
      const h = heads[i];
      const y = ysRef.current[i] ?? h?.y ?? 0;
      if (!h) return attr.setXYZW(i, 0, 0, 0, 0);
      yoke.position.set(x, y, 0);
      yoke.rotation.set(h.tilt, h.pan, 0, "YXZ");
      yoke.updateMatrix();
      FLARE_POS.set(0, -0.312, 0).applyMatrix4(yoke.matrix);
      FLARE_DOWN.set(0, -1, 0).applyQuaternion(yoke.quaternion);
      const toCam = FLARE_CAM.clone().sub(FLARE_POS).normalize();
      const s = flareStrength(FLARE_DOWN.dot(toCam), h.intensity);
      // etwas vor die Linse (zur Kamera), damit das Gehäuse den Reflex nicht verdeckt
      FLARE_POS.addScaledVector(toCam, 0.3);
      fm.setMatrixAt(i, m.makeTranslation(FLARE_POS.x, FLARE_POS.y, FLARE_POS.z));
      c.set(h.color);
      attr.setXYZW(i, c.r, c.g, c.b, s);
    });
    attr.needsUpdate = true;
    fm.instanceMatrix.needsUpdate = true;
  });
  const args = useShaderArgs(LENS_FLARE_PARAMS);
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, xs.length]} frustumCulled={false}>
      <shaderMaterial args={args} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </instancedMesh>
  );
}
