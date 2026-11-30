"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, Color, type Mesh, type ShaderMaterial } from "three";
import { TRUSS_Z } from "../layout";
import { useShaderArgs } from "../shader-args";
import { plainVertex, songSeconds, type VenueProps } from "./shared";

/** Portal: wirbelnde Scheibe mit hellem Ring; öffnet sich mit uOpen, blitzt beim Durchbruch (uFlash) */
const portalShader = /* glsl */ `
  uniform float uTime, uOpen, uFlash; uniform vec3 uA, uB; varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float R = 0.78 * uOpen;
    if (r > R + 0.25 || uOpen < 0.001) discard;
    float a = atan(p.y, p.x);
    // Wirbel: Spiralarme, die nach innen gezogen werden
    float swirl = 0.5 + 0.5 * sin(a * 5.0 + r * 16.0 / max(R, 0.05) - uTime * 7.0);
    float disk = smoothstep(R, R * 0.2, r);
    float ring = exp(-pow((r - R) / 0.045, 2.0));
    float halo = exp(-pow((r - R) / 0.2, 2.0)) * 0.35;
    vec3 c = mix(uA, uB, swirl) * disk * (0.35 + 0.65 * swirl) + (uB + vec3(0.6)) * ring * 1.6 + uA * halo;
    c += vec3(1.0) * uFlash * smoothstep(R, 0.0, r);
    gl_FragColor = vec4(c, 1.0);
  }
`;

/**
 * Weltraum – Signature-Moment „Portal“: Beim Drop reißt hinter der Bühne ein Portal auf, die Schwerkraft setzt kurz
 * aus (die Tänzer schweben, siehe Director), danach schließt es sich wieder. Sonst unsichtbar (Größe 0).
 */
export function Portal({
  accent,
  colors,
  lightsRef,
}: Pick<VenueProps, "lightsRef"> & { accent: string; colors: { accent: string; dominant: string } }) {
  const mesh = useRef<Mesh>(null);
  const mat = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uFlash: { value: 0 },
      uA: { value: new Color(colors.dominant).lerp(new Color(accent), 0.5) },
      uB: { value: new Color(colors.accent) },
    }),
    [accent, colors.accent, colors.dominant],
  );
  const args = useShaderArgs({ uniforms, vertexShader: plainVertex, fragmentShader: portalShader });
  useFrame(() => {
    const sig = lightsRef.current?.signature;
    const on = sig?.kind === "portal" ? sig : null;
    const u = mat.current?.uniforms;
    if (u) {
      u.uTime!.value = songSeconds();
      // vor dem Drop ein Riss, beim Drop ganz auf
      u.uOpen!.value = on ? (on.sincePeakMs < 0 ? 0.15 * on.rise : Math.min(1, on.level * 1.2)) : 0;
      u.uFlash!.value = on && on.sincePeakMs >= 0 ? Math.max(0, 1 - on.sincePeakMs / 400) : 0;
    }
    mesh.current?.scale.setScalar(on ? 1 : 0);
  });
  return (
    <mesh ref={mesh} position={[0, 3.3, TRUSS_Z - 1.4]} scale={0}>
      <planeGeometry args={[6.5, 6.5]} />
      <shaderMaterial
        ref={mat}
        args={args}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
        fog={false}
      />
    </mesh>
  );
}
