"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { AdditiveBlending, DoubleSide, type Group } from "three";
import type { Choreography } from "@/lib/dance/typen";
import { roadieAt, ROADIE_STRIDE } from "@/lib/stage/vorspann-show";
import type { Haltung } from "@/lib/stage/soundcheck";
import type { Frame } from "./types";

const SHIRT = "#16161a";
const SKIN = "#c99a78";
/** Reflexstreifen und Taschenlampe leuchten von selbst – die Bühne ist dunkel, nur das Saallicht brennt */
const STRIPE = "#d8e04a";
const TORCH = "#fff2c8";
/** Lichtkegel: so lang (m), so weit aus der Senkrechten nach vorn geneigt (Rad) */
const BEAM_LENGTH = 1.7;
const BEAM_TILT = -1.0;

/**
 * Roadie im Vorspann (lib/stage/vorspann-show.ts): geht zur Bühnenmitte, prüft das Mikrofon, zeigt den Daumen und geht
 * ab. Nur sichtbar, solange er auf der Bühne ist – danach kostet er keinen Zeichenaufruf.
 */
export function Roadie({ choreo, frameRef }: { choreo: Choreography; frameRef: React.RefObject<Frame> }) {
  return (
    <RoadieFigur
      haltung={() => {
        const f = frameRef.current;
        return f ? roadieAt(choreo, f.t) : null;
      }}
    />
  );
}

/**
 * Schlichte Figur aus Grundformen in Schwarz mit Reflexstreifen und Stirnlampe. `haltung` wird in jedem Bild gefragt
 * (null: nicht zu sehen); `mikro` und `lampe`: mit Mikrofon in der Hand, mit Lichtkegel der Stirnlampe.
 */
export function RoadieFigur({
  haltung,
  mikro = true,
  lampe = true,
  hemd = SHIRT,
}: {
  haltung: () => Haltung | null;
  mikro?: boolean;
  lampe?: boolean;
  hemd?: string;
}) {
  const root = useRef<Group>(null);
  const legL = useRef<Group>(null);
  const legR = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const body = useRef<Group>(null);
  useFrame(() => {
    const r = haltung();
    if (!root.current) return;
    root.current.visible = !!r;
    if (!r) return;
    root.current.position.set(r.x, 0, r.z);
    root.current.rotation.y = r.yaw;
    const schub = r.schieben ?? 0;
    const swing = r.walking ? Math.sin((r.walked / ROADIE_STRIDE) * Math.PI * 2) : 0;
    if (legL.current) legL.current.rotation.x = 0.55 * swing;
    if (legR.current) legR.current.rotation.x = -0.55 * swing;
    if (body.current) body.current.position.y = r.walking ? 0.03 * Math.abs(swing) : 0;
    // rechter Arm: Mikrofon zum Mund (vor die Brust, nach oben), sonst schwingt er mit
    if (armR.current) {
      armR.current.rotation.x = -0.45 * swing * (1 - r.mic) * (1 - schub) - 2.3 * r.mic - 1.25 * schub;
      armR.current.rotation.z = -0.35 * r.mic;
    }
    // linker Arm: Klopfen ans Mikrofon, Daumen hoch zum Mischpult (schräg nach vorn oben), sonst mitschwingen
    if (armL.current) {
      const tapX = -2.0 * r.tap;
      const thumbX = -2.6 * r.thumb;
      armL.current.rotation.x = 0.45 * swing * (1 - Math.max(r.tap, r.thumb, schub)) + tapX + thumbX * (1 - r.tap) - 1.25 * schub;
      armL.current.rotation.z = 0.55 * r.tap + 0.25 * r.thumb;
    }
  });
  return (
    <group ref={root} visible={false}>
      <group ref={body}>
        {/* Beine (Drehpunkt in der Hüfte) */}
        {([-0.1, 0.1] as const).map((x, i) => (
          <group key={x} ref={i ? legR : legL} position={[x, 0.86, 0]}>
            <mesh position={[0, -0.43, 0]}>
              <boxGeometry args={[0.15, 0.86, 0.16]} />
              <meshStandardMaterial color="#202026" roughness={0.9} />
            </mesh>
          </group>
        ))}
        {/* Rumpf mit Reflexstreifen */}
        <mesh position={[0, 1.17, 0]}>
          <boxGeometry args={[0.42, 0.62, 0.22]} />
          <meshStandardMaterial color={hemd} roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.08, 0.112]}>
          <planeGeometry args={[0.42, 0.04]} />
          <meshBasicMaterial color={STRIPE} toneMapped={false} fog={false} />
        </mesh>
        {/* Kopf mit Kappe und Stirnlampe */}
        <mesh position={[0, 1.6, 0]}>
          <sphereGeometry args={[0.12, 12, 10]} />
          <meshStandardMaterial color={SKIN} roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.69, 0.03]} rotation-x={0.12}>
          <cylinderGeometry args={[0.125, 0.13, 0.07, 12]} />
          <meshStandardMaterial color={hemd} roughness={0.9} />
        </mesh>
        <mesh position={[0, 1.66, 0.13]}>
          <sphereGeometry args={[0.025, 8, 6]} />
          <meshBasicMaterial color={TORCH} toneMapped={false} fog={false} />
        </mesh>
        {/* Lichtkegel der Stirnlampe schräg nach vorn auf den Boden – so sieht man ihn auf der dunklen Bühne */}
        <group position={[0, 1.66, 0.14]} rotation-x={BEAM_TILT} visible={lampe}>
          <mesh position={[0, -BEAM_LENGTH / 2, 0]}>
            <cylinderGeometry args={[0.02, 0.35, BEAM_LENGTH, 16, 1, true]} />
            <meshBasicMaterial
              color={TORCH}
              transparent
              opacity={0.1}
              blending={AdditiveBlending}
              depthWrite={false}
              side={DoubleSide}
              toneMapped={false}
              fog={false}
            />
          </mesh>
        </group>
        {/* Arme (Drehpunkt in der Schulter); rechts mit Mikrofon in der Hand */}
        {([-0.27, 0.27] as const).map((x, i) => (
          <group key={x} ref={i ? armR : armL} position={[x, 1.42, 0]}>
            <mesh position={[0, -0.3, 0]}>
              <boxGeometry args={[0.11, 0.6, 0.11]} />
              <meshStandardMaterial color={hemd} roughness={0.85} />
            </mesh>
            {i === 1 && mikro && (
              <mesh position={[0, -0.62, 0.05]} rotation-x={-1.2}>
                <cylinderGeometry args={[0.02, 0.014, 0.2, 8]} />
                <meshStandardMaterial color="#1a1a1a" metalness={0.6} roughness={0.3} />
              </mesh>
            )}
          </group>
        ))}
      </group>
    </group>
  );
}
