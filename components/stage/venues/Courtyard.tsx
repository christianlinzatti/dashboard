"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, type Group, type ShaderMaterial, SRGBColorSpace } from "three";
import { rng } from "@/lib/dance/rng";
import { useSongContext } from "@/lib/song-context/store";
import type { DayPhase } from "@/lib/stage/daylight";
import { graffitiWort, hydraulikAt } from "@/lib/stage/hinterhof";
import { fensterAt } from "@/lib/stage/signature";
import { TRUSS_Y, TRUSS_Z } from "../layout";
import { useShaderArgs } from "../shader-args";
import { Instances, mat, songSeconds, type VenueProps } from "./shared";

/** Plattenbauten ringsum: Mitte, Breite × Höhe × Tiefe. Hinter der Menge weit genug weg für den Drohnenflug zum Songstart. */
const HAEUSER = (
  [
    // hinter der Bühne
    [-9.5, -15, 13, 13.2, 6],
    [4, -19, 13, 21, 6],
    [16.5, -14, 11, 15.8, 6],
    // links und rechts
    [-23, 2, 6, 18.4, 19],
    [23.5, 5, 6, 13.2, 20],
    // hinter der Menge
    [-10, 31, 19, 15.8, 6],
    [11, 32, 19, 21, 6],
  ] as const
).map(([x, z, w, h, d]) => mat({ p: [x, h / 2 - 0.26, z], s: [w, h, d] }));

/** Container links und rechts neben der LED-Wand (darauf parken die Lowrider), weiter außen je zwei übereinander */
const CONTAINER_W = 4.6;
const CONTAINER_H = 1.9;
const CONTAINER_Y = CONTAINER_H / 2 - 0.26;
const CONTAINER = [
  { p: [-5.8, CONTAINER_Y, TRUSS_Z - 0.75], r: [0, 0.12, 0], farbe: "#7d2f22" },
  { p: [5.8, CONTAINER_Y, TRUSS_Z - 0.75], r: [0, -0.12, 0], farbe: "#23495c" },
  { p: [-9.9, CONTAINER_Y, -1.9], r: [0, 0.6, 0], farbe: "#2f5a3c" },
  { p: [-9.7, CONTAINER_Y + CONTAINER_H, -2], r: [0, 0.5, 0], farbe: "#8a5a1c" },
  { p: [9.9, CONTAINER_Y, -1.9], r: [0, -0.6, 0], farbe: "#8a5a1c" },
  { p: [9.7, CONTAINER_Y + CONTAINER_H, -2], r: [0, -0.5, 0], farbe: "#7d2f22" },
] as const;
const CONTAINER_TIEFE = 1.9;
const containerMatrices = CONTAINER.map((c) => mat(c, { s: [CONTAINER_W, CONTAINER_H - 0.04, CONTAINER_TIEFE] }));
/** Graffiti auf den beiden Containern neben der LED-Wand */
const GRAFFITI = [0, 1].map((k) => mat(CONTAINER[k]!, { p: [0, 0, CONTAINER_TIEFE / 2 + 0.01] }));
const containerFarben = CONTAINER.map((c) => new Color(c.farbe));

/** Laternen, Traverse, Dachantennen: alles dünne Stahlkästen in einem Zeichenaufruf */
const LATERNEN = [
  [-9.6, 3.2],
  [9.6, 3.2],
] as const;
const stahlMatrices = [
  mat({ p: [0, TRUSS_Y, TRUSS_Z], s: [11, 0.18, 0.18] }),
  ...[-3.46, 3.46].map((x) => mat({ p: [x, TRUSS_Y / 2, TRUSS_Z], s: [0.16, TRUSS_Y + 0.3, 0.16] })),
  ...LATERNEN.flatMap(([x, z]) => [
    mat({ p: [x, 2.6, z], s: [0.12, 5.8, 0.12] }),
    mat({ p: [x - Math.sign(x) * 0.6, 5.5, z], s: [1.3, 0.09, 0.09] }),
  ]),
  ...[
    [-12, 13.2, -13],
    [-7, 13.2, -14],
    [2, 21, -17],
    [15, 15.8, -12.5],
  ].flatMap(([x, y, z]) => [
    mat({ p: [x!, y! + 0.8, z!], s: [0.08, 2.4, 0.08] }),
    mat({ p: [x!, y! + 1.6, z!], s: [1.1, 0.07, 0.07] }),
  ]),
];
const lampenMatrices = LATERNEN.map(([x, z]) => mat({ p: [x - Math.sign(x) * 1.15, 5.43, z], s: [0.5, 0.1, 0.22] }));

