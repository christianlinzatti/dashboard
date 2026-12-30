"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DoubleSide,
  type Group,
  type Points,
  type ShaderMaterial,
  SRGBColorSpace,
} from "three";
import { rng } from "@/lib/dance/rng";
import { useSongContext } from "@/lib/song-context/store";
import type { Choreography } from "@/lib/dance/typen";
import type { DayPhase } from "@/lib/stage/daylight";
import { graffitiWort } from "@/lib/stage/hinterhof";
import { eisenAt } from "@/lib/stage/signature";
import { refrainLaserAt } from "@/lib/stage/refrain-laser";
import {
  flaechenVon,
  GLUT_FARBEN,
  lichtFuerLaser,
  MAX_FLAECHEN,
  ZECHENSTRAHLEN,
  zechenstrahlenAt,
} from "@/lib/stage/zechen-laser";
import { TRUSS_Y, TRUSS_Z } from "../layout";
import { Laserflaechen } from "../Laserflaechen";
import { Laserstrahlen, schlaegeSeit } from "../Laserstrahlen";
import type { Frame } from "../types";
import { useShaderArgs } from "../shader-args";
import { Instances, mat, songSeconds, type VenueProps } from "./shared";

/** Backsteinhallen: Mitte, Breite × Höhe × Tiefe. Hinter der Menge weit genug weg für den Drohnenflug zum Songstart. */
const HALLEN = (
  [
    // links und rechts der LED-Wand
    [-8.2, -6.6, 9, 6.6, 4],
    [8.2, -6.6, 9, 6.6, 4],
    // dahinter und außen
    [0, -17, 16, 10, 6],
    [-22, 2, 6, 8.5, 20],
    [22.5, 4, 6, 10, 20],
    // hinter der Menge
    [-9, 31, 20, 9, 6],
    [12, 32, 18, 12, 6],
  ] as const
).map(([x, z, w, h, d]) => mat({ p: [x, h / 2 - 0.26, z], s: [w, h, d] }));

type P3 = readonly [number, number, number];
/** Stahlträger zwischen zwei Punkten gleicher Tiefe */
const traeger = ([x, y]: P3, [x2, y2, z]: P3, dick: number) =>
  mat({ p: [(x + x2) / 2, (y + y2) / 2, z], r: [0, 0, Math.atan2(y2 - y, x2 - x)], s: [Math.hypot(x2 - x, y2 - y), dick, dick] });

/** Förderturm links hinter der Bühne: Schacht mit Querstreben, zwei schräge Stützen, oben die Seilscheiben */
const TURM = { x: -7.6, z: -13, h: 17.5 };
const turmMatrices = [-0.9, 0.9].flatMap((dz) => {
  const z = TURM.z + dz;
  const oben: P3 = [TURM.x, TURM.h - 1, z];
  return [
    ...[-1, 1].map((s) => traeger([TURM.x + s, 0, z], [TURM.x + s, TURM.h, z], 0.26)),
    traeger([TURM.x + 8, 0, z], oben, 0.34),
    ...[3, 6, 9, 12, 15].flatMap((y) => [
      traeger([TURM.x - 1, y, z], [TURM.x + 1, y, z], 0.16),
      traeger([TURM.x - 1, y - 3, z], [TURM.x + 1, y, z], 0.12),
    ]),
  ];
});
const RAD = 1.75;
const RAEDER = [{ p: [TURM.x - 0.4, TURM.h + 1, TURM.z - 0.5] }, { p: [TURM.x + 1.5, TURM.h - 0.6, TURM.z + 0.5] }] as const;
const speichen = [0, 1, 2, 3].map((i) => mat({ r: [0, 0, (i * Math.PI) / 4], s: [RAD * 2, 0.09, 0.09] }));

