"use client";

import { useEffect, useMemo } from "react";
import {
  BufferAttribute,
  CanvasTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  SRGBColorSpace,
  type IUniform,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SIGN_TILES, signTiles } from "@/lib/stage/fan-signs";
import {
  SIGN_BOW,
  SIGN_RAISE_HEIGHT,
  SIGN_TOSS_FLIPS,
  SIGN_TOSS_HEIGHT,
  SIGN_WIGGLE,
  THANKS_SIGN_LEAN,
  THANKS_SIGN_NOD,
  LAUGH_SIGN_TILT,
} from "@/lib/stage/name-calls";
import { MOTION } from "./shared";
import { useShaderArgs } from "../shader-args";

/** Kacheln der Schilder-Textur: 2 Spalten × 4 Zeilen */
const COLS = 2;
const ROWS = SIGN_TILES / COLS;
const TILE_W = 256;
const TILE_H = 160;

/** Schilder-Textur: abwechselnd weißer Karton mit Filzstift und schwarzes Schild mit Leuchtschrift */
function signAtlas(texts: string[], accent: string): CanvasTexture | null {
  if (typeof document === "undefined" || !texts.length) return null;
  const c = document.createElement("canvas");
  c.width = TILE_W * COLS;
  c.height = TILE_H * ROWS;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  texts.forEach((text, i) => {
    const x = (i % COLS) * TILE_W;
    const y = Math.floor(i / COLS) * TILE_H;
    const neon = i % 3 === 2;
    ctx.fillStyle = neon ? "#0d0b12" : "#f3ede2";
    ctx.fillRect(x + 4, y + 4, TILE_W - 8, TILE_H - 8);
    // Schrift so groß wie möglich (eine Zeile, bei Bedarf zwei)
    const words = text.split(" ");
    const lines =
      text.length > 12 && words.length > 1
        ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")]
        : [text];
    let size = 72;
    const fits = () => {
      ctx.font = `900 ${size}px system-ui, sans-serif`;
      return lines.every((l) => ctx.measureText(l).width <= TILE_W - 28) && size * lines.length * 1.05 <= TILE_H - 24;
    };
    while (size > 18 && !fits()) size -= 4;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = neon ? accent : text.includes("♥") && text.length <= 3 ? "#e0245e" : i % 2 ? accent : "#141018";
    if (neon) {
      ctx.shadowColor = accent;
      ctx.shadowBlur = 18;
    }
    lines.forEach((l, k) => ctx.fillText(l, x + TILE_W / 2, y + TILE_H / 2 + (k - (lines.length - 1) / 2) * size * 1.05));
    ctx.shadowBlur = 0;
  });
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Schild (Brett) über dem Kopf, darunter der Stiel – in Personen-Koordinaten (Blick zur Bühne = +z) */
function signGeometry() {
  const board = new PlaneGeometry(0.78, 0.49).translate(0, 2.08, 0.05);
  const pole = new PlaneGeometry(0.035, 0.42).translate(0, 1.66, 0.05);
  const part = (g: PlaneGeometry, id: number) => {
    g.setAttribute("aPart", new BufferAttribute(new Float32Array(g.getAttribute("position").count).fill(id), 1));
    return g;
  };
  return mergeGeometries([part(board, 0), part(pole, 1)])!;
}

/**
 * Fan-Schilder: einige Leute in den vorderen Reihen halten Schilder hoch (ein Draw-Call). Die Bewegung kommt aus
 * derselben Publikums-Logik wie die Silhouetten – das Schild springt und wiegt mit seinem Träger.
 */
export function FanSigns({
  texts,
  accent,
  holders,
  uniforms,
  fan,
}: {
  texts: string[];
  accent: string;
  /** Plätze der Träger: je 3 Werte Platz (x, z, Größe) und 4 Zufallswerte, 3 für den Sitz beim Rudern */
  holders: { spot: Float32Array; rand: Float32Array; sitz: Float32Array; count: number };
  uniforms: Record<string, IUniform>;
  /** Geschichte im Publikum: nur dieser Träger hält das Schild des Fans (Kachel `tile`), die anderen die übrigen */
  fan?: { holder: number; tile: number };
}) {
  const atlas = useMemo(() => signAtlas(texts, accent), [texts, accent]);
  const geometry = useMemo(() => {
    const base = signGeometry();
    const g = new InstancedBufferGeometry();
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    g.setAttribute("aPart", base.getAttribute("aPart"));
    g.setIndex(base.getIndex());
    g.setAttribute("aSpot", new InstancedBufferAttribute(holders.spot, 3));
    g.setAttribute("aRand", new InstancedBufferAttribute(holders.rand, 4));
    g.setAttribute("aSitz", new InstancedBufferAttribute(holders.sitz, 3));
    g.setAttribute("aTile", new InstancedBufferAttribute(signTiles(holders.count, texts.length, fan), 1));
    // Nummer des Trägers ab 1 (wie aSign der Silhouetten): das Schild des Fans geht mit ihm auf die Bühne
    g.setAttribute(
      "aHolder",
      new InstancedBufferAttribute(
        Float32Array.from({ length: holders.count }, (_, i) => i + 1),
        1,
      ),
    );
    g.instanceCount = holders.count;
    return g;
  }, [holders, texts.length, fan]);
  const signUniforms = useMemo(() => ({ ...uniforms, uAtlas: { value: atlas } }), [uniforms, atlas]);
  useEffect(
    () => () => {
      geometry.dispose();
      atlas?.dispose();
    },
    [geometry, atlas],
  );
  const shaderArgs1 = useShaderArgs({
    uniforms: signUniforms,
    vertexShader: /* glsl */ `
              attribute vec3 aSpot; attribute vec4 aRand; attribute float aPart; attribute float aTile; attribute float aHolder;
              uniform float uFanSign, uFanGone;
              ${MOTION}
              uniform float uEnergy, uLeadSign, uLeadTile, uSignToss, uSignRaise, uSignSpin, uSignWiggle, uThanksLook, uThanksNod, uLaugh;
              varying vec2 vUv; varying float vPart; varying float vTile; varying vec3 vW; varying float vBlank;
              void main() {
                vec3 p = position;
                prep(aSpot, aRand);
                // Schild im Takt hoch und runter, leicht schräg – jeder etwas anders
                float bob = (0.04 + 0.05 * uJump) * sin(uBeats * PI + aRand.z * 6.0);
                float tilt = 0.12 * sin(uTime * 0.9 + aRand.x * 9.0);
                // zum Schluss: alle recken das Schild mit dem Namen des Leads hoch, gerade, und es wippt auf jedem Klatscher
                float hit = klatscher();
                bob = mix(bob, 0.3 + 0.1 * hit, uLeadSign);
                tilt *= 1.0 - 0.8 * uLeadSign;
                // nach dem Fangen, zum letzten Klatscher: alle recken ihr Schild gleichzeitig noch einmal hoch, kerzengerade
                bob += ${SIGN_RAISE_HEIGHT.toFixed(4)} * uSignRaise;
                tilt *= 1.0 - uSignRaise;
                // vorderste Reihe zum Schluss: mit beiden Händen gerade über den Kopf, statt die Nachbarn zu fassen
                bob += 0.2 * uFrontHold * gFront;
                tilt *= 1.0 - uFrontHold * gFront;
                // vorderste Reihe: zum Dank fürs Klatschen wippt das Schild kurz zum einen, dann zum anderen Nachbarn
                tilt += ${SIGN_WIGGLE.toFixed(3)} * uSignWiggle * gFront;
                // … und nach dem Daumen hoch nickt es mit dem Träger erst dem linken, dann dem rechten Nachbarn zu
                tilt -= ${THANKS_SIGN_LEAN.toFixed(3)} * uThanksLook * gFront;
                // … und federt mit dem Träger bei jedem Schulterklopfer der Nachbarn kurz ein
                bob -= patDip();
                // … und hält es nur noch mit einer Hand, während er dem Nachbarn zurückklopft
                tilt += patBackTilt();
                bob -= patBackDrop();
                vec2 c = vec2(0.0, 1.66);
                vec2 d = p.xy - c;
                p.xy = c + vec2(d.x * cos(tilt) - d.y * sin(tilt), d.x * sin(tilt) + d.y * cos(tilt));
                p.y += bob;
                // vorderste Reihe zum letzten Schlag: das Schild einmal um den Stiel gedreht, kurz mit der Schrift zur Band
                float spin = 6.2832 * uSignSpin * gFront;
                vBlank = step(cos(spin), 0.0);
                vec2 sz = vec2(p.x, p.z - 0.05);
                p.xz = vec2(sz.x * cos(spin) + sz.y * sin(spin), -sz.x * sin(spin) + sz.y * cos(spin) + 0.05);
                // … und, die Schrift zur Band, kurz nach vorn geneigt wie eine kleine Verbeugung (um die Hände am Stiel)
                float bow = (${SIGN_BOW.toFixed(3)} * uSignBow + ${THANKS_SIGN_NOD.toFixed(3)} * uThanksNod - ${LAUGH_SIGN_TILT.toFixed(3)} * uLaugh) * gFront;
                vec2 by = vec2(p.y - 1.66 - bob, p.z - 0.05);
                p.yz = vec2(1.66 + bob + by.x * cos(bow) - by.y * sin(bow), 0.05 + by.x * sin(bow) + by.y * cos(bow));
                // zum vorletzten Klatscher: Schild hoch in die Luft, ein Überschlag um die Querachse, wieder gefangen
                if (uSignToss > 0.0) {
                  float u = uSignToss;
                  float turn = ${(2 * Math.PI * SIGN_TOSS_FLIPS).toFixed(4)} * u * u * (3.0 - 2.0 * u);
                  vec2 h = vec2(1.9 + bob, 0.05);
                  vec2 e = p.yz - h;
                  p.yz = h + vec2(e.x * cos(turn) - e.y * sin(turn), e.x * sin(turn) + e.y * cos(turn));
                  p.y += ${(4 * SIGN_TOSS_HEIGHT).toFixed(4)} * u * (1.0 - u);
                }
                vW = toWorld(p, aSpot, aRand);
                // Fan der Geschichte im Publikum: auf der Bühne – sein Schild ist mit ihm weg
                if (uFanGone > 0.5 && abs(aHolder - uFanSign) < 0.5) vW.y -= 50.0;
                vUv = uv; vPart = aPart; vTile = uLeadSign > 0.5 ? uLeadTile : aTile;
                gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
              }
            `,
    fragmentShader: /* glsl */ `
              uniform sampler2D uAtlas; uniform vec3 uFogColor, uCam; uniform float uFogFar, uEnergy;
              varying vec2 vUv; varying float vPart; varying float vTile; varying vec3 vW; varying float vBlank;
              void main() {
                if (vPart > 0.5) { gl_FragColor = vec4(mix(vec3(0.12), uFogColor, 0.3), 1.0); return; }
                // von hinten (Kamera hinter dem Publikum) lesbar: Schrift dann gespiegelt zurück
                vec2 uv = vec2(gl_FrontFacing ? vUv.x : 1.0 - vUv.x, vUv.y);
                // zur Band gedreht: von hier nur die leere Rückseite (Farbe des Schilds ohne Schrift, vom Rand der Kachel)
                if (vBlank > 0.5) uv = vec2(0.04, 0.5);
                // Kachelnummer erst runden: interpoliert ist sie mal 1,9999, mal 2,0001 – sonst flackert die Kachel pixelweise
                float tile = floor(vTile + 0.5);
                float col = mod(tile, ${COLS}.0); float row = floor(tile / ${COLS}.0);
                vec2 a = vec2((col + uv.x) / ${COLS}.0, 1.0 - (row + 1.0 - uv.y) / ${ROWS}.0);
                vec3 tex = texture2D(uAtlas, a).rgb;
                // Bühnenlicht von vorn; etwas Grundhelligkeit, damit man sie in jeder Szene lesen kann
                vec3 color = tex * (0.55 + 0.35 * uEnergy);
                float fog = smoothstep(9.0, uFogFar, distance(uCam, vW));
                gl_FragColor = vec4(mix(color, uFogColor, fog * 0.8), 1.0);
              }
            `,
  });
  if (!atlas || !holders.count) return null;
  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <shaderMaterial side={2} args={shaderArgs1} />
    </mesh>
  );
}