/** Zwei Lowrider auf den Containern, schräg zum Publikum; je Wagen ein Zeichenaufruf für die Kästen */
const WAGEN = [
  { p: [-5.85, CONTAINER_H, TRUSS_Z - 0.75], r: [0, 1.05, 0], farbe: "#6a22d0" },
  { p: [5.85, CONTAINER_H, TRUSS_Z - 0.75], r: [0, -1.05, 0], farbe: "#c8203c" },
] as const;
const raeder = WAGEN.flatMap((w) =>
  [-1, 1].flatMap((s) => [-1.05, 1.05].map((z) => mat(w, { p: [s * 0.62, 0.02, z], r: [0, 0, Math.PI / 2] }))),
);
/** Aufbau (Farbe des Wagens), dann Scheiben, Stoßstangen und Grill */
const KASTEN = [
  { p: [0, 0.27, 0], s: [1.42, 0.34, 3.5] },
  { p: [0, 0.6, -0.28], s: [1.18, 0.34, 1.6], farbe: "#0c0f16" },
  { p: [0, 0.79, -0.28], s: [1.2, 0.05, 1.45] },
  { p: [0, 0.18, 1.78], s: [1.46, 0.12, 0.1], farbe: "#c9ced8" },
  { p: [0, 0.18, -1.78], s: [1.46, 0.12, 0.1], farbe: "#c9ced8" },
  { p: [0, 0.33, 1.76], s: [0.7, 0.14, 0.04], farbe: "#9aa0ad" },
] as const;
const kastenMatrices = KASTEN.map((k) => mat(k));
/** Scheinwerfer und Unterbodenlicht */
const scheinwerfer = [-0.52, 0.52].map((x) => mat({ p: [x, 0.33, 1.77], s: [0.26, 0.14, 0.04] }));

/**
 * Graffiti auf einem Container: das Wort in dicken, verrückten Buchstaben mit Schatten, Kontur, Glanz und Farbnasen –
 * in den Farben des Covers.
 */
