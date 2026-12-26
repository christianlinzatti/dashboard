"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DoubleSide,
  SRGBColorSpace,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from "three";
import type { Choreography } from "@/lib/dance/typen";
import {
  activeGuests,
  forcedGuests,
  guestJumpAt,
  guestLights,
  guestSlot,
  guestSwayAt,
  guestWaveAt,
  type GuestLight,
} from "@/lib/show/gaeste-lichter";
import type { Frame } from "./types";

/** Schulter des Handy-Arms und Armlänge (m, Personen-Koordinaten, Blick zur Bühne = +z) */
const SHOULDER: [number, number, number] = [0.24, 1.4, 0];
const ARM = 0.62;

/** Namensschild: weißer Karton mit dem Namen in Filzstift-Schrift, Rand in der Bühnenfarbe */
function nameTexture(name: string, accent: string): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 112;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = accent;
  g.fillRect(0, 0, 256, 112);
  g.fillStyle = "#f6f1e7";
  g.fillRect(8, 8, 240, 96);
  let size = 64;
  do {
    g.font = `900 ${size}px system-ui, sans-serif`;
    size -= 4;
  } while (size > 20 && g.measureText(name).width > 220);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#141018";
  g.fillText(name, 128, 58);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Ein Gast: Figur mit erhobenem Handylicht (schwenkt im Takt), Namensschild in der linken Hand; springt beim Jubeln */
function Guest({
  guest,
  slot,
  order,
  count,
  choreo,
  frameRef,
  accent,
}: {
  guest: GuestLight;
  slot: number;
  order: number;
  count: number;
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  accent: string;
}) {
  const root = useRef<Group>(null);
  const arm = useRef<Group>(null);
  const glow = useRef<Mesh>(null);
  const [x, z] = guestSlot(slot);
  const tex = useMemo(() => (guest.name ? nameTexture(guest.name, accent) : null), [guest.name, accent]);
  useEffect(() => () => tex?.dispose(), [tex]);
  const shirt = useMemo(() => new Color("#b9b2c8").lerp(new Color(accent), 0.5), [accent]);
  // schwenkt nicht ganz gleich wie die Nachbarn: je Platz ein eigener Versatz im Takt
  const lag = slot * 0.37;

  useFrame(() => {
    const f = frameRef.current;
    const beats = (f.t - (f.anchorMs ?? 0)) / choreo.beatMs;
    if (root.current) root.current.position.y = guestJumpAt(Date.now() - (guest.cheerAt ?? -Infinity));
    if (arm.current) arm.current.rotation.z = -guestSwayAt(guest.swing, beats - lag);
    if (glow.current) {
      const wave = guestWaveAt(order, count, beats);
      glow.current.scale.setScalar(wave);
      (glow.current.material as MeshBasicMaterial).opacity = Math.min(1, 0.45 * wave);
    }
  });

  return (
    <group position={[x, 0, z]} rotation={[0, Math.atan2(-x, -z), 0]}>
      <group ref={root}>
        {/* Rumpf, Kopf, linker Arm hält das Schild */}
        <mesh position={[0, 1.13, 0]} scale={[1, 1, 0.6]}>
          <cylinderGeometry args={[0.2, 0.16, 0.62, 8]} />
          <meshStandardMaterial color={shirt} emissive={shirt} emissiveIntensity={0.2} roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.57, 0]}>
          <icosahedronGeometry args={[0.115, 1]} />
          <meshStandardMaterial color="#2a2530" roughness={0.8} />
        </mesh>
        <mesh position={[-0.27, 1.62, 0.04]} rotation={[0, 0, -0.25]}>
          <cylinderGeometry args={[0.035, 0.03, 0.5, 5]} />
          <meshStandardMaterial color={shirt} roughness={0.7} />
        </mesh>
        {tex && (
          <group position={[-0.36, 1.98, 0.06]} rotation={[0, 0, 0.12]}>
            {/* von beiden Seiten lesbar: zwei Flächen Rücken an Rücken (Bühnenkamera und Publikumskamera) */}
            <mesh>
              <planeGeometry args={[0.5, 0.22]} />
              <meshBasicMaterial map={tex} toneMapped={false} />
            </mesh>
            <mesh rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.5, 0.22]} />
              <meshBasicMaterial map={tex} toneMapped={false} />
            </mesh>
          </group>
        )}
        {/* rechter Arm nach oben, dreht in der Schulter: das Handy schwenkt */}
        <group ref={arm} position={SHOULDER}>
          <mesh position={[0, ARM / 2, 0]}>
            <cylinderGeometry args={[0.035, 0.03, ARM, 5]} />
            <meshStandardMaterial color={shirt} roughness={0.7} />
          </mesh>
          <group position={[0, ARM + 0.06, 0]}>
            <mesh>
              <boxGeometry args={[0.075, 0.15, 0.012]} />
              <meshStandardMaterial color="#111" roughness={0.4} />
            </mesh>
            {/* Taschenlampe: leuchtet nach beiden Seiten, mit Hof (ohne echtes Licht – Leistungsbudget) */}
            <mesh position={[0, 0.05, 0]}>
              <sphereGeometry args={[0.03, 8, 6]} />
              <meshBasicMaterial color="#fffdf2" toneMapped={false} />
            </mesh>
            <mesh ref={glow} position={[0, 0.05, 0]}>
              <sphereGeometry args={[0.11, 12, 8]} />
              <meshBasicMaterial
                color="#fff4d8"
                transparent
                opacity={0.45}
                blending={AdditiveBlending}
                depthWrite={false}
                side={DoubleSide}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/**
 * Gäste-Handys im Publikum (lib/show/gaeste-lichter.ts): wer über die Fernbedienung sein Handylicht einschaltet, steht
 * vorn in der Menge. Ohne Gäste wird nichts gezeichnet (Demos: nur mit `?gaeste=…`).
 */
export function GuestPhones({
  choreo,
  frameRef,
  accent,
}: {
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  accent: string;
}) {
  const live = guestLights((s) => s.guests);
  const forced = useMemo(() => forcedGuests(), []);
  // wer gerade da ist, entscheidet die Uhr: bei jeder Meldung und sonst alle 15 s neu auswerten (Gast ohne Meldung geht)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live.length) return;
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(tick);
  }, [live]);
  const guests = useMemo(
    () => activeGuests(forced.length ? forced : live, Math.max(now, ...live.map((g) => g.at))),
    [forced, live, now],
  );
  // Lichtwelle von links nach rechts: Rang nach x
  const order = useMemo(() => {
    const xs = guests.map((_, i) => guestSlot(i)[0]);
    return xs.map((x) => xs.filter((o) => o < x).length);
  }, [guests]);

  useFrame(({ gl }) => {
    const label = String(guests.length);
    if (gl.domElement.dataset.gaeste !== label) gl.domElement.dataset.gaeste = label;
  });

  if (!guests.length) return null;
  return (
    <group>
      {guests.map((g, i) => (
        <Guest
          key={g.id}
          guest={g}
          slot={i}
          order={order[i]!}
          count={guests.length}
          choreo={choreo}
          frameRef={frameRef}
          accent={accent}
        />
      ))}
    </group>
  );
}
