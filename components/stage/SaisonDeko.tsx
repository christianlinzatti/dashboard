"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, DoubleSide, type InstancedMesh, type Matrix4 } from "three";
import { rng } from "@/lib/dance/rng";
import type { LightFrame } from "@/lib/stage/lights";
import { SAISON_LOOK, type Saison } from "@/lib/stage/saison";
import type { Theme } from "@/lib/stage/themes";
import { Instances, mat } from "./instances";
import { TRUSS_Y, TRUSS_Z } from "./layout";
import type { Frame } from "./types";

type P3 = [number, number, number];

/** Kette unter der Traverse: so viele Bögen, so breit, so tief durchhängend */
const BOEGEN = 4;
const HALB = 5.1;
const DURCHHANG = 0.5;
const KETTE_Z = TRUSS_Z + 0.4;

/** Punkt der Kette, u = 0..1 von links nach rechts */
function kette(u: number): P3 {
  const im = (u * BOEGEN) % 1;
  return [-HALB + 2 * HALB * u, TRUSS_Y - 0.12 - DURCHHANG * 4 * im * (1 - im), KETTE_Z];
}

const BAUM_X = 5.5;
const BAUM_Z = -1.7;
const BODEN = -0.26;
/** Etagen der Tanne: Höhe über dem Boden, Radius, Höhe des Kegels */
const ETAGEN: P3[] = [
  [0.75, 0.75, 1.0],
  [1.3, 0.58, 0.85],
  [1.8, 0.4, 0.75],
];

/** Lichter an der Oberfläche der Tannen (Spirale) */
function baumLichter(): P3[] {
  const out: P3[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 26; i++) {
      const u = i / 26;
      const a = i * 2.4;
      const r = 0.7 * (1 - u) + 0.06;
      out.push([side * BAUM_X + Math.cos(a) * r, BODEN + 0.5 + 1.55 * u, BAUM_Z + Math.sin(a) * r]);
    }
  return out;
}

/** Ballontrauben links und rechts */
function ballons(): P3[] {
  const r = rng("saison:ballons");
  const out: P3[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const d = 0.12 + 0.1 * Math.sqrt(i);
      out.push([side * BAUM_X + Math.cos(a) * d, 1.55 + Math.sin(a) * d * 1.25 + 0.1 * r.next(), BAUM_Z + 0.25 * r.next()]);
    }
  return out;
}

/**
 * Saison-Deko (lib/stage/saison.ts): Lichterkette bzw. Lampions unter der Traverse, dazu Tannen, Ballons oder Wimpel.
 * Nur leuchtende Materialien, keine echten Lichter; je Art ein Zeichenaufruf.
 */