function graffiti(wort: string, farben: readonly [string, string], seed: string) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 448;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  const text = graffitiWort(wort).toUpperCase();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const schrift = (px: number) => `italic 900 ${px}px "Arial Black", Impact, system-ui, sans-serif`;
  g.font = schrift(300);
  const px = Math.min(300, (300 * 860) / Math.max(1, g.measureText(text).width));
  // Wolke dahinter
  g.globalAlpha = 0.8;
  g.fillStyle = farben[1];
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    g.arc(110 + (i / 25) * 804, 224 + (r.next() - 0.5) * 150, 45 + r.next() * 55, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.font = schrift(px);
  const breiten = [...text].map((b) => g.measureText(b).width * 0.94);
  let x = 512 - breiten.reduce((a, b) => a + b, 0) / 2;
  const fuellung = g.createLinearGradient(0, -px * 0.45, 0, px * 0.45);
  fuellung.addColorStop(0, "#ffffff");
  fuellung.addColorStop(0.45, farben[0]);
  fuellung.addColorStop(1, new Color(farben[0]).multiplyScalar(0.45).getStyle());
  [...text].forEach((b, i) => {
    g.save();
    g.translate(x + breiten[i]! / 2, 224 + (r.next() - 0.5) * px * 0.16);
    g.rotate((r.next() - 0.5) * 0.24);
    g.scale(1, 1.12 + r.next() * 0.2);
    // Schlagschatten, schwarze Kontur, Füllung, Glanzlicht
    g.fillStyle = "#08080c";
    for (let k = 14; k > 0; k -= 2) g.fillText(b, k, k);
    g.strokeStyle = "#08080c";
    g.lineWidth = px * 0.1;
    g.strokeText(b, 0, 0);
    g.fillStyle = fuellung;
    g.fillText(b, 0, 0);
    g.restore();
    // Farbnase
    if (r.next() < 0.45) {
      g.fillStyle = farben[0];
      g.fillRect(x + breiten[i]! * 0.5, 224 + px * 0.4, 5, 24 + r.next() * 60);
    }
    x += breiten[i]!;
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Wellblech: senkrechte Rippen und Kratzer, gefärbt über die Farbe je Container */
function wellblech() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d")!;
  const r = rng("container");
  for (let i = 0; i < 512; i++) {
    const v = 170 + 60 * Math.sin((i / 512) * Math.PI * 2 * 22);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(i, 0, 1, 128);
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(60,34,20,${0.1 + r.next() * 0.25})`;
    g.fillRect(r.next() * 512, r.next() * 128, 2 + r.next() * 10, 1 + r.next() * 5);
  }
  g.fillStyle = "rgba(0,0,0,0.45)";
  for (const y of [0, 121]) g.fillRect(0, y, 512, 7);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/**
 * Hinterhof: Bühne zwischen Plattenbauten, in deren Fenstern Licht brennt und Nachbarn mitwippen. Neben der LED-Wand
 * stehen Container mit dem Namen des Künstlers als Graffiti, darauf zwei Lowrider, die im Refrain hüpfen.
 * Signature-Moment „Fensterlicht“ (lib/stage/signature.ts): die Fenster gehen aus und werden beim Einsatz zum Equalizer.
 */
export function Courtyard({
  accent,
  second,
  lightsRef,
  beatMs,
  daylight,
}: VenueProps & { second: string; beatMs: number; daylight?: DayPhase }) {
  const name = useSongContext((s) => s.song?.artists[0]?.name ?? "Sonic");
  const titel = useSongContext((s) => s.song?.track.title ?? "Stage");
  const blech = useMemo(() => wellblech(), []);
  const bilder = useMemo(
    () => [graffiti(name, [accent, second], `graffiti-${name}`), graffiti(titel, [second, accent], `graffiti-${titel}`)],
    [name, titel, accent, second],
  );
  useEffect(() => () => blech.dispose(), [blech]);
  useEffect(() => () => bilder.forEach((t) => t.dispose()), [bilder]);

  const fassade = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPuls: { value: 0 },
      uDunkel: { value: 0 },
      uEq: { value: 0 },
      uTag: { value: daylight === "tag" ? 1 : daylight === "daemmerung" ? 0.25 : 0 },
      uA: { value: new Color(accent) },
      uB: { value: new Color(second) },
    }),
    [accent, second, daylight],
  );
  const args = useShaderArgs({ uniforms, vertexShader: fassadeVertex, fragmentShader: fassadeFragment });
  const wagen = useRef<Array<Group | null>>([]);
  useFrame(() => {
    const l = lightsRef.current;
    const puls = l?.signal.pulse ?? 0;
    const u = fassade.current?.uniforms;
    if (u) {
      const f = fensterAt(l?.signature ?? null, beatMs);
      u.uTime!.value = songSeconds();
      u.uPuls!.value = puls;
      u.uDunkel!.value = f.dunkel;
      u.uEq!.value = f.equalizer;
    }
    WAGEN.forEach((_, i) => {
      const g = wagen.current[i];
      if (!g) return;
      const h = hydraulikAt(l, i);
      g.position.y = h.y;
      g.rotation.x = -h.kipp;
    });
  });

  return (
    <group>
      <Instances matrices={HAEUSER}>
        <boxGeometry args={[1, 1, 1]} />
        <shaderMaterial ref={fassade} args={args} />
      </Instances>
      <Instances matrices={containerMatrices} colors={containerFarben}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={blech} roughness={0.7} metalness={0.25} />
      </Instances>
      {bilder.map((bild, i) => (
        <mesh key={i} matrixAutoUpdate={false} matrix={GRAFFITI[i]}>
          <planeGeometry args={[CONTAINER_W * 0.96, CONTAINER_H * 0.92]} />
          <meshStandardMaterial
            map={bild}
            emissiveMap={bild}
            emissive="#ffffff"
            emissiveIntensity={0.3}
            transparent
            depthWrite={false}
            roughness={0.85}
          />
        </mesh>
      ))}
      <Instances matrices={stahlMatrices}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#2a2a33" metalness={0.8} roughness={0.35} />
      </Instances>
      <Instances matrices={lampenMatrices}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffc37a" toneMapped={false} />
      </Instances>
      <Instances matrices={raeder}>
        <cylinderGeometry args={[0.27, 0.27, 0.2, 16]} />
        <meshStandardMaterial color="#15151a" roughness={0.6} metalness={0.3} />
      </Instances>
      {WAGEN.map((w, i) => (
        <group key={i} position={w.p} rotation={w.r}>
          <group ref={(g) => void (wagen.current[i] = g)}>
            <Instances matrices={kastenMatrices} colors={WAGEN_FARBEN[i]}>
              <boxGeometry args={[1, 1, 1]} />
              <meshStandardMaterial roughness={0.25} metalness={0.55} />
            </Instances>
            <Instances matrices={scheinwerfer}>
              <boxGeometry args={[1, 1, 1]} />
              <meshBasicMaterial color="#fff3d0" toneMapped={false} />
            </Instances>
          </group>
        </group>
      ))}
    </group>
  );
}

const WAGEN_FARBEN = WAGEN.map((w) => KASTEN.map((k) => new Color("farbe" in k ? k.farbe : w.farbe)));

const fassadeVertex = /* glsl */ `
  varying vec3 vP; flat varying vec3 vN; flat varying vec3 vS; flat varying float vSeed;
  void main() {
    vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vP = position * vS + vec3(0.0, vS.y * 0.5, 0.0);
    vN = normal;
    vSeed = fract(dot(instanceMatrix[3].xz, vec2(0.137, 0.291)));
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

/**
 * Fassade eines Plattenbaus: Platten mit Fugen, je Zelle ein Fenster (2,2 × 2,6 m), manche Spalten mit Balkonen. In den
 * hellen Fenstern steht ab und zu jemand und wippt mit.
 */
const fassadeFragment = /* glsl */ `
  uniform float uTime, uPuls, uDunkel, uEq, uTag; uniform vec3 uA, uB;
  varying vec3 vP; flat varying vec3 vN; flat varying vec3 vS; flat varying float vSeed;
  float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vSeed * 91.7) * 43758.5453); }
  // weiches Rechteck, aus der Ferne ohne Flimmern
  float rect(vec2 p, vec2 a, vec2 b, vec2 w) {
    vec2 e = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p));
    return e.x * e.y;
  }
  void main() {
    vec3 putz = mix(vec3(0.075, 0.075, 0.095), vec3(0.42, 0.41, 0.4), uTag) * (0.85 + 0.3 * vSeed);
    if (abs(vN.y) > 0.5) { gl_FragColor = vec4(putz * 0.6, 1.0); return; }
    float quer = abs(vN.x) > 0.5 ? vP.z + vS.z * 0.5 : vP.x + vS.x * 0.5;
    float breite = abs(vN.x) > 0.5 ? vS.z : vS.x;
    float spalten = floor(breite / 2.2 + 0.5);
    float etagen = floor(vS.y / 2.6 + 0.01);
    vec2 g = vec2(quer / breite * spalten, vP.y / 2.6);
    vec2 id = floor(g); vec2 f = fract(g);
    vec2 w = clamp(fwidth(g), 0.001, 0.4);
    float flaeche = vN.x * 3.0 + vN.z;
    float z = h1(id + flaeche * 17.0);
    float balkon = step(0.62, h1(vec2(id.x, 40.0 + flaeche)));
    // Platten: jede etwas anders, dunkle Fugen
    vec3 c = putz * (0.86 + 0.2 * h1(id + 7.3));
    c *= 1.0 - 0.45 * (1.0 - rect(f, vec2(0.02), vec2(0.98), w));
    // unten fällt das Licht der Bühne auf die Fassaden
    c += uA * (0.05 + 0.05 * uPuls) * exp(-vP.y * 0.16) * (1.0 - uTag);
    if (vP.y < vS.y - 0.3 && id.y < etagen) {
      float fenster = rect(f, mix(vec2(0.24, 0.32), vec2(0.14, 0.2), balkon), mix(vec2(0.76, 0.8), vec2(0.86, 0.86), balkon), w);
      float sprosse = 1.0 - rect(f, vec2(0.485, 0.0), vec2(0.515, 1.0), w);
      // wer zu Hause ist; vor dem Einsatz geht ein Licht nach dem anderen aus
      float an = step(z, 0.46) * step(uDunkel, h1(id + 3.1) * 0.98 + 0.01);
      vec3 licht = mix(vec3(1.0, 0.72, 0.38), vec3(0.78, 0.86, 1.0), step(0.78, h1(id + 5.7)));
      // Fernseher: blaues, langsames Flackern
      float tv = step(0.9, h1(id + 9.2));
      licht = mix(licht, vec3(0.35, 0.5, 1.0) * (0.75 + 0.25 * sin(uTime * 2.3 + z * 40.0)), tv);
      float hell = an * (0.5 + 0.5 * h1(id + 1.9));
      // Nachbar am Fenster: Kopf und Schultern, wippt im Takt
      float da = step(h1(id + 12.4), 0.35);
      vec2 q = (f - vec2(0.36 + 0.28 * h1(id + 2.2), 0.47 + 0.02 * uPuls)) * vec2(2.2, 2.6);
      float mensch = max(1.0 - smoothstep(0.14, 0.17, length(q)), rect(q, vec2(-0.27, -1.0), vec2(0.27, -0.17), vec2(0.03)));
      licht *= 1.0 - 0.9 * da * mensch;
      // Equalizer: je Spalte ein Balken aus Fenstern
      float welle = 0.5 + 0.3 * sin(id.x * 1.9 + uTime * 2.6 + vSeed * 20.0) + 0.2 * sin(id.x * 0.7 - uTime * 1.7);
      float hoehe = etagen * clamp(0.18 + welle * (0.45 + 0.45 * uPuls), 0.0, 1.0);
      float balken = smoothstep(-0.4, 0.4, hoehe - id.y);
      vec3 eq = mix(uA, uB, id.y / max(etagen - 1.0, 1.0)) * (0.06 + 1.5 * balken);
      vec3 innen = mix(vec3(0.012, 0.015, 0.03), licht, hell);
      innen = mix(innen, mix(vec3(0.16, 0.22, 0.3), innen, 0.15), uTag);
      innen = mix(innen, eq * (1.0 - 0.75 * da * mensch), uEq);
      c = mix(c, innen, fenster * sprosse);
      // Balkonbrüstung, farbig abgesetzt
      float br = balkon * rect(f, vec2(0.06, 0.02), vec2(0.94, 0.34), w);
      vec3 farbig = mix(vec3(0.32, 0.2, 0.12), vec3(0.12, 0.24, 0.3), step(0.5, vSeed)) * mix(0.45, 1.5, uTag);
      c = mix(c, farbig * (1.0 + 0.4 * uPuls * exp(-vP.y * 0.2)), br);
    }
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
