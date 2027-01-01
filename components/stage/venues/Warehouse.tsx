"use client";

import { planuhr } from "@/lib/dance/planuhr";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, type InstancedMesh, Matrix4, type Mesh, type ShaderMaterial } from "three";
import type { Choreography } from "@/lib/dance/typen";
import { songContext } from "@/lib/song-context/store";
import { wallIgnitionAt } from "@/lib/stage/signature";
import { roehreHalbzeit } from "@/lib/stage/halbzeit";
import { roehreAn } from "@/lib/stage/abendfinale";
import { roehrenAt } from "@/lib/stage/wand-rufe";
import { TRUSS_Y, TRUSS_Z } from "../layout";
import { useShaderArgs } from "../shader-args";
import { concreteTexture, Instances, mat, plainVertex, songSeconds, type VenueProps } from "./shared";

const TUBES = 10;
const TUBE_H = 3.8;
const tubePos = (i: number, y = 2.4): [number, number, number] => [-5.4 + (i * 10.8) / (TUBES - 1), y, TRUSS_Z - 0.6];
const tubeMatrices = Array.from({ length: TUBES }, (_, i) => mat({ p: tubePos(i) }));
const pillarMatrices = [-7.5, 7.5].flatMap((x) => [-1.5, 3.5, 8.5].map((z) => mat({ p: [x, 3, z] })));
const BEAM_Z = [-1.8, 1.4, 4.6, 7.8];
/** I-Profil: Steg und zwei Gurte */
const webMatrices = BEAM_Z.map((z) => mat({ p: [0, 6.1, z] }));
const flangeMatrices = BEAM_Z.flatMap((z) => [-0.25, 0.25].map((y) => mat({ p: [0, 6.1 + y, z] })));

/**
 * Rohe Betonwand mit senkrechten Leuchtröhren (blitzen im Takt), Stahlträger unter der Decke, Säulen.
 * Vor dem Drop im Techno füllen sich die Röhren von unten nach oben (lib/stage/wand-rufe.ts), im Finale des Abends erlöschen sie, zur Halbzeit sind sie der Fortschrittsbalken.
 * Signature-Moment „Traverse“: die Traverse senkt sich und fährt im Aufbau hoch (Lampen hängen daran, siehe
 * MovingHeads), beim Einsatz zündet eine LED-Wand, die bis dahin unsichtbar auf dem Beton hing.
 */
