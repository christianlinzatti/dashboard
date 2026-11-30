"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, type InstancedMesh, Matrix4, type Mesh, type ShaderMaterial } from "three";
import { songContext } from "@/lib/song-context/store";
import { rng } from "@/lib/dance/rng";
import { SKY_BY_PHASE, type DayPhase, type SkyLook } from "@/lib/stage/daylight";
import { Instances, mat, plainVertex, songSeconds, type VenueProps, type Xf } from "./shared";
import { useShaderArgs } from "../shader-args";

/** Meer bis zum Horizont mit Sonnenglitzern, tiefstehende Sonne, Palmen und Lichterketten. */
/** Sonne/Mond je Tageszeit: Höhe über dem Horizont, Größe, Farbe, Lichthof; dazu Farben fürs Meer */
const SUN_LOOK: Record<
  SkyLook["sun"],
  { y: number; r: number; color: string; glow: string; glowOpacity: number; sea: string; deep: string }
> = {
  hoch: { y: 15, r: 2.6, color: "#fffbe8", glow: "#fff1b0", glowOpacity: 0.32, sea: "#ffe8b0", deep: "#1d4f8a" },
  tief: { y: 3.2, r: 5.5, color: "#ffcf6b", glow: "#ff8a4a", glowOpacity: 0.25, sea: "#ffb347", deep: "#1b1440" },
  // knapp unter dem Horizont: nur noch ein schwacher Schein
  weg: { y: -7, r: 5.5, color: "#ff9a5a", glow: "#ff6a4a", glowOpacity: 0.16, sea: "#c0507a", deep: "#120d33" },
  mond: { y: 13, r: 2.2, color: "#e8ecff", glow: "#9fb3ff", glowOpacity: 0.08, sea: "#7f93d6", deep: "#05061a" },
};

/** Sonnenuntergang: über einen Song sinkt die tiefe Sonne um so viel (m) und das Meer färbt sich in Richtung Dämmerung */
const SUNSET_SINK = 2.2;

/**
 * Signature-Moment „Brise“: im Finale frischt der Wind auf – mehr Glitzern und Schaumkronen auf dem Meer, die
 * Lichterkette schwingt. Die tiefe Sonne sinkt über den Song (die Farben wandern mit der Tageszeit).
 */