export function SaisonDeko({
  saison,
  theme,
  frameRef,
  lightsRef,
}: {
  saison: Saison;
  theme: Theme;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
}) {
  const look = SAISON_LOOK[saison];
  const farben = useMemo(() => look.farben.map((f) => new Color(f)), [look]);
  const lichter = useMemo(() => {
    const n = look.licht > 0.1 ? 21 : 61;
    const pts = Array.from({ length: n }, (_, i) => kette(i / (n - 1)));
    const haengen = look.licht > 0.1 ? 0.16 : 0;
    return [
      ...pts.map(([x, y, z]) => mat({ p: [x, y - haengen, z], s: [look.licht, look.licht, look.licht] })),
      ...(look.baeume ? baumLichter().map((p) => mat({ p, s: [0.06, 0.06, 0.06] })) : []),
    ];
  }, [look]);
  const lichtFarben = useMemo(() => lichter.map((_, i) => farben[i % farben.length]!), [lichter, farben]);
  const lichtRef = useRef<InstancedMesh>(null);
  const seile = useMemo(() => {
    const out: Matrix4[] = [];
    const n = 48;
    for (let i = 0; i < n; i++) {
      const [ax, ay, z] = kette(i / n);
      const [bx, by] = kette((i + 1) / n);
      out.push(
        mat({
          p: [(ax + bx) / 2, (ay + by) / 2, z],
          r: [0, 0, Math.atan2(by - ay, bx - ax)],
          s: [Math.hypot(bx - ax, by - ay), 1, 1],
        }),
      );
    }
    return out;
  }, []);
  const wimpel = useMemo(
    () =>
      look.wimpel
        ? Array.from({ length: 32 }, (_, i) => {
            const [x, y, z] = kette((i + 0.5) / 32);
            // Dreieck mit der Spitze nach unten (Kreis mit drei Ecken)
            return mat({ p: [x, y - 0.11, z + 0.02], r: [0, 0, -Math.PI / 2], s: [0.17, 0.17, 1] });
          })
        : [],
    [look],
  );
  const wimpelFarben = useMemo(() => wimpel.map((_, i) => farben[i % farben.length]!), [wimpel, farben]);
  const trauben = useMemo(() => (look.ballons ? ballons() : []), [look]);
  const ballonMats = useMemo(() => trauben.map((p) => mat({ p, s: [0.17, 0.2, 0.17] })), [trauben]);
  const ballonFarben = useMemo(() => trauben.map((_, i) => farben[(i * 2 + 1) % farben.length]!), [trauben, farben]);
  const schnuere = useMemo(
    () =>
      trauben.map(([x, y, z]) => {
        const fuss: P3 = [Math.sign(x) * BAUM_X, BODEN, BAUM_Z];
        const [dx, dy] = [x - fuss[0], y - 0.2 - fuss[1]];
        return mat({
          p: [(x + fuss[0]) / 2, (y - 0.2 + fuss[1]) / 2, (z + fuss[2]) / 2],
          r: [0, 0, -Math.atan2(dx, dy)],
          s: [1, Math.hypot(dx, dy), 1],
        });
      }),
    [trauben],
  );

  const shown = useRef(-1);
  useFrame(() => {
    const m = lichtRef.current;
    if (!m) return;
    const f = frameRef.current;
    // Lauflicht: bei jedem Schlag leuchtet jedes dritte Licht heller; im Blackout glimmen sie nur
    const beat = Math.floor(f.t / 500);
    const dim = 1 - 0.75 * (lightsRef.current?.blackout ?? 0);
    const key = beat * 100 + Math.round(dim * 50);
    if (key === shown.current) return;
    shown.current = key;
    const c = new Color();
    lichtFarben.forEach((base, i) => m.setColorAt(i, c.copy(base).multiplyScalar(((i + beat) % 3 === 0 ? 1.5 : 0.8) * dim)));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* ohne Traverse (Strand, Synthwave, Kathedrale): zwei eigene Masten */}
      {theme.truss === "keine" && (
        <Instances matrices={MASTEN}>
          <cylinderGeometry args={[0.035, 0.045, TRUSS_Y - BODEN, 8]} />
          <meshStandardMaterial color="#3a3a42" metalness={0.6} roughness={0.5} />
        </Instances>
      )}
      <Instances matrices={seile}>
        <boxGeometry args={[1, 0.012, 0.012]} />
        <meshBasicMaterial color="#15151a" />
      </Instances>
      <Instances matrices={lichter} colors={lichtFarben} meshRef={lichtRef}>
        <sphereGeometry args={[0.5, 10, 8]} />
        <meshBasicMaterial toneMapped={false} fog={false} />
      </Instances>
      {wimpel.length > 0 && (
        <Instances matrices={wimpel} colors={wimpelFarben}>
          <circleGeometry args={[1, 3]} />
          <meshStandardMaterial roughness={0.9} side={DoubleSide} />
        </Instances>
      )}
      {look.baeume && (
        <>
          <Instances matrices={TANNEN}>
            <coneGeometry args={[1, 1, 14]} />
            <meshStandardMaterial color="#1d5a34" roughness={0.95} />
          </Instances>
          <Instances matrices={STERNE}>
            <octahedronGeometry args={[0.13, 0]} />
            <meshBasicMaterial color="#ffe08a" toneMapped={false} fog={false} />
          </Instances>
        </>
      )}
      {trauben.length > 0 && (
        <>
          <Instances matrices={ballonMats} colors={ballonFarben}>
            <sphereGeometry args={[1, 18, 14]} />
            <meshStandardMaterial metalness={saison === "silvester" ? 0.65 : 0.1} roughness={0.25} />
          </Instances>
          <Instances matrices={schnuere}>
            <boxGeometry args={[0.006, 1, 0.006]} />
            <meshBasicMaterial color="#b8b8c0" />
          </Instances>
        </>
      )}
    </group>
  );
}

const MASTEN = [-HALB, HALB].map((x) => mat({ p: [x, (TRUSS_Y + BODEN) / 2, KETTE_Z] }));
const TANNEN = [-BAUM_X, BAUM_X].flatMap((x) => ETAGEN.map(([y, r, h]) => mat({ p: [x, BODEN + y, BAUM_Z], s: [r, h, r] })));
const STERNE = [-BAUM_X, BAUM_X].map((x) => mat({ p: [x, BODEN + 2.28, BAUM_Z] }));
