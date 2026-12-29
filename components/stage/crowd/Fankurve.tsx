"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AddEquation,
  BufferAttribute,
  Color,
  CustomBlending,
  CylinderGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Vector3,
  type BufferGeometry,
  type Mesh,
  type ShaderMaterial,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "@/lib/dance/rng";
import type { Choreography } from "@/lib/dance/typen";
import { bengaloAt, fahnenAt, scheinOf } from "@/lib/stage/fankurve";
import { squeezePoint } from "@/lib/stage/groesse";
import type { LightFrame } from "@/lib/stage/typen";
import { useShaderArgs } from "../shader-args";
import type { Frame } from "../types";
import { BASE_Y } from "./shared";

type Props = {
  choreo: Choreography;
  colors: [string, string];
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
  /** Tiefe des Publikumsbereichs (lib/stage/groesse.ts) */
  depth: number;
  /** Anteil der Teilchen in dieser Qualitätsstufe */
  menge: number;
};

/** Deutschrock (lib/stage/fankurve.ts): Schwenkfahnen über der Menge im Refrain, Bengalos zum letzten. Je ein Zeichenaufruf. */
export function Fankurve(props: Props) {
  return (
    <>
      <Fahnen {...props} />
      {props.choreo.fankurve?.bengalo && <Bengalos {...props} />}
    </>
  );
}

const FAHNEN = 30;
const STANGE = 1.9;
const TUCH = [1.25, 0.8] as const;

/** Plätze zwischen den Leuten, mit etwas Abstand; der Laufsteg in der Mitte bleibt frei */
function fahnenPlaetze(anzahl: number, depth: number): Array<[number, number]> {
  const r = rng("fahnenmeer");
  const out: Array<[number, number]> = [];
  for (let versuch = 0; out.length < anzahl && versuch < 600; versuch++) {
    const a = (r.next() * 2 - 1) * 1.5;
    const radius = 5.9 + 6.2 * r.next();
    const [x, z] = [Math.sin(a) * radius, Math.cos(a) * radius];
    if (Math.abs(x) < 1.5 || out.some(([u, v]) => Math.hypot(u - x, v - z) < 1)) continue;
    out.push([x, z]);
  }
  return out.map(([x, z]) => squeezePoint(x, z, depth));
}

function instanziert(base: BufferGeometry, namen: readonly string[]) {
  const g = new InstancedBufferGeometry();
  for (const name of namen) g.setAttribute(name, base.getAttribute(name));
  g.setIndex(base.getIndex());
  return g;
}

