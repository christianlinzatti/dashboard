"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, LinearFilter, type Mesh, type ShaderMaterial } from "three";
import { useSongContext, songContext } from "@/lib/song-context/store";
import { songbildAt, songbildDeckung, songbildNaehe, type Songbild } from "@/lib/stage/songbild";
import { himmelArten } from "@/lib/stage/songbild-worte";
import type { LightFrame } from "@/lib/stage/typen";
import { TRUSS_Z } from "./layout";
import { useShaderArgs } from "./shader-args";
import { maleLandschaft, maleZeichen } from "./songbild-malen";

/** Die Wand bleibt Hintergrund: Lyrics und Tänzer stehen davor */
const HELLIGKEIT = 0.76;
/** im Refrain heller */
const REFRAIN_HELLER = 0.16;

/** Zeichen: Mitte und Breite (0–1 der Wand), Weg nach rechts je Sekunde (0 = steht, pulst im Takt) */
const PLATZ: Record<Songbild["zeichen"], { x: number; y: number; b: number; tempo: number }> = {
  keins: { x: 0, y: 0, b: 0.1, tempo: 0 },
  herz: { x: 0.5, y: 0.68, b: 0.3, tempo: 0 },
  voegel: { x: 0.3, y: 0.74, b: 0.22, tempo: 0.014 },
  blumen: { x: 0.37, y: 0.38, b: 0.24, tempo: 0 },
  flugzeug: { x: 0.2, y: 0.78, b: 0.16, tempo: 0.03 },
  zug: { x: 0.1, y: 0.36, b: 0.3, tempo: 0.035 },
  schiff: { x: 0.3, y: 0.38, b: 0.2, tempo: 0.006 },
  auto: { x: 0.2, y: 0.33, b: 0.2, tempo: 0.05 },
  paar: { x: 0.37, y: 0.47, b: 0.28, tempo: 0 },
};

