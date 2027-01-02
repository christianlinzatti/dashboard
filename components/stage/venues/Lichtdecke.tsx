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
import { DACH, lichtdeckeAn, lichtdeckeAt, lichtdeckePlaetze, STAB, stabAt } from "@/lib/stage/lichtdecke";
import type { LightFrame } from "@/lib/stage/typen";
import { SATT } from "../satt";
import { useShaderArgs } from "../shader-args";
import type { Frame } from "../types";

/**
 * Bewegliche Lichtdecke der Fabrikhalle (lib/stage/lichtdecke.ts): Leuchtstäbe an Seilen, ein Zeichenaufruf für alle. Höhe und Helligkeit
 * rechnet `stabAt` je Stab und Bild; leuchtendes Material, kein echtes Licht.
 */
export function Lichtdecke({
  choreo,
  farbe,
  frameRef,
  lightsRef,
  depth,
}: {
  choreo: Choreography;
  farbe: string;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
  /** Tiefe des Publikumsbereichs (lib/stage/groesse.ts) */
  depth: number;
}) {
  const netz = useRef<Mesh<InstancedBufferGeometry, ShaderMaterial>>(null);
  const { geometry, plaetze } = useMemo(() => {
    const plaetze = lichtdeckePlaetze(depth);
    const base = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    for (const name of ["position", "uv"]) g.setAttribute(name, base.getAttribute(name));
    g.setIndex(base.getIndex());
    // je Platz zwei Flächen: der Stab und das Seil darüber
    const ort = Float32Array.from(plaetze.flatMap(([x, z]) => [x, z, 0, x, z, 1]));
    const stand = new InstancedBufferAttribute(new Float32Array(plaetze.length * 2 * 3), 3);
    stand.setUsage(DynamicDrawUsage);
    g.setAttribute("aOrt", new InstancedBufferAttribute(ort, 3));
    g.setAttribute("aStand", stand);
    g.instanceCount = plaetze.length * 2;
    return { geometry: g, plaetze };
  }, [depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(() => ({ uCam: { value: new Vector3() }, uA: { value: new Color(farbe) } }), [farbe]);
  useFrame(({ camera }) => {
    if (!netz.current) return;
    const stand = netz.current.geometry.getAttribute("aStand");
    const f = frameRef.current;
    const s = lichtdeckeAt(choreo, f.t, {
      taktMs: f.taktMs,
      anchorMs: f.anchorMs ?? 0,
      dropMs: f.dropMs,
      dynamik: f.dynamik,
    });
    // in der Umbaupause glimmen sie nur; hängen sie tief, leuchten sie auch im Blackout vor dem Drop
    const an = (f.playing ? 1 : 0.4) * lichtdeckeAn(choreo, f.t) * (1 - (lightsRef.current?.blackout ?? 0) * (1 - 0.7 * s.tief));
    const tiefe = plaetze.at(-1)![1];
    plaetze.forEach(([x, z], i) => {
      const { y, hell, weiss } = stabAt(s, x, z, tiefe);
      stand.setXYZ(2 * i, y, hell * an, weiss);
      stand.setXYZ(2 * i + 1, y, hell * an, weiss);
    });
    stand.needsUpdate = true;
    (netz.current.material.uniforms.uCam!.value as Vector3).copy(camera.position);
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 aOrt, aStand;
          uniform vec3 uCam;
          varying vec2 vUv; varying float vHell, vWeiss, vSeil;
          void main() {
            vUv = uv;
            vSeil = aOrt.z;
            float unten = aStand.x - ${(STAB / 2).toFixed(2)};
            float oben = aStand.x + ${(STAB / 2).toFixed(2)};
            vec3 p = vec3(aOrt.x, vSeil > 0.5 ? mix(oben, ${DACH.toFixed(1)}, uv.y) : mix(unten - 0.12, oben + 0.12, uv.y), aOrt.y);
            vec3 blick = uCam - p;
            float weit = length(blick);
            vec3 quer = normalize(vec3(blick.z, 0.0, -blick.x) + vec3(1e-4, 0.0, 0.0));
            p += quer * (uv.x - 0.5) * (vSeil > 0.5 ? 0.02 : 0.42);
            vWeiss = aStand.z;
            // dicht vor der Kamera aus, in der Ferne etwas schwächer
            vHell = aStand.y * smoothstep(2.0, 5.5, weit) * (1.0 - 0.4 * smoothstep(9.0, 24.0, weit));
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `${SATT}
          uniform vec3 uA;
          varying vec2 vUv; varying float vHell, vWeiss, vSeil;
          void main() {
            vec3 farbe = satt(uA);
            if (vSeil > 0.5) {
              // das Seil fängt das Licht seines Stabs, nach oben immer weniger
              gl_FragColor = vec4(mix(farbe, vec3(1.0), 0.5) * (0.025 + 0.2 * vHell * (1.0 - vUv.y)), 1.0);
              return;
            }
            float quer = abs(vUv.x - 0.5) * 2.0;
            float laengs = min(vUv.y, 1.0 - vUv.y) * ${(STAB + 0.24).toFixed(2)};
            float kern = smoothstep(0.17, 0.1, quer) * smoothstep(0.1, 0.14, laengs);
            float schein = (1.0 - quer) * smoothstep(0.0, 0.2, laengs);
            schein = schein * schein * schein * 0.4;
            vec3 c = farbe * schein + mix(farbe, vec3(1.0), 0.2 + 0.6 * vWeiss) * kern;
            gl_FragColor = vec4(c * vHell, 1.0);
          }
        `,
      }),
      [uniforms],
    ),
  );
  return (
    <mesh ref={netz} geometry={geometry} frustumCulled={false} renderOrder={3}>
      <shaderMaterial side={2} transparent depthWrite={false} blending={AdditiveBlending} args={args} />
    </mesh>
  );
}
