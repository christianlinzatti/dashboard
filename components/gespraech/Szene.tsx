"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { CanvasTexture, Color, DoubleSide, type Group, type Mesh, SRGBColorSpace, type Texture } from "three";
import type { Folge } from "@/lib/gespraech/folge";
import { haltungAt, kameraAt } from "@/lib/gespraech/szene";
import { Instances, mat } from "../stage/instances";
import { hasWebGL } from "../stage/scene-parts";

/**
 * Die Gesprächsbühne (Ablauf: lib/gespraech/szene.ts): zwei Sessel, Stehlampe, Cover an der Wand; beim Hörbuch liest eine
 * Figur allein vor. Eigene kleine Szene ohne geladene Modelle – Folgen dauern Stunden, darum nur zwei Lichter, einfache
 * Auflösung und 15 Bilder je Sekunde.
 */
const BILD_MS = 66;

type Zeit = () => number;

export default function Szene({
  folge,
  zeit,
  still,
  mittig,
  onBereit,
}: {
  folge: Folge;
  /** Stelle der Folge (ms) – bleibt sie stehen, steht auch die Szene */
  zeit: Zeit;
  /** nur ein Standbild (eingefroren, „Bewegung reduzieren“) */
  still: boolean;
  /** rechts steht kein Text: Szene in die Bildmitte */
  mittig: boolean;
  onBereit: (bereit: boolean) => void;
}) {
  const cover = useCover(folge.coverUrl);
  if (!hasWebGL()) return null;
  const allein = folge.art === "hoerbuch";
  return (
    <Canvas
      dpr={1}
      frameloop="demand"
      camera={{ position: [0.6, 1.75, 6.4], fov: 38 }}
      gl={{ antialias: true, powerPreference: "low-power" }}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => onBereit(false))}
    >
      <color attach="background" args={["#120c0c"]} />
      <Takt still={still} bild={cover} onBereit={onBereit} />
      <Kamera zeit={zeit} mittig={mittig} />
      <hemisphereLight args={["#ffe9d2", "#5a4640", 2.1]} />
      <pointLight position={[LAMPE[0], 2.05, LAMPE[1] + 0.35]} color="#ffcf98" intensity={13} distance={10} decay={1.6} />
      <Raum cover={cover} regal={allein} />
      {allein ? (
        <Platz x={0} yaw={0.12} farbe="#7a3b32">
          <Figur folge={folge.id} zeit={zeit} i={0} allein hemd="#5b6b8c" haut="#d9a47e" haar="#2b1d18" />
        </Platz>
      ) : (
        <>
          <Platz x={-1.15} yaw={0.62} farbe="#7a3b32">
            <Figur folge={folge.id} zeit={zeit} i={0} hemd="#5b6b8c" haut="#d9a47e" haar="#2b1d18" />
          </Platz>
          <Platz x={1.15} yaw={-0.62} farbe="#2f5550">
            <Figur folge={folge.id} zeit={zeit} i={1} hemd="#c9893f" haut="#8a5a3c" haar="#15100e" />
          </Platz>
          <Tisch />
        </>
      )}
    </Canvas>
  );
}

const COVER_PX = 512;

/** Cover als Textur; bis es da ist (oder wenn es fehlt) bleibt der Rahmen leer */
function useCover(url: string): Texture | null {
  const [t, setT] = useState<{ url: string; tex: Texture } | null>(null);
  useEffect(() => {
    if (!url) return;
    let tex: Texture | undefined;
    const bild = new Image();
    bild.crossOrigin = "anonymous";
    bild.onload = () => {
      // über ein Canvas: SVG ohne eigene Größe (Demos) lädt WebGL sonst schwarz hoch
      const c = document.createElement("canvas");
      c.width = c.height = COVER_PX;
      c.getContext("2d")?.drawImage(bild, 0, 0, COVER_PX, COVER_PX);
      tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      setT({ url, tex });
    };
    bild.src = url;
    return () => {
      bild.onload = null;
      tex?.dispose();
    };
  }, [url]);
  return t?.url === url ? t.tex : null;
}

function Takt({ still, bild, onBereit }: { still: boolean; bild: unknown; onBereit: (b: boolean) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      invalidate();
      if (++n === 3) onBereit(true);
      if (still && n >= 5) clearInterval(id);
    }, BILD_MS);
    return () => clearInterval(id);
  }, [invalidate, still, bild, onBereit]);
  useEffect(() => () => onBereit(false), [onBereit]);
  return null;
}

