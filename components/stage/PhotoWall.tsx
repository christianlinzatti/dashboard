"use client";

import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { useMemo, useRef } from "react";
import { Color, SRGBColorSpace, type ShaderMaterial } from "three";
import type { LightFrame, LightScene } from "@/lib/stage/typen";
import type { Ausschnitt } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { TRUSS_Z } from "./layout";
import { useShaderArgs } from "./shader-args";
import { useReleaseTexture } from "./release-texture";

const VISIBILITY: Record<LightScene, number> = {
  intro: 0.65,
  outro: 0.65,
  bridge: 0.55,
  instrumental: 0.4,
  strophe: 0.18,
  refrain: 0.12,
  drop: 0.05,
  applaus: 0.6,
  aufbau: 0.3,
};

/** Booklet-Fotos stehen für sich (kein Logo davor): deutlich kräftiger, die Szenen ohne sie gleiten nur aus */
const BOOKLET: Record<LightScene, number> = {
  ...VISIBILITY,
  intro: 0.9,
  outro: 0.9,
  bridge: 0.85,
  instrumental: 0.8,
};
/** so viel von den eigenen Farben behalten sie neben den Cover-Farben */
const EIGENE_FARBE = 0.55;

const GANZ: Ausschnitt = { x: 0, y: 0, b: 1, h: 1 };

/**
 * Band-Foto auf der LED-Wand, als Duoton in den Cover-Farben (passt zur Bühne, lenkt nicht ab).
 * Lädt per Suspense mit – Screenshots warten auf das Bild. Mit `ausschnitt` (Booklet-Seiten) nur dieser Teil des Bilds.
 */
export function PhotoWall({
  url,
  dark,
  accent,
  lightsRef,
  ausschnitt,
  belegt = false,
}: {
  url: string;
  dark: string;
  accent: string;
  lightsRef: React.RefObject<LightFrame | null>;
  ausschnitt?: Ausschnitt;
  /** ein Bild zum Songthema steht davor */
  belegt?: boolean;
}) {
  const tex = useTexture(url, (t) => {
    t.colorSpace = SRGBColorSpace;
  });
  useReleaseTexture(tex, url);
  const mat = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTex: { value: tex },
      uDark: { value: new Color(dark) },
      uLight: { value: new Color(accent) },
      uOpacity: { value: 0 },
      uEigen: { value: ausschnitt ? EIGENE_FARBE : 0 },
    }),
    [tex, dark, accent, ausschnitt],
  );
  // Seitenverhältnis des Fotos „cover“-artig auf die Wandfläche (10 × 4,4) bringen
  const img = tex.image as { width?: number; height?: number } | undefined;
  const { x, y, b, h } = ausschnitt ?? GANZ;
  const aspect = (img?.width && img?.height ? img.width / img.height : 16 / 10) * (b / h);
  const wall = 10 / 4.4;
  const [rx, ry] = aspect > wall ? [(wall / aspect) * b, h] : [b, (aspect / wall) * h];
  // Mitte des gewünschten Teils; Texturen zählen von unten
  const ox = x + (b - rx) / 2;
  const oy = 1 - y - h + (h - ry) / 2;

  useFrame(() => {
    const f = lightsRef.current;
    const u = mat.current?.uniforms;
    if (!u || !f) return;
    const target = belegt
      ? 0
      : ausschnitt
        ? BOOKLET[f.scene] * (0.88 + 0.12 * f.signal.pulse)
        : VISIBILITY[f.scene] * (0.7 + 0.3 * f.signal.pulse);
    // steht die Zeit (Demo mit ?t=), gleich ganz: zum Einblenden liefen dort zu wenige Bilder
    const schritt = ausschnitt && songContext.getState().frozen ? 1 : 0.08;
    u.uOpacity!.value += (target - (u.uOpacity!.value as number)) * schritt;
    // ganz durchsichtig: gar nicht erst zeichnen
    mat.current!.visible = u.uOpacity!.value > 0.004;
  });

  const photoUniforms = useMemo(
    () => ({ ...uniforms, uRepeat: { value: [rx, ry] }, uOffset: { value: [ox, oy] } }),
    [uniforms, rx, ry, ox, oy],
  );
  const shaderArgs1 = useShaderArgs({
    uniforms: photoUniforms,
    vertexShader: /* glsl */ `
              varying vec2 vUv;
              void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
            `,
    fragmentShader: /* glsl */ `
              uniform sampler2D uTex; uniform vec3 uDark; uniform vec3 uLight; uniform float uOpacity; uniform float uEigen;
              uniform vec2 uRepeat; uniform vec2 uOffset;
              varying vec2 vUv;
              void main() {
                vec3 c = texture2D(uTex, vUv * uRepeat + uOffset).rgb;
                float l = dot(c, vec3(0.299, 0.587, 0.114));
                // Ränder weich ausblenden
                float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
                gl_FragColor = vec4(mix(mix(uDark, uLight, l), c, uEigen) * 0.9, uOpacity * edge);
              }
            `,
  });
  return (
    <mesh position={[0, 2.3, TRUSS_Z - 0.48]}>
      <planeGeometry args={[10, 4.4]} />
      <shaderMaterial ref={mat} transparent depthWrite={false} toneMapped={false} args={shaderArgs1} />
    </mesh>
  );
}
