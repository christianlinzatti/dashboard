"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LatheGeometry,
  Matrix4,
  Vector2,
  type InstancedMesh,
  type MeshStandardMaterial,
  type Points,
  type ShaderMaterial,
} from "three";
import { rng } from "@/lib/dance/rng";
import type { Choreography } from "@/lib/dance/typen";
import { boxen, GEHAEUSE, staubAt, stossAt } from "@/lib/stage/boxenwand";
import type { LightFrame } from "@/lib/stage/typen";
import { NOT_ON_SCREENS } from "../layout";
import { useShaderArgs } from "../shader-args";
import type { Frame } from "../types";
import { Instances, mat } from "./shared";

const WAND = boxen();
const KISTEN = WAND.gehaeuse.map(({ x, y, z }) => mat({ p: [x, y, z - GEHAEUSE.tiefe / 2] }));
/** So tief ist der Trichter und so weit steht der Ring vor der Box (Anteil des Radius): der Trichter darf nicht hinter die Front geraten */
const TIEFE = 0.32;
const RINGE = WAND.membranen.map(({ x, y, z, r }) => mat({ p: [x, y, z], s: [r, r, r] }));
const HOERNER = WAND.hoerner.map(({ x, y, z }) => mat({ p: [x, y, z + 0.006] }));
const MEMBRANEN = WAND.membranen.map(({ x, y, z, r }) => mat({ p: [x, y, z + TIEFE * r], s: [r, r, r] }));

/** Ring um die Membran, Radius 1: außen herum, vorn und innen hinunter */
const RING = new LatheGeometry(
  [
    [0.97, 0],
    [0.97, TIEFE],
    [1.1, TIEFE],
    [1.1, 0],
  ].map(([r, y]) => new Vector2(r, y)),
  24,
).rotateX(Math.PI / 2);

/** Membran mit Radius 1, nach vorn offen: Sicke am Rand, Trichter, gewölbte Kappe in der Mitte. Farbe je Ring */
function membranGeometrie(farbe: string): BufferGeometry {
  const profil: [r: number, tief: number, farbe: string][] = [
    [0, -0.16, "#26262b"],
    [0.18, -0.2, "#26262b"],
    [0.3, -0.29, "#26262b"],
    [0.3, -0.29, farbe],
    [0.84, -0.02, farbe],
    [0.84, -0.02, "#1b1b1f"],
    [0.9, 0.05, "#1b1b1f"],
    [0.97, 0, "#1b1b1f"],
  ];
  const SEGMENTE = 24;
  // von innen nach außen gedreht schaut die Vorderseite nach oben, gekippt nach vorn
  const g = new LatheGeometry(profil.map(([r, tief]) => new Vector2(r, tief)).reverse(), SEGMENTE).rotateX(Math.PI / 2);
  const farben = new Float32Array((SEGMENTE + 1) * profil.length * 3);
  for (let s = 0; s <= SEGMENTE; s++)
    profil.toReversed().forEach(([, , f], i) => new Color(f).toArray(farben, (s * profil.length + i) * 3));
  g.setAttribute("color", new BufferAttribute(farben, 3));
  return g;
}

/**
 * Boxenwand der Fabrikhalle (lib/stage/boxenwand.ts): links und rechts vom Pult gestapelte Boxen, die Membranen schlagen mit der
 * Bassdrum aus, von den Stahlträgern rieselt Staub. Kein Licht, nichts wird heller.
 */
