"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposerContext } from "@react-three/postprocessing";
import { Pass, RenderPass, type EffectComposer } from "postprocessing";
import { use, useEffect, useMemo, useRef, type RefObject } from "react";
import {
  HalfFloatType,
  LinearFilter,
  NoBlending,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type DepthTexture,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from "three";
import type { Schaerfe } from "@/lib/stage/tiefenschaerfe";
import type { Frame } from "./types";

const PUNKTE = 28;
/** Punkte gleichmäßig in der Kreisscheibe (Sonnenblume): ergibt runde, gefüllte Lichtflecken */
const SCHEIBE = Array.from({ length: PUNKTE }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / PUNKTE);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return `vec2(${(r * Math.cos(a)).toFixed(5)}, ${(r * Math.sin(a)).toFixed(5)})`;
}).join(", ");

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

/** Unschärfe 0..1 aus der Tiefe (unschaerfeBei in lib/stage/tiefenschaerfe.ts, ohne den Radius) */
const unschaerfe = /* glsl */ `
  #include <common>
  #include <packing>
  uniform highp sampler2D tTiefe;
  uniform float uNah;
  uniform float uFern;
  uniform float uAb;
  // −1: der Vordergrund ist unscharf, 1: der Hintergrund
  uniform float uSeite;
  float unschaerfe(vec2 uv) {
    float m = -perspectiveDepthToViewZ(texture2D(tTiefe, uv).x, uNah, uFern);
    return clamp(uSeite * (1.0 - uAb / max(m, 0.01)), 0.0, 1.0);
  }
`;

/** Halbe Größe: Farbe nur aus den unscharfen der vier Pixel, sonst liefe die Figur als Saum in den Hintergrund */
const kleinShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tBild;
  uniform vec2 uPixel;
  ${unschaerfe}
  void main() {
    vec4 summe = vec4(0.0);
    vec3 alle = vec3(0.0);
    float tief = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 uv = vUv + uPixel * (vec2(float(i % 2), float(i / 2)) - 0.5);
      // ein einziger ungültiger Pixel würde sonst als Scheibe ins Bild wandern
      vec3 c = clamp(texture2D(tBild, uv).rgb, 0.0, 64.0);
      float u = unschaerfe(uv);
      alle += c;
      summe += vec4(c, 1.0) * step(0.0001, u);
      tief = max(tief, u);
    }
    gl_FragColor = vec4(summe.a > 0.0 ? summe.rgb / summe.a : alle * 0.25, tief);
  }
`;

/** Scheibe um jeden Pixel; was scharf ist, zählt nicht mit – so bleibt um die Figur kein Lichthof */
const scheibeShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tBild;
  uniform vec2 uRadius;
  uniform float uSeite;
  const vec2 SCHEIBE[${PUNKTE}] = vec2[${PUNKTE}](${SCHEIBE});
  void main() {
    vec4 mitte = texture2D(tBild, vUv);
    if (uSeite < 0.0) {
      // Vordergrund: jeder unscharfe Punkt legt sich als Scheibe auch über das Scharfe daneben, nach außen immer dünner (a)
      vec4 vorn = vec4(0.0);
      for (int i = 0; i < ${PUNKTE}; i++) {
        vec4 s = texture2D(tBild, vUv + SCHEIBE[i] * uRadius);
        float w = step(0.0001, s.a) * clamp(1.0 + (s.a - length(SCHEIBE[i])) * 8.0, 0.0, 1.0);
        // kleine Scheiben treffen nur wenige der Punkte
        vorn += vec4(s.rgb, 1.0) * w / ((s.a + 0.06) * (s.a + 0.06));
      }
      // genau am Umriss liegt die halbe Scheibe auf dem Punkt: dort voll deckend, sonst bliebe innen eine Kante stehen
      float deckt = clamp(vorn.a * ${(2.6 / PUNKTE).toFixed(5)}, 0.0, 1.0);
      gl_FragColor = vec4(vorn.a > 0.0 ? vorn.rgb / vorn.a : mitte.rgb, deckt);
      return;
    }
    // unter der Figur mit dem Hintergrund daneben füllen: die weiche Vergrößerung greift am Rand darauf zu
    float eigen = mitte.a > 0.0 ? mitte.a : 1.0;
    vec4 summe = vec4(mitte.rgb, 1.0) * step(0.0001, mitte.a);
    for (int i = 0; i < ${PUNKTE}; i++) {
      vec4 s = texture2D(tBild, vUv + SCHEIBE[i] * uRadius * eigen);
      float w = step(0.0001, s.a) * clamp(1.0 + (s.a - length(SCHEIBE[i]) * eigen) * 8.0, 0.0, 1.0);
      summe += vec4(s.rgb, 1.0) * w;
    }
    gl_FragColor = vec4(summe.a > 0.0 ? summe.rgb / summe.a : mitte.rgb, 1.0);
  }
`;

const mischShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tBild;
  uniform sampler2D tWeich;
  uniform vec2 uPixel;
  uniform float uRadiusPx;
  ${unschaerfe}
  void main() {
    vec4 scharf = texture2D(tBild, vUv);
    gl_FragColor = scharf;
    float anteil = smoothstep(0.4, 2.0, unschaerfe(vUv) * uRadiusPx);
    if (anteil == 0.0 && uSeite > 0.0) return;
    // vier Nachbarn glätten die Lücken zwischen den Punkten der Scheibe
    vec4 weich = 0.25 * (texture2D(tWeich, vUv + uPixel * vec2(1.5, 0.5)) + texture2D(tWeich, vUv + uPixel * vec2(-0.5, 1.5))
      + texture2D(tWeich, vUv + uPixel * vec2(-1.5, -0.5)) + texture2D(tWeich, vUv + uPixel * vec2(0.5, -1.5)));
    if (uSeite < 0.0) anteil = max(anteil, weich.a);
    gl_FragColor = vec4(mix(scharf.rgb, weich.rgb, anteil), scharf.a);
  }
`;

const material = (fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

/** Drei Durchgänge (halbe Größe, Scheibe, mischen); ausgeschaltet überspringt der Composer den Pass ganz */
class TiefenschaerfePass extends Pass {
  private readonly tiefe = {
    tTiefe: { value: null as Texture | null },
    uNah: { value: 0.1 },
    uFern: { value: 1000 },
    uAb: { value: 1 },
    uSeite: { value: 1 },
  };
  private readonly klein = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter });
  private readonly weich = this.klein.clone();
  private readonly groesse = new Vector2(1, 1);
  private readonly verkleinern = material(kleinShader, {
    ...this.tiefe,
    tBild: { value: null },
    uPixel: { value: new Vector2() },
  });
  private readonly scheibe = material(scheibeShader, {
    tBild: { value: this.klein.texture },
    uRadius: { value: new Vector2() },
    uSeite: this.tiefe.uSeite,
  });
  private readonly mischen = material(mischShader, {
    ...this.tiefe,
    tBild: { value: null },
    tWeich: { value: this.weich.texture },
    uPixel: { value: new Vector2() },
    uRadiusPx: { value: 0 },
  });
  /** einmal gezeichnet: die Shader sind übersetzt, bevor die erste Nahaufnahme kommt (sonst ruckelt der Schnitt) */
  private bereit = false;

  constructor() {
    super("TiefenschaerfePass");
    this.needsDepthTexture = true;
  }

  stelle(s: Schaerfe | null, camera: PerspectiveCamera, composer: EffectComposer) {
    const radius = s?.radius ?? 0;
    this.enabled = radius > 0 || !this.bereit;
    // der Composer kopiert die Tiefe sonst in jedem Bild, auch wenn sie niemand liest
    for (const p of composer.passes) if (p instanceof RenderPass) p.needsDepthBlit = this.enabled;
    this.tiefe.uAb.value = s?.abM ?? 1;
    this.tiefe.uSeite.value = s?.vorn ? -1 : 1;
    this.tiefe.uNah.value = camera.near;
    this.tiefe.uFern.value = camera.far;
    const { x, y } = this.groesse;
    this.mischen.uniforms.uRadiusPx!.value = radius * y;
    (this.scheibe.uniforms.uRadius!.value as Vector2).set((radius * y) / x, radius);
  }

  override setDepthTexture(t: DepthTexture) {
    this.tiefe.tTiefe.value = t;
  }

  override setSize(width: number, height: number) {
    this.groesse.set(width, height);
    this.klein.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    this.weich.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    (this.verkleinern.uniforms.uPixel!.value as Vector2).set(1 / width, 1 / height);
    (this.mischen.uniforms.uPixel!.value as Vector2).set(1 / width, 1 / height);
  }

  override render(renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget, outputBuffer: WebGLRenderTarget) {
    this.bereit = true;
    this.verkleinern.uniforms.tBild!.value = inputBuffer.texture;
    this.mischen.uniforms.tBild!.value = inputBuffer.texture;
    for (const [m, ziel] of [
      [this.verkleinern, this.klein],
      [this.scheibe, this.weich],
      [this.mischen, this.renderToScreen ? null : outputBuffer],
    ] as const) {
      this.fullscreenMaterial = m;
      renderer.setRenderTarget(ziel);
      renderer.render(this.scene, this.camera);
    }
  }

  override dispose() {
    for (const x of [this.klein, this.weich, this.verkleinern, this.scheibe, this.mischen]) x.dispose();
  }
}

/**
 * Tiefenschärfe im Composer, vor dem Bloom: Lichter im Hintergrund verschwimmen erst und leuchten dann. Die Werte stehen
 * im Frame (der Director kennt die Kamera). `aus` bei hoher Last: der Pass bleibt stehen, das spart den Neuaufbau.
 */
export function Tiefenschaerfe({ frameRef, aus }: { frameRef: RefObject<Frame>; aus: boolean }) {
  const pass = useMemo(() => new TiefenschaerfePass(), []);
  const { composer } = use(EffectComposerContext);
  const ref = useRef<TiefenschaerfePass>(null);
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(
    () => () => {
      pass.dispose();
      canvas.removeAttribute("data-schaerfe");
    },
    [pass, canvas],
  );
  useFrame(({ gl, camera }) => {
    const s = aus ? null : (frameRef.current.schaerfe ?? null);
    ref.current?.stelle(s, camera as PerspectiveCamera, composer);
    // für Tests und Debug: „1“ läuft, „vorn“ für den Vordergrund, leer ist gerade aus, ohne Marke gibt es sie in dieser Stufe nicht
    const marke = s && s.radius > 0 ? (s.vorn ? "vorn" : "1") : "";
    if (gl.domElement.dataset.schaerfe !== marke) gl.domElement.dataset.schaerfe = marke;
  });
  return <primitive ref={ref} object={pass} />;
}