function Fahnen({ choreo, colors, frameRef, lightsRef, depth, menge }: Props) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  const [a, b] = colors;
  const geometry = useMemo(() => {
    const teil = (g: BufferGeometry, id: number) => {
      g.setAttribute("aPart", new BufferAttribute(new Float32Array(g.getAttribute("position").count).fill(id), 1));
      return g;
    };
    // Tuch: x läuft vom Mast nach außen, y von der Unterkante nach oben – die Lage im Raum rechnet der Shader
    const g = instanziert(
      mergeGeometries([
        teil(new PlaneGeometry(1, 1, 14, 4).translate(0.5, 0.5, 0), 0),
        teil(new CylinderGeometry(0.014, 0.018, 1, 5).translate(0, 0.5, 0), 1),
      ])!,
      ["position", "uv", "aPart"],
    );
    const plaetze = fahnenPlaetze(Math.round(FAHNEN * Math.min(1, Math.max(0.35, menge))), depth);
    const r = rng("fahnen");
    g.setAttribute("aOrt", new InstancedBufferAttribute(Float32Array.from(plaetze.flat()), 2));
    g.setAttribute(
      "aRand",
      new InstancedBufferAttribute(Float32Array.from(plaetze.flatMap(() => [r.next(), r.next(), r.next()])), 3),
    );
    // … wer zuerst hochgeht, steht in der Reihe vorn
    g.setAttribute(
      "aRang",
      new InstancedBufferAttribute(
        Float32Array.from(plaetze, (_, i) => (i + 0.5) / plaetze.length),
        1,
      ),
    );
    g.instanceCount = plaetze.length;
    return g;
  }, [depth, menge]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(
    () => ({
      uOben: { value: 0 },
      uBeats: { value: 0 },
      uTime: { value: 0 },
      uCam: { value: new Vector3() },
      uLicht: { value: 1 },
      uSchein: { value: new Color(0, 0, 0) },
      uA: { value: new Color(a) },
      uB: { value: new Color(b) },
    }),
    [a, b],
  );
  useFrame(({ camera }) => {
    const f = frameRef.current;
    const oben = f.playing ? fahnenAt(choreo, f.t) : 0;
    if (mesh.current) mesh.current.visible = oben > 0.01;
    const u = material.current?.uniforms;
    if (oben <= 0.01 || !u) return;
    u.uOben!.value = oben;
    u.uBeats!.value = (f.t - (f.anchorMs ?? 0)) / choreo.beatMs;
    u.uTime!.value = f.t / 1000;
    (u.uCam!.value as Vector3).copy(camera.position);
    u.uLicht!.value = (0.4 + 0.45 * f.energy) * (1 - 0.8 * (lightsRef.current?.blackout ?? 0));
    const schein = scheinOf(lightsRef.current);
    (u.uSchein!.value as Color).set(schein.farbe).multiplyScalar(schein.level);
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          attribute float aPart, aRang; attribute vec2 aOrt; attribute vec3 aRand;
          uniform float uOben, uBeats, uTime; uniform vec3 uCam;
          varying vec2 vUv; varying float vFalte, vPart, vArt;
          const float PI = 3.14159265;
          void main() {
            vUv = uv; vPart = aPart; vArt = aRand.y;
            // geschwenkt in einer liegenden Acht, hin und her in vier Schlägen, jeder etwas versetzt
            float phase = PI * 0.5 * uBeats + (aRand.x - 0.5) * 1.6;
            float quer = (0.32 + 0.22 * aRand.z) * sin(phase);
            float vor = 0.16 * sin(2.0 * phase);
            vec3 stange = normalize(vec3(quer, 1.0, vor));
            // steht die Fahne nah vor der Kamera oder vor der Crew, bleibt sie unten
            float hoch = smoothstep(0.0, 1.0, clamp((uOben - aRang) * 8.0 + 0.5, 0.0, 1.0));
            hoch *= smoothstep(2.6, 4.2, distance(aOrt, uCam.xz));
            if (uCam.z > aOrt.y + 0.5) {
              float k = (uCam.z - 0.4) / (uCam.z - aOrt.y);
              vec2 trifft = uCam.xy + (vec2(aOrt.x, 1.0) - uCam.xy) * k;
              hoch *= 1.0 - smoothstep(3.0, 2.2, abs(trifft.x) - 0.6 * k) * smoothstep(-0.4, 0.2, trifft.y);
            }
            vec3 fuss = vec3(aOrt.x, ${(BASE_Y + 1.15).toFixed(2)} - 2.6 * (1.0 - hoch), aOrt.y);
            vec3 p;
            vFalte = 1.0;
            if (aPart > 0.5) {
              p = fuss + stange * position.y * ${STANGE.toFixed(2)} + vec3(position.x, 0.0, position.z);
            } else {
              // das Tuch zieht der Bewegung hinterher und dreht sich an den Umkehrpunkten um die Stange
              float w = uv.x;
              vec2 zug = normalize(vec2(-cos(phase - 0.35 * w), 0.75 * sin(phase - 0.35 * w) + 0.25));
              float welle = sin(uTime * 7.0 + aRand.x * 9.0 - w * 6.0);
              float hoehe = ${STANGE.toFixed(2)} - ${TUCH[1].toFixed(2)} * (1.0 - uv.y);
              p = fuss + stange * hoehe;
              p.xz += zug * w * ${TUCH[0].toFixed(2)} + vec2(-zug.y, zug.x) * welle * 0.09 * w;
              // ohne Fahrt sackt es ab
              p.y -= w * w * 0.28 * abs(sin(phase)) - 0.03 * w * sin(uTime * 5.0 - w * 4.0);
              vFalte = 0.82 + 0.18 * cos(uTime * 7.0 + aRand.x * 9.0 - w * 6.0);
            }
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        // Muster aus je zwei Tönen der Songfarben – keine drei Streifen, nichts, was wie eine Landes- oder Reichsflagge aussieht
        fragmentShader: /* glsl */ `
          uniform vec3 uA, uB, uSchein; uniform float uLicht;
          varying vec2 vUv; varying float vFalte, vPart, vArt;
          float stern(vec2 p) {
            // Abstand zum fünfzackigen Stern: in eine Zacke falten, dann zur geraden Kante
            float w = abs(mod(atan(p.x, p.y) + 0.6283185, 1.2566371) - 0.6283185);
            vec2 q = length(p) * vec2(cos(w), sin(w)) - vec2(0.38, 0.0);
            return dot(q, vec2(0.3090170, 0.9510565));
          }
          void main() {
            vec3 hell = mix(uA, vec3(1.0), 0.8);
            vec3 tief = uA * 0.35;
            vec2 m = (vUv - 0.5) * vec2(${(TUCH[0] / TUCH[1]).toFixed(3)}, 1.0);
            vec3 c;
            if (vArt < 0.24) c = mix(uA, tief, step(vUv.x, vUv.y));
            else if (vArt < 0.44) c = mix(uA, hell, mod(floor(vUv.x * 4.0) + floor(vUv.y * 3.0), 2.0));
            else if (vArt < 0.66) c = mix(hell, uA, step(0.0, stern(m)));
            else if (vArt < 0.84) c = mix(uA, uB, step(0.07, abs(length(m) - 0.28)));
            else c = mix(uA, hell, step(0.0, (vUv.x - 0.5) * (vUv.y - 0.5)));
            if (vPart > 0.5) c = vec3(0.5);
            c *= vFalte * (gl_FrontFacing ? 1.0 : 0.88);
            gl_FragColor = vec4(c * uLicht + (0.35 + c) * uSchein * 0.9 * vFalte, 1.0);
          }
        `,
      }),
      [uniforms],
    ),
  );
  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} visible={false}>
      <shaderMaterial ref={material} side={2} args={args} />
    </mesh>
  );
}

