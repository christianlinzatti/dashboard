import { mat, Instances } from "@/components/stage/instances";
import { Color, MeshBasicMaterial, AdditiveBlending, type Mesh, type PointLight } from "three";
import type { LightFrame } from "@/lib/stage/typen";
import { useRef, useMemo, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { useShaderArgs } from "@/components/stage/shader-args";
import { TRUSS_Y, TRUSS_Z } from "@/components/stage/layout";

/** Name des echten Lichts: `ShaderWarmup` bereitet damit Bühnen mit und ohne Blinder vor */
export const BLINDER_LICHT = "blinder-licht";

/**
 * Blinder: warme Strahler am Portal, die ins Publikum leuchten.
 */

const BLINDER_X = [-3.6, -1.2, 1.2, 3.6];

const BLINDER_BOXES = BLINDER_X.map((x) => mat({ p: [x, 0, 0] }));

/** vier Glühlampen je Blinder */
const BLINDER_BULBS = BLINDER_X.flatMap((x) =>
  [-0.11, 0.11].flatMap((dx) => [-0.09, 0.09].map((dy) => mat({ p: [x + dx, dy, 0.072] }))),
);

const WARM = new Color("#ffb45a");

/** Lichthof um einen Blinder (zur Kamera gedreht) */
const flareShader = {
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor; uniform float uLevel; varying vec2 vUv;
    void main() {
      vec2 q = vUv - 0.5;
      float d = length(q) * 2.0;
      // runder Hof plus waagrechter Streifen (wie auf Konzertfotos)
      float glow = pow(max(1.0 - d, 0.0), 2.5) + 0.35 * pow(max(1.0 - abs(q.y) * 18.0, 0.0), 2.0) * max(1.0 - abs(q.x) * 2.0, 0.0);
      gl_FragColor = vec4(uColor * glow * uLevel, 1.0);
    }
  `,
};

/** Helligkeit der Blinder: Glühlampen (glimmen auch aus leicht) und Lichthof */
function setBlinderLevel(bulbs: MeshBasicMaterial, flare: { uLevel: { value: number } }, b: number) {
  bulbs.color.copy(WARM).multiplyScalar(0.08 + 2.2 * b);
  flare.uLevel.value = b * 1.4;
}

/**
 * Blinder: vier warme Fluter auf der Traverse, die beim Einsatz eines Höhepunkts ins Publikum (und in die Kamera)
 * aufblitzen, dazu ein warmes Licht von vorn auf die Tänzer.
 */
export function Blinders({
  lightsRef,
  frontLight = true,
}: {
  lightsRef: React.RefObject<LightFrame | null>;
  /** warmes Licht von vorn auf die Tänzer (ein echtes Licht – kostet in jedem Pixel, siehe QualityPreset.blinderLight) */
  frontLight?: boolean;
}) {
  const flares = useRef<Array<Mesh | null>>([]);
  const front = useRef<PointLight>(null);
  const bulbs = useMemo(() => new MeshBasicMaterial({ color: WARM, toneMapped: false }), []);
  const uniforms = useMemo(() => ({ uColor: { value: WARM.clone() }, uLevel: { value: 0 } }), []);
  useEffect(() => () => bulbs.dispose(), [bulbs]);
  useFrame(({ camera }) => {
    const b = lightsRef.current?.blinders ?? 0;
    setBlinderLevel(bulbs, uniforms, b);
    for (const f of flares.current) {
      if (!f) continue;
      f.visible = b > 0.01;
      f.quaternion.copy(camera.quaternion);
    }
    if (front.current) front.current.intensity = b * 40;
  });
  const shaderArgs4 = useShaderArgs({ ...flareShader, uniforms });
  return (
    <group position={[0, TRUSS_Y + 0.24, TRUSS_Z + 0.3]}>
      {/* Gehäuse und Glühlampen aller Blinder: je ein Zeichenaufruf */}
      <Instances matrices={BLINDER_BOXES}>
        <boxGeometry args={[0.5, 0.42, 0.14]} />
        <meshStandardMaterial color="#17171c" metalness={0.6} roughness={0.45} />
      </Instances>
      <Instances matrices={BLINDER_BULBS}>
        <circleGeometry args={[0.085, 16]} />
        <primitive object={bulbs} attach="material" />
      </Instances>
      {BLINDER_X.map((x, i) => (
        <group key={x} position-x={x}>
          <mesh ref={(m) => void (flares.current[i] = m)} position-z={0.12} visible={false}>
            <planeGeometry args={[2.4, 2.4]} />
            <shaderMaterial args={shaderArgs4} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {frontLight && (
        <pointLight
          name={BLINDER_LICHT}
          ref={front}
          position={[0, -1.2, 5.5]}
          color={WARM}
          intensity={0}
          distance={14}
          decay={1.5}
        />
      )}
    </group>
  );
}
