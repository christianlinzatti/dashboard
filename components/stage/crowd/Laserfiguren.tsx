"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  Vector3,
  type Mesh,
  type ShaderMaterial,
} from "three";
import type { Choreography } from "@/lib/dance/typen";
import { STRAHLEN, strahlenAt } from "@/lib/stage/laser-show";
import { raveAt } from "@/lib/stage/rave";
import { useShaderArgs } from "../shader-args";
import type { Frame } from "../types";
import { SATT } from "./satt";

/** Zwei Laserfarben, die man auseinanderhält: ist die zweite des Covers der ersten zu ähnlich oder grau, rückt sie im Farbkreis weiter */
function zweiFarben(a: string, b: string): [string, string] {
  const [x, y] = [a, b].map((f) => new Color(f).getHSL({ h: 0, s: 0, l: 0 }));
  const abstand = Math.abs(((x!.h - y!.h + 1.5) % 1) - 0.5);
  if (abstand > 0.14 && y!.s > 0.3) return [a, b];
  return [a, `#${new Color().setHSL((x!.h + 0.42) % 1, 1, 0.55).getHexString()}`];
}

/** Techno: Laserstrahlen im Drop (lib/stage/laser-show.ts) – ein Zeichenaufruf, nur solange sie leuchten */
export function Laserfiguren({
  choreo,
  farben,
  frameRef,
}: {
  choreo: Choreography;
  farben: readonly [string, string];
  frameRef: React.RefObject<Frame>;
}) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const base = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    for (const name of ["position", "uv"]) g.setAttribute(name, base.getAttribute(name));
    g.setIndex(base.getIndex());
    for (const [name, n] of [
      ["aVon", 3],
      ["aBis", 3],
      ["aLicht", 2],
    ] as const)
      g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(STRAHLEN * n), n).setUsage(DynamicDrawUsage));
    g.instanceCount = STRAHLEN;
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const [a, b] = zweiFarben(...farben);
  const uniforms = useMemo(
    () => ({
      uHell: { value: 0 },
      uTime: { value: 0 },
      uCam: { value: new Vector3() },
      uA: { value: new Color(a) },
      uB: { value: new Color(b) },
    }),
    [a, b],
  );
  useFrame(({ camera }) => {
    const f = frameRef.current;
    const stand = f.playing ? raveAt(choreo, f.t, f.dropMs) : null;
    const hell = stand?.laser ?? 0;
    if (mesh.current) mesh.current.visible = hell > 0.01;
    const u = material.current?.uniforms;
    const g = mesh.current?.geometry;
    if (!stand || hell <= 0.01 || !u || !g) return;
    u.uHell!.value = hell;
    u.uTime!.value = f.t / 1000;
    (u.uCam!.value as Vector3).copy(camera.position);
    // Schläge im Raster des Songs, ab Beginn der Figur gezählt
    const anker = f.anchorMs ?? 0;
    const ab = Math.round((stand.laserAbMs - anker) / choreo.beatMs);
    const [von, bis, licht] = ["aVon", "aBis", "aLicht"].map((n) => g.getAttribute(n) as InstancedBufferAttribute);
    strahlenAt(stand.figur, (f.t - anker) / choreo.beatMs - ab).forEach((s, i) => {
      von!.setXYZ(i, ...s.von);
      bis!.setXYZ(i, ...s.bis);
      licht!.setXY(i, s.hell, s.seite);
    });
    for (const x of [von, bis, licht]) x!.needsUpdate = true;
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 aVon, aBis; attribute vec2 aLicht;
          uniform float uHell; uniform vec3 uCam;
          varying vec2 vUv; varying float vHell, vSeite; varying vec3 vOrt;
          void main() {
            vUv = uv;
            vSeite = aLicht.y;
            vec3 p = mix(aVon, aBis, uv.y);
            float weit = distance(uCam, p);
            vec3 quer = normalize(cross(aBis - aVon, uCam - p));
            // in der Ferne nicht dünner als ein, zwei Bildpunkte
            p += quer * (uv.x - 0.5) * max(0.34, 0.026 * weit);
            vHell = aLicht.x * uHell;
            vOrt = p;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `${SATT}
          uniform vec3 uA, uB, uCam; uniform float uTime;
          varying vec2 vUv; varying float vHell, vSeite; varying vec3 vOrt;
          void main() {
            float quer = abs(vUv.x - 0.5) * 2.0;
            float kern = smoothstep(0.16, 0.05, quer);
            float schein = 1.0 - quer;
            schein = schein * schein * schein * 0.35;
            // Nebel, durch den der Strahl geht
            float nebel = 0.72 + 0.28 * sin(vOrt.z * 1.1 + 1.6 * sin(vOrt.x * 0.7 + uTime * 0.6) - uTime * 0.9);
            // am hellsten an der Quelle, zum Ende hin verliert er sich
            float weg = clamp(1.0 - vUv.y, 0.0, 1.0);
            float laengs = weg * (0.55 + 0.45 * weg) + 0.8 * smoothstep(0.03, 0.0, vUv.y);
            // dicht vor der Kamera aus
            float nah = smoothstep(0.8, 3.0, distance(uCam, vOrt));
            vec3 farbe = satt(mix(uA, uB, step(0.5, vSeite)));
            vec3 c = farbe * schein + mix(farbe, vec3(1.0), 0.35 * vHell) * kern;
            gl_FragColor = vec4(c * vHell * nebel * laengs * nah * 1.25, 1.0);
          }
        `,
      }),
      [uniforms],
    ),
  );
  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} visible={false} renderOrder={3}>
      <shaderMaterial ref={material} side={2} transparent depthWrite={false} blending={AdditiveBlending} args={args} />
    </mesh>
  );
}
