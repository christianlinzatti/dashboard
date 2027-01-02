"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  Vector3,
  type Mesh,
  type ShaderMaterial,
} from "three";
import type { Choreography } from "@/lib/dance/typen";
import { lichtTempo } from "@/lib/stage/licht-tempo";
import { LASERFIGUREN } from "@/lib/stage/laser-show";
import { raveAt } from "@/lib/stage/rave";
import { useShaderArgs } from "../shader-args";
import { TRUSS_Z } from "../layout";
import type { Frame } from "../types";
import { Laserfiguren } from "./Laserfiguren";
import { SATT } from "../satt";

type Props = {
  choreo: Choreography;
  /** Akzentfarbe des Covers */
  farbe: string;
  /** zweite Farbe des Covers, für die andere Hälfte der Laser */
  farbe2: string;
  frameRef: React.RefObject<Frame>;
  /** Tiefe des Publikumsbereichs (lib/stage/groesse.ts) */
  depth: number;
};

/** Techno (lib/stage/rave.ts): Laserdecke über der Menge vor dem Drop, danach Lichttunnel und Laserfigur. Je ein Zeichenaufruf, nur solange sie leuchten. */
export function Rave(props: Props) {
  return (
    <>
      <Laserdecke {...props} />
      <Lichttunnel {...props} />
      <Laserfiguren choreo={props.choreo} farben={[props.farbe, props.farbe2]} frameRef={props.frameRef} />
    </>
  );
}

/** Quelle des Fächers hinter der Band, knapp unter der Traverse */
const QUELLE_Y = 3.5;
const REICHWEITE = 21;
/** halber Öffnungswinkel (rad) */
const FAECHER = 0.95;

