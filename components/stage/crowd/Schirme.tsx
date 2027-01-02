"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  SphereGeometry,
  type BufferGeometry,
  type IUniform,
  type Mesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useShaderArgs } from "../shader-args";
import { MOTION } from "./shared";

/** Schirm um seinen Stiel (+y), der Griff liegt im Ursprung: Dach aus acht Bahnen, dünner Stiel */
function schirmGeometry() {
  const part = (g: BufferGeometry, id: number) => {
    g.setAttribute("aPart", new BufferAttribute(new Float32Array(g.getAttribute("position").count).fill(id), 1));
    return g;
  };
  return mergeGeometries([
    part(new SphereGeometry(0.56, 16, 4, 0, Math.PI * 2, 0, 1.08).translate(0, 0.1, 0), 0),
    part(new CylinderGeometry(0.011, 0.011, 0.72, 4).translate(0, 0.3, 0), 1),
  ])!;
}

/**
 * Regenschirme über der Menge (ein Draw-Call, nur solange es regnet). Sie hängen an der rechten Hand ihres Trägers und nutzen
 * dieselbe Publikums-Logik wie die Silhouetten; wer wann aufspannt, steht in lib/stage/bild-publikum.ts.
 */
export function Schirme({
  traeger,
  count,
  accent,
  uniforms,
}: {
  traeger: { spot: Float32Array; rand: Float32Array; sitz: Float32Array; schirm: Float32Array };
  /** so viele Leute stehen in dieser Qualitätsstufe im Publikum */
  count: number;
  accent: string;
  uniforms: Record<string, IUniform>;
}) {
  const mesh = useRef<Mesh>(null);
  const geometry = useMemo(() => {
    const idx = [...traeger.schirm.keys()].filter((i) => i < count && traeger.schirm[i]! > 0);
    const base = schirmGeometry();
    const g = new InstancedBufferGeometry();
    for (const name of ["position", "normal", "uv", "aPart"]) g.setAttribute(name, base.getAttribute(name));
    g.setIndex(base.getIndex());
    const nur = (src: Float32Array, w: number) =>
      new InstancedBufferAttribute(Float32Array.from(idx.flatMap((i) => [...src.subarray(i * w, i * w + w)])), w);
    g.setAttribute("aSpot", nur(traeger.spot, 3));
    g.setAttribute("aRand", nur(traeger.rand, 4));
    g.setAttribute("aSitz", nur(traeger.sitz, 3));
    g.setAttribute("aSchirm", nur(traeger.schirm, 1));
    g.instanceCount = idx.length;
    return g;
  }, [traeger, count]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const eigene = useMemo(() => ({ ...uniforms, uAccent: { value: new Color(accent) } }), [uniforms, accent]);
  useFrame(() => {
    if (mesh.current) mesh.current.visible = (uniforms.uSchirme!.value as number) > 0.02;
  });
  const args = useShaderArgs({
    uniforms: eigene,
    vertexShader: /* glsl */ `
      attribute vec3 aSpot; attribute vec4 aRand; attribute float aPart, aSchirm;
      ${MOTION}
      varying vec3 vN, vW; varying vec2 vUv; varying float vPart, vArt;
      void main() {
        prep(aSpot, aRand);
        gSchirm = schirmAuf(aSchirm);
        // Dach dreht sich im Takt um den Stiel, im Refrain wippt es mit
        float dreh = aRand.z * 6.28318 + 0.5 * sin(PI * 0.5 * (uBeats - gLag)) * (0.3 + uJump);
        vec3 p = vec3(position.x * cos(dreh) - position.z * sin(dreh), position.y, position.x * sin(dreh) + position.z * cos(dreh));
        vec3 n = vec3(normal.x * cos(dreh) - normal.z * sin(dreh), normal.y, normal.x * sin(dreh) + normal.z * cos(dreh));
        // zuklappen: das Dach fällt am Stiel zusammen
        p *= vec3(gSchirm, mix(0.6, 1.0, gSchirm), gSchirm);
        // der Stiel neigt sich von der Hand zurück über den Kopf, je Person etwas anders
        vec3 hoch = normalize(vec3(-0.3 + 0.2 * (aRand.w - 0.5), 1.0, -0.5 + 0.2 * (aRand.x - 0.5)));
        vec3 quer = normalize(vec3(1.0, -hoch.x, 0.0));
        vec3 vor = cross(quer, hoch);
        vec3 hand = armXform(vec3(SHOULDER.x, SHOULDER.y - ARM, 0.0), 1.0, aRand);
        // kein Dach nah an der Kamera (es füllte das halbe Bild) oder vor den Tänzern: Blick über das Dach bis zur Bühne verlängert
        float frei = smoothstep(2.4, 3.6, distance(aSpot.xy, uCam.xz)) * step(0.02, gSchirm);
        if (uCam.z > aSpot.y + 0.5) {
          float k = (uCam.z - 1.0) / (uCam.z - aSpot.y);
          vec2 trifft = uCam.xy + (vec2(aSpot.x, uBaseY + 2.35) - uCam.xy) * k;
          frei *= 1.0 - smoothstep(3.0, 2.4, abs(trifft.x) - 0.5 * k) * smoothstep(0.5, 0.9, trifft.y);
        }
        p = hand + (quer * p.x + hoch * (p.y + 0.05 * uJump * abs(sin(PI * uBeats * uSprung))) + vor * p.z) * frei;
        n = quer * n.x + hoch * n.y + vor * n.z;
        vW = toWorld(p, aSpot, aRand);
        vN = vec3(n.x * gFace.y + n.z * gFace.x, n.y, -n.x * gFace.x + n.z * gFace.y);
        vUv = uv; vPart = aPart; vArt = aRand.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uAccent, uFogColor, uCam; uniform float uFogFar, uEnergy;
      varying vec3 vN, vW; varying vec2 vUv; varying float vPart, vArt;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 farbe = vArt < 0.3 ? uAccent : vArt < 0.48 ? vec3(0.9, 0.68, 0.12) : vArt < 0.64 ? vec3(0.75, 0.82, 0.9)
          : vArt < 0.82 ? vec3(0.75, 0.14, 0.18) : vec3(0.12, 0.3, 0.55);
        // jeder zweite hat helle und farbige Bahnen im Wechsel, die Nähte sind dunkler
        float bahn = vUv.x * 8.0;
        if (fract(vArt * 7.0) > 0.5) farbe = mix(farbe, vec3(0.85), step(0.5, fract(bahn * 0.5)));
        farbe *= 1.0 - 0.45 * smoothstep(0.42, 0.5, abs(fract(bahn) - 0.5));
        if (vPart > 0.5) farbe = vec3(0.3);
        float top = max(n.y, 0.0);
        float zurBuehne = max(dot(n, normalize(vec3(-vW.x, 1.2, -vW.z))), 0.0);
        vec3 col = farbe * (0.3 + 0.4 * top + zurBuehne * 0.35 * (0.5 + uEnergy));
        // von innen: Bühnenlicht scheint durch den Stoff
        if (!gl_FrontFacing && vPart < 0.5) col = farbe * (0.3 + 0.2 * uEnergy);
        gl_FragColor = vec4(mix(col, uFogColor, smoothstep(9.0, uFogFar, distance(uCam, vW))), 1.0);
      }
    `,
  });
  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} visible={false}>
      <shaderMaterial side={2} args={args} />
    </mesh>
  );
}
