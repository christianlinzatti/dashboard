"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { AdditiveBlending, DoubleSide, type MeshBasicMaterial } from "three";
import type { LightFrame } from "@/lib/stage/lights";
import { B_STAGE_R, B_STAGE_Z, RUNWAY_FROM_Z, RUNWAY_HALF_W } from "@/lib/stage/staging";
import type { Frame } from "./types";

const LEN = B_STAGE_Z - RUNWAY_FROM_Z;
const MID = (B_STAGE_Z + RUNWAY_FROM_Z) / 2;
/** Spot des Akustik-Moments: Farbe, Höhe des Kegels, Deckkraft von Kegel und Lichtfleck */
const SPOT_COLOR = "#ffd59e";
const SPOT_HEIGHT = 6;
const SPOT_CONE = 0.14;
const SPOT_POOL = 0.6;

/**
 * Laufsteg von der Bühnenkante mitten ins Publikum mit runder B-Bühne am Ende (gleiche Höhe wie das Podest).
 * LED-Kanten leuchten in der Akzentfarbe und pulsieren im Takt; die Menge hält ihn frei (crowd/shared.ts).
 */
export function Runway({
  dark,
  accent,
  frameRef,
  lightsRef,
}: {
  dark: string;
  accent: string;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
}) {
  const edges = useRef<MeshBasicMaterial[]>([]);
  const ring = useRef<MeshBasicMaterial>(null);
  const cone = useRef<MeshBasicMaterial>(null);
  const pool = useRef<MeshBasicMaterial>(null);
  useFrame(() => {
    const lf = lightsRef.current;
    // Akustik-Moment: warmer Spot von oben auf die B-Bühne (leuchtendes Material statt echtem Licht)
    const spot = lf?.akustikSpot ?? 0;
    for (const [m, k] of [
      [cone.current, SPOT_CONE],
      [pool.current, SPOT_POOL],
    ] as const) {
      if (!m) continue;
      m.opacity = k * spot;
      m.visible = spot > 0.01;
    }
    const level =
      (0.35 + 0.65 * (lf?.signal.pulse ?? 0)) * (1 - 0.85 * (lf?.blackout ?? 0)) * (frameRef.current.playing ? 1 : 0.4);
    for (const m of edges.current) m.opacity = 0.35 + 0.65 * level;
    if (ring.current) ring.current.opacity = 0.3 + 0.7 * level;
  });
  return (
    <group>
      {/* Steg und B-Bühne */}
      <mesh position={[0, -0.13, MID]}>
        <boxGeometry args={[RUNWAY_HALF_W * 2, 0.26, LEN + 0.4]} />
        <meshStandardMaterial color={dark} roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[0, -0.13, B_STAGE_Z]}>
        <cylinderGeometry args={[B_STAGE_R, B_STAGE_R + 0.08, 0.26, 40]} />
        <meshStandardMaterial color={dark} roughness={0.35} metalness={0.5} />
      </mesh>
      {/* Akustik-Moment: Lichtkegel von oben und Lichtfleck auf der B-Bühne */}
      <mesh position={[0, SPOT_HEIGHT / 2, B_STAGE_Z]}>
        <cylinderGeometry args={[0.1, B_STAGE_R * 0.95, SPOT_HEIGHT, 32, 1, true]} />
        <meshBasicMaterial
          ref={cone}
          color={SPOT_COLOR}
          transparent
          visible={false}
          toneMapped={false}
          side={DoubleSide}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.006, B_STAGE_Z]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[B_STAGE_R * 0.95, 40]} />
        <meshBasicMaterial
          ref={pool}
          color={SPOT_COLOR}
          transparent
          visible={false}
          toneMapped={false}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* LED-Kanten links und rechts, Ring um die B-Bühne */}
      {[-1, 1].map((side, i) => (
        <mesh key={side} position={[side * (RUNWAY_HALF_W - 0.03), 0.004, MID - 0.1]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.05, LEN - 0.5]} />
          <meshBasicMaterial
            ref={(m) => {
              if (m) edges.current[i] = m;
            }}
            color={accent}
            transparent
            toneMapped={false}
          />
        </mesh>
      ))}
      <mesh position={[0, 0.004, B_STAGE_Z]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[B_STAGE_R - 0.08, B_STAGE_R - 0.03, 48]} />
        <meshBasicMaterial
          ref={ring}
          color={accent}
          transparent
          toneMapped={false}
          side={DoubleSide}
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