export function Beach({ accent, lightsRef, daylight }: VenueProps & { daylight?: DayPhase }) {
  const look = SUN_LOOK[daylight ? SKY_BY_PHASE[daylight].sun : "tief"];
  const sea = useRef<ShaderMaterial>(null);
  const sun = useRef<Mesh>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWind: { value: 0 },
      uSun: { value: new Color(look.sea) },
      uDeep: { value: new Color(look.deep) },
    }),
    [look],
  );
  const dusk = useMemo(() => ({ sea: new Color(SUN_LOOK.weg.sea), from: new Color(look.sea) }), [look]);
  useFrame(() => {
    const u = sea.current?.uniforms;
    const l = lightsRef.current;
    if (u) {
      u.uTime!.value = songSeconds();
      u.uWind!.value = l?.signature?.kind === "brise" ? l.signature.level : 0;
    }
    // nur die tiefe Sonne geht im Lauf des Songs unter (Mittag und Nacht bleiben stehen)
    if (look === SUN_LOOK.tief) {
      const { positionMs, song } = songContext.getState();
      const k = Math.min(Math.max(positionMs / Math.max(song?.track.durationMs ?? 1, 1), 0), 1);
      if (sun.current) sun.current.position.y = look.y - SUNSET_SINK * k;
      u?.uSun!.value.copy(dusk.from).lerp(dusk.sea, 0.45 * k);
    }
  });
  const shaderArgs1 = useShaderArgs({
    uniforms,
    vertexShader: plainVertex,
    fragmentShader: /* glsl */ `
                uniform float uTime, uWind; uniform vec3 uSun, uDeep; varying vec3 vWorld;
                void main() {
                  float far = clamp((-vWorld.z - 6.0) / 46.0, 0.0, 1.0);
                  float w = sin(vWorld.z * 2.3 + uTime * 1.4) * sin(vWorld.x * 0.7 + uTime * 0.6 + vWorld.z * 0.4);
                  // Wind: kurze, schnelle Kräuselung obendrauf
                  w += uWind * 0.7 * sin(vWorld.z * 5.1 + vWorld.x * 1.3 + uTime * 3.4) * sin(vWorld.x * 2.2 - uTime * 2.1);
                  // Glitzerstreifen in Richtung Sonne, zum Horizont hin schmaler; im Wind breiter und dichter
                  float lane = exp(-pow(vWorld.x / (2.0 + 9.0 * (1.0 - far) + 6.0 * uWind), 2.0));
                  float glint = lane * smoothstep(0.55 - 0.2 * uWind, 0.95, w * 0.5 + 0.5);
                  vec3 c = mix(uDeep * 1.4, uSun * 0.55, far * far) + uSun * glint * (0.9 + 1.1 * uWind);
                  // Schaumkronen
                  c += vec3(0.9) * uWind * smoothstep(0.82, 1.0, w * 0.5 + 0.5) * (1.0 - far) * 0.35;
                  gl_FragColor = vec4(c, 1.0);
                }
              `,
  });
  return (
    <group>
      {/* Sonne (je Tageszeit hoch, tief, untergegangen) oder Mond */}
      <mesh ref={sun} position={[0, look.y, -52]}>
        <circleGeometry args={[look.r, 48]} />
        <meshBasicMaterial color={look.color} toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[0, Math.max(look.y, 1), -52.1]}>
        <circleGeometry args={[12, 48]} />
        <meshBasicMaterial
          color={look.glow}
          transparent
          opacity={look.glowOpacity}
          toneMapped={false}
          fog={false}
          depthWrite={false}
        />
      </mesh>
      {/* Meer: Wellen und ein Glitzerstreifen unter der Sonne */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.2, -32]}>
        <planeGeometry args={[140, 52]} />
        <shaderMaterial ref={sea} fog={false} args={shaderArgs1} />
      </mesh>
      {/* Wellen am Ufer (hellere Linie) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.19, -6.4]}>
        <planeGeometry args={[60, 0.25]} />
        <meshBasicMaterial color="#fde7c8" transparent opacity={0.35} />
      </mesh>
      <Palms />
      <StringLights accent={accent} lightsRef={lightsRef} />
    </group>
  );
}

const PALMS = [
  { x: -6.2, z: -1.5, lean: 0.25, height: 6.2 },
  { x: -7.6, z: 1.6, lean: -0.15, height: 5.4 },
  { x: 6.4, z: -2.2, lean: -0.3, height: 6.8 },
  { x: 7.4, z: 1.4, lean: 0.2, height: 5.0 },
  { x: -9.5, z: -5, lean: 0.1, height: 7.2 },
  { x: 10, z: -4.6, lean: -0.2, height: 6.4 },
];
const SEGS = 7;

/** Alle Palmen: Stämme aus leicht gebogenen Abschnitten, oben ein Kranz hängender Wedel – je ein Zeichenaufruf. */
function Palms() {
  const { trunks, fronds } = useMemo(() => {
    const trunks: Matrix4[] = [];
    const fronds: Matrix4[] = [];
    PALMS.forEach(({ x, z, lean, height }, seed) => {
      const base: Xf = { p: [x, -0.25, z] };
      let topX = 0;
      for (let i = 0; i < SEGS; i++) {
        const u = (i + 0.5) / SEGS;
        const tx = Math.sin(u * 1.4) * lean * height * 0.35;
        const r = 0.2 - u * 0.08;
        trunks.push(mat(base, { p: [tx, u * height, 0], r: [0, 0, -lean * 0.6], s: [r, height / SEGS + 0.04, r] }));
        topX = tx;
      }
      const rand = rng(`palme-${seed}`);
      for (let i = 0; i < 8; i++) {
        const yaw = (i / 8) * Math.PI * 2 + rand.next() * 0.4;
        const droop = 0.5 + rand.next() * 0.5;
        fronds.push(
          mat(base, { p: [topX, height, 0] }, { r: [0, yaw, 0] }, { p: [0.9, -0.25 * droop, 0], r: [0, 0, -0.35 * droop] }),
        );
      }
    });
    return { trunks, fronds };
  }, []);
  return (
    <group>
      <Instances matrices={trunks}>
        <cylinderGeometry args={[0.9, 1, 1, 8]} />
        <meshStandardMaterial color="#2a1b12" roughness={0.9} />
      </Instances>
      <Instances matrices={fronds}>
        <boxGeometry args={[1.9, 0.03, 0.42]} />
        <meshStandardMaterial color="#0f2416" roughness={0.8} />
      </Instances>
    </group>
  );
}

const BULBS = 26;
const bulbMatrices = Array.from({ length: BULBS }, (_, i) => {
  const u = i / (BULBS - 1);
  return mat({ p: [-5.6 + u * 11.2, 3.6 - Math.sin(u * Math.PI) * 0.9, 2.6 - Math.sin(u * Math.PI) * 0.6] });
});

/** Lichterkette in einem Bogen über die Bühnenfront, Birnchen glimmen im Takt */
function StringLights({ accent, lightsRef }: VenueProps) {
  const bulbs = useRef<InstancedMesh>(null);
  const warm = useMemo(() => new Color("#ffd28a"), []);
  const acc = useMemo(() => new Color(accent), [accent]);
  const startColors = useMemo(() => bulbMatrices.map((_, i) => (i % 3 === 0 ? acc : warm)), [acc, warm]);
  const c = useMemo(() => new Color(), []);
  const swayed = useRef(new Matrix4());
  const swaying = useRef(false);
  useFrame(() => {
    const m = bulbs.current;
    if (!m) return;
    const l = lightsRef.current;
    const p = l?.signal.pulse ?? 0;
    const k = (0.7 + 0.6 * p) * (1 - 0.8 * (l?.blackout ?? 0));
    for (let i = 0; i < BULBS; i++) m.setColorAt(i, c.copy(i % 3 === 0 ? acc : warm).multiplyScalar(k));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // Brise: die Kette schwingt (an den Masten fest, in der Mitte am weitesten)
    const wind = l?.signature?.kind === "brise" ? l.signature.level : 0;
    if (wind > 0 || swaying.current) {
      const t = songSeconds();
      for (let i = 0; i < BULBS; i++) {
        const u = i / (BULBS - 1);
        const amp = wind * 0.22 * Math.sin(u * Math.PI);
        const w = swayed.current.copy(bulbMatrices[i]!);
        w.elements[14] += amp * Math.sin(t * 2.6 + u * 3);
        w.elements[12] += amp * 0.4 * Math.sin(t * 1.9 + u * 5);
        m.setMatrixAt(i, w);
      }
      m.instanceMatrix.needsUpdate = true;
      swaying.current = wind > 0;
    }
  });
  return (
    <group>
      {[-5.8, 5.8].map((x) => (
        <mesh key={x} position={[x, 1.7, 2.6]}>
          <cylinderGeometry args={[0.05, 0.06, 3.9, 6]} />
          <meshStandardMaterial color="#3a2a1c" roughness={0.8} />
        </mesh>
      ))}
      <Instances matrices={bulbMatrices} colors={startColors} meshRef={bulbs}>
        <sphereGeometry args={[0.055, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </Instances>
    </group>
  );
}