/** Farbton des Himmels über den Cover-Farben */
const TON: Record<Songbild["himmel"], [farbe: string, menge: number]> = {
  nacht: ["#101a3c", 0.25],
  sonne: ["#ff8a3c", 0.5],
  mond: ["#3d5a9e", 0.35],
  sterne: ["#26206a", 0.35],
  regen: ["#3c5468", 0.5],
  schnee: ["#9cc4e8", 0.45],
  gewitter: ["#39406a", 0.5],
  feuer: ["#ff3a12", 0.6],
  wolken: ["#8fb0d8", 0.35],
};

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const fragmentShader = /* glsl */ `
  uniform sampler2D uLand; uniform sampler2D uZeichen;
  uniform vec3 uDark; uniform vec3 uAccent; uniform vec3 uTon; uniform float uTonMenge;
  uniform float uZeit; uniform float uPuls; uniform float uHell; uniform float uNah; uniform float uFahrt; uniform float uSchlag;
  uniform float uWasser; uniform float uStrasse; uniform int uHimmel;
  uniform vec4 uPlatz;
  varying vec2 vUv;
  const float HORIZONT = 0.351;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // Sterne: je Zelle höchstens einer, funkelt aus der Songzeit
  float sterne(vec2 p, float dichte) {
    vec2 i = floor(p); vec2 f = fract(p) - 0.5;
    float h = hash(i);
    vec2 o = vec2(hash(i + 7.1), hash(i + 3.7)) * 0.6 - 0.3;
    return step(1.0 - dichte, h) * smoothstep(0.12, 0.02, length(f - o)) * (0.6 + 0.4 * sin(uZeit * (1.0 + h * 2.0) + h * 40.0));
  }
  vec3 himmel(vec2 uv) {
    vec2 p = vec2(uv.x * 2.2727, uv.y);
    float hoch = clamp((uv.y - HORIZONT) / (1.0 - HORIZONT), 0.0, 1.0);
    vec3 oben = mix(uDark, uTon, uTonMenge * 0.5) * 0.55;
    vec3 unten = mix(uAccent, uTon, uTonMenge);
    float glut = pow(clamp(1.0 - hoch, 0.0, 1.0), 2.0);
    vec3 col = mix(oben, unten, glut * 0.75);
    if (uHimmel == 0 || uHimmel == 2 || uHimmel == 3) {
      float viel = uHimmel == 3 ? 0.42 : 0.16;
      col += vec3(0.9, 0.95, 1.0) * sterne(p * 16.0, viel) * smoothstep(0.05, 0.4, hoch);
      if (uHimmel == 3) {
        // Milchstraße quer über den Himmel
        float band = exp(-pow((uv.y - 0.62 - (uv.x - 0.5) * 0.35) * 6.0, 2.0));
        col += mix(uAccent, vec3(0.7, 0.75, 1.0), 0.5) * band * (0.12 + 0.3 * noise(p * 7.0));
        col += vec3(1.0) * sterne(p * 34.0, 0.35) * band;
      }
    }
    if (uHimmel == 1) {
      float d = length(p - vec2(1.136, HORIZONT + 0.17));
      float scheibe = smoothstep(0.17, 0.162, d);
      col += vec3(1.0, 0.62, 0.28) * exp(-d * 3.2) * (0.55 + 0.1 * uPuls);
      col = mix(col, mix(vec3(1.0, 0.45, 0.25), vec3(1.0, 0.86, 0.5), clamp((p.y - HORIZONT) / 0.34, 0.0, 1.0)), scheibe);
    }
    if (uHimmel == 2) {
      float d = length(p - vec2(1.55, 0.75));
      float mond = smoothstep(0.115, 0.108, d) * (0.82 + 0.18 * noise(p * 17.0));
      col += vec3(0.75, 0.83, 1.0) * (mond + 0.32 * exp(-d * 5.0));
    }
    if (uNah > 0.0) {
      // Refrain: Strahlen drehen sich langsam um Sonne, Mond oder die Mitte des Horizonts und leuchten auf den Schlag
      vec2 q = p - (uHimmel == 1 ? vec2(1.136, HORIZONT + 0.17) : uHimmel == 2 ? vec2(1.55, 0.75) : vec2(1.136, HORIZONT));
      float d = length(q);
      float strahl = smoothstep(0.35, 0.75, 0.5 + 0.5 * sin(atan(q.y, q.x + 0.0001) * 12.0 + uZeit * 0.5));
      col += mix(uAccent, vec3(1.0), 0.2) * strahl * smoothstep(0.1, 0.3, d) * exp(-d * 0.9) * uNah * (0.16 + 0.34 * uPuls);
    }
    if (uHimmel == 4 || uHimmel == 6 || uHimmel == 8 || uHimmel == 5) {
      float w = noise(vec2(p.x * 2.6 - uZeit * 0.05, p.y * 6.0)) * 0.65 + noise(vec2(p.x * 6.0 - uZeit * 0.08, p.y * 13.0)) * 0.35;
      float wolke = smoothstep(0.42, 0.75, w) * smoothstep(0.1, 0.5, hoch);
      col = mix(col, uHimmel == 8 ? mix(vec3(0.95), unten, 0.35) : uTon * 0.75, wolke * (uHimmel == 5 ? 0.35 : 0.7));
    }
    if (uHimmel == 7) {
      float flamme = noise(vec2(p.x * 5.0, p.y * 4.0 - uZeit * 0.9)) * noise(vec2(p.x * 11.0, p.y * 7.0 - uZeit * 1.6));
      col += vec3(1.0, 0.42, 0.08) * flamme * glut * (1.5 + 0.5 * uPuls);
    }
    return col;
  }
  void main() {
    // Refrain: das Bild kommt näher und stößt auf jeden Schlag ein Stück vor
    vec2 mitte0 = vec2(0.5, HORIZONT);
    vec2 uv = (vUv - mitte0) / (1.0 + uNah * (0.18 + 0.035 * uPuls)) + mitte0;
    float treiben = sin(uZeit * 0.12);
    vec3 col = himmel(uv);
    vec3 fernFarbe = mix(uDark * 0.5, mix(uAccent, uTon, uTonMenge), 0.3) * 0.55;
    if (uv.y < HORIZONT) {
      float tief = (HORIZONT - uv.y) / HORIZONT;
      if (uWasser > 0.5) {
        // Spiegelbild des Himmels, von Wellen verzogen
        float welle = sin(uv.y * 190.0 / (0.35 + tief) + uZeit * 1.5) * 0.5 + noise(vec2(uv.x * 26.0 + uZeit * 0.4, uv.y * 90.0 - uZeit * 0.5));
        vec3 spiegel = himmel(vec2(uv.x + welle * 0.012 * (0.3 + tief), 2.0 * HORIZONT - uv.y + welle * 0.03));
        col = spiegel * 0.6 + mix(uAccent, vec3(1.0), 0.3) * smoothstep(1.05, 1.35, welle) * 0.35 * (1.0 - 0.5 * tief);
      }
      if (uStrasse > 0.5) {
        float mitte = abs(uv.x - 0.5) / (0.02 + tief * 0.5);
        float weg = 1.0 / (tief + 0.06);
        float belag = smoothstep(1.0, 0.97, mitte);
        col = mix(uDark * 0.25, vec3(0.05, 0.05, 0.07), belag);
        // Mittelstreifen laufen dem Betrachter entgegen
        col += mix(uAccent, vec3(1.0), 0.6) * step(mitte, 0.035) * step(0.5, fract(weg * 1.1 + uFahrt)) * 0.9;
        col += uAccent * smoothstep(0.05, 0.0, abs(mitte - 0.93)) * 0.8;
      }
    }
    vec3 fern = texture2D(uLand, clamp(uv + vec2(treiben * 0.004, 0.0), 0.0, 1.0)).rgb;
    vec3 nah = texture2D(uLand, clamp(uv + vec2(treiben * 0.011, 0.0), 0.0, 1.0)).rgb;
    col = mix(col, fernFarbe, fern.r);
    // das Zeichen steht zwischen Ferne und Nähe
    vec2 z = (uv - uPlatz.xy) / uPlatz.zw + 0.5;
    if (z.x > 0.0 && z.x < 1.0 && z.y > 0.0 && z.y < 1.0) {
      vec3 s = texture2D(uZeichen, z).rgb;
      col = mix(col, uDark * 0.12, s.r);
      col += mix(uAccent, vec3(1.0), 0.45) * s.b * (0.85 + 0.35 * uPuls);
    }
    col = mix(col, uDark * 0.16, nah.g);
    vec3 warm = mix(vec3(1.0, 0.82, 0.5), uAccent, 0.35);
    // Refrain: Lichter und Fenster gehen abwechselnd an, alle zwei Schläge andere
    float an = mix(1.0, 0.45 + 1.1 * step(0.45, hash(vec2(floor(uv.x * 34.0), uSchlag))), uNah);
    col += warm * nah.b * an * (0.75 + 0.3 * uPuls);
    if (uHimmel == 4 || uHimmel == 6) {
      vec2 r = vec2(uv.x * 90.0 + uv.y * 9.0, uv.y * 5.0 + uZeit * 3.2);
      r.y += hash(vec2(floor(r.x), 1.0)) * 9.0;
      float tropfen = step(0.72, hash(floor(r))) * smoothstep(0.35, 0.0, abs(fract(r.x) - 0.5)) * smoothstep(0.0, 0.7, fract(r.y));
      col += vec3(0.6, 0.72, 0.9) * tropfen * 0.28;
    }
    if (uHimmel == 6) {
      // alle paar Sekunden ein Blitz, aus der Songzeit
      float nr = floor(uZeit / 3.7);
      float ab = fract(uZeit / 3.7) * 3.7;
      float hell = exp(-ab * 5.0);
      float x = 0.2 + 0.6 * hash(vec2(nr, 4.0)) + (noise(vec2(uv.y * 14.0, nr)) - 0.5) * 0.12 + (noise(vec2(uv.y * 45.0, nr)) - 0.5) * 0.03;
      col += vec3(0.8, 0.85, 1.0) * hell * (0.14 + smoothstep(0.006, 0.0, abs(uv.x - x)) * step(HORIZONT, uv.y) * 1.6) * (1.0 - nah.g);
    }
    if (uHimmel == 5) {
      for (int k = 0; k < 3; k++) {
        float g = 14.0 + 9.0 * float(k);
        vec2 q = vec2(uv.x * 2.27 * g + sin(uZeit * 0.6 + uv.y * 5.0 + float(k)) * 0.6, uv.y * g + uZeit * (1.6 + 0.5 * float(k)));
        vec2 i = floor(q);
        vec2 o = vec2(hash(i + float(k)), hash(i + 9.0)) * 0.6 - 0.3;
        col += vec3(0.95) * step(0.6, hash(i + 2.0)) * smoothstep(0.16, 0.05, length(fract(q) - 0.5 - o)) * 0.75;
      }
    }
    if (uHimmel == 7) {
      vec2 q = vec2(uv.x * 30.0 + sin(uZeit + uv.y * 9.0) * 0.4, uv.y * 13.0 - uZeit * 1.7);
      vec2 i = floor(q);
      vec2 o = vec2(hash(i), hash(i + 5.0)) * 0.6 - 0.3;
      col += vec3(1.0, 0.55, 0.15) * step(0.8, hash(i + 3.0)) * smoothstep(0.14, 0.02, length(fract(q) - 0.5 - o)) * (1.0 - uv.y);
    }
    float rand = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x) * smoothstep(1.0, 0.92, vUv.y);
    gl_FragColor = vec4(min(col, vec3(1.0)) * uHell * rand, 1.0);
  }
`;

