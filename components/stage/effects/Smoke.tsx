"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  type ShaderMaterial,
} from "three";
import type { Choreography } from "@/lib/dance/typen";
import { rng } from "@/lib/dance/rng";
import type { LightFrame } from "@/lib/stage/typen";
import { activeBursts, BURST_MS, groundFogLevel, planSmoke, PUFF_LIFE_MS, SMOKE_MACHINES } from "@/lib/stage/smoke";
import {
  CHORUS_DUST_BEAM,
  CHORUS_DUST_RAY_FLOOR,
  CHORUS_DUST_RAYS,
  CHORUS_DUST_RAY_SHARP,
  CHORUS_DUST_TINT,
  chorusDustAt,
  dustRayGain,
  dustRayHue,
  DUST_CHASE_DIM,
  DUST_CHASE_GROUP,
  DUST_CHASE_STEPS,
  DUST_FINALE_GAIN,
  dustRayFinale,
  DUST_FADE_SPAN,
  dustRayReach,
  DUST_LAST_FLASH,
  dustRayLastFlash,
  DUST_RAIN_COLOR,
  DUST_RAIN_DENSITY,
  DUST_RAIN_FALL,
  DUST_RAIN_GAIN,
  DUST_RAIN_LANES,
  DUST_RAIN_SHARE,
  DUST_RAIN_WIDTH,
  dustRayTurn,
  DUST_EMBER_GAIN,
  DUST_EMBER_HZ,
  DUST_EMBER_Y,
  dustEmber,
  dustEmberFrom,
} from "@/lib/stage/crowd";
import { umgebungMs, type Frame } from "../types";
import { NOT_ON_SCREENS, TRUSS_Y } from "../layout";
import { useShaderArgs } from "../shader-args";

/** Weiche, unregelmäßige Nebelwolke (einmal gezeichnet, für alle Teilchen) */
function puffTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const t = new CanvasTexture(c);
  if (!g) return t;
  const r = rng("nebel");
  for (let i = 0; i < 14; i++) {
    const x = 64 + (r.next() - 0.5) * 50;
    const y = 64 + (r.next() - 0.5) * 40;
    const rad = 22 + r.next() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, "rgba(255,255,255,0.22)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return t;
}

/** Staubwölkchen nach dem Refrain-Sprung: so viele, so dicht */
const DUST_PUFFS = 8;
const DUST_ALPHA = 0.16;

const v3 = (p: readonly number[]) => `vec3(${p.map((n) => n.toFixed(2)).join(", ")})`;

/**
 * Bühnennebel: Bodennebel (Trockeneis) und Schwaden aus zwei Nebelmaschinen – wenige große, weiche Teilchen in einem
 * Zeichenaufruf, Bewegung im Vertex-Shader, Farbe aus dem Bühnenlicht. Nahe an der Kamera ausgeblendet, damit keine
 * bildschirmfüllenden Flächen entstehen (das bremst den Pi am meisten). Ab Qualität „mittel“.
 */
