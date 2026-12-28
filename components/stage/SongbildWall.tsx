"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, LinearFilter, type Mesh, type ShaderMaterial, Vector4 } from "three";
import { rng } from "@/lib/dance/rng";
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
  uhr: { x: 0.5, y: 0.71, b: 0.23, tempo: 0 },
  telefon: { x: 0.5, y: 0.7, b: 0.25, tempo: 0 },
  krone: { x: 0.5, y: 0.71, b: 0.25, tempo: 0 },
  // steigen auf statt zu fahren (siehe useFrame)
  ballons: { x: 0.42, y: 0.7, b: 0.27, tempo: 0 },
  diamant: { x: 0.5, y: 0.7, b: 0.25, tempo: 0 },
  glaeser: { x: 0.5, y: 0.69, b: 0.27, tempo: 0 },
  schmetterling: { x: 0.35, y: 0.7, b: 0.17, tempo: 0.018 },
};
/** Leuchtzeichen, die am Himmel stehen, atmen mit dem Schlag */
const ATMET: ReadonlySet<Songbild["zeichen"]> = new Set(["herz", "krone", "diamant", "glaeser"]);
const TAU = Math.PI * 2;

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
  feuerwerk: ["#1a1e5a", 0.4],
  regenbogen: ["#6fb4ec", 0.55],
};

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const fragmentShader = /* glsl */ `
  uniform sampler2D uLand; uniform sampler2D uZeichen;
  uniform vec3 uDark; uniform vec3 uAccent; uniform vec3 uTon; uniform float uTonMenge;
  uniform float uZeit; uniform float uPuls; uniform float uHell; uniform float uNah; uniform float uFahrt; uniform float uSchlag;
  uniform float uWasser; uniform float uStrasse; uniform float uTanz; uniform vec2 uZeiger; uniform vec4 uRaketen[4]; uniform vec4 uFarben[4]; uniform int uHimmel;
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
  // Raketen (Mitte, Weite, Alter aus raketen unten): Funken fliegen auf eigenen Strahlen nach außen und verglühen
  vec3 feuerwerk(vec2 p) {
    vec3 col = vec3(0.0);
    for (int k = 0; k < 4; k++) {
      vec4 r = uRaketen[k];
      vec2 q = p - r.xy;
      float d = length(q);
      if (d > r.z + 0.02) continue;
      float a = (atan(q.y, q.x + 0.0001) / 6.28318 + 0.5) * 30.0;
      float eigen = hash(vec2(floor(a), uFarben[k].w));
      float kopf = r.z * (0.62 + 0.38 * eigen);
      float quer = abs(fract(a) - 0.5) * 0.2094 * d;
      float schweif = smoothstep(0.0055, 0.0015, quer) * smoothstep(kopf * 0.45, kopf, d) * smoothstep(kopf * 1.02, kopf, d);
      float punkt = smoothstep(0.009, 0.003, length(vec2(quer, d - kopf)));
      float glitzern = 0.55 + 0.45 * sin(uZeit * 17.0 + eigen * 40.0);
      float funken = (0.55 * schweif + 1.3 * punkt) * mix(1.0, glitzern, r.w);
      col += uFarben[k].rgb * (funken * (1.0 - r.w * r.w) + 2.0 * exp(-d * 24.0 - r.w * 14.0) * (1.0 - d / (r.z + 0.02)));
    }
    return col;
  }
  vec3 himmel(vec2 uv) {
    vec2 p = vec2(uv.x * 2.2727, uv.y);
    float hoch = clamp((uv.y - HORIZONT) / (1.0 - HORIZONT), 0.0, 1.0);
    vec3 oben = mix(uDark, uTon, uTonMenge * 0.5) * 0.55;
    vec3 unten = mix(uAccent, uTon, uTonMenge);
    float glut = pow(clamp(1.0 - hoch, 0.0, 1.0), 2.0);
    vec3 col = mix(oben, unten, glut * 0.75);
    if (uHimmel == 0 || uHimmel == 2 || uHimmel == 3 || uHimmel == 9) {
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
    if (uHimmel == 4 || uHimmel == 6 || uHimmel == 8 || uHimmel == 5 || uHimmel == 10) {
      float w = noise(vec2(p.x * 2.6 - uZeit * 0.05, p.y * 6.0)) * 0.65 + noise(vec2(p.x * 6.0 - uZeit * 0.08, p.y * 13.0)) * 0.35;
      float wolke = smoothstep(0.42, 0.75, w) * smoothstep(0.1, 0.5, hoch);
      col = mix(col, uHimmel == 8 || uHimmel == 10 ? mix(vec3(0.95), unten, 0.35) : uTon * 0.75, wolke * (uHimmel == 5 ? 0.35 : 0.7));
    }
    if (uHimmel == 9) col += feuerwerk(p);
    if (uHimmel == 10) {
      float d = length(p - vec2(1.136, HORIZONT - 0.12));
      float bunt = (d - 0.44) / 0.15;
      vec3 farben = 0.55 + 0.45 * cos(6.28318 * (vec3(0.0, 0.67, 0.33) + (1.0 - bunt) * 0.8));
      col = mix(col, farben, smoothstep(0.0, 0.12, bunt) * smoothstep(1.0, 0.88, bunt) * (0.62 + 0.2 * uPuls));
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
    // Wasser, Fahrbahn und Tanzboden decken den Himmel unter dem Horizont zu
    vec3 col = vec3(0.0);
    if (uv.y >= HORIZONT || uWasser + uStrasse + uTanz < 0.5) col = himmel(uv);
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
      if (uTanz > 0.5) {
        // Kacheln leuchten abwechselnd, alle zwei Schläge andere
        vec2 k = vec2((uv.x - 0.5) * 7.0 / (tief + 0.22), 2.4 / (tief + 0.22));
        vec2 i = floor(k);
        vec2 f = abs(fract(k) - 0.5);
        float h = hash(i + uSchlag * 0.37);
        float fuge = smoothstep(0.5, 0.42, max(f.x, f.y));
        vec3 kachel = h < 0.5 ? uAccent : h < 0.75 ? mix(uAccent, vec3(1.0), 0.5) : mix(uTon, uAccent, 0.4);
        col = mix(uDark * 0.2, kachel * (0.16 + 0.75 * step(0.55, fract(h * 7.0)) * (0.7 + 0.3 * uPuls)), fuge);
      }
    }
    vec2 kugel = vec2((uv.x - 0.33) * 2.2727, uv.y - 0.77);
    float kr = length(kugel) / 0.085;
    if (uTanz > 0.5) {
      // Lichtflecken der Discokugel wandern über Himmel und Boden
      vec2 fleck = vec2(atan(kugel.y, kugel.x + 0.0001) * 5.0 + uZeit * 0.35, 1.1 / (length(kugel) + 0.12));
      vec2 g = fract(fleck * vec2(1.0, 2.0)) - 0.5;
      col += mix(uAccent, vec3(1.0), 0.6) * smoothstep(0.24, 0.08, length(g)) * step(0.45, hash(floor(fleck * vec2(1.0, 2.0)))) * smoothstep(1.2, 3.0, kr) * (0.22 + 0.15 * uPuls);
    }
    vec3 fern = texture2D(uLand, clamp(uv + vec2(treiben * 0.004, 0.0), 0.0, 1.0)).rgb;
    vec3 nah = texture2D(uLand, clamp(uv + vec2(treiben * 0.011, 0.0), 0.0, 1.0)).rgb;
    col = mix(col, fernFarbe, fern.r);
    // das Zeichen steht zwischen Ferne und Nähe
    vec2 z = (uv - uPlatz.xy) / uPlatz.zw + 0.5;
    if (z.x > 0.0 && z.x < 1.0 && z.y > 0.0 && z.y < 1.0) {
      vec3 s = texture2D(uZeichen, z).rgb;
      if (uZeiger.x >= 0.0) {
        // Uhr: Minuten- und Stundenzeiger
        vec2 q = (z - 0.5) * vec2(2.0, 1.0);
        vec2 m = vec2(sin(uZeiger.x), cos(uZeiger.x));
        vec2 st = vec2(sin(uZeiger.y), cos(uZeiger.y));
        s.b += smoothstep(0.026, 0.014, length(q - m * clamp(dot(q, m), 0.0, 0.3)));
        s.b += smoothstep(0.036, 0.022, length(q - st * clamp(dot(q, st), 0.0, 0.19)));
        s.b = min(s.b, 1.0);
      }
      col = mix(col, uDark * 0.12, s.r);
      col += mix(uAccent, vec3(1.0), 0.45) * s.b * (0.85 + 0.35 * uPuls);
    }
    col = mix(col, uDark * 0.16, nah.g);
    vec3 warm = mix(vec3(1.0, 0.82, 0.5), uAccent, 0.35);
    // Refrain: Lichter und Fenster gehen abwechselnd an, alle zwei Schläge andere
    float an = mix(1.0, 0.45 + 1.1 * step(0.45, hash(vec2(floor(uv.x * 34.0), uSchlag))), uNah);
    col += warm * nah.b * an * (0.75 + 0.3 * uPuls);
    if (uTanz > 0.5) {
      // Discokugel mit Aufhängung: Spiegel blitzen reihum auf
      col = mix(col, uDark * 0.2, smoothstep(0.004, 0.002, abs(kugel.x)) * step(0.0, kugel.y));
      if (kr < 1.0) {
        vec2 k = kugel / 0.085;
        float tiefe = sqrt(max(1.0 - kr * kr, 0.0));
        vec2 netz = vec2(atan(k.x, tiefe + 0.0001) * 4.0 + uZeit * 0.5, asin(clamp(k.y, -1.0, 1.0)) * 4.0);
        vec2 f = abs(fract(netz) - 0.5);
        float glanz = hash(floor(netz) + 2.0);
        vec3 spiegel = mix(uDark, mix(uAccent, vec3(1.0), 0.6), 0.25 + 0.5 * glanz * tiefe);
        spiegel += vec3(1.0) * step(0.8, glanz) * (0.4 + 0.6 * uPuls);
        col = mix(uDark * 0.25, spiegel, smoothstep(0.5, 0.4, max(f.x, f.y)));
      }
    }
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

/** Horizont der Bilder (0–1 von unten), wie im Shader */
const HORIZONT = 0.351;
const FUNKEN = [new Color(1, 0.78, 0.4), new Color(0.65, 0.85, 1)];
const WEISS = new Color(1, 1, 1);
/** Vier Raketen im Wechsel, rein aus der Songzeit – hier statt im Shader, der es für jeden Pixel neu rechnen müsste */
function raketen(t: number, accent: Color, orte: Vector4[], farben: Vector4[]) {
  orte.forEach((o, k) => {
    const lauf = t / 2.8 + k * 0.27;
    const nr = Math.floor(lauf);
    const ab = lauf - nr;
    const r = rng(`rakete:${k}:${nr}`);
    // steht nach dem Aufgehen noch und sinkt dann langsam
    o.set(
      0.55 + 1.2 * r.next(),
      HORIZONT + 0.24 + 0.28 * r.next() - ab * ab * 0.07,
      (0.17 + 0.1 * r.next()) * (1 - Math.exp(-ab * 5)),
      ab,
    );
    const wahl = r.next();
    const farbe = wahl < 0.4 ? accent.clone().lerp(WEISS, 0.25) : FUNKEN[wahl < 0.7 ? 0 : 1]!;
    farben[k]!.set(farbe.r, farbe.g, farbe.b, (nr % 50) + k * 9);
  });
}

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
      uTanz: { value: 0 },
      uZeiger: { value: [-1, 0] },
      uRaketen: { value: Array.from({ length: 4 }, () => new Vector4()) },
      uFarben: { value: Array.from({ length: 4 }, () => new Vector4()) },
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
    u.uTanz!.value = b.ort === "tanzflaeche" ? 1 : 0;
    // die Zeiger laufen mit dem Song, als vergingen die Stunden: um Mitternacht geht es los
    u.uZeiger!.value = b.zeichen === "uhr" ? [(t * 0.5) % TAU, (t * 0.5) / 12] : [-1, 0];
    if (b.himmel === "feuerwerk")
      raketen(t, u.uAccent!.value as Color, u.uRaketen!.value as Vector4[], u.uFarben!.value as Vector4[]);
    u.uHimmel!.value = himmelArten.indexOf(b.himmel);
    // fährt durchs Bild und kommt links wieder herein; Stehendes atmet mit dem Schlag
    const weg = 1 + p.b;
    const x = p.tempo ? ((p.x + p.b / 2 + seit * p.tempo * (b.refrain ? 2 : 1)) % weg) - p.b / 2 : p.x;
    const gross = p.b * (ATMET.has(b.zeichen) ? 1 + (0.07 + 0.06 * nah) * f.signal.pulse : 1);
    let y = p.y;
    let breit = gross;
    let dx = 0;
    if (b.zeichen === "schiff") y += 0.008 * Math.sin(t * 1.3);
    // Ballons steigen vom Horizont auf und oben aus dem Bild, dann kommen die nächsten
    if (b.zeichen === "ballons") {
      y = 0.4 + ((0.24 + seit * 0.035) % 0.8);
      dx = 0.02 * Math.sin(t * 0.7);
    }
    if (b.zeichen === "schmetterling") {
      y += 0.05 * Math.sin(t * 0.9);
      breit *= 0.65 + 0.35 * Math.cos(t * 7);
    }
    // das Telefon rüttelt beim Klingeln: zwei Sekunden an, eine Sekunde Ruhe
    if (b.zeichen === "telefon" && t % 3 < 2) dx = 0.003 * Math.sin(t * 60);
    u.uPlatz!.value = [x + dx, y, breit, gross * 0.5 * (10 / 4.4)];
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