/** Hochofen und Schlote rechts: Mitte, Radius, Höhe */
const SCHLOTE = [
  { x: 6.2, z: -20.5, r: 0.8, h: 19 },
  { x: 12.6, z: -13, r: 0.75, h: 16 },
  { x: -15, z: -14, r: 0.7, h: 14 },
] as const;
const OFEN = { x: 8.4, z: -12 };
const rohrMatrices = [
  ...SCHLOTE.map((s) => mat({ p: [s.x, s.h / 2, s.z], s: [s.r, s.h, s.r] })),
  // Bauch und Hals des Ofens, daneben zwei Winderhitzer
  mat({ p: [OFEN.x, 5, OFEN.z], s: [1.9, 10, 1.9] }),
  mat({ p: [OFEN.x, 11, OFEN.z], s: [1.1, 3, 1.1] }),
  ...[-3.6, 3.4].map((x) => mat({ p: [OFEN.x + x, 4.8, OFEN.z - 0.6], s: [1.1, 9.6, 1.1] })),
  // Gichtgasrohr schräg nach unten
  mat({ p: [OFEN.x - 1.7, 10.8, OFEN.z], r: [0, 0, -0.75], s: [0.35, 5, 0.35] }),
  mat({ p: [OFEN.x + 1.6, 10.8, OFEN.z], r: [0, 0, 0.75], s: [0.35, 5, 0.35] }),
];
/** Fackeln auf den Schloten: je zwei gekreuzte Flächen */
const flammen = SCHLOTE.flatMap((s) =>
  [0, Math.PI / 2].map((r) => mat({ p: [s.x, s.h + 2.6, s.z], r: [0, r + 0.4, 0], s: [3.4, 5.4, 1] })),
);

/** Gießpfannen neben der LED-Wand: hängen am Kranbalken und kippen beim Abstich nach innen */
const PFANNE_X = 5.1;
const PFANNE_Y = 3.15;
const PFANNE_Z = TRUSS_Z - 0.55;
const SEITEN = [-1, 1] as const;
/** hier landet das Eisen */
const BECKEN_Y = 1.2;
const GUSS_X = PFANNE_X - 0.62;
const GUSS_H = PFANNE_Y + 0.12 - BECKEN_Y;
const becken = SEITEN.map((s) => mat({ p: [s * GUSS_X, BECKEN_Y / 2 - 0.13, PFANNE_Z], s: [1.7, BECKEN_Y + 0.26, 1.3] }));
const glutFlaechen = SEITEN.map((s) =>
  mat({ p: [s * GUSS_X, BECKEN_Y + 0.011, PFANNE_Z], r: [-Math.PI / 2, 0, 0], s: [1.45, 1.05, 1] }),
);
const strahlMatrices = SEITEN.map((s) => mat({ p: [s * GUSS_X, BECKEN_Y, PFANNE_Z] }));
const stahlMatrices = [
  mat({ p: [0, TRUSS_Y, TRUSS_Z], s: [11, 0.18, 0.18] }),
  ...SEITEN.flatMap((s) => [
    mat({ p: [s * 3.46, TRUSS_Y / 2, TRUSS_Z], s: [0.16, TRUSS_Y + 0.3, 0.16] }),
    // Kranbalken mit Laufkatze, Stütze außen
    mat({ p: [s * 5.4, 4.75, PFANNE_Z], s: [4.4, 0.34, 0.3] }),
    mat({ p: [s * PFANNE_X, 4.5, PFANNE_Z], s: [0.7, 0.2, 0.46] }),
    mat({ p: [s * 7.4, 2.3, PFANNE_Z], s: [0.3, 5, 0.3] }),
  ]),
];
const pfannenKetten = [-0.5, 0.5].map((z) => mat({ p: [0, 0.68, z], s: [0.05, 1.4, 0.05] }));
const PFANNE_START = new Color("#ff7a20");

const FUNKEN = 60;
/** Funken am Becken: Ausgangspunkt, Richtung und Zufall je Funke */
function funkenDaten() {
  const r = rng("abstich");
  const start: number[] = [];
  const flug: number[] = [];
  for (const s of SEITEN)
    for (let i = 0; i < FUNKEN; i++) {
      start.push(s * GUSS_X, BECKEN_Y + 0.05, PFANNE_Z);
      const a = r.next() * Math.PI * 2;
      const weit = 0.5 + r.next() * 1.5;
      flug.push(Math.cos(a) * weit, 1.8 + r.next() * 2.6, Math.sin(a) * weit * 0.6, r.next());
    }
  return { start: new Float32Array(start), flug: new Float32Array(flug) };
}