/** Plätze der Fackeln, von vorn nach hinten in der Menge verteilt */
const FACKELN: ReadonlyArray<[number, number]> = [
  [-4.7, 6.6],
  [4.6, 6.9],
  [-2.6, 9.6],
  [2.8, 9.3],
  [-7.2, 8.4],
  [6.9, 9.2],
  [0.9, 8.1],
  [-0.8, 11],
];
const FUNKEN = 12;
const RAUCH = 10;
/** so lange steigt eine Rauchwolke (s) */
const RAUCH_S = 5;
const RAUCH_S_TEXT = RAUCH_S.toFixed(1);
/** Höhe der hochgehaltenen Fackel (m, Bühnenraum) */
const FACKEL_Y = BASE_Y + 2.3;

function Bengalos({ choreo, frameRef, depth, menge }: Props) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const g = instanziert(new PlaneGeometry(1, 1), ["position", "uv"]);
    const r = rng("bengalo");
    const n = Math.max(3, Math.round(FACKELN.length * Math.min(1, menge)));
    const ort: number[] = [];
    const rand: number[] = [];
    // zuerst aller Rauch, dann Schein, Funken und Kern darüber
    const teil = (art: number, je: number) => {
      for (let i = 0; i < n; i++)
        for (let j = 0; j < je; j++) {
          ort.push(...squeezePoint(...FACKELN[i]!, depth), art);
          rand.push(i / n, (j + r.next()) / je, r.next(), r.next());
        }
    };
    teil(0, Math.max(5, Math.round(RAUCH * Math.min(1, menge))));
    teil(1, 1);
    teil(2, Math.max(5, Math.round(FUNKEN * Math.min(1, menge))));
    teil(3, 1);
    g.setAttribute("aOrt", new InstancedBufferAttribute(Float32Array.from(ort), 3));
    g.setAttribute("aRand", new InstancedBufferAttribute(Float32Array.from(rand), 4));
    g.instanceCount = ort.length / 3;
    return g;
  }, [depth, menge]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(() => ({ uZeit: { value: 0 }, uDauer: { value: 1 }, uHell: { value: 0 }, uBeats: { value: 0 } }), []);
  useFrame(() => {
    const f = frameRef.current;
    const k = choreo.fankurve?.bengalo;
    const an = !!k && f.playing && f.t > k.startMs && f.t < k.endMs + RAUCH_S * 1000;
    if (mesh.current) mesh.current.visible = an;
    const u = material.current?.uniforms;
    if (!an || !u) return;
    u.uZeit!.value = (f.t - k.startMs) / 1000;
    u.uDauer!.value = (k.endMs - k.startMs) / 1000;
    u.uHell!.value = bengaloAt(choreo, f.t);
    u.uBeats!.value = (f.t - (f.anchorMs ?? 0)) / choreo.beatMs;
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 aOrt; attribute vec4 aRand;
          uniform float uZeit, uDauer, uHell, uBeats;
          varying vec2 vUv; varying vec4 vFarbe; varying float vArt, vSaat;
          void main() {
            vUv = uv - 0.5; vArt = aOrt.z; vSaat = aRand.z * 17.0 + aRand.y * 5.0;
            // jede Fackel zündet etwas später als die vorige
            float zeit = uZeit - aRand.x * 1.4;
            float an = smoothstep(0.0, 0.25, zeit) * uHell;
            vec3 hand = vec3(aOrt.x + 0.16 * sin(1.5707963 * uBeats + aRand.x * 9.0), ${FACKEL_Y.toFixed(2)}, aOrt.y);
            vec3 mitte = hand;
            float gross = 0.0;
            vFarbe = vec4(0.0);
            if (vArt < 0.5) {
              // Rauch: steigt auf, treibt zur Seite und wird dabei breiter; nah an der Flamme leuchtet er rot
              float alter = fract(uZeit / ${RAUCH_S_TEXT} + aRand.y);
              float geboren = zeit - alter * ${RAUCH_S_TEXT};
              float lebt = step(0.0, geboren) * step(geboren, uDauer - 1.0);
              mitte = vec3(aOrt.x, hand.y, aOrt.y)
                + vec3((aRand.z - 0.35) * 1.5 * alter, 0.15 + 2.7 * pow(max(alter, 0.0), 0.8), (aRand.w - 0.5) * 1.1 * alter);
              gross = 0.35 + 1.75 * alter;
              float deckt = lebt * smoothstep(0.0, 0.08, alter) * smoothstep(1.0, 0.45, alter) * 0.42;
              float glut = exp(-alter * 3.2) * uHell;
              vFarbe = vec4(mix(vec3(0.16, 0.09, 0.09), vec3(1.0, 0.16, 0.08), clamp(glut + 0.18 * uHell, 0.0, 1.0)), deckt);
            } else if (vArt < 1.5) {
              gross = 4.2;
              vFarbe = vec4(1.0, 0.12, 0.06, 0.0) * 0.8 * an;
            } else if (vArt < 2.5) {
              // Funken tropfen herunter
              float alter = fract(uZeit * (0.9 + 0.5 * aRand.w) + aRand.y);
              float weg = 6.2831853 * aRand.z;
              mitte += vec3(cos(weg) * 0.3 * alter, 0.18 * alter - 0.75 * alter * alter, sin(weg) * 0.3 * alter);
              gross = 0.075 * (1.0 - 0.5 * alter);
              vFarbe = vec4(1.0, 0.55, 0.3, 0.0) * 2.2 * (1.0 - alter) * an;
            } else {
              gross = 0.75;
              vFarbe = vec4(1.0, 0.32, 0.22, 0.0) * 2.4 * an;
            }
            vec4 auge = viewMatrix * vec4(mitte, 1.0);
            // nah an der Kamera füllte der Rauch das Bild
            vFarbe *= smoothstep(1.6, 3.4, -auge.z);
            auge.xy += position.xy * gross;
            gl_Position = projectionMatrix * auge;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv; varying vec4 vFarbe; varying float vArt, vSaat;
          void main() {
            float d = length(vUv) * 2.0;
            if (d > 1.0) discard;
            if (vArt < 0.5) {
              float wolke = 0.72 + 0.28 * sin(vUv.x * 9.0 + vSaat) * sin(vUv.y * 8.0 + vSaat * 1.7);
              float a = vFarbe.a * smoothstep(1.0, 0.15, d) * wolke;
              gl_FragColor = vec4(vFarbe.rgb * a, a);
              return;
            }
            float rand = 1.0 - d;
            float hell = vArt < 1.5 ? rand * rand * rand : vArt < 2.5 ? rand : rand * rand;
            vec3 c = vFarbe.rgb * hell;
            // Kern: weißglühend
            if (vArt > 2.5) c += vec3(1.0, 0.85, 0.75) * vFarbe.r * smoothstep(0.38, 0.05, d);
            gl_FragColor = vec4(c, 0.0);
          }
        `,
      }),
      [uniforms],
    ),
  );
  return (
    <mesh ref={mesh} geometry={geometry} frustumCulled={false} visible={false} renderOrder={3}>
      <shaderMaterial
        ref={material}
        args={args}
        transparent
        depthWrite={false}
        toneMapped={false}
        // Rauch deckt, Licht kommt dazu: beides in einem Zeichenaufruf (Farbe schon mit der Deckkraft malgenommen)
        blending={CustomBlending}
        blendEquation={AddEquation}
        blendSrc={OneFactor}
        blendDst={OneMinusSrcAlphaFactor}
      />
    </mesh>
  );
}