const textur = (c: HTMLCanvasElement) => {
  const t = new CanvasTexture(c);
  t.generateMipmaps = false;
  t.minFilter = LinearFilter;
  return t;
};

/**
 * Wandbild zum Songthema auf der LED-Wand (lib/stage/songbild.ts). Es steht selbst immer ganz; überblendet wird mit der Deckkraft der
 * LED-Wand, die danach darüber zeichnet (`LedWall`) – so bleibt im Refrain das Leitmotiv davor. Bleibt den ganzen Song über eingehängt und wechselt nur die
 * Zeichnung: ein neuer Shader mitten in der Show würde ruckeln.
 */
export function SongbildWall({
  dark,
  accent,
  lightsRef,
  deckungRef,
}: {
  dark: string;
  accent: string;
  lightsRef: React.RefObject<LightFrame | null>;
  /** meldet der LED-Wand, wie viel von ihr das Bild gerade ersetzt (0–1) */
  deckungRef: React.RefObject<number>;
}) {
  const ort = useSongContext((s) => (s.song ? songbildAt(s.song, s.positionMs)?.ort : undefined));
  const zeichen = useSongContext((s) => (s.song ? songbildAt(s.song, s.positionMs)?.zeichen : undefined));
  const land = useMemo(() => (ort ? textur(maleLandschaft(ort)) : null), [ort]);
  const figur = useMemo(() => textur(maleZeichen(zeichen ?? "keins")), [zeichen]);
  useEffect(() => () => land?.dispose(), [land]);
  useEffect(() => () => figur.dispose(), [figur]);
  useEffect(() => () => void (deckungRef.current = 0), [deckungRef]);
  const mesh = useRef<Mesh>(null);
  const mat = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uLand: { value: null as CanvasTexture | null },
      uZeichen: { value: null as CanvasTexture | null },
      uDark: { value: new Color(dark) },
      uAccent: { value: new Color(accent) },
      uTon: { value: new Color() },
      uTonMenge: { value: 0 },
      uZeit: { value: 0 },
      uPuls: { value: 0 },
      uHell: { value: 1 },
      uNah: { value: 0 },
      uFahrt: { value: 0 },
      uSchlag: { value: 0 },
      uWasser: { value: 0 },
      uStrasse: { value: 0 },
      uHimmel: { value: 0 },
      uPlatz: { value: [0, 0, 1, 1] },
    }),
    [dark, accent],
  );
  useFrame(() => {
    const u = mat.current?.uniforms;
    const f = lightsRef.current;
    if (!mesh.current || !u || !f) return;
    const { song, positionMs, live } = songContext.getState();
    const b = song && songbildAt(song, positionMs);
    const deckung = b && land ? songbildDeckung(b, positionMs, live.bpm) : 0;
    // ein Bild länger stehen lassen: die LED-Wand hat die alte Deckung vielleicht schon gelesen
    mesh.current.visible = deckung > 0 || deckungRef.current > 0;
    deckungRef.current = deckung;
    if (!b || !deckung) return;
    const t = positionMs / 1000;
    const [farbe, menge] = TON[b.himmel];
    const p = PLATZ[b.zeichen];
    const nah = songbildNaehe(b, positionMs);
    const seit = t - b.startMs / 1000;
    u.uLand!.value = land;
    u.uZeichen!.value = figur;
    (u.uTon!.value as Color).set(farbe);
    u.uTonMenge!.value = menge;
    u.uZeit!.value = t;
    u.uPuls!.value = f.signal.pulse;
    // Blackout und Stromausfall schalten die Wand aus
    u.uHell!.value = Math.min(1, f.wall.level * 3) * (HELLIGKEIT + REFRAIN_HELLER * nah);
    u.uNah!.value = nah;
    u.uFahrt!.value = (t + (b.refrain ? seit : 0)) * 1.3;
    u.uSchlag!.value = Math.floor((positionMs * live.bpm) / 120_000);
    u.uWasser!.value = b.ort === "meer" || b.ort === "strand" ? 1 : 0;
    u.uStrasse!.value = b.ort === "strasse" ? 1 : 0;
    u.uHimmel!.value = himmelArten.indexOf(b.himmel);
    // fährt durchs Bild und kommt links wieder herein; Stehendes atmet mit dem Schlag
    const weg = 1 + p.b;
    const x = p.tempo ? ((p.x + p.b / 2 + seit * p.tempo * (b.refrain ? 2 : 1)) % weg) - p.b / 2 : p.x;
    const gross = p.b * (b.zeichen === "herz" ? 1 + (0.07 + 0.06 * nah) * f.signal.pulse : 1);
    const wippt = b.zeichen === "schiff" ? 0.008 * Math.sin(t * 1.3) : 0;
    u.uPlatz!.value = [x, p.y + wippt, gross, gross * 0.5 * (10 / 4.4)];
  });
  const args = useShaderArgs({ uniforms, vertexShader, fragmentShader });
  return (
    // vor allem anderen Durchsichtigen zeichnen: sonst deckt das Bild Lichtkegel und Dunst zu, die davor stehen
    <mesh ref={mesh} position={[0, 2.3, TRUSS_Z - 0.47]} renderOrder={-1} visible={false}>
      <planeGeometry args={[10, 4.4]} />
      <shaderMaterial ref={mat} transparent depthWrite={false} toneMapped={false} args={args} />
    </mesh>
  );
}
