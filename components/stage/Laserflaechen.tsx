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
import type { Strahl } from "@/lib/stage/laser-show";
import { SATT } from "./satt";
import { useShaderArgs } from "./shader-args";

/** Lichtflächen zwischen je zwei Laserstrahlen, in denen man den Rauch ziehen sieht – ein Zeichenaufruf, nur solange sie leuchten */
export function Laserflaechen({
  anzahl,
  farben,
  standAt,
}: {
  /** höchstens so viele Flächen */
  anzahl: number;
  farben: readonly [string, string];
  standAt: () => { hell: number; strahlen: Strahl[]; flaechen: ReadonlyArray<readonly [number, number]>; zeit: number } | null;
}) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const base = new PlaneGeometry(1, 1, 2, 6);
    const g = new InstancedBufferGeometry();
    for (const name of ["position", "uv"]) g.setAttribute(name, base.getAttribute(name));
    g.setIndex(base.getIndex());
    for (const [name, n] of [
      ["aVon", 3],
      ["aVon2", 3],
      ["aBis", 3],
      ["aBis2", 3],
      ["aLicht", 2],
    ] as const)
      g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(anzahl * n), n).setUsage(DynamicDrawUsage));
    g.instanceCount = anzahl;
    return g;
  }, [anzahl]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const [a, b] = farben;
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
    const stand = standAt();
    const hell = stand?.hell ?? 0;
    if (mesh.current) mesh.current.visible = hell > 0.01;
    const u = material.current?.uniforms;
    const g = mesh.current?.geometry as InstancedBufferGeometry | undefined;
    if (!stand || hell <= 0.01 || !u || !g) return;
    u.uHell!.value = hell;
    u.uTime!.value = stand.zeit;
    (u.uCam!.value as Vector3).copy(camera.position);
    g.instanceCount = Math.min(anzahl, stand.flaechen.length);
    const teile = ["aVon", "aVon2", "aBis", "aBis2", "aLicht"].map((n) => g.getAttribute(n) as InstancedBufferAttribute);
    const [von, von2, bis, bis2, licht] = teile;
    stand.flaechen.slice(0, anzahl).forEach(([i, k], n) => {
      const [s, s2] = [stand.strahlen[i]!, stand.strahlen[k]!];
      von!.setXYZ(n, ...s.von);
      von2!.setXYZ(n, ...s2.von);
      bis!.setXYZ(n, ...s.bis);
      bis2!.setXYZ(n, ...s2.bis);
      licht!.setXY(n, (s.hell + s2.hell) / 2, s.seite);
    });
    for (const x of teile) x.needsUpdate = true;
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 aVon, aVon2, aBis, aBis2; attribute vec2 aLicht;
          uniform float uHell;
          varying float vWeg, vHell, vSeite; varying vec3 vOrt;
          void main() {
            vWeg = uv.y;
            vHell = aLicht.x * uHell;
            vSeite = aLicht.y;
            vOrt = mix(mix(aVon, aVon2, uv.x), mix(aBis, aBis2, uv.x), uv.y);
            gl_Position = projectionMatrix * viewMatrix * vec4(vOrt, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `${SATT}
          uniform float uTime; uniform vec3 uCam, uA, uB;
          varying float vWeg, vHell, vSeite; varying vec3 vOrt;
          void main() {
            // Rauch zieht von der Bühne über die Menge: Schwaden aus ineinander gezogenen Wellen
            vec2 q = vOrt.xz * 0.4 + vec2(0.3, -0.25) * vOrt.y + vec2(0.06, -0.2) * uTime;
            q += 0.9 * sin(q.yx * 1.3 + uTime * 0.23);
            q += 0.5 * sin(q.yx * 2.9 - uTime * 0.31 + 1.7);
            q += 0.24 * sin(q.yx * 6.1 + uTime * 0.4 + 4.1);
            float rauch = 0.5 + 0.5 * sin(q.x * 2.0 + 1.3 * sin(q.y * 1.6));
            rauch = 0.08 + rauch * rauch * (0.6 + 0.4 * sin(q.y * 3.1 + q.x));
            vec3 blick = uCam - vOrt;
            float weit = length(blick);
            // flach von der Seite gesehen leuchtet die Fläche stärker
            vec3 lot = normalize(cross(dFdx(vOrt), dFdy(vOrt)) + vec3(0.0, 1e-9, 0.0));
            float dichte = min(1.7, 0.5 / max(abs(dot(blick / weit, lot)), 0.12));
            float fern = smoothstep(1.0, 0.4, vWeg) * smoothstep(0.0, 0.05, vWeg);
            float nah = smoothstep(0.8, 4.0, weit);
            vec3 farbe = satt(mix(uA, uB, step(0.5, vSeite)));
            gl_FragColor = vec4(farbe * max(rauch, 0.0) * dichte * fern * nah * vHell * 0.95, 1.0);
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
