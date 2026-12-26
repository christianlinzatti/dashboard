"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, type Points, type ShaderMaterial } from "three";
import type { Choreography } from "@/lib/dance/typen";
import { rng } from "@/lib/dance/rng";
import { stillerMomentAt } from "@/lib/stage/ruhelicht";
import { useShaderArgs } from "./shader-args";
import { umgebungMs, type Frame } from "./types";

/** höchstens so viele Punkte (× Partikel-Anteil der Qualitätsstufe) */
const ANZAHL = 90;

const shader = {
  vertexShader: /* glsl */ `
    attribute vec4 aRand;
    uniform float uTime, uPx, uGlut;
    varying float vA, vMix;
    void main() {
      vec3 p;
      float size;
      if (uGlut > 0.5) {
        // Glut: Funken lösen sich vom Bühnenboden, steigen taumelnd auf und verglimmen
        float dauer = 5.0 + 4.0 * aRand.w;
        float u = fract(uTime / dauer + aRand.y);
        float w = sin(uTime * (0.6 + aRand.w) + aRand.x * 40.0);
        p = vec3(mix(-5.5, 5.5, aRand.x) + 0.35 * w, 0.05 + 3.6 * u, mix(-2.0, 3.2, aRand.z) + 0.3 * u);
        float flackern = 0.75 + 0.25 * sin(uTime * (5.0 + 4.0 * aRand.w) + aRand.z * 60.0);
        vA = smoothstep(0.0, 0.08, u) * pow(1.0 - u, 0.9) * 1.3 * flackern;
        vMix = u;
        size = 0.05 + 0.045 * aRand.w;
      } else {
        // Glühwürmchen: treiben auf kleinen Bahnen über Bühnenrand und Menge, jedes blinkt für sich
        float a = uTime * (0.12 + 0.14 * aRand.w) + aRand.x * 50.0;
        p = vec3(mix(-6.5, 6.5, aRand.x) + 0.9 * sin(a), mix(0.7, 3.0, aRand.y) + 0.3 * sin(a * 1.7 + aRand.z * 9.0),
                 mix(-1.8, 6.5, aRand.z) + 0.8 * cos(a * 0.8));
        vA = pow(max(0.0, sin(uTime * (0.7 + 0.6 * aRand.w) + aRand.y * 50.0)), 3.0);
        vMix = aRand.w;
        size = 0.05 + 0.03 * aRand.w;
      }
      vec4 mv = viewMatrix * vec4(p, 1.0);
      float d = -mv.z;
      vA *= smoothstep(0.8, 2.2, d);
      gl_Position = projectionMatrix * mv;
      // Hof um den Kern: der Punkt ist dreimal so groß wie das Licht selbst
      gl_PointSize = clamp(3.0 * size * uPx / max(d, 0.3), 3.0, 42.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uA, uB; uniform float uLevel;
    varying float vA, vMix;
    void main() {
      float d = 2.0 * length(gl_PointCoord - 0.5);
      if (d > 1.0) discard;
      float kern = smoothstep(0.38, 0.12, d);
      float hof = 0.35 * (1.0 - d) * (1.0 - d);
      gl_FragColor = vec4(mix(uA, uB, vMix) * (1.4 * kern + hof) * vA * uLevel, 1.0);
    }
  `,
};

const FARBEN = {
  glut: [new Color("#ffb347"), new Color("#ff3d0a")],
  gluehwuermchen: [new Color("#e9ff7a"), new Color("#b8f04a")],
} as const;

/** Stille Momente im langen Ausklang (lib/stage/ruhelicht.ts): Glut und Glühwürmchen in einem einzigen Zeichenaufruf */
export function StilleMomente({
  choreo,
  frameRef,
  scale,
}: {
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  scale: number;
}) {
  const geometry = useMemo(() => {
    const r = rng("stille-momente");
    const n = Math.round(ANZAHL * scale);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute(
      "aRand",
      new BufferAttribute(
        Float32Array.from({ length: n * 4 }, () => r.next()),
        4,
      ),
    );
    return g;
  }, [scale]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPx: { value: 500 },
      uLevel: { value: 0 },
      uGlut: { value: 0 },
      uA: { value: new Color() },
      uB: { value: new Color() },
    }),
    [],
  );
  const args = useShaderArgs({ ...shader, uniforms });
  const points = useRef<Points>(null);
  const mat = useRef<ShaderMaterial>(null);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  useFrame(({ camera }) => {
    const f = frameRef.current;
    const m = stillerMomentAt(choreo, f.t);
    // Umbaupause: mit dem Saallicht verschwinden sie
    const level = m && m.art !== "lampe" ? m.staerke * (1 - (f.umbau?.w ?? 0)) : 0;
    if (points.current) points.current.visible = level > 0.01;
    const u = mat.current?.uniforms;
    if (!u || !m || m.art === "lampe" || level <= 0.01) return;
    u.uTime!.value = umgebungMs(f) / 1000;
    u.uLevel!.value = level;
    u.uGlut!.value = m.art === "glut" ? 1 : 0;
    (u.uA!.value as Color).copy(FARBEN[m.art][0]);
    (u.uB!.value as Color).copy(FARBEN[m.art][1]);
    const fov = "fov" in camera ? (camera.fov as number) : 36;
    u.uPx!.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360));
  });
  return (
    <points ref={points} geometry={geometry} visible={false} frustumCulled={false}>
      <shaderMaterial ref={mat} args={args} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </points>
  );
}
