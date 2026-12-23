"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { CHOR_PLAETZE } from "@/lib/stage/rollen";
import type { Frame } from "./types";

/** so weit (m) steht der Ständer vor dem Hintergrundsänger, so hoch ist der Korb */
const VOR = 0.42;
const HOCH = 1.42;

/** Mikrofonständer der Hintergrundsänger (lib/stage/rollen.ts), drehen sich mit der Drehbühne */
export function ChorMikros({ count, frameRef }: { count: number; frameRef: React.RefObject<Frame> }) {
  const root = useRef<Group>(null);
  useFrame(() => {
    if (root.current) root.current.rotation.y = frameRef.current.stageAngle;
  });
  return (
    <group ref={root}>
      {CHOR_PLAETZE.slice(0, count).map(([x, z]) => (
        <group key={x} position={[x, 0, z + VOR]}>
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.14, 0.15, 0.03, 20]} />
            <meshStandardMaterial color="#1b1b20" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, HOCH / 2, 0]}>
            <cylinderGeometry args={[0.012, 0.012, HOCH, 8]} />
            <meshStandardMaterial color="#8a8a94" metalness={0.8} roughness={0.3} />
          </mesh>
          {/* Mikrofon: Griff schräg zum Sänger, Korb oben */}
          <group position={[0, HOCH, 0]} rotation-x={-0.9}>
            <mesh>
              <cylinderGeometry args={[0.018, 0.013, 0.16, 10]} />
              <meshStandardMaterial color="#1b1b20" metalness={0.5} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.095, 0]}>
              <sphereGeometry args={[0.03, 12, 10]} />
              <meshStandardMaterial color="#a8a8b0" metalness={0.7} roughness={0.35} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