/** Schrift auf den Hallen: „ZECHE“ und der Name des Künstlers, wie vor hundert Jahren auf die Ziegel gemalt */
function schriftzug(name: string) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 320;
  const g = c.getContext("2d")!;
  const r = rng(`zeche-${name}`);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#e9dcc4";
  const zeile = (text: string, px: number, y: number, breite: number) => {
    g.font = `900 ${px}px "Arial Black", Impact, system-ui, sans-serif`;
    g.fillText(text, 512, y, breite);
  };
  zeile("Z E C H E", 84, 62, 700);
  zeile(graffitiWort(name).toUpperCase(), 190, 202, 960);
  // abgeblättert: Fugen und kleine Fehlstellen
  g.globalCompositeOperation = "destination-out";
  for (let y = 0; y < 320; y += 16) g.fillRect(0, y, 1024, 1.5);
  for (let i = 0; i < 420; i++) g.fillRect(r.next() * 1024, r.next() * 320, 2 + r.next() * 12, 1 + r.next() * 5);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
const schilder = SEITEN.map((s) => mat({ p: [s * 8.2, 5.35, -4.58], s: [5.6, 1.75, 1] }));

/**
 * Zeche: Bühne vor Backsteinhallen, Förderturm mit drehenden Seilscheiben, Hochofen und Schloten mit Fackeln. Neben der LED-Wand hängen
 * zwei Gießpfannen. Signature-Moment „Abstich“ (lib/stage/signature.ts): alles heizt sich auf, beim Einsatz kippen die Pfannen
 * und gießen flüssiges Eisen, die Fackeln schlagen hoch. Im Refrain schneiden Laser durch den Rauch (lib/stage/zechen-laser.ts). Kein echtes Licht, die Glut steckt in den Materialien.
 */
