"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  ConeGeometry,
  type DirectionalLight,
  type Group,
  type HemisphereLight,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  type PerspectiveCamera,
  Vector3,
} from "three";
import { arbeitslichtAt, kisteAt, MIKRO, pegelAt, schlagzeugerAt, soundcheckKamera, tonAt } from "@/lib/stage/soundcheck";
import { KIT, RISER, strikePoint } from "@/lib/stage/musiker/schlagzeug-teile";
import { PAUSE_AB_MS } from "@/lib/show/pause";
import { probeAt } from "@/lib/stage/umbaupause";
import { HOUSE_COLOR } from "@/lib/stage/vorspann";
import { Instances, mat } from "../stage/instances";
import { RoadieFigur } from "../stage/Roadie";
import { hasWebGL } from "../stage/scene-parts";

/**
 * Die leere Halle in 3D (Zeitplan: lib/stage/soundcheck.ts). Eine eigene, sehr kleine Szene statt der ganzen Bühne: keine
 * geladenen Modelle, zwei Lichter ohne Schatten, kein Nachglühen, einfache Auflösung und 25 Bilder je Sekunde – sie
 * läuft auch auf dem Raspberry Pi nebenher.
 */

/** Bildabstand (ms): mehr braucht das gemächliche Treiben nicht */
const BILD_MS = 40;

type Zeit = () => number;

export default function Soundcheck({
  seit,
  fest,
  onBereit,
}: {
  /** Beginn (performance.now()) */
  seit: number;
  /** eingefroren an dieser Stelle (`?soundcheck=<ms>`) */
  fest: number | null;
  /** das erste Bild steht (true) bzw. der Grafikkontext ist verloren (false) */
  onBereit: (bereit: boolean) => void;
}) {
  const zeit: Zeit = () => fest ?? Math.max(0, performance.now() - seit);
  if (!hasWebGL()) return null;
  return (
    <Canvas
      dpr={1}
      frameloop="demand"
      camera={{ position: [0, 2.05, 9.2], fov: 33 }}
      gl={{ antialias: true, powerPreference: "low-power" }}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => onBereit(false))}
    >
      <color attach="background" args={["#0a0810"]} />
      <Takt fest={fest !== null} onBereit={onBereit} />
      <Regie zeit={zeit} />
      <Halle zeit={zeit} />
      <Schlagzeug zeit={zeit} />
      <RoadieFigur haltung={() => tonAt(zeit())} mikro={false} lampe={false} hemd="#4a3040" />
      <Kiste zeit={zeit} />
      <RoadieFigur haltung={() => kisteAt(zeit()).roadie} mikro={false} lampe={false} hemd="#2f4468" />
    </Canvas>
  );
}

/** Taktgeber: fordert alle 40 ms ein Bild an (eingefroren nur ein paar, bis alles steht) */
function Takt({ fest, onBereit }: { fest: boolean; onBereit: (bereit: boolean) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let bilder = 0;
    const id = setInterval(() => {
      invalidate();
      if (++bilder === 3) onBereit(true);
      if (fest && bilder >= 5) clearInterval(id);
    }, BILD_MS);
    return () => {
      clearInterval(id);
      onBereit(false);
    };
  }, [invalidate, fest, onBereit]);
  return null;
}

