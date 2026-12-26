import {
  Vector3,
  PlaneGeometry,
  InstancedBufferAttribute,
  Object3D,
  Matrix4,
  Color,
  AdditiveBlending,
  type Group,
  type InstancedMesh,
} from "three";
import type { LightFrame } from "@/lib/stage/typen";
import { useRef, useMemo, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { flareStrength } from "@/lib/stage/post";
import { useShaderArgs } from "@/components/stage/shader-args";

/**
 * Lichtreflexe der Moving Heads in der Kameralinse.
 */

const lensFlareShader = {
  vertexShader: /* glsl */ `
    attribute vec4 aFlare;
    varying vec4 vFlare; varying vec2 vUv;
    void main() {
      vFlare = aFlare; vUv = uv;
      // Billboard: Mittelpunkt aus der Instanz, Fläche in Blickrichtung (Streifen dreimal so breit wie hoch)
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float size = 0.25 + 0.55 * aFlare.a;
      mv.xy += position.xy * vec2(3.0, 1.0) * size;
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec4 vFlare; varying vec2 vUv;
    void main() {
      if (vFlare.a <= 0.001) discard;
      vec2 q = (vUv - 0.5) * vec2(3.0, 1.0);
      float r = length(q);
      float glow = exp(-r * r * 9.0);
      float streak = exp(-abs(q.y) * 40.0) * exp(-abs(q.x) * 1.4);
      float ring = exp(-pow((r - 0.32) * 22.0, 2.0)) * 0.12;
      vec3 col = mix(vFlare.rgb, vec3(1.0), 0.55) * (glow * 1.2 + ring) + mix(vFlare.rgb, vec3(1.0), 0.3) * streak * 0.9;
      gl_FragColor = vec4(col * vFlare.a, 1.0);
    }
  `,
};

/** feste Parameter (auch die leeren Uniforms): ein neues Objekt je Rendern ließe useShaderArgs endlos neu setzen */
const LENS_FLARE_PARAMS = { ...lensFlareShader, uniforms: {} };

const FLARE_DOWN = new Vector3();

const FLARE_POS = new Vector3();

const FLARE_CAM = new Vector3();

/**
 * Linsenreflexe (ein Zeichenaufruf für alle Lampen): nur, wenn eine Lampe fast genau in die Kamera leuchtet
 * (`flareStrength` in lib/stage/post.ts) – sonst unsichtbar. Rein aus Lichtbild und Kamera (reproduzierbar).
 */
export function LensFlares({
  xs,
  ysRef,
  lightsRef,
  rigRef,
}: {
  xs: number[];
  ysRef: React.RefObject<number[]>;
  lightsRef: React.RefObject<LightFrame | null>;
  rigRef: React.RefObject<Group | null>;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(1, 1);
    g.setAttribute("aFlare", new InstancedBufferAttribute(new Float32Array(xs.length * 4), 4));
    return g;
  }, [xs.length]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const yoke = useMemo(() => new Object3D(), []);
  const m = useMemo(() => new Matrix4(), []);
  const c = useMemo(() => new Color(), []);
  useFrame(({ camera }) => {
    const heads = lightsRef.current?.heads;
    const fm = mesh.current;
    const rig = rigRef.current;
    if (!heads || !fm || !rig) return;
    const attr = geometry.getAttribute("aFlare") as InstancedBufferAttribute;
    // Kamera im Raum der Traverse (die Traverse ist nur verschoben, nicht gedreht)
    rig.worldToLocal(FLARE_CAM.copy(camera.position));
    xs.forEach((x, i) => {
      const h = heads[i];
      const y = ysRef.current[i] ?? h?.y ?? 0;
      if (!h) return attr.setXYZW(i, 0, 0, 0, 0);
      yoke.position.set(x, y, 0);
      yoke.rotation.set(h.tilt, h.pan, 0, "YXZ");
      yoke.updateMatrix();
      FLARE_POS.set(0, -0.312, 0).applyMatrix4(yoke.matrix);
      FLARE_DOWN.set(0, -1, 0).applyQuaternion(yoke.quaternion);
      const toCam = FLARE_CAM.clone().sub(FLARE_POS).normalize();
      const s = flareStrength(FLARE_DOWN.dot(toCam), h.intensity);
      // etwas vor die Linse (zur Kamera), damit das Gehäuse den Reflex nicht verdeckt
      FLARE_POS.addScaledVector(toCam, 0.3);
      fm.setMatrixAt(i, m.makeTranslation(FLARE_POS.x, FLARE_POS.y, FLARE_POS.z));
      c.set(h.color);
      attr.setXYZW(i, c.r, c.g, c.b, s);
    });
    attr.needsUpdate = true;
    fm.instanceMatrix.needsUpdate = true;
  });
  const args = useShaderArgs(LENS_FLARE_PARAMS);
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, xs.length]} frustumCulled={false}>
      <shaderMaterial args={args} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </instancedMesh>
  );
}