export function Colliery({
  lightsRef,
  beatMs,
  daylight,
  choreo,
  frameRef,
  rauch,
}: VenueProps & {
  beatMs: number;
  daylight?: DayPhase;
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  /** Lichtflächen zwischen den Laserstrahlen (nicht auf „niedrig“: sie füllen viel Bild) */
  rauch: boolean;
}) {
  const name = useSongContext((s) => s.song?.artists[0]?.name ?? "Sonic");
  const schrift = useMemo(() => schriftzug(name), [name]);
  useEffect(() => () => schrift.dispose(), [schrift]);
  const funken = useMemo(() => funkenDaten(), []);

  // alle Shader teilen sich dieselben Uniforms – einmal je Bild setzen reicht
  const halle = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPuls: { value: 0 },
      uGlut: { value: 0 },
      uGuss: { value: 0 },
      uTag: { value: daylight === "tag" ? 1 : daylight === "daemmerung" ? 0.25 : 0 },
    }),
    [daylight],
  );
  const hallenArgs = useShaderArgs({ uniforms, vertexShader: hallenVertex, fragmentShader: hallenFragment });
  const flammenArgs = useShaderArgs({ uniforms, vertexShader: flaechenVertex, fragmentShader: flammenFragment });
  const strahlArgs = useShaderArgs({ uniforms, vertexShader: strahlVertex, fragmentShader: strahlFragment });
  const glutArgs = useShaderArgs({ uniforms, vertexShader: flaechenVertex, fragmentShader: glutFragment });
  const funkenArgs = useShaderArgs({ uniforms, vertexShader: funkenVertex, fragmentShader: funkenFragment });

  /** Laser im Refrain: Figur, Helligkeit und Schläge seit Beginn */
  const laserStand = () => {
    const f = frameRef.current;
    const w = f.playing ? refrainLaserAt(choreo.staging?.zechenlaser, f.t, beatMs) : null;
    // am Tag sieht man sie kaum
    const hell = w ? w.hell * lichtFuerLaser(lightsRef.current) * (daylight === "tag" ? 0.45 : 1) : 0;
    if (!w || hell <= 0.01) return null;
    const strahlen = zechenstrahlenAt(w.figur, schlaegeSeit(f, w.startMs, beatMs));
    return { hell, strahlen, flaechen: flaechenVon(w.figur), zeit: f.t / 1000 };
  };

  const raeder = useRef<Array<Group | null>>([]);
  const pfannen = useRef<Array<Group | null>>([]);
  const punkte = useRef<Points>(null);
  useFrame(() => {
    const l = lightsRef.current;
    const t = songSeconds();
    const e = eisenAt(l?.signature ?? null, beatMs);
    const u = halle.current?.uniforms;
    if (u) {
      u.uTime!.value = t;
      u.uPuls!.value = (l?.signal.pulse ?? 0) * (1 - (l?.blackout ?? 0));
      u.uGlut!.value = e.glut;
      u.uGuss!.value = e.guss;
    }
    RAEDER.forEach((_, i) => {
      const g = raeder.current[i];
      if (g) g.rotation.z = t * (i ? -0.8 : 0.8);
    });
    SEITEN.forEach((s, i) => {
      const g = pfannen.current[i];
      if (g) g.rotation.z = s * (e.kipp * 0.85 + 0.02 * Math.sin(t * 0.9 + i * 2));
    });
    // ohne Guss auf Größe 0: keine Pixel, der Shader ist trotzdem schon übersetzt
    if (punkte.current) punkte.current.scale.setScalar(e.guss > 0.01 ? 1 : 0);
  });

  return (
    <group>
      <Laserstrahlen anzahl={ZECHENSTRAHLEN} farben={GLUT_FARBEN} standAt={laserStand} />
      {rauch && <Laserflaechen anzahl={MAX_FLAECHEN} farben={GLUT_FARBEN} standAt={laserStand} />}
      <Instances matrices={HALLEN}>
        <boxGeometry args={[1, 1, 1]} />
        <shaderMaterial ref={halle} args={hallenArgs} />
      </Instances>
      <Instances matrices={schilder}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={schrift} transparent depthWrite={false} opacity={0.62} />
      </Instances>
      <Instances matrices={turmMatrices}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#8a5440" emissive="#5a2a18" emissiveIntensity={0.7} metalness={0.5} roughness={0.6} />
      </Instances>
      {RAEDER.map((rad, i) => (
        <group key={i} position={rad.p} ref={(g) => void (raeder.current[i] = g)}>
          <mesh>
            <torusGeometry args={[RAD, 0.13, 8, 36]} />
            <meshStandardMaterial color="#a0593c" emissive="#5a2412" emissiveIntensity={0.7} metalness={0.5} roughness={0.5} />
          </mesh>
          <Instances matrices={speichen}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#a0593c" emissive="#5a2412" emissiveIntensity={0.7} metalness={0.5} roughness={0.5} />
          </Instances>
        </group>
      ))}
      <Instances matrices={rohrMatrices}>
        <cylinderGeometry args={[0.82, 1, 1, 18]} />
        <meshStandardMaterial color="#6b473a" emissive="#40200f" emissiveIntensity={0.7} metalness={0.45} roughness={0.7} />
      </Instances>
      <Instances matrices={flammen}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial args={flammenArgs} transparent depthWrite={false} side={DoubleSide} blending={AdditiveBlending} />
      </Instances>
      <Instances matrices={stahlMatrices}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#33302f" metalness={0.8} roughness={0.4} />
      </Instances>
      <Instances matrices={becken}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#3b2a24" metalness={0.3} roughness={0.85} />
      </Instances>
      <Instances matrices={glutFlaechen}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial args={glutArgs} />
      </Instances>
      {SEITEN.map((s, i) => (
        <group key={s} position={[s * PFANNE_X, PFANNE_Y, PFANNE_Z]}>
          <Instances matrices={pfannenKetten}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#4a4644" metalness={0.8} roughness={0.4} />
          </Instances>
          <group ref={(g) => void (pfannen.current[i] = g)}>
            <mesh position={[0, -0.32, 0]}>
              <cylinderGeometry args={[0.56, 0.42, 0.95, 20, 1, true]} />
              <meshStandardMaterial color="#4a3a34" side={DoubleSide} metalness={0.6} roughness={0.55} />
            </mesh>
            <mesh position={[0, -0.78, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.43, 20]} />
              <meshStandardMaterial color="#4a3a34" metalness={0.6} roughness={0.55} />
            </mesh>
            {/* glühender Rand und Spiegel des Eisens */}
            <mesh position={[0, 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.55, 0.035, 8, 28]} />
              <meshBasicMaterial color={PFANNE_START} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={1.08}>
              <planeGeometry args={[0.76, 0.76]} />
              <shaderMaterial args={glutArgs} />
            </mesh>
          </group>
        </group>
      ))}
      <Instances matrices={strahlMatrices}>
        <cylinderGeometry args={[0.07, 0.1, 1, 10, 1, true]} />
        <shaderMaterial args={strahlArgs} toneMapped={false} />
      </Instances>
      <points ref={punkte} frustumCulled={false} scale={0}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[funken.start, 3]} />
          <bufferAttribute attach="attributes-aFlug" args={[funken.flug, 4]} />
        </bufferGeometry>
        <shaderMaterial args={funkenArgs} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </points>
    </group>
  );
}