/** Kamera und Arbeitslicht */
function Regie({ zeit }: { zeit: Zeit }) {
  const hemi = useRef<HemisphereLight>(null);
  const dir = useRef<DirectionalLight>(null);
  useFrame(({ camera }) => {
    const ms = zeit();
    const { pos, target, fov } = soundcheckKamera(ms);
    camera.position.set(...pos);
    camera.lookAt(...target);
    const c = camera as PerspectiveCamera;
    if (c.fov !== fov) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
    const l = arbeitslichtAt(ms);
    if (hemi.current) hemi.current.intensity = 2.6 * l;
    if (dir.current) dir.current.intensity = 3 * l;
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={[HOUSE_COLOR, "#3a3346", 2.6]} />
      <directionalLight ref={dir} position={[2.5, 6, 5]} color="#fff1dc" intensity={3} />
    </>
  );
}

const METALL = { color: "#3a3a44", metalness: 0.5, roughness: 0.45 } as const;
const TRAVERSE_Y = 4;
const LAMPEN_X = [-4, -2.4, -0.8, 0.8, 2.4, 4];
const LAMPEN_FARBE = ["#e879f9", "#22d3ee", "#fbbf24", "#fbbf24", "#22d3ee", "#e879f9"];
const LAMPEN = LAMPEN_X.map((x) => mat({ p: [x, TRAVERSE_Y - 0.28, -1.6] }));
/** Lichtkegel (m) */
const KEGEL_LAENGE = 3.7;
const TRAVERSE = [
  ...[0, 0.24].flatMap((y) => [0, 0.24].map((z) => mat({ p: [0, TRAVERSE_Y + y, -1.6 + z], s: [12, 0.045, 0.045] }))),
  ...Array.from({ length: 24 }, (_, i) =>
    mat({ p: [-5.75 + i * 0.5, TRAVERSE_Y + 0.12, -1.36], r: [0, 0, i % 2 ? 0.8 : -0.8], s: [0.03, 0.33, 0.03] }),
  ),
];
const BOXEN = [-4.7, 4.7].flatMap((x) => [0.45, 1.36, 2.27].map((y) => mat({ p: [x, y, -0.9] })));
const TIEFTOENER = [-4.7, 4.7].flatMap((x) => [0.45, 1.36, 2.27].map((y) => mat({ p: [x, y, -0.545], r: [Math.PI / 2, 0, 0] })));
/** Pegelanzeige: je Turm acht Lämpchen übereinander */
const STUFEN = 8;
const PEGEL = [-4.7, 4.7].flatMap((x) => Array.from({ length: STUFEN }, (_, i) => mat({ p: [x + 0.36, 0.7 + i * 0.16, -0.54] })));
const DIELEN = Array.from({ length: 13 }, (_, i) => mat({ p: [-6 + i, 0.003, 0], s: [0.012, 0.004, 7] }));

const AUS = new Color("#15151b");
const GRUEN = new Color("#34d399");
const GELB = new Color("#fbbf24");
const _farbe = new Color();

/** Boden, Traverse mit Lampenprobe, Boxentürme mit Pegel, Mikrofon */
function Halle({ zeit }: { zeit: Zeit }) {
  const kegel = useRef<(Mesh | null)[]>([]);
  const pegel = useRef<InstancedMesh>(null);
  // Spitze in der Lampe: so schwenkt der Kegel um sie herum
  const kegelForm = useMemo(() => new ConeGeometry(0.85, KEGEL_LAENGE, 24, 1, true).translate(0, -KEGEL_LAENGE / 2, 0), []);
  useEffect(() => () => kegelForm.dispose(), [kegelForm]);
  const startFarben = useMemo(() => PEGEL.map(() => AUS.clone()), []);
  useFrame(() => {
    const ms = zeit();
    LAMPEN_X.forEach((_, i) => {
      const m = kegel.current[i];
      if (!m) return;
      const p = probeAt(ms + PAUSE_AB_MS, i, LAMPEN_X.length);
      m.visible = p > 0.01;
      (m.material as MeshBasicMaterial).opacity = 0.22 * p;
      m.rotation.z = 0.18 * Math.sin(ms / 1900 + i);
    });
    const stand = Math.round(pegelAt(ms) * STUFEN);
    if (pegel.current?.instanceColor) {
      PEGEL.forEach((_, i) => {
        const stufe = i % STUFEN;
        pegel.current!.setColorAt(i, _farbe.copy(stufe >= stand ? AUS : stufe >= STUFEN - 2 ? GELB : GRUEN));
      });
      pegel.current.instanceColor.needsUpdate = true;
    }
  });
  return (
    <>
      <mesh position={[0, -0.25, 0]}>
        <boxGeometry args={[13, 0.5, 7]} />
        <meshStandardMaterial color="#4a4048" roughness={0.9} />
      </mesh>
      <Instances matrices={DIELEN}>
        <boxGeometry />
        <meshBasicMaterial color="#241d26" />
      </Instances>
      <mesh position={[0, 2.4, -3.4]}>
        <planeGeometry args={[16, 6]} />
        <meshStandardMaterial color="#3a3048" roughness={1} />
      </mesh>
      <Instances matrices={TRAVERSE}>
        <boxGeometry />
        <meshStandardMaterial {...METALL} />
      </Instances>
      <Instances matrices={LAMPEN}>
        <cylinderGeometry args={[0.12, 0.17, 0.34, 12]} />
        <meshStandardMaterial color="#17171c" roughness={0.5} />
      </Instances>
      {LAMPEN_X.map((x, i) => (
        <mesh
          key={x}
          geometry={kegelForm}
          ref={(m) => void (kegel.current[i] = m)}
          position={[x, TRAVERSE_Y - 0.42, -1.6]}
          visible={false}
        >
          <meshBasicMaterial color={LAMPEN_FARBE[i]} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <Instances matrices={BOXEN}>
        <boxGeometry args={[1, 0.88, 0.7]} />
        <meshStandardMaterial color="#2e2b38" roughness={0.8} />
      </Instances>
      <Instances matrices={TIEFTOENER}>
        <cylinderGeometry args={[0.3, 0.3, 0.02, 24]} />
        <meshStandardMaterial color="#100f14" roughness={0.6} />
      </Instances>
      <Instances matrices={PEGEL} colors={startFarben} meshRef={pegel}>
        <boxGeometry args={[0.08, 0.1, 0.02]} />
        <meshBasicMaterial toneMapped={false} />
      </Instances>
      {/* Mikrofon auf dem Ständer */}
      <group position={[MIKRO[0], 0, MIKRO[1]]}>
        <mesh position-y={0.015}>
          <cylinderGeometry args={[0.17, 0.19, 0.03, 16]} />
          <meshStandardMaterial {...METALL} />
        </mesh>
        <mesh position-y={0.74}>
          <cylinderGeometry args={[0.014, 0.014, 1.46, 8]} />
          <meshStandardMaterial color="#8a8a96" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.5, -0.04]} rotation-x={-1.1}>
          <capsuleGeometry args={[0.035, 0.12, 4, 10]} />
          <meshStandardMaterial color="#101014" roughness={0.5} />
        </mesh>
      </group>
    </>
  );
}

const ROLLEN_P = [-0.4, 0.4].flatMap((x) => [-0.2, 0.2].map((z) => mat({ p: [x, 0.06, z], r: [Math.PI / 2, 0, 0] })));
const KANTEN = [
  ...[-0.49, 0.49].map((x) => mat({ p: [x, 0.5, 0.31], s: [0.04, 0.76, 0.02] })),
  ...[0.13, 0.64, 0.87].map((y) => mat({ p: [0, y, 0.31], s: [1.02, 0.03, 0.02] })),
];

/** Flightcase auf Rollen */
function Kiste({ zeit }: { zeit: Zeit }) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const { kiste } = kisteAt(zeit());
    if (!ref.current) return;
    ref.current.visible = !!kiste;
    if (kiste) ref.current.position.set(kiste[0], 0, kiste[1]);
  });
  return (
    <group ref={ref} visible={false}>
      <mesh position-y={0.5}>
        <boxGeometry args={[1, 0.76, 0.6]} />
        <meshStandardMaterial color="#3b2a63" roughness={0.6} />
      </mesh>
      <Instances matrices={KANTEN}>
        <boxGeometry />
        <meshStandardMaterial color="#a8a8b4" metalness={0.5} roughness={0.35} />
      </Instances>
      <Instances matrices={ROLLEN_P}>
        <cylinderGeometry args={[0.06, 0.06, 0.05, 10]} />
        <meshStandardMaterial color="#0c0c0f" />
      </Instances>
    </group>
  );
}