function Kamera({ zeit, mittig }: { zeit: Zeit; mittig: boolean }) {
  useFrame(({ camera }) => {
    const { pos, ziel } = kameraAt(zeit(), mittig);
    camera.position.set(...pos);
    camera.lookAt(...ziel);
  });
  return null;
}

/** Stehlampe: Platz (x, z) */
const LAMPE = [-2.45, -0.75] as const;
const DIELEN = Array.from({ length: 21 }, (_, i) => mat({ p: [-5 + i * 0.5, 0.003, 0], s: [0.012, 0.004, 8] }));
const LEISTEN = [-1, 1].flatMap((v) => [
  mat({ p: [0, v * 0.88, 0], s: [1.84, 0.08, 0.06] }),
  mat({ p: [v * 0.88, 0, 0], s: [0.08, 1.84, 0.06] }),
]);
const BLAETTER = Array.from({ length: 9 }, (_, i) =>
  mat(
    { p: [2.75, 0.5, -1.1], r: [0, i * 2.4, 0] },
    { r: [0, 0, 0.25 + (i % 3) * 0.28] },
    { p: [0, 0.45, 0], s: [0.16, 0.95, 0.03] },
  ),
);
/** Bücher im Regal (Hörbuch): Breite und Höhe je Platz fest */
const BUECHER = [0, 1, 2].flatMap((reihe) =>
  Array.from({ length: 11 }, (_, i) => {
    const h = 0.3 + ((i * 7 + reihe * 5) % 5) * 0.03;
    return mat({ p: [-0.62 + i * 0.12, 0.42 + reihe * 0.55 + h / 2, 0.03], s: [0.09, h, 0.2] });
  }),
);
const BUCHFARBEN = ["#8c3b35", "#c9a063", "#3f5f6b", "#5b7a4e", "#d8c9a8"].map((c) => new Color(c));
const RUECKEN = BUECHER.map((_, i) => BUCHFARBEN[(i * 7 + (i % 3)) % BUCHFARBEN.length]!);
const BRETTER = [
  ...[0.4, 0.95, 1.5, 2.05].map((y) => mat({ p: [0, y, 0], s: [1.5, 0.05, 0.3] })),
  ...[-0.76, 0.76].map((x) => mat({ p: [x, 1.04, 0], s: [0.05, 2.08, 0.3] })),
];

function Raum({ cover, regal }: { cover: Texture | null; regal: boolean }) {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[14, 9]} />
        <meshStandardMaterial color="#5a3b2a" roughness={0.75} />
      </mesh>
      <Instances matrices={DIELEN}>
        <boxGeometry />
        <meshBasicMaterial color="#1f130e" />
      </Instances>
      <mesh position={[0, 2.2, -2]}>
        <planeGeometry args={[14, 5]} />
        <meshStandardMaterial color="#5c3a3c" roughness={1} />
      </mesh>
      {/* Teppich */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.008, 0.25]} scale={[1.35, 1, 1]}>
        <circleGeometry args={[1.75, 40]} />
        <meshStandardMaterial color="#7d4b3c" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.011, 0.25]} scale={[1.35, 1, 1]}>
        <ringGeometry args={[1.5, 1.58, 40]} />
        <meshStandardMaterial color="#d8a878" roughness={1} />
      </mesh>
      {/* Cover im Rahmen, von selbst leuchtend – es ist das Einzige, woran man die Folge erkennt */}
      <group position={[0, 2.35, -1.95]}>
        <Instances matrices={LEISTEN}>
          <boxGeometry />
          <meshStandardMaterial color="#2a1812" roughness={0.6} />
        </Instances>
        <mesh>
          <planeGeometry args={[1.7, 1.7]} />
          {cover ? (
            <meshBasicMaterial key="cover" map={cover} color="#d8d0c8" toneMapped={false} />
          ) : (
            <meshStandardMaterial key="leer" color="#3a2624" roughness={1} />
          )}
        </mesh>
      </group>
      {/* Stehlampe */}
      <group position={[LAMPE[0], 0, LAMPE[1]]}>
        <mesh position-y={0.02}>
          <cylinderGeometry args={[0.2, 0.22, 0.04, 20]} />
          <meshStandardMaterial color="#2a2320" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position-y={1}>
          <cylinderGeometry args={[0.016, 0.016, 1.96, 8]} />
          <meshStandardMaterial color="#b58a4a" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position-y={2.02}>
          <cylinderGeometry args={[0.2, 0.36, 0.42, 24, 1, true]} />
          <meshBasicMaterial color="#ffd9a0" side={DoubleSide} toneMapped={false} />
        </mesh>
      </group>
      {/* Zimmerpflanze */}
      <mesh position={[2.75, 0.24, -1.1]}>
        <cylinderGeometry args={[0.26, 0.19, 0.48, 18]} />
        <meshStandardMaterial color="#a65f42" roughness={0.9} />
      </mesh>
      <Instances matrices={BLAETTER}>
        <sphereGeometry args={[0.5, 8, 6]} />
        <meshStandardMaterial color="#3f6b46" roughness={0.8} />
      </Instances>
      {regal && (
        <group position={[-1.75, 0, -1.78]}>
          <Instances matrices={BRETTER}>
            <boxGeometry />
            <meshStandardMaterial color="#3b241a" roughness={0.8} />
          </Instances>
          <Instances matrices={BUECHER} colors={RUECKEN}>
            <boxGeometry />
            <meshStandardMaterial roughness={0.9} />
          </Instances>
        </group>
      )}
    </>
  );
}