export function Boxenwand({
  choreo,
  farbe,
  frameRef,
  lightsRef,
  menge,
}: {
  choreo: Choreography;
  farbe: string;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
  /** Anteil der Staubkörner (Qualitätsstufe) */
  menge: number;
}) {
  const netz = useRef<InstancedMesh>(null);
  const schimmer = useRef<MeshStandardMaterial>(null);
  const geometrie = useMemo(() => membranGeometrie(farbe), [farbe]);
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  const m = useMemo(() => new Matrix4(), []);
  const alt = useRef(-1);
  useFrame(() => {
    const f = frameRef.current;
    const stoss =
      f.playing && !f.pause
        ? stossAt(choreo, f.t, { anchorMs: f.anchorMs, heard: f.micActive ? (f.drums ?? null) : null, dropMs: f.dropMs })
        : 0;
    if (schimmer.current) schimmer.current.emissiveIntensity = 0.1 * (1 - (lightsRef.current?.blackout ?? 0));
    if (!netz.current || stoss === alt.current) return;
    alt.current = stoss;
    WAND.membranen.forEach(({ x, y, z, r }, i) => {
      // der Trichter kommt heraus und wird dabei flacher; der Rand bleibt im Ring
      m.makeScale(r, r, r * (1 - 0.45 * stoss)).setPosition(x, y, z + (TIEFE + 0.22 * stoss) * r);
      netz.current!.setMatrixAt(i, m);
    });
    netz.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <Instances matrices={KISTEN}>
        <boxGeometry args={[GEHAEUSE.breite, GEHAEUSE.hoehe, GEHAEUSE.tiefe]} />
        <meshStandardMaterial color="#1d1d22" roughness={0.7} metalness={0.2} />
      </Instances>
      <Instances matrices={RINGE}>
        <primitive object={RING} attach="geometry" />
        <meshStandardMaterial color="#8d8d96" roughness={0.4} metalness={0.5} />
      </Instances>
      <Instances matrices={HOERNER}>
        <planeGeometry args={[0.62, 0.2]} />
        <meshStandardMaterial color="#4a4a52" roughness={0.5} metalness={0.4} />
      </Instances>
      <Instances matrices={MEMBRANEN} meshRef={netz}>
        <primitive object={geometrie} attach="geometry" />
        <meshStandardMaterial ref={schimmer} vertexColors roughness={0.55} emissive={farbe} emissiveIntensity={0.1} />
      </Instances>
      <Staub choreo={choreo} frameRef={frameRef} lightsRef={lightsRef} menge={menge} />
    </group>
  );
}

const KOERNER = 700;
/** Umlauf eines Korns in Schlägen: es löst sich auf einem Schlag und fällt, bis es verweht ist */
const UMLAUF = 16;
/** Stahlträger der Halle (Warehouse.tsx): davon rieselt es */
const TRAEGER_Z = [1.4, 4.6, 7.8];

/** Staub von den Trägern: jedes Korn löst sich auf einem Schlag. Alles aus der Songzeit, ein Zeichenaufruf. */
function Staub({
  choreo,
  frameRef,
  lightsRef,
  menge,
}: {
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
  menge: number;
}) {
  const netz = useRef<Points<BufferGeometry, ShaderMaterial>>(null);
  const geometrie = useMemo(() => {
    const n = Math.round(KOERNER * menge);
    const r = rng("boxenstaub");
    const ort = new Float32Array(n * 3);
    const zufall = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      ort.set([0, 5.8, TRAEGER_Z[i % TRAEGER_Z.length]!], i * 3);
      zufall.set([r.next(), r.next(), r.next(), Math.floor(r.next() * UMLAUF)], i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(ort, 3));
    g.setAttribute("aZufall", new BufferAttribute(zufall, 4));
    return g;
  }, [menge]);
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  const uniforms = useMemo(
    () => ({ uSchlag: { value: 0 }, uBeatS: { value: 0.4 }, uMenge: { value: 0 }, uPx: { value: 1 } }),
    [],
  );
  useFrame(({ size, gl }) => {
    const p = netz.current;
    if (!p) return;
    const f = frameRef.current;
    const u = p.material.uniforms;
    const l = lightsRef.current;
    const m = f.playing ? staubAt(choreo, f.t) * (1 - (l?.blackout ?? 0)) : 0;
    // sichtbar bleibt er, damit der Shader beim Vorwärmen mit übersetzt wird – ohne Staub nur ohne Körner
    geometrie.setDrawRange(0, m > 0.01 ? Infinity : 1);
    u.uMenge!.value = m;
    u.uSchlag!.value = f.taktMs / choreo.beatMs;
    u.uBeatS!.value = choreo.beatMs / 1000;
    u.uPx!.value = size.height * gl.getPixelRatio();
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          attribute vec4 aZufall;
          uniform float uSchlag, uBeatS, uMenge, uPx;
          varying float vHell;
          float h(float n) { return fract(sin(n) * 43758.5453); }
          void main() {
            float seit = mod(uSchlag - aZufall.w, ${UMLAUF.toFixed(1)});
            float runde = floor((uSchlag - aZufall.w) / ${UMLAUF.toFixed(1)});
            float s = seit * uBeatS;
            // je Schlag rieselt es an zwei Stellen: eine Fahne, keine Wolke
            float stelle = h(aZufall.w * 7.31 + position.z * 3.7 + mod(runde, 64.0) * 1.93 + step(0.5, aZufall.y) * 4.7);
            vec3 p = position;
            p.x = (stelle - 0.5) * 11.0 + (aZufall.x - 0.5) * (0.05 + 0.11 * s * s);
            p.z += (aZufall.z - 0.5) * (0.08 + 0.1 * s);
            p.y -= (0.35 + 0.75 * fract(aZufall.y * 2.0)) * s + 0.25 * s * s * (1.0 - min(s, 3.0) / 6.0);
            p.x += 0.03 * sin(s * 2.0 + aZufall.z * 6.28);
            vec4 mv = viewMatrix * vec4(p, 1.0);
            float weit = -mv.z;
            vHell = uMenge * smoothstep(0.0, 0.1, s) * (1.0 - smoothstep(1.2, 3.0, s)) * smoothstep(1.5, 3.5, weit);
            gl_PointSize = clamp(0.026 * uPx * projectionMatrix[1][1] * 0.5 / max(weit, 0.5), 1.0, 0.008 * uPx);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vHell;
          void main() {
            float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vHell * 0.9;
            if (a < 0.004) discard;
            gl_FragColor = vec4(0.72, 0.68, 0.62, a);
          }
        `,
      }),
      [uniforms],
    ),
  );
  return (
    <points ref={netz} geometry={geometrie} frustumCulled={false} layers={NOT_ON_SCREENS}>
      <shaderMaterial args={args} transparent depthWrite={false} />
    </points>
  );
}
