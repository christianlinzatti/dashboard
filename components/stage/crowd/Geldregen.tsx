"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, type Mesh } from "three";
import type { Choreography } from "@/lib/dance/typen";
import { rng } from "@/lib/dance/rng";
import { scheinOf } from "@/lib/stage/fankurve";
import { SCHEIN_MS } from "@/lib/stage/geldregen";
import type { LightFrame } from "@/lib/stage/typen";
import { useShaderArgs } from "../shader-args";
import type { Frame } from "../types";

/** Scheine auf „hoch“ */
const ANZAHL = 640;

/**
 * Geldregen (lib/stage/geldregen.ts): zwei Kanonen an der Bühnenkante schießen Fantasiescheine hoch über die Menge, sie trudeln herunter
 * und bleiben auf den Köpfen liegen. Ein Zeichenaufruf, die Flugbahn rechnet der Vertex-Shader allein aus der Songzeit.
 */
export function Geldregen({
  choreo,
  frameRef,
  lightsRef,
  menge,
}: {
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
  /** Anteil der Teilchen in dieser Qualitätsstufe */
  menge: number;
}) {
  const mesh = useRef<Mesh>(null);
  const geometry = useMemo(() => {
    const base = new PlaneGeometry(0.31, 0.15, 4, 1);
    const g = new InstancedBufferGeometry();
    g.index = base.index;
    for (const [name, attr] of Object.entries(base.attributes)) g.setAttribute(name, attr);
    const anzahl = Math.max(60, Math.round(ANZAHL * Math.min(1, menge)));
    const r = rng("geldregen");
    g.setAttribute(
      "aRand",
      new InstancedBufferAttribute(
        new Float32Array(anzahl * 4).map(() => r.next()),
        4,
      ),
    );
    g.instanceCount = anzahl;
    return g;
  }, [menge]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(
    () => ({
      uAge: { value: 0 },
      uSchuss: { value: 1 },
      uLicht: { value: 1 },
      uSchein: { value: new Color(0, 0, 0) },
    }),
    [],
  );
  useFrame(() => {
    const [f, g] = [frameRef.current, choreo.geldregen];
    const an = !!g && f.playing && f.t > g.startMs && f.t < g.endMs;
    if (mesh.current) mesh.current.visible = an;
    if (!an) return;
    const u = (mesh.current!.material as unknown as { uniforms: typeof uniforms }).uniforms;
    u.uAge.value = (f.t - g.startMs) / 1000;
    u.uSchuss.value = (g.schussMs - g.startMs) / 1000;
    u.uLicht.value = (0.62 + 0.3 * f.energy) * (1 - 0.8 * (lightsRef.current?.blackout ?? 0));
    const schein = scheinOf(lightsRef.current);
    u.uSchein.value.set(schein.farbe).multiplyScalar(schein.level);
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          attribute vec4 aRand;
          uniform float uAge, uSchuss;
          varying vec2 vUv; varying float vHell;
          vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
          vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
          void main() {
            vUv = uv;
            float side = aRand.x < 0.5 ? -1.0 : 1.0;
            float los = aRand.y * uSchuss;
            float a = max(uAge - los, 0.0);
            // Schuss schräg über die Menge, schnell gebremst; nach dem Scheitel trudelt der Schein herunter
            vec3 dir = normalize(vec3(-side * (1.5 * fract(aRand.y * 13.0) - 0.35), 1.1 + aRand.w * 0.5, 1.5 * fract(aRand.x * 7.0) - 0.1));
            float tempo = 6.0 + 5.0 * aRand.z;
            vec3 c = vec3(side * 3.0, 0.3, 3.9) + dir * tempo * (1.0 - exp(-2.2 * a)) / 2.2;
            float fall = max(a - 0.6, 0.0);
            c.y -= fall * (0.8 + 0.45 * aRand.w);
            // im Fallen pendelt er hin und her
            float pendel = min(fall, 1.0);
            float phase = a * (2.2 + aRand.w) + aRand.y * 40.0;
            c.x += 0.38 * pendel * sin(phase);
            c.z += 0.22 * pendel * cos(phase * 0.8);
            c.y += 0.1 * pendel * abs(cos(phase));
            // auf den Köpfen bleibt er liegen (die Menge steht tiefer als die Bühne)
            float kopf = 0.56 + 0.12 * aRand.z;
            float liegt = smoothstep(kopf + 0.35, kopf, c.y);
            c.y = max(c.y, kopf);
            // gewölbtes Papier: im Schuss wirbelt es, im Fallen kippt es mit dem Pendeln
            vec3 p = vec3(position.xy, 0.05 * (1.0 - liegt) * sin(position.x * 9.0 + phase * 1.7));
            float kipp = mix(1.2 + 0.7 * sin(phase) + 7.0 * exp(-1.6 * a), 1.52, liegt);
            float dreh = aRand.w * 6.2832 + (1.0 - liegt) * a * (aRand.z - 0.5) * 3.0;
            vec3 n = rotY(rotX(vec3(0.0, 0.0, 1.0), kipp), dreh);
            vec3 w = c + rotY(rotX(p, kipp), dreh);
            vHell = 0.6 + 0.4 * abs(n.y);
            float da = step(los, uAge) * (1.0 - smoothstep(${(SCHEIN_MS / 1000 - 1).toFixed(1)}, ${(SCHEIN_MS / 1000).toFixed(1)}, a));
            gl_Position = projectionMatrix * viewMatrix * vec4(mix(c, w, da), 1.0);
            // noch nicht geschossen oder schon weg: auf einen Punkt zusammengezogen
            gl_Position *= step(0.001, da);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uLicht; uniform vec3 uSchein;
          varying vec2 vUv; varying float vHell;
          void main() {
            // Fantasieschein: grünes Papier mit hellem Rand, zwei Balken und einem goldenen Stern im hellen Oval
            vec2 q = (vUv - 0.5) * vec2(2.1, 1.0);
            vec3 col = vec3(0.16, 0.5, 0.27);
            float rand = max(abs(vUv.x - 0.5) * 2.1 - 1.05, abs(vUv.y - 0.5) - 0.5);
            col = mix(col, vec3(0.74, 0.9, 0.68), step(-0.07, rand));
            col = mix(col, vec3(0.42, 0.72, 0.42), step(abs(abs(q.x) - 0.78), 0.06) * step(abs(q.y), 0.27));
            float oval = length(q * vec2(0.82, 1.0));
            col = mix(col, vec3(0.78, 0.93, 0.72), step(oval, 0.36));
            float zacke = abs(fract(atan(q.x, q.y) / 1.2566 + 0.5) - 0.5) * 2.0;
            col = mix(col, vec3(0.95, 0.7, 0.16), step(length(q), mix(0.29, 0.11, sqrt(zacke))));
            gl_FragColor = vec4(col * vHell * (uLicht + uSchein * 0.6), 1.0);
          }
        `,
      }),
      [uniforms],
    ),
  );
  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} visible={false}>
      <shaderMaterial side={DoubleSide} toneMapped={false} args={args} />
    </mesh>
  );
}