const hallenVertex = /* glsl */ `
  varying vec3 vP; flat varying vec3 vN; flat varying vec3 vS; flat varying float vSeed;
  void main() {
    vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vP = position * vS + vec3(0.0, vS.y * 0.5, 0.0);
    vN = normal;
    vSeed = fract(dot(instanceMatrix[3].xz, vec2(0.137, 0.291)));
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

/** Backsteinhalle: Ziegel mit Fugen, Lisenen, zwei Reihen Bogenfenster; dahinter glüht es, vor dem Abstich immer heller */
const hallenFragment = /* glsl */ `
  uniform float uTime, uPuls, uGlut, uGuss, uTag;
  varying vec3 vP; flat varying vec3 vN; flat varying vec3 vS; flat varying float vSeed;
  float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vSeed * 91.7) * 43758.5453); }
  void main() {
    vec3 ziegel = mix(vec3(0.115, 0.045, 0.032), vec3(0.4, 0.17, 0.12), uTag) * (0.85 + 0.3 * vSeed);
    if (abs(vN.y) > 0.5) { gl_FragColor = vec4(ziegel * 0.35, 1.0); return; }
    float seite = step(0.5, abs(vN.x));
    float breite = mix(vS.x, vS.z, seite);
    float quer = mix(vP.x + vS.x * 0.5, vP.z + vS.z * 0.5, seite);
    // Ziegel im Läuferverband; in der Ferne verschwinden die Fugen, statt zu flimmern
    vec2 z = vec2(quer / 0.5, vP.y / 0.17);
    z.x += 0.5 * mod(floor(z.y), 2.0);
    vec2 wz = fwidth(vec2(quer / 0.5, vP.y / 0.17));
    float nah = 1.0 - smoothstep(0.25, 0.7, max(wz.x, wz.y));
    vec2 fz = fract(z);
    float fuge = max(step(fz.x, 0.06), step(fz.y, 0.14));
    vec3 c = ziegel * (1.0 + nah * (0.5 * (h1(floor(z)) - 0.5) - 0.35 * fuge));
    float felder = max(1.0, floor(breite / 2.3 + 0.5));
    vec2 g = vec2(quer / breite * felder, vP.y / 3.1);
    vec2 id = floor(g); vec2 f = fract(g);
    float reihen = floor((vS.y - 0.6) / 3.1);
    // Lisenen zwischen den Fenstern und ein Gesims oben
    c *= 1.0 + 0.35 * step(0.44, abs(f.x - 0.5)) + 0.5 * step(vS.y - 0.4, vP.y);
    // Schein der Bühne und der Glut von unten
    c += vec3(1.0, 0.32, 0.08) * (0.05 + 0.03 * uPuls + 0.22 * uGlut) * exp(-vP.y * 0.3) * (1.0 - 0.8 * uTag);
    if (id.y < reihen) {
      // Bogenfenster: Rechteck mit Halbkreis obendrauf
      vec2 q = (f - vec2(0.5, 0.62)) * vec2(2.3, 3.1);
      float d = q.y > 0.0 ? length(q) - 0.62 : max(abs(q.x) - 0.62, -q.y - 1.35);
      float weich = clamp(fwidth(d), 0.004, 0.2);
      float fenster = 1.0 - smoothstep(-weich, weich, d);
      float rahmen = smoothstep(0.02, 0.05, abs(fract(q.x / 0.41 + 0.5) - 0.5)) * smoothstep(0.02, 0.05, abs(fract(q.y / 0.48) - 0.5));
      float an = step(h1(id + 3.0), 0.72);
      // drinnen lodert es langsam; vor dem Abstich brennen alle Fenster
      float lodern = 0.75 + 0.25 * sin(uTime * 1.6 + h1(id) * 30.0 - q.y * 1.4);
      vec3 glut = mix(vec3(1.0, 0.13, 0.015), vec3(1.0, 0.42, 0.08), clamp(0.3 - q.y * 0.45 + 0.25 * uGlut, 0.0, 1.0));
      vec3 innen = glut * lodern * (max(an * (0.55 + 0.25 * uPuls), 0.9 * uGlut) + 0.12 * uPuls * uGuss) * mix(1.0, 0.55, uTag) + 0.02;
      c = mix(c, innen * (0.25 + 0.75 * rahmen), fenster);
      c *= 1.0 - 0.45 * (1.0 - fenster) * (1.0 - smoothstep(0.0, 0.12, d));
    }
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const flaechenVertex = /* glsl */ `
  varying vec2 vUv; varying float vX;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING
      vec4 p = instanceMatrix * vec4(position, 1.0);
      vX = instanceMatrix[3].x;
    #else
      vec4 p = vec4(position, 1.0);
      vX = 0.0;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }
`;

/** Fackel auf dem Schlot: im Song klein, beim Abstich lodert sie hoch */
const flammenFragment = /* glsl */ `
  uniform float uTime, uPuls, uGlut, uGuss; varying vec2 vUv; varying float vX;
  void main() {
    float hoch = 0.34 + 0.06 * uPuls + 0.16 * uGlut + 0.5 * uGuss;
    float y = vUv.y / hoch;
    if (y > 1.0) discard;
    float t = uTime * 4.0 + vX;
    float x = (vUv.x - 0.5) + (0.07 * sin(vUv.y * 9.0 - t) + 0.04 * sin(vUv.y * 21.0 - t * 1.7)) * y;
    float dick = 0.26 * (0.45 + 0.55 * hoch) * pow(max(0.0, 1.0 - y), 0.8) * (0.45 + 0.9 * min(1.0, y * 3.0));
    float a = 1.0 - smoothstep(dick * 0.35, dick + 0.001, abs(x));
    vec3 c = mix(vec3(1.0, 0.5, 0.13), vec3(1.0, 0.13, 0.015), clamp(y * 1.1, 0.0, 1.0));
    gl_FragColor = vec4(c * a * 1.5, a);
    #include <colorspace_fragment>
  }
`;

const strahlVertex = /* glsl */ `
  uniform float uGuss; varying float vY;
  void main() {
    // der Strahl fällt aus der Pfanne nach unten; ohne Guss hat er keine Dicke
    float oben = position.y + 0.5;
    vY = oben;
    vec3 p = vec3(position.x * min(1.0, uGuss * 1.5), oben * ${GUSS_H.toFixed(3)}, position.z * min(1.0, uGuss * 1.5));
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  }
`;
const strahlFragment = /* glsl */ `
  uniform float uTime, uGuss; varying float vY;
  void main() {
    if (1.0 - vY > uGuss * 1.6) discard;
    float w = 0.5 + 0.5 * sin(vY * 24.0 + uTime * 19.0);
    gl_FragColor = vec4(mix(vec3(1.0, 0.2, 0.02), vec3(1.0, 0.5, 0.12), w) * 1.5, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Flüssiges Eisen: helle Adern unter dunkler Kruste */
const glutFragment = /* glsl */ `
  uniform float uTime, uPuls, uGlut, uGuss; varying vec2 vUv; varying float vX;
  void main() {
    vec2 p = vUv * 6.0 + vX;
    float n = sin(p.x * 1.7 + uTime * 0.5) + sin(p.y * 2.1 - uTime * 0.4) + sin((p.x + p.y) * 1.3 + uTime * 0.3);
    float ader = 1.0 - smoothstep(0.0, 1.1, abs(n));
    float heiss = clamp(0.35 + 0.15 * uPuls + 0.5 * uGlut + 0.6 * uGuss, 0.0, 1.3);
    vec3 c = mix(vec3(0.16, 0.03, 0.01), vec3(1.0, 0.24, 0.03), clamp(ader * 0.7 + heiss * 0.6, 0.0, 1.0));
    gl_FragColor = vec4(c * (0.5 + 0.8 * heiss), 1.0);
    #include <colorspace_fragment>
  }
`;

const funkenVertex = /* glsl */ `
  uniform float uTime, uGuss; attribute vec4 aFlug; varying float vA;
  void main() {
    float t = fract(uTime * 1.15 + aFlug.w * 7.0) * 0.95;
    vec3 p = position + vec3(aFlug.xyz) * t + vec3(0.0, -4.4 * t * t, 0.0);
    vA = (1.0 - t) * uGuss * step(position.y - 0.1, p.y);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(46.0 * (0.5 + aFlug.w) / max(0.5, -mv.z), 1.0, 14.0);
  }
`;
const funkenFragment = /* glsl */ `
  varying float vA;
  void main() {
    float a = vA * (1.0 - smoothstep(0.1, 0.5, length(gl_PointCoord - 0.5)));
    gl_FragColor = vec4(vec3(1.0, 0.62, 0.22) * a * 2.2, a);
  }
`;