export function Smoke({
  choreo,
  frameRef,
  lightsRef,
  ground,
  burst,
}: {
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  lightsRef: React.RefObject<LightFrame | null>;
  /** Anzahl Teilchen Bodennebel bzw. Maschinen-Schwaden (je Qualitätsstufe) */
  ground: number;
  burst: number;
}) {
  const size = useThree((s) => s.size);
  const mat = useRef<ShaderMaterial>(null);
  const bursts = useMemo(() => planSmoke(choreo), [choreo]);
  const tex = useMemo(() => puffTexture(), []);
  const geometry = useMemo(() => {
    const base = new PlaneGeometry(1, 1);
    const g = new InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    // dazu wenige Wölkchen Staub über den vorderen Reihen (Landung nach dem Refrain-Sprung)
    const n = ground + burst + DUST_PUFFS;
    const r = rng("nebel-teilchen");
    const seed = new Float32Array(n * 4).map(() => r.next());
    // 0 = Boden, 1 = Stoß A, 2 = Stoß B (die beiden jüngsten Stöße), 3 = Staub über der Menge
    const kind = Float32Array.from({ length: n }, (_, i) =>
      i >= ground + burst ? 3 : i < ground ? 0 : (i - ground) % 2 === 0 ? 1 : 2,
    );
    g.setAttribute("aSeed", new InstancedBufferAttribute(seed, 4));
    g.setAttribute("aKind", new InstancedBufferAttribute(kind, 1));
    g.instanceCount = n;
    return g;
  }, [ground, burst]);
  useEffect(
    () => () => {
      geometry.dispose();
      tex.dispose();
    },
    [geometry, tex],
  );
  const uniforms = useMemo(
    () => ({
      uTex: { value: tex },
      uTime: { value: 0 },
      uGround: { value: 0 },
      uAgeA: { value: -1 },
      uStrA: { value: 0 },
      uAgeB: { value: -1 },
      uStrB: { value: 0 },
      uColA: { value: new Color("#ffffff") },
      uColB: { value: new Color("#ffffff") },
      uLight: { value: 1 },
      uRayTurn: { value: 0 },
      uRayGain: { value: 1 },
      uRayAlt: { value: 0 },
      uRayFlip: { value: 0 },
      uRayStep: { value: 0 },
      uRayAll: { value: 0 },
      uRayReach: { value: 1 },
      uRayLast: { value: 0 },
      uEmber: { value: 0 },
      uEmberT: { value: 0 },
      uDust: { value: 0 },
      uDustAge: { value: 0 },
      uPx: { value: 500 },
    }),
    [tex],
  );
  const ballad = choreo.crowdStyle === "ballade";

  useFrame(({ camera, gl }) => {
    const u = mat.current?.uniforms;
    const lf = lightsRef.current;
    if (!u || !lf) return;
    const f = frameRef.current;
    const t = f.t;
    u.uTime!.value = umgebungMs(f) / 1000;
    const level = f.playing ? groundFogLevel(lf.scene, ballad) : 0.5;
    u.uGround!.value = level;
    const active = f.playing ? activeBursts(bursts, t) : [];
    const [a, b] = [active[0], active[1]];
    u.uAgeA!.value = a ? a.ageMs / 1000 : -1;
    u.uStrA!.value = a?.strength ?? 0;
    u.uAgeB!.value = b ? b.ageMs / 1000 : -1;
    u.uStrB!.value = b?.strength ?? 0;
    // Landung nach dem Refrain-Sprung: ein Hauch Staub steigt über den vorderen Reihen auf
    const dust = f.playing ? chorusDustAt(choreo, t) : null;
    u.uDust!.value = dust?.amount ?? 0;
    u.uDustAge!.value = (dust?.ageMs ?? 0) / 1000;
    (u.uColA!.value as Color).set(lf.signal.base);
    (u.uColB!.value as Color).set(lf.heads[0]?.color ?? lf.signal.accent);
    u.uLight!.value = (1 - 0.75 * lf.blackout) * (0.85 + 0.15 * lf.signal.pulse);
    // die Bahnen im Staub schwenken mit den Köpfen der Scheinwerfer
    u.uRayTurn!.value = dust ? dustRayTurn(lf.heads.map((h) => h.pan)) : 0;
    // … und blitzen auf den Schlag kurz heller
    u.uRayGain!.value = dustRayGain(lf.signal.pulse);
    // … und färben sich im Drop abwechselnd in den beiden Lichtfarben, auf jedem Schlag getauscht (dustRayHue)
    u.uRayAlt!.value = lf.scene === "drop" ? 1 : 0;
    u.uRayFlip!.value = dustRayHue(0, (t - (f.anchorMs ?? 0)) / choreo.beatMs);
    // … und laufen dabei nacheinander an wie ein Lauflicht (dustRayChase)
    u.uRayStep!.value = Math.floor(((t - (f.anchorMs ?? 0)) / choreo.beatMs) * DUST_CHASE_STEPS);
    // … bis zum Ende des Drops: im letzten Schlag leuchten alle Bahnen zugleich auf (dustRayFinale)
    u.uRayAll!.value = lf.scene === "drop" ? dustRayFinale(lf.dropLeftMs, choreo.beatMs) : 0;
    // … und verlöschen danach von außen nach innen (dustRayReach)
    u.uRayReach!.value = lf.scene === "drop" ? dustRayReach(lf.dropLeftMs, choreo.beatMs) : 1;
    // … die letzte Bahn in der Mitte blitzt noch einmal auf, bevor sie verlischt
    u.uRayLast!.value = dustRayLastFlash(u.uRayReach!.value as number);
    // … und nach dem Drop glühen die Funken unten im Staub noch kurz nach (wo der Regen beim Ende stand)
    const emberFrom = f.playing ? dustEmberFrom(choreo, t, f.dropMs) : null;
    u.uEmber!.value = emberFrom === null ? 0 : dustEmber(t - emberFrom);
    u.uEmberT!.value = (emberFrom ?? 0) / 1000;
    const fov = "fov" in camera ? (camera.fov as number) : 36;
    u.uPx!.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360));
    // für Tests und Debug
    const label = `${level >= 0.6 ? "boden" : ""}${active.length ? (level >= 0.6 ? ",stoss" : "stoss") : ""}`;
    if (gl.domElement.dataset.smoke !== label) gl.domElement.dataset.smoke = label;
  });

  const shaderArgs1 = useShaderArgs({
    uniforms,
    vertexShader: /* glsl */ `
              attribute vec4 aSeed; attribute float aKind;
              uniform float uTime, uGround, uAgeA, uStrA, uAgeB, uStrB, uDust, uDustAge;
              varying vec2 vUv; varying float vAlpha; varying float vMix; varying float vTint; varying vec2 vRay; varying float vY;
              const float BURST = ${(BURST_MS / 1000).toFixed(2)};
              const float LIFE = ${(PUFF_LIFE_MS / 1000).toFixed(2)};
              void main() {
                vec3 c; float size; float alpha;
                if (aKind > 2.5) {
                  // Staub nach dem Refrain-Sprung: über den vorderen Reihen, steigt langsam auf, wächst und verweht
                  float a = (aSeed.x - 0.5) * 1.6;
                  float r = 5.4 + aSeed.y * 2.2;
                  c = vec3(r * sin(a), 0.9 + aSeed.z * 0.5 + uDustAge * 0.45, r * cos(a));
                  size = 1.3 + aSeed.w * 1.0 + uDustAge * 0.8;
                  alpha = uDust * ${DUST_ALPHA.toFixed(2)};
                } else if (aKind < 0.5) {
                  // Bodennebel: liegt flach über Bühne und Bühnenkante, treibt langsam seitlich
                  float drift = uTime * (0.05 + aSeed.w * 0.06);
                  c = vec3(
                    mod(aSeed.x * 10.0 + drift + 5.0, 10.0) - 5.0,
                    0.18 + aSeed.z * 0.22 + 0.05 * sin(uTime * 0.4 + aSeed.w * 9.0),
                    -2.2 + aSeed.y * 6.2
                  );
                  size = 2.2 + aSeed.z * 1.6;
                  // an den Rändern des Streifens weich ausblenden (kein Aufploppen beim Umlaufen)
                  float edge = smoothstep(5.0, 4.0, abs(c.x));
                  alpha = uGround * 0.09 * (0.6 + 0.4 * sin(uTime * 0.3 + aSeed.x * 20.0)) * edge;
                } else {
                  // Schwade einer Nebelmaschine: im Stoß nach und nach ausgeblasen, gebremst, wächst und verblasst
                  float age = aKind < 1.5 ? uAgeA : uAgeB;
                  float str = aKind < 1.5 ? uStrA : uStrB;
                  float p = age - aSeed.y * BURST;
                  bool left = aSeed.x < 0.5;
                  vec3 o = left ? ${v3(SMOKE_MACHINES[0]!.pos)} : ${v3(SMOKE_MACHINES[1]!.pos)};
                  vec3 d = normalize((left ? ${v3(SMOKE_MACHINES[0]!.dir)} : ${v3(SMOKE_MACHINES[1]!.dir)})
                    + vec3(0.0, 0.0, (aSeed.z - 0.5) * 0.6));
                  float pp = max(p, 0.0);
                  c = o + d * (3.6 * (1.0 - exp(-pp * 0.8))) + vec3(sin(pp * 0.5 + aSeed.w * 6.0) * 0.3, pp * 0.06, 0.0);
                  size = 0.7 + 2.6 * (1.0 - exp(-pp * 0.45));
                  alpha = (age < 0.0 || p < 0.0 || p > LIFE) ? 0.0
                    : str * 0.13 * smoothstep(0.0, 0.5, p) * pow(1.0 - p / LIFE, 1.3);
                }
                vec4 mv = viewMatrix * vec4(c, 1.0);
                // langsam drehen, damit die Wolken nicht wie Stempel aussehen
                float a = aSeed.w * 6.2832 + uTime * (0.04 + aSeed.z * 0.05) * (aSeed.x < 0.5 ? 1.0 : -1.0);
                vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy * size;
                mv.xy += q;
                // nah an der Kamera ausblenden: keine Flächen über das ganze Bild (Füllrate auf dem Pi)
                alpha *= smoothstep(1.2, 3.5, -mv.z);
                vAlpha = alpha; vUv = uv; vMix = aSeed.z;
                // Staub nimmt fast ganz die Farbe des Refrain-Lichts an, Nebel bleibt halb grau
                vTint = aKind > 2.5 ? ${CHORUS_DUST_TINT.toFixed(2)} : 0.7;
                // Strahlen im Staub: Lage des Pixels von der Traverse aus gesehen (Bildraum, linear – genau interpoliert)
                vec4 rig = viewMatrix * vec4(0.0, ${TRUSS_Y.toFixed(1)}, 0.0, 1.0);
                vRay = vec2(mv.x - rig.x, rig.y - mv.y);
                // Höhe des Pixels über dem Boden (m, ungefähr: Bildschirm-oben ist fast Welt-oben) – für die Glut unten im Staub
                vY = c.y + q.y;
                gl_Position = alpha > 0.001 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
              }
            `,
    fragmentShader: /* glsl */ `
              uniform sampler2D uTex; uniform vec3 uColA, uColB; uniform float uLight;
              uniform float uTime;
              uniform float uRayTurn, uRayGain, uRayAlt, uRayFlip, uRayStep, uRayAll, uRayReach, uRayLast, uEmber, uEmberT;
              varying vec2 vUv; varying float vAlpha; varying float vMix; varying float vTint; varying vec2 vRay; varying float vY;
              void main() {
                float m = texture2D(uTex, vUv).a;
                // Nebel fängt das Bühnenlicht: Grundton grau, darüber die Farben der Scheinwerfer
                vec3 col = mix(vec3(0.5), mix(uColA, uColB, vMix), vTint) * uLight;
                // im Staub nach dem Refrain-Sprung zeichnen sich die Strahlen ab (schwenken mit den Köpfen der Scheinwerfer)
                if (vTint > 0.9) {
                  float angle = atan(vRay.x, vRay.y) - uRayTurn;
                  float phase = angle * ${CHORUS_DUST_RAYS.toFixed(1)};
                  float ray = pow(0.5 + 0.5 * cos(phase), ${CHORUS_DUST_RAY_SHARP.toFixed(1)});
                  // zum Ende des Drops: die äußeren Bahnen verlöschen zuerst, der Fächer schließt sich zur Mitte
                  if (uRayReach < 0.999) {
                    float edge = uRayReach * ${DUST_FADE_SPAN.toFixed(2)};
                    ray *= 1.0 - smoothstep(edge - 0.04, edge + 0.04, abs(angle));
                    // … die letzte in der Mitte blitzt noch einmal auf
                    ray *= 1.0 + ${DUST_LAST_FLASH.toFixed(2)} * uRayLast;
                  }
                  // im Drop: jede zweite Bahn in der anderen Lichtfarbe, auf jedem Schlag getauscht
                  float k = floor(phase / 6.2832 + 0.5);
                  float side = mod(k + uRayFlip, 2.0);
                  // … und laufen nacheinander an: jede ${DUST_CHASE_GROUP}. Bahn leuchtet, der Rest bleibt gedimmt
                  float lit = mod(k - uRayStep, ${DUST_CHASE_GROUP.toFixed(1)}) < 0.5 ? 1.0 : ${DUST_CHASE_DIM.toFixed(2)};
                  // … zum Ende des Drops leuchten alle Bahnen zugleich auf (kein Lauflicht mehr, heller)
                  lit = mix(lit, 1.0, uRayAll);
                  ray *= mix(1.0, lit, uRayAlt);
                  col = mix(col, mix(uColA, uColB, side) * uLight, uRayAlt);
                  col *= ${CHORUS_DUST_RAY_FLOOR.toFixed(2)} + ${CHORUS_DUST_BEAM.toFixed(2)} * uRayGain * ray * (1.0 + ${DUST_FINALE_GAIN.toFixed(2)} * uRayAll);
                  // … und durch die letzte, aufblitzende Bahn fällt ein Funkenregen (Zufall aus der Songzeit)
                  if (uRayLast > 0.001) {
                    float fall = (length(vRay) - uTime * ${DUST_RAIN_FALL.toFixed(2)}) * ${DUST_RAIN_DENSITY.toFixed(2)};
                    float lane = floor(angle * ${DUST_RAIN_LANES.toFixed(1)});
                    float h = fract(sin(floor(fall) * 12.9898 + lane * 78.233) * 43758.5453);
                    float glint = step(${(1 - DUST_RAIN_SHARE).toFixed(2)}, h) * pow(1.0 - fract(fall), 8.0);
                    float inRay = 1.0 - smoothstep(${DUST_RAIN_WIDTH.toFixed(3)} * 0.5, ${DUST_RAIN_WIDTH.toFixed(3)}, abs(angle));
                    col += vec3(${new Color(DUST_RAIN_COLOR)
                      .toArray()
                      .map((v) => v.toFixed(3))
                      .join(", ")}) * glint * inRay * uRayLast * ${DUST_RAIN_GAIN.toFixed(2)};
                  }
                  // … nach dem Drop: die Funken glühen unten im Staub nach, wo der Regen beim Ende stand (flackernd, kühlt rot ab)
                  if (uEmber > 0.001) {
                    float fall = (length(vRay) - uEmberT * ${DUST_RAIN_FALL.toFixed(2)}) * ${DUST_RAIN_DENSITY.toFixed(2)};
                    float lane = floor(angle * ${DUST_RAIN_LANES.toFixed(1)});
                    float h = fract(sin(floor(fall) * 12.9898 + lane * 78.233) * 43758.5453);
                    // runde Glutpunkte: zur Mitte der Zelle hin heller, längs und quer
                    float across = 1.0 - abs(fract(angle * ${DUST_RAIN_LANES.toFixed(1)}) - 0.5) * 2.0;
                    float ember = step(${(1 - DUST_RAIN_SHARE).toFixed(2)}, h) * pow(1.0 - abs(fract(fall) - 0.5) * 2.0, 6.0) * pow(across, 3.0);
                    float inRay = 1.0 - smoothstep(${DUST_RAIN_WIDTH.toFixed(3)} * 0.5, ${DUST_RAIN_WIDTH.toFixed(3)}, abs(angle));
                    float low = 1.0 - smoothstep(${(DUST_EMBER_Y - 0.25).toFixed(2)}, ${DUST_EMBER_Y.toFixed(2)}, vY);
                    float flicker = 0.65 + 0.35 * sin(uTime * ${(DUST_EMBER_HZ * 2 * Math.PI).toFixed(2)} + h * 40.0);
                    vec3 hot = vec3(${new Color(DUST_RAIN_COLOR)
                      .toArray()
                      .map((v) => v.toFixed(3))
                      .join(", ")});
                    col += mix(vec3(1.0, 0.25, 0.05), hot, uEmber) * ember * inRay * low * flicker * uEmber * ${DUST_EMBER_GAIN.toFixed(2)};
                  }
                }
                gl_FragColor = vec4(col * m * vAlpha * 4.0, 1.0);
              }
            `,
  });
  return (
    <mesh
      geometry={geometry}
      frustumCulled={false}
      // feiner Dunst: auf den kleinen Live-Bildschirmen nicht mitgefilmt
      ref={(m) => m?.layers.set(NOT_ON_SCREENS)}
    >
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        toneMapped={false}
        args={shaderArgs1}
      />
    </mesh>
  );
}
