"use client";

import { useFrame } from "@react-three/fiber";
import { ChromaticAberration } from "@react-three/postprocessing";
import { BlendFunction, Effect, type ChromaticAberrationEffect } from "postprocessing";
import { useEffect, useMemo, useRef } from "react";
import { Uniform, Vector2 } from "three";
import { songContext } from "@/lib/song-context/store";
import { cutAberration, GRAIN, grainSeed, shotOf } from "@/lib/stage/post";

const grainFragment = /* glsl */ `
  uniform float uSeed;
  uniform float uAmount;
  // Hash ohne sichtbares Muster (Dave Hoskins, „hash12“) – je Bildschirmpixel, je Filmbild verschoben
  float grainHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float n = grainHash(gl_FragCoord.xy + uSeed * vec2(17.0, 59.0)) - 0.5;
    float lum = dot(inputColor.rgb, vec3(0.299, 0.587, 0.114));
    // in den Schatten stärker, in hellen Flächen kaum (wie Sensorrauschen)
    float w = uAmount * mix(1.0, 0.3, smoothstep(0.08, 0.7, lum));
    outputColor = vec4(max(inputColor.rgb + n * w, 0.0), inputColor.a);
  }
`;

/** Filmkorn aus der Songzeit (siehe lib/stage/post.ts) */
class GrainEffect extends Effect {
  constructor() {
    super("GrainEffect", grainFragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ["uSeed", new Uniform(0)],
        ["uAmount", new Uniform(GRAIN)],
      ]),
    });
  }
}

/**
 * Nachbearbeitung im Bloom-Durchgang (ab „mittel“): Filmkorn und Farbversatz bei Kameraschnitten. Der Schnitt wird am
 * Kamera-Etikett des Canvas erkannt (Director setzt `data-camera`), der Versatz klingt in Songzeit ab.
 */
export function PostFx() {
  const grain = useMemo(() => new GrainEffect(), []);
  useEffect(() => () => grain.dispose(), [grain]);
  const aberration = useRef<ChromaticAberrationEffect>(null);
  const offset = useMemo(() => new Vector2(0, 0), []);
  const cut = useRef<{ shot: string | null; at: number | null }>({ shot: null, at: null });

  useFrame(({ gl }) => {
    const t = songContext.getState().positionMs;
    grain.uniforms.get("uSeed")!.value = grainSeed(t);
    const shot = shotOf(gl.domElement.dataset.camera);
    // erstes Bild: nur merken (Laden ist kein Schnitt); Zurückspulen setzt den Schnitt zurück
    if (cut.current.shot === null) cut.current.shot = shot;
    else if (shot !== cut.current.shot) cut.current = { shot, at: t };
    if (cut.current.at !== null && t < cut.current.at) cut.current.at = null;
    const a = cutAberration(cut.current.at === null ? null : t - cut.current.at);
    offset.set(a, a * 0.6);
    if (aberration.current) aberration.current.offset = offset;
  });

  return (
    <>
      <ChromaticAberration ref={aberration} offset={offset} radialModulation modulationOffset={0.25} />
      <primitive object={grain} />
    </>
  );
}