export function Warehouse({
  lightsRef,
  accent,
  beatMs,
  choreo,
}: VenueProps & {
  beatMs: number;
  choreo: Pick<Choreography, "barMs" | "beatMs" | "mitrufe" | "staging" | "uebergabe" | "durationMs">;
}) {
  const tex = useMemo(() => {
    const t = concreteTexture("beton-wand");
    t.repeat.set(4, 2);
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  const tubes = useRef<InstancedMesh>(null);
  const red = useMemo(() => new Color(accent), [accent]);
  const white = useMemo(() => new Color("#f4f4ff"), []);
  const startColors = useMemo(() => tubeMatrices.map(() => new Color(0, 0, 0)), []);
  const c = useMemo(() => new Color(), []);
  const matrix = useMemo(() => new Matrix4(), []);
  const gefuellt = useRef(1);
  const truss = useRef<Mesh>(null);
  const led = useRef<ShaderMaterial>(null);
  const ledMesh = useRef<Mesh>(null);
  const ledUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWipe: { value: 0 },
      uLevel: { value: 0 },
      uPulse: { value: 0 },
      uA: { value: new Color(accent) },
      uB: { value: new Color("#f4f4ff") },
    }),
    [accent],
  );
  const ledArgs = useShaderArgs({ uniforms: ledUniforms, vertexShader: plainVertex, fragmentShader: ledShader });
  useFrame(() => {
    const l = lightsRef.current;
    // Traverse trägt die Lampen: gleiche Höhe wie das Lampen-Rig
    if (truss.current) truss.current.position.y = TRUSS_Y + (l?.rig ?? 0);
    const ign = wallIgnitionAt(l?.signature ?? null, beatMs);
    const u = led.current?.uniforms;
    if (u) {
      u.uTime!.value = songSeconds();
      u.uWipe!.value = ign.wipe;
      u.uLevel!.value = ign.level * (1 - 0.9 * (l?.blackout ?? 0));
      u.uPulse!.value = l?.signal.pulse ?? 0;
    }
    // aus: auf Größe 0 (keine Pixel) – sichtbar bleibt sie, damit der Shader beim Vorwärmen mit übersetzt wird
    if (ledMesh.current) ledMesh.current.scale.setScalar(ign.level > 0.001 ? 1 : 0);
    const m = tubes.current;
    if (!m) return;
    const t = songSeconds();
    const p = l?.signal.pulse ?? 0;
    const chase = l?.signal.chase ?? -1;
    const ms = songContext.getState().positionMs - planuhr.weg;
    const roehren = roehrenAt(choreo, ms);
    const hoehe = Math.max(0.001, roehren?.hoehe ?? 1);
    if (hoehe !== gefuellt.current) {
      gefuellt.current = hoehe;
      // sie werden dabei dicker: aus der Menge gesehen sind sie sonst nur Striche
      const dick = roehren ? 1 + hoehe : 1;
      for (let i = 0; i < TUBES; i++) {
        matrix.makeScale(dick, hoehe, dick).setPosition(...tubePos(i, 2.4 - (TUBE_H * (1 - hoehe)) / 2));
        m.setMatrixAt(i, matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < TUBES; i++) {
      // Lauflicht beim großen Einsatz, sonst abwechselnd rot/weiß im Takt; nach der Zündung der LED-Wand alle hell
      const balken = roehreHalbzeit(choreo, ms, i, TUBES);
      const on =
        balken ??
        (roehren
          ? roehren.hell * (0.7 + 0.4 * roehren.hoehe + 0.3 * p)
          : ign.level > 0
            ? 0.6 + 0.4 * ign.level
            : chase >= 0
              ? Math.abs(i / (TUBES - 1) - chase) < 0.15
                ? 1
                : 0.1
              : 0.35 + 0.65 * p * ((i + Math.floor(t * 2)) % 2));
      m.setColorAt(
        i,
        c.copy(i % 2 ? red : white).multiplyScalar(on * roehreAn(choreo, ms, i, TUBES) * 1.6 * (1 - 0.9 * (l?.blackout ?? 0))),
      );
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <group>
      <mesh position={[0, 3, TRUSS_Z - 0.7]}>
        <planeGeometry args={[18, 8]} />
        <meshStandardMaterial map={tex} roughness={0.95} color="#9a9a9a" />
      </mesh>
      {/* LED-Wand: unsichtbar, bis sie beim Einsatz zündet */}
      <mesh ref={ledMesh} position={[0, 3.1, TRUSS_Z - 0.66]} scale={0}>
        <planeGeometry args={[9.6, 3.4]} />
        <shaderMaterial ref={led} args={ledArgs} toneMapped={false} transparent depthWrite={false} />
      </mesh>
      <Instances matrices={tubeMatrices} colors={startColors} meshRef={tubes}>
        <boxGeometry args={[0.07, TUBE_H, 0.07]} />
        <meshBasicMaterial toneMapped={false} />
      </Instances>
      {/* Säulen */}
      <Instances matrices={pillarMatrices}>
        <boxGeometry args={[0.6, 6.5, 0.6]} />
        <meshStandardMaterial map={tex} roughness={0.95} color="#7d7d7d" />
      </Instances>
      {/* Stahlträger unter der Decke (I-Profile) */}
      <Instances matrices={webMatrices}>
        <boxGeometry args={[16, 0.5, 0.06]} />
        <meshStandardMaterial color="#26262b" metalness={0.8} roughness={0.45} />
      </Instances>
      <Instances matrices={flangeMatrices}>
        <boxGeometry args={[16, 0.05, 0.32]} />
        <meshStandardMaterial color="#26262b" metalness={0.8} roughness={0.45} />
      </Instances>
      {/* Traverse für die Lampen (fährt mit dem Rig) */}
      <mesh ref={truss} position={[0, TRUSS_Y, TRUSS_Z]}>
        <boxGeometry args={[11, 0.18, 0.18]} />
        <meshStandardMaterial color="#2a2a33" metalness={0.8} roughness={0.35} />
      </mesh>
    </group>
  );
}

/**
 * LED-Wand der Lagerhalle: wischt beim Zünden von der Mitte nach außen auf (heller Rand an der Wischkante), dann
 * Pixelraster mit laufenden Balken, im Takt pulsierend.
 */
const ledShader = /* glsl */ `
  uniform float uTime, uWipe, uLevel, uPulse; uniform vec3 uA, uB; varying vec2 vUv;
  void main() {
    float d = abs(vUv.x - 0.5) * 2.0;
    if (d > uWipe) discard;
    vec2 px = vUv * vec2(96.0, 34.0);
    float pix = smoothstep(0.5, 0.25, length(fract(px) - 0.5));
    float bars = 0.5 + 0.5 * sin(vUv.x * 18.0 - uTime * 4.0 + sin(vUv.y * 6.0 + uTime) * 1.5);
    vec3 c = mix(uA, uB, smoothstep(0.55, 0.95, bars)) * (0.55 + 0.45 * uPulse);
    float edge = smoothstep(0.12, 0.0, uWipe - d) * (1.0 - step(1.0, uWipe));
    gl_FragColor = vec4((c + uB * edge * 2.0) * pix * uLevel * 1.6, pix * uLevel);
  }
`;