const FUESSE = [-0.36, 0.36].flatMap((x) => [-0.3, 0.32].map((z) => mat({ p: [x, 0.06, z] })));

/** Sessel mit dem, der darin sitzt */
function Platz({ x, yaw, farbe, children }: { x: number; yaw: number; farbe: string; children: React.ReactNode }) {
  const stoff = <meshStandardMaterial color={farbe} roughness={0.95} />;
  return (
    <group position={[x, 0, 0]} rotation-y={yaw}>
      <Instances matrices={FUESSE}>
        <cylinderGeometry args={[0.03, 0.02, 0.12, 8]} />
        <meshStandardMaterial color="#2a1812" />
      </Instances>
      <mesh position={[0, 0.29, 0.02]}>
        <boxGeometry args={[0.9, 0.34, 0.82]} />
        {stoff}
      </mesh>
      {/* Rolle oben auf der Lehne */}
      <mesh position={[0, 1.14, -0.4]} rotation-z={Math.PI / 2}>
        <capsuleGeometry args={[0.11, 0.62, 6, 14]} />
        {stoff}
      </mesh>
      <mesh position={[0, 0.72, -0.34]} rotation-x={-0.14}>
        <boxGeometry args={[0.84, 0.86, 0.2]} />
        {stoff}
      </mesh>
      {[-0.43, 0.43].map((v) => (
        <mesh key={v} position={[v, 0.56, 0.04]} rotation-x={Math.PI / 2}>
          <capsuleGeometry args={[0.1, 0.6, 6, 12]} />
          {stoff}
        </mesh>
      ))}
      {children}
    </group>
  );
}

