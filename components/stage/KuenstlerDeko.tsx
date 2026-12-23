"use client";

import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import { CanvasTexture, Color, DoubleSide, type Group, type MeshBasicMaterial, SRGBColorSpace, type ShaderMaterial } from "three";
import type { Motive } from "@/lib/stage/identitaet";
import type { LightFrame } from "@/lib/stage/lights";
import type { Theme } from "@/lib/stage/themes";
import { Instances, mat } from "./instances";
import { TRUSS_Y, TRUSS_Z } from "./layout";
import { useReleaseTexture } from "./release-texture";
import { useShaderArgs } from "./shader-args";
import type { Frame } from "./types";

/** Banner: Größe (m) und Abstand von der Mitte */
const BANNER_W = 1.15;
const BANNER_H = 2.9;
const BANNER_X = 5.9;
/** so lange (ms) rollt es im Intro ab */
const ROLL_MS = 3500;

/** Bannerbild: das Cover groß und dunkel als Grund, in der Mitte scharf, darunter der Künstler */
function drawBanner(img: CanvasImageSource, name: string, album: string, dark: string, accent: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 646;
  const g = c.getContext("2d")!;
  const { width: w, height: h } = c;
  // Grund: Ausschnitt aus der Mitte des Covers, auf die Höhe gezogen und abgedunkelt
  g.drawImage(img, (w - h) / 2, 0, h, h);
  g.globalAlpha = 0.72;
  g.fillStyle = dark;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
  g.drawImage(img, 22, 120, w - 44, w - 44);
  g.fillStyle = accent;
  g.fillRect(22, 92, w - 44, 6);
  g.fillRect(22, h - 40, w - 44, 6);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const line = (text: string, y: number, size: number, color: string) => {
    g.font = `900 ${size}px system-ui, sans-serif`;
    const tw = g.measureText(text).width;
    if (tw > w - 40) g.font = `900 ${Math.max(16, Math.floor((size * (w - 40)) / tw))}px system-ui, sans-serif`;
    g.fillStyle = color;
    g.fillText(text, w / 2, y, w - 24);
  };
  line(name.toLocaleUpperCase("de-DE"), 412, 60, "#ffffff");
  line(album, 480, 30, accent);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/**
 * Tour-Banner links und rechts der Bühne mit dem Cover des Albums. Sie rollen im Intro ab; läuft danach noch ein Song
 * vom selben Album, bleiben sie einfach hängen (die Stage behält die Komponente über den Schlüssel).
 */
export function AlbumBanner({
  coverUrl,
  name,
  album,
  dark,
  accent,
  trackKey,
  theme,
  frameRef,
  lightsRef,
}: {
  coverUrl: string;
  name: string;
  album: string;
  dark: string;
  accent: string;
  trackKey: string;
  theme: Theme;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
}) {
  const cover = useTexture(coverUrl);
  useReleaseTexture(cover, coverUrl);
  const tex = useMemo(
    () => drawBanner(cover.image as CanvasImageSource, name, album, dark, accent),
    [cover, name, album, dark, accent],
  );
  useEffect(() => () => tex.dispose(), [tex]);
  // der Song, mit dem die Banner kamen: nur dort rollen sie ab
  const [erster] = useState(trackKey);
  const cloth = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  useFrame(() => {
    const u = erster === trackKey ? Math.min(1, Math.max(0.02, frameRef.current.t / ROLL_MS)) : 1;
    if (cloth.current) cloth.current.scale.y = u * u * (3 - 2 * u);
    const lf = lightsRef.current;
    material.current?.color.setScalar((0.5 + 0.22 * (lf?.signal.pulse ?? 0)) * (1 - 0.85 * (lf?.blackout ?? 0)));
  });
  return (
    <group position={[0, TRUSS_Y - 0.1, TRUSS_Z + 0.5]}>
      <Instances matrices={theme.truss === "keine" ? ROHRE_MIT_MAST : ROHRE}>
        <cylinderGeometry args={[0.03, 0.03, 1, 8]} />
        <meshStandardMaterial color="#44444e" metalness={0.7} roughness={0.4} />
      </Instances>
      <group ref={cloth}>
        <Instances matrices={BANNER}>
          <planeGeometry args={[BANNER_W, BANNER_H]} />
          <meshBasicMaterial ref={material} map={tex} side={DoubleSide} fog={false} />
        </Instances>
      </group>
    </group>
  );
}

const BANNER = [-1, 1].map((s) => mat({ p: [s * BANNER_X, -BANNER_H / 2, 0], r: [0, -s * 0.18, 0] }));
const ROHRE = [-1, 1].map((s) => mat({ p: [s * (BANNER_X - 0.1), 0, 0], r: [0, 0, Math.PI / 2], s: [1, 1.5, 1] }));
const MAST_H = TRUSS_Y + 0.16;
const ROHRE_MIT_MAST = [...ROHRE, ...[-1, 1].map((s) => mat({ p: [s * (BANNER_X + 0.65), -MAST_H / 2, 0], s: [1, MAST_H, 1] }))];

/** Fahnenmast links hinten am Rand des Podests (rechts stünde die Fahne vor dem Banner) */
const FAHNE_X = 4.55;
const FAHNE_Z = -1.0;
const MAST = 3.0;
const FAHNE_W = 1.05;
const FAHNE_H = 0.68;

function drawFahne(m: Motive) {
  const c = document.createElement("canvas");
  c.width = 384;
  c.height = 248;
  const g = c.getContext("2d")!;
  const { width: w, height: h } = c;
  g.fillStyle = m.farbe;
  g.fillRect(0, 0, w, h);
  g.fillStyle = m.zweit;
  if (m.muster === "streifen") {
    g.fillRect(0, h * 0.14, w, h * 0.12);
    g.fillRect(0, h * 0.74, w, h * 0.12);
  } else if (m.muster === "raute") {
    g.beginPath();
    g.moveTo(w / 2, 6);
    g.lineTo(w - 16, h / 2);
    g.lineTo(w / 2, h - 6);
    g.lineTo(16, h / 2);
    g.fill();
  } else if (m.muster === "sonne") {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      g.beginPath();
      g.moveTo(w / 2, h / 2);
      g.lineTo(w / 2 + Math.cos(a) * w, h / 2 + Math.sin(a) * w);
      g.lineTo(w / 2 + Math.cos(a + 0.26) * w, h / 2 + Math.sin(a + 0.26) * w);
      g.fill();
    }
  } else {
    g.fillRect(w * 0.28, 0, w * 0.1, h);
    g.fillRect(0, h * 0.42, w, h * 0.16);
  }
  // Initialen auf einer runden Fläche: auf jedem Muster lesbar
  g.fillStyle = "#101014";
  g.beginPath();
  g.arc(w / 2, h / 2, h * 0.33, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${m.initialen.length > 1 ? 88 : 116}px system-ui, sans-serif`;
  g.fillText(m.initialen, w / 2, h / 2 + 4);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

const fahneShader = {
  vertexShader: /* glsl */ `
    uniform float uTime;
    varying vec2 vUv; varying float vShade;
    void main() {
      vUv = uv;
            float w = uv.x;
      float wave = sin(uTime * 2.4 - w * 5.0) * 0.13 * w + sin(uTime * 4.1 - w * 9.0) * 0.03 * w;
      vec3 p = position + vec3(0.0, -0.1 * w * w + sin(uTime * 1.7 - w * 3.0) * 0.03 * w, wave);
      vShade = 0.75 + 0.25 * cos(uTime * 2.4 - w * 5.0);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D uMap; uniform float uLight;
    varying vec2 vUv; varying float vShade;
    void main() {
      gl_FragColor = vec4(texture2D(uMap, vUv).rgb * vShade * uLight, 1.0);
      #include <colorspace_fragment>
    }
  `,
};

/** Fahne des Künstlers in seinen festen Farben (lib/stage/identitaet.ts) */
export function KuenstlerFahne({
  motive,
  frameRef,
  lightsRef,
}: {
  motive: Motive;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
}) {
  const tex = useMemo(() => drawFahne(motive), [motive]);
  useEffect(() => () => tex.dispose(), [tex]);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uLight: { value: 0.6 }, uMap: { value: tex } }), [tex]);
  useFrame(() => {
    const u = material.current?.uniforms;
    if (!u) return;
    const lf = lightsRef.current;
    u.uTime!.value = frameRef.current.t / 1000;
    u.uLight!.value = (0.5 + 0.2 * (lf?.signal.pulse ?? 0)) * (1 - 0.85 * (lf?.blackout ?? 0));
  });
  const args = useShaderArgs({ ...fahneShader, uniforms });
  const farbe = useMemo(() => new Color(motive.zweit), [motive.zweit]);
  return (
    <group>
      <Instances matrices={MASTEN}>
        <cylinderGeometry args={[0.022, 0.028, MAST, 8]} />
        <meshStandardMaterial color="#9a9aa4" metalness={0.8} roughness={0.3} />
      </Instances>
      <Instances matrices={KNAUF}>
        <sphereGeometry args={[0.05, 12, 10]} />
        <meshStandardMaterial color={farbe} metalness={0.5} roughness={0.3} />
      </Instances>
      <Instances matrices={FAHNEN}>
        <planeGeometry args={[FAHNE_W, FAHNE_H, 18, 4]} />
        <shaderMaterial ref={material} args={args} side={DoubleSide} />
      </Instances>
    </group>
  );
}

const MASTEN = [mat({ p: [-FAHNE_X, -0.26 + MAST / 2, FAHNE_Z] })];
const KNAUF = [mat({ p: [-FAHNE_X, -0.26 + MAST, FAHNE_Z] })];
const FAHNEN = [mat({ p: [-FAHNE_X + FAHNE_W / 2, -0.26 + MAST - 0.08 - FAHNE_H / 2, FAHNE_Z] })];