function Laserdecke({ choreo, farbe, frameRef }: Props) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uHell: { value: 0 },
      uNeigung: { value: 0 },
      uFigur: { value: 0 },
      uTime: { value: 0 },
      uCam: { value: new Vector3() },
      uA: { value: new Color(farbe) },
    }),
    [farbe],
  );
  useFrame(({ camera }) => {
    const f = frameRef.current;
    const stand = f.playing ? raveAt(choreo, f.t) : null;
    // manchmal kommen stattdessen die Leuchtstäbe herunter (lib/stage/lichtdecke.ts)
    const hell = stand && !stand.staebe ? stand.decke : 0;
    if (mesh.current) mesh.current.visible = hell > 0.01;
    const u = material.current?.uniforms;
    if (!stand || hell <= 0.01 || !u) return;
    u.uHell!.value = hell;
    // von knapp über den Köpfen bis unters Dach
    u.uNeigung!.value = -0.2 + 0.24 * stand.hoehe;
    u.uFigur!.value = LASERFIGUREN.indexOf(stand.figur);
    u.uTime!.value = f.t / 1000;
    (u.uCam!.value as Vector3).copy(camera.position);
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          uniform float uNeigung, uFigur, uTime;
          varying vec3 vOrt; varying vec2 vFach, vSteig; varying float vKamm;
          void main() {
            float w = (uv.x * 2.0 - 1.0) * ${FAECHER.toFixed(2)};
            float r = uv.y * ${REICHWEITE.toFixed(1)};
            vFach = vec2(w, uv.y);
            float z = cos(w) * r;
            // Welle: je nach Richtung zeigen die Strahlen höher oder tiefer, die Falten wandern zur Seite
            float falte = w * 11.0 + uTime * 1.5;
            float welle = uFigur == 1.0 ? 1.0 : 0.0;
            float neigung = uNeigung + welle * (0.05 - 0.2 * uNeigung + 0.065 * sin(falte));
            vKamm = welle > 0.0 ? 0.5 + 0.5 * sin(falte) : 0.5;
            vSteig = vec2(welle * 0.065 * 11.0 * cos(falte), neigung);
            vOrt = vec3(sin(w) * r, ${QUELLE_Y.toFixed(2)} + neigung * z, ${(TRUSS_Z + 0.2).toFixed(2)} + z);
            gl_Position = projectionMatrix * viewMatrix * vec4(vOrt, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `${SATT}
          uniform float uHell, uTime, uFigur; uniform vec3 uCam, uA;
          varying vec3 vOrt; varying vec2 vFach, vSteig; varying float vKamm;
          // Strahlen aus einer Ecke der Traverse als feine Linien in der Lichtebene
          float linien(float x, float dreh) {
            float w = atan(vOrt.x - x, vOrt.z - ${(TRUSS_Z - 1.5).toFixed(2)}) * 9.0 + dreh;
            float ab = abs(fract(w) - 0.5);
            float fein = min(fwidth(w), 0.5);
            return smoothstep(0.07 + fein, 0.0, 0.5 - ab) + 0.35 * smoothstep(0.35, 0.0, 0.5 - ab);
          }
          void main() {
            // Nebel, der durch die Lichtebene zieht: Schlieren aus ineinander gezogenen Wellen
            vec2 q = vOrt.xz * 0.42 + vec2(0.05, -0.16) * uTime;
            q += 0.9 * sin(q.yx * 1.3 + uTime * 0.21);
            q += 0.55 * sin(q.yx * 2.7 - uTime * 0.27 + 1.7);
            q += 0.28 * sin(q.yx * 5.1 + uTime * 0.34 + 4.1);
            float schlieren = 0.5 + 0.5 * sin(q.x * 2.1 + 1.2 * sin(q.y * 1.7));
            schlieren = schlieren * schlieren * (0.55 + 0.45 * sin(q.y * 3.3 + q.x));
            float strahlen = 0.82 + 0.18 * sin(vFach.x * 95.0);
            // flach von der Seite gesehen leuchtet die Ebene stärker
            vec3 blick = uCam - vOrt;
            float weit = length(blick);
            float flach = abs(dot(blick / weit, normalize(vec3(-vSteig.x, 1.0, -vSteig.y))));
            float dichte = min(1.8, 0.5 / max(flach, 0.12));
            float rand = smoothstep(0.0, 0.03, ${FAECHER.toFixed(2)} - abs(vFach.x));
            float fern = smoothstep(1.0, 0.45, vFach.y) * smoothstep(0.0, 0.06, vFach.y);
            // dicht vor der Kamera füllte sie das Bild
            float nah = smoothstep(0.5, 3.0, weit);
            vec3 farbe = satt(uA);
            float flaeche = (0.1 + 1.1 * max(schlieren, 0.0)) * strahlen;
            // die Kämme der Welle leuchten, die Täler bleiben dunkel
            if (uFigur == 1.0) flaeche = (0.25 + flaeche) * (0.18 + 1.5 * vKamm * vKamm * vKamm);
            if (uFigur == 2.0)
              flaeche = 0.12 * flaeche + (0.55 + 0.6 * max(schlieren, 0.0)) * (linien(-5.0, uTime * 0.22) + linien(5.0, -uTime * 0.22));
            float hell = flaeche * dichte * rand * fern * nah * uHell;
            gl_FragColor = vec4(farbe * hell * 0.62, 1.0);
          }
        `,
      }),
      [uniforms],
    ),
  );
  return (
    <mesh ref={mesh} frustumCulled={false} visible={false} renderOrder={3}>
      <planeGeometry args={[1, 1, 128, 1]} />
      <shaderMaterial ref={material} side={2} transparent depthWrite={false} blending={AdditiveBlending} args={args} />
    </mesh>
  );
}

/** Tore des Tunnels: das erste hinter der Crew, das letzte hinter der Menge */
const TORE = 7;