/** Sitzende Figur aus Grundformen; Hüfte auf der Sitzfläche */
function Figur({
  folge,
  zeit,
  i,
  allein = false,
  hemd,
  haut,
  haar,
}: {
  folge: string;
  zeit: Zeit;
  i: 0 | 1;
  allein?: boolean;
  hemd: string;
  haut: string;
  haar: string;
}) {
  const rumpf = useRef<Group>(null);
  const kopf = useRef<Group>(null);
  const mund = useRef<Mesh>(null);
  const arme = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const h = haltungAt(folge, i, zeit(), allein);
    // der andere sitzt vom Platz aus gesehen links (rechter Sessel) bzw. rechts
    const seite = i === 0 ? 1 : -1;
    if (rumpf.current) rumpf.current.rotation.x = h.beugen - 0.06;
    kopf.current?.rotation.set(h.kopfX, allein ? h.kopfY : seite * h.kopfY, 0);
    if (mund.current) mund.current.scale.set(1, 0.25 + 1.1 * h.mund, 1);
    [h.handL, h.handR].forEach((hoch, k) => arme.current[k]?.rotation.set(allein ? -0.95 : -0.62 - 0.6 * hoch, 0, 0));
  });
  return (
    <group position={[0, 0.5, -0.02]}>
      {/* Beine: Oberschenkel nach vorn, Unterschenkel hinunter */}
      {[-0.12, 0.12].map((x) => (
        <group key={x} position={[x, 0.05, 0]}>
          <mesh position={[0, 0, 0.24]} rotation-x={Math.PI / 2}>
            <capsuleGeometry args={[0.085, 0.36, 4, 10]} />
            <meshStandardMaterial color="#2c2f3a" roughness={0.95} />
          </mesh>
          <mesh position={[0, -0.24, 0.47]}>
            <capsuleGeometry args={[0.07, 0.36, 4, 10]} />
            <meshStandardMaterial color="#2c2f3a" roughness={0.95} />
          </mesh>
          <mesh position={[0, -0.5, 0.53]}>
            <boxGeometry args={[0.13, 0.09, 0.27]} />
            <meshStandardMaterial color="#1a1412" roughness={0.7} />
          </mesh>
        </group>
      ))}
      <group ref={rumpf}>
        <mesh position-y={0.34}>
          <capsuleGeometry args={[0.2, 0.3, 6, 16]} />
          <meshStandardMaterial color={hemd} roughness={0.95} />
        </mesh>
        <mesh position-y={0.68}>
          <cylinderGeometry args={[0.06, 0.07, 0.12, 12]} />
          <meshStandardMaterial color={haut} roughness={0.8} />
        </mesh>
        <group ref={kopf} position-y={0.86}>
          <mesh scale={[0.92, 1.08, 0.96]}>
            <sphereGeometry args={[0.17, 24, 18]} />
            <meshStandardMaterial color={haut} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.03, -0.02]} rotation-x={-0.35} scale={[0.96, 1.08, 1]}>
            <sphereGeometry args={[0.185, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.46]} />
            <meshStandardMaterial color={haar} roughness={1} />
          </mesh>
          {[-0.058, 0.058].map((x) => (
            <mesh key={x} position={[x, 0.015, 0.152]}>
              <sphereGeometry args={[0.017, 10, 8]} />
              <meshBasicMaterial color="#120d0c" />
            </mesh>
          ))}
          <mesh ref={mund} position={[0, -0.075, 0.143]}>
            <sphereGeometry args={[0.032, 12, 8]} />
            <meshBasicMaterial color="#4a1c1c" />
          </mesh>
        </group>
        {/* Arme: Drehpunkt in der Schulter, Unterarm nach vorn angewinkelt */}
        {[-0.25, 0.25].map((x, k) => (
          <group key={x} ref={(g) => void (arme.current[k] = g)} position={[x, 0.54, 0]}>
            <mesh position-y={-0.13}>
              <capsuleGeometry args={[0.055, 0.2, 4, 10]} />
              <meshStandardMaterial color={hemd} roughness={0.95} />
            </mesh>
            <group position-y={-0.27} rotation={[-0.75, x < 0 ? -0.45 : 0.45, 0]}>
              <mesh position-y={-0.12}>
                <capsuleGeometry args={[0.048, 0.18, 4, 10]} />
                <meshStandardMaterial color={hemd} roughness={0.95} />
              </mesh>
              <mesh position-y={-0.27}>
                <sphereGeometry args={[0.058, 12, 10]} />
                <meshStandardMaterial color={haut} roughness={0.8} />
              </mesh>
            </group>
          </group>
        ))}
        {allein && (
          <group position={[0, 0.36, 0.5]} rotation-x={-0.75}>
            {[-1, 1].map((v) => (
              <mesh key={v} position={[v * 0.12, 0, 0]} rotation-y={v * -0.28}>
                <boxGeometry args={[0.24, 0.32, 0.03]} />
                <meshStandardMaterial color="#8c2f39" roughness={0.8} />
              </mesh>
            ))}
          </group>
        )}
      </group>
    </group>
  );
}

const TASSEN = [-0.17, 0.17].map((x) => mat({ p: [x, 0.56, 0.05] }));

/** Beistelltisch mit zwei Tassen und Tischmikrofonen */
function Tisch() {
  return (
    <group position={[0, 0, 0.45]}>
      <mesh position-y={0.5}>
        <cylinderGeometry args={[0.36, 0.36, 0.035, 28]} />
        <meshStandardMaterial color="#6b4430" roughness={0.6} />
      </mesh>
      <mesh position-y={0.25}>
        <cylinderGeometry args={[0.035, 0.05, 0.5, 10]} />
        <meshStandardMaterial color="#2a1812" />
      </mesh>
      <Instances matrices={TASSEN}>
        <cylinderGeometry args={[0.045, 0.038, 0.09, 14]} />
        <meshStandardMaterial color="#e8ded0" roughness={0.6} />
      </Instances>
      {[-1, 1].map((v) => (
        <group key={v} position={[v * 0.12, 0.52, -0.12]} rotation-z={v * 0.35}>
          <mesh position-y={0.13}>
            <cylinderGeometry args={[0.008, 0.008, 0.26, 6]} />
            <meshStandardMaterial color="#1a1a1e" />
          </mesh>
          <mesh position-y={0.31}>
            <capsuleGeometry args={[0.035, 0.07, 4, 12]} />
            <meshStandardMaterial color="#17171b" metalness={0.4} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