/** Schlagzeug hinten rechts auf dem Podest */
const PLATZ = [2.75, -1.7] as const;
const TROMMELN = ["snare", "tom1", "tom2", "floor"] as const;
const BECKEN = ["crash", "ride", "hihat"] as const;
const STAENDER = BECKEN.map((b) => mat({ p: [KIT[b].x, KIT[b].y / 2, KIT[b].z], s: [1, KIT[b].y, 1] }));
const SCHULTER_Y = 1.12;
const FELL_KLANG = new Color("#ffffff");
const FELL_RUHE = new Color("#cfc8bd");
const _ziel = new Vector3();
const _schulter = new Vector3();
const _hoch = new Vector3(0, -1, 0);

/** Arm von der Schulter zur Hand ausrichten (Drehpunkt in der Schulter, Länge angepasst) */
function zeige(arm: Group | null, schulter: Vector3, hand: Vector3) {
  if (!arm) return;
  const weg = hand.clone().sub(schulter);
  const laenge = weg.length();
  arm.position.copy(schulter);
  arm.quaternion.setFromUnitVectors(_hoch, weg.divideScalar(laenge || 1));
  arm.scale.set(1, laenge / 0.5, 1);
}

function Schlagzeug({ zeit }: { zeit: Zeit }) {
  const rumpf = useRef<Group>(null);
  const arme = useRef<(Group | null)[]>([]);
  const stock = useRef<Group>(null);
  const schluessel = useRef<Group>(null);
  const felle = useRef<(Mesh | null)[]>([]);
  useFrame(() => {
    const s = schlagzeugerAt(zeit());
    const k = KIT[s.fell];
    const [px, py, pz] = strikePoint(s.fell);
    if (rumpf.current) {
      rumpf.current.rotation.x = 0.1 + 0.3 * s.beugen;
      rumpf.current.rotation.y = Math.atan2(k.x, 1) * 0.6;
    }
    const vor = 0.16 * s.beugen;
    // rechte Hand mit dem Stock: hebt vor jedem Schlag an und bleibt beim Nachstimmen über dem Fell
    const hand = _ziel.set(px + 0.1, py + 0.2 + 0.22 * (1 - s.stock) * (1 - s.beugen), pz - 0.24);
    zeige(arme.current[1] ?? null, _schulter.set(0.21, SCHULTER_Y - 0.05 * s.beugen, 0.04 + vor), hand);
    if (stock.current) {
      stock.current.position.copy(hand);
      stock.current.rotation.set(0.5 * s.stock - 0.35 * (1 - s.stock), -0.25, 0);
    }
    // linke Hand dreht mit dem Stimmschlüssel am Rand
    const rand = _ziel.set(k.x - k.r * 0.8 * s.beugen - 0.12 * (1 - s.beugen), k.y + k.h / 2 + 0.07, k.z - k.r * 0.6);
    zeige(arme.current[0] ?? null, _schulter.set(-0.21, SCHULTER_Y - 0.05 * s.beugen, 0.04 + vor), rand);
    if (schluessel.current) {
      schluessel.current.visible = s.beugen > 0.5;
      schluessel.current.position.set(rand.x, rand.y - 0.03, rand.z);
      schluessel.current.rotation.y = s.dreh;
    }
    TROMMELN.forEach((t, i) => {
      const m = felle.current[i];
      if (!m) return;
      const klang = t === s.fell ? s.klang : 0;
      m.position.y = KIT[t].y + KIT[t].h / 2 + 0.003 - 0.012 * klang;
      (m.material as MeshBasicMaterial).color.copy(FELL_RUHE).lerp(FELL_KLANG, klang);
    });
  });
  return (
    <group position={[PLATZ[0], 0, PLATZ[1]]}>
      <mesh position={[0, RISER / 2, 0.15]}>
        <boxGeometry args={[2.6, RISER, 1.9]} />
        <meshStandardMaterial color="#1b1922" roughness={0.8} />
      </mesh>
      <group position-y={RISER}>
        {/* Bassdrum: Kessel und Fell nach vorn */}
        <mesh position={[0, 0.32, 0.62]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.31, 0.31, 0.4, 28]} />
          <meshStandardMaterial color="#8f2d4f" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.32, 0.825]}>
          <circleGeometry args={[0.285, 28]} />
          <meshStandardMaterial color="#d8d2c6" roughness={0.8} />
        </mesh>
        {TROMMELN.map((t, i) => {
          const d = KIT[t];
          return (
            <group key={t}>
              <mesh position={[d.x, d.y, d.z]}>
                <cylinderGeometry args={[d.r, d.r, d.h, 24]} />
                <meshStandardMaterial color="#8f2d4f" roughness={0.4} />
              </mesh>
              <mesh
                ref={(m) => void (felle.current[i] = m)}
                position={[d.x, d.y + d.h / 2 + 0.003, d.z]}
                rotation-x={-Math.PI / 2}
              >
                <circleGeometry args={[d.r * 0.95, 24]} />
                <meshBasicMaterial color="#cfc8bd" />
              </mesh>
            </group>
          );
        })}
        <Instances matrices={STAENDER}>
          <cylinderGeometry args={[0.012, 0.012, 1, 6]} />
          <meshStandardMaterial {...METALL} />
        </Instances>
        {BECKEN.map((b) => (
          <mesh key={b} position={[KIT[b].x, KIT[b].y, KIT[b].z]} rotation-x={b === "hihat" ? 0 : 0.2}>
            <cylinderGeometry args={[KIT[b].r, KIT[b].r, 0.012, 24]} />
            <meshStandardMaterial color="#c9a24a" metalness={0.5} roughness={0.35} />
          </mesh>
        ))}
        {/* Schlagzeuger auf dem Hocker */}
        <mesh position={[0, 0.25, -0.05]}>
          <cylinderGeometry args={[0.17, 0.12, 0.5, 14]} />
          <meshStandardMaterial color="#141418" />
        </mesh>
        <group ref={rumpf} position={[0, 0.52, 0]}>
          <mesh position={[0, 0.34, 0]}>
            <boxGeometry args={[0.38, 0.6, 0.22]} />
            <meshStandardMaterial color="#2f6f73" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.79, 0.02]}>
            <sphereGeometry args={[0.12, 14, 12]} />
            <meshStandardMaterial color="#b9835f" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.84, -0.01]} scale={[1.06, 0.8, 1.06]}>
            <sphereGeometry args={[0.12, 14, 12]} />
            <meshStandardMaterial color="#2a1a12" roughness={0.95} />
          </mesh>
        </group>
        {[-1, 1].map((seite, i) => (
          <group key={seite}>
            <mesh position={[0.17 * seite, 0.5, 0.2]} rotation-x={-1.45}>
              <boxGeometry args={[0.15, 0.44, 0.15]} />
              <meshStandardMaterial color="#23232b" />
            </mesh>
            <mesh position={[0.2 * seite, 0.25, 0.4]}>
              <boxGeometry args={[0.13, 0.5, 0.14]} />
              <meshStandardMaterial color="#23232b" />
            </mesh>
            <group ref={(g) => void (arme.current[i] = g)}>
              <mesh position={[0, -0.25, 0]}>
                <boxGeometry args={[0.09, 0.5, 0.09]} />
                <meshStandardMaterial color={i ? "#2f6f73" : "#2a6468"} roughness={0.85} />
              </mesh>
            </group>
          </group>
        ))}
        <group ref={stock}>
          <mesh position={[0, 0, 0.14]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.009, 0.012, 0.38, 6]} />
            <meshStandardMaterial color="#d9b98a" />
          </mesh>
        </group>
        <group ref={schluessel} visible={false}>
          <mesh position-y={0.04}>
            <boxGeometry args={[0.1, 0.02, 0.02]} />
            <meshStandardMaterial color="#c8c8d0" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.01, 0.01, 0.08, 6]} />
            <meshStandardMaterial color="#c8c8d0" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
