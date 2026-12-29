"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  BackSide,
  Color,
  CustomBlending,
  type Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type ShaderMaterial,
  Vector4,
} from "three";
import { RAKETEN_FARBE } from "@/lib/stage/bild-licht";
import { blitzRichtung, raketeRichtung } from "@/lib/stage/himmelsbild";
import type { LightFrame } from "@/lib/stage/typen";
import { songContext } from "@/lib/song-context/store";
import { useShaderArgs } from "./shader-args";

/** vor Sternen, Sonne und Mond, hinter allem, was auf dem Boden steht */
const RADIUS = 47;

const vertexShader = /* glsl */ `
  varying vec3 vPos;
  void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const fragmentShader = /* glsl */ `
  uniform float uZeit; uniform float uWolken; uniform float uFeuer; uniform vec3 uBlitz; uniform vec4 uRaketen[4]; uniform vec4 uFarben[4];
  varying vec3 vPos;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float zacken(float el, float nr) { return (noise(vec2(el * 16.0, nr)) - 0.5) * 0.2 + (noise(vec2(el * 60.0, nr)) - 0.5) * 0.045; }
  void main() {
    vec3 d = normalize(vPos);
    if (d.y < 0.0) discard;
    // über der Bühne und über dem Publikum derselbe Himmel: eine Kamera sieht nie beide Seiten zugleich
    vec2 p = vec2(atan(d.x, abs(d.z) + 0.0001), asin(clamp(d.y, 0.0, 1.0)));
    vec3 col = vec3(0.0);
    float deckt = 0.0;
    if (uWolken > 0.0) {
      float w = noise(vec2(p.x * 3.2 - uZeit * 0.05, p.y * 7.0)) * 0.6 + noise(vec2(p.x * 8.0 - uZeit * 0.09, p.y * 17.0)) * 0.4;
      deckt = uWolken * (0.72 + 0.26 * w) * smoothstep(0.0, 0.05, p.y);
      col = mix(vec3(0.035, 0.045, 0.09), vec3(0.17, 0.2, 0.3), w) * deckt;
      float weg = p.x - uBlitz.y;
      vec3 licht = vec3(0.72, 0.8, 1.0) * uBlitz.z * uWolken;
      // die Wolken leuchten um den Einschlag herum auf
      col += licht * (0.1 + 0.75 * w * w * exp(-abs(weg) * 2.6));
      float x = weg - zacken(p.y, uBlitz.x);
      float ast = weg - zacken(0.3, uBlitz.x) - (0.3 - p.y) * 0.7 * (uBlitz.y > 0.0 ? 1.0 : -1.0) - zacken(p.y, uBlitz.x + 9.0) + zacken(0.3, uBlitz.x + 9.0);
      float linie = smoothstep(0.0045, 0.001, abs(x)) + 0.35 * exp(-abs(x) * 45.0);
      linie += step(p.y, 0.3) * step(0.13, p.y) * (0.6 * smoothstep(0.003, 0.0006, abs(ast)) + 0.15 * exp(-abs(ast) * 60.0));
      col += licht * linie * smoothstep(0.75, 0.5, p.y) * 1.7;
    }
    if (uFeuer > 0.0) {
      // zum Feuerwerk wird es dunkel, sonst ginge es im Abendrot unter
      deckt = uFeuer * mix(0.55, 0.82, smoothstep(0.0, 0.25, p.y));
      col = vec3(0.012, 0.012, 0.045) * deckt;
      // wie auf der Wand (SongbildWall): Funken auf eigenen Strahlen, die nach außen fliegen und verglühen
      for (int k = 0; k < 4; k++) {
        vec4 r = uRaketen[k];
        vec2 q = p - r.xy;
        float l = length(q);
        if (l > r.z + 0.02) continue;
        float a = (atan(q.y, q.x + 0.0001) / 6.28318 + 0.5) * 34.0;
        float eigen = hash(vec2(floor(a), uFarben[k].w));
        float kopf = r.z * (0.6 + 0.4 * eigen);
        float quer = abs(fract(a) - 0.5) * 0.1848 * l;
        float schweif = smoothstep(0.0032, 0.0008, quer) * smoothstep(kopf * 0.4, kopf, l) * smoothstep(kopf * 1.02, kopf, l);
        float punkt = smoothstep(0.0055, 0.0015, length(vec2(quer, l - kopf)));
        float glitzern = 0.55 + 0.45 * sin(uZeit * 17.0 + eigen * 40.0);
        float funken = (0.6 * schweif + 1.4 * punkt) * mix(1.0, glitzern, r.w);
        col += uFeuer * uFarben[k].rgb * (funken * (1.0 - r.w * r.w) + 1.6 * exp(-l * 30.0 - r.w * 14.0) * (1.0 - l / (r.z + 0.02)));
      }
    }
    gl_FragColor = vec4(col, deckt);
  }
`;

const WEISS = new Color(1, 1, 1);
const FUNKE = new Color();

/**
 * Gewitter und Feuerwerk am Himmel der Freiluftbühnen (lib/stage/himmelsbild.ts). Ein Zeichenaufruf, nur solange etwas zu sehen ist; das
 * Bauteil hängt den ganzen Song über, damit der Shader nicht mitten in der Show übersetzt wird.
 */
export function HimmelBild({ accent, lightsRef }: { accent: string; lightsRef: React.RefObject<LightFrame | null> }) {
  const mesh = useRef<Mesh>(null);
  const mat = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uZeit: { value: 0 },
      uWolken: { value: 0 },
      uFeuer: { value: 0 },
      uBlitz: { value: [0, 0, 0] },
      uRaketen: { value: Array.from({ length: 4 }, () => new Vector4()) },
      uFarben: { value: Array.from({ length: 4 }, () => new Vector4()) },
    }),
    [],
  );
  useFrame(() => {
    const u = mat.current?.uniforms;
    if (!mesh.current || !u) return;
    const b = lightsRef.current?.bild;
    const da = b?.amHimmel ?? 0;
    mesh.current.visible = da > 0;
    if (!b || !da) return;
    u.uZeit!.value = songContext.getState().positionMs / 1000;
    u.uWolken!.value = b.blitz ? da : 0;
    u.uFeuer!.value = b.raketen ? da : 0;
    if (b.blitz) u.uBlitz!.value = [b.blitz.nr, blitzRichtung(b.blitz), b.blitz.hell];
    b.raketen?.forEach((r, k) => {
      const { az, el, weite } = raketeRichtung(r);
      (u.uRaketen!.value as Vector4[])[k]?.set(az, el, weite, r.ab);
      if (r.farbe === "akzent") FUNKE.set(accent).lerp(WEISS, 0.25);
      else FUNKE.set(RAKETEN_FARBE[r.farbe]);
      (u.uFarben!.value as Vector4[])[k]?.set(FUNKE.r, FUNKE.g, FUNKE.b, r.nr);
    });
  });
  const args = useShaderArgs({ uniforms, vertexShader, fragmentShader });
  return (
    // nach den Sternen (die Wolken verdecken sie), vor allem anderen Durchsichtigen
    <mesh ref={mesh} renderOrder={-2} visible={false} frustumCulled={false}>
      <sphereGeometry args={[RADIUS, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <shaderMaterial
        ref={mat}
        side={BackSide}
        transparent
        depthWrite={false}
        fog={false}
        toneMapped={false}
        blending={CustomBlending}
        blendSrc={OneFactor}
        blendDst={OneMinusSrcAlphaFactor}
        args={args}
      />
    </mesh>
  );
}