function Lichttunnel({ choreo, farbe, frameRef, depth }: Props) {
  const mesh = useRef<Mesh>(null);
  const material = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const base = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    for (const name of ["position", "uv"]) g.setAttribute(name, base.getAttribute(name));
    g.setIndex(base.getIndex());
    const von: number[] = [];
    const bis: number[] = [];
    const tor: number[] = [];
    for (let i = 0; i < TORE; i++) {
      const u = i / (TORE - 1);
      const z = -1.9 + u * (6.9 + 9 * depth);
      const x = 3.7 + 1.1 * u;
      const [unten, oben] = [0.35 + 0.9 * u, 3.9 + 0.5 * u];
      // zwei Pfosten und der Balken, mit Luft an den Ecken
      von.push(-x, unten, z, x, unten, z, -x + 0.25, oben + 0.15, z);
      bis.push(-x, oben, z, x, oben, z, x - 0.25, oben + 0.15, z);
      tor.push(i, i, i);
    }
    g.setAttribute("aVon", new InstancedBufferAttribute(Float32Array.from(von), 3));
    g.setAttribute("aBis", new InstancedBufferAttribute(Float32Array.from(bis), 3));
    g.setAttribute("aTor", new InstancedBufferAttribute(Float32Array.from(tor), 1));
    g.instanceCount = tor.length;
    return g;
  }, [depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(
    () => ({
      uHell: { value: 0 },
      uSchlag: { value: 0 },
      uCam: { value: new Vector3() },
      uA: { value: new Color(farbe) },
    }),
    [farbe],
  );
  useFrame(({ camera }) => {
    const f = frameRef.current;
    const stand = f.playing ? raveAt(choreo, f.t, f.dropMs) : null;
    const hell = stand?.tunnel ?? 0;
    if (mesh.current) mesh.current.visible = hell > 0.01;
    const u = material.current?.uniforms;
    if (!stand || hell <= 0.01 || !u) return;
    u.uHell!.value = hell;
    // Schläge im Raster des Songs, ab dem Drop gezählt
    const ab = Math.round((stand.abMs - (f.anchorMs ?? 0)) / choreo.beatMs);
    // über 168 BPM nur jeder zweite Schlag: sonst leuchtete ein Tor öfter als drei Mal je Sekunde auf
    u.uSchlag!.value = Math.max(0, (f.t - (f.anchorMs ?? 0)) / choreo.beatMs - ab) * lichtTempo(choreo);
    (u.uCam!.value as Vector3).copy(camera.position);
  });
  const args = useShaderArgs(
    useMemo(
      () => ({
        uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 aVon, aBis; attribute float aTor;
          uniform float uHell, uSchlag; uniform vec3 uCam;
          varying vec2 vUv; varying float vHell, vWeiss, vLang;
          void main() {
            vUv = uv;
            // zwei Takte läuft das Licht mit jedem Schlag von der Bühne durch die Menge, zwei Takte wechseln sich die Tore ab
            float lauf = fract(uSchlag - 0.8 * aTor / ${TORE.toFixed(1)});
            float an = pow(1.0 - lauf, 2.6);
            float wechsel = pow(1.0 - fract(uSchlag), 1.4) * step(0.5, mod(aTor + floor(uSchlag), 2.0));
            float muster = mod(uSchlag, 16.0) < 8.0 ? an : wechsel;
            // zum Drop selbst alle Tore auf einmal
            float drop = uSchlag < 1.0 ? pow(1.0 - uSchlag, 1.5) : 0.0;
            vHell = max(0.07, max(muster, drop)) * uHell;
            vWeiss = max(drop, muster);
            vec3 weg = aBis - aVon;
            vec3 p = mix(aVon, aBis, uv.y);
            float weit = distance(uCam, p);
            vec3 quer = normalize(cross(weg, uCam - p));
            vLang = length(weg);
            p += quer * (uv.x - 0.5) * 0.5;
            // dicht vor der Kamera aus, in der Ferne etwas schwächer
            vHell *= smoothstep(0.8, 2.4, weit) * (1.0 - 0.45 * smoothstep(9.0, 26.0, weit));
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `${SATT}
          uniform vec3 uA;
          varying vec2 vUv; varying float vHell, vWeiss, vLang;
          void main() {
            float quer = abs(vUv.x - 0.5) * 2.0;
            float ende = smoothstep(0.0, 0.12, min(vUv.y, 1.0 - vUv.y) * vLang);
            float kern = smoothstep(0.13, 0.07, quer);
            float schein = 1.0 - quer;
            schein = schein * schein * schein * 0.42;
            vec3 farbe = satt(uA);
            vec3 c = farbe * schein + mix(farbe, vec3(1.0), 0.35 + 0.5 * vWeiss) * kern;
            gl_FragColor = vec4(c * vHell * ende, 1.0);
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
