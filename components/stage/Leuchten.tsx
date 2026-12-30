"use client";

import { BloomEffect } from "postprocessing";
import { useEffect, useMemo } from "react";

/**
 * Helle Stellen in halber Größe: jeder der vier Pixel wird für sich geprüft, erst danach wird gemittelt. Andersherum fielen
 * schmale Linien (Laser, Neon) unter die Schwelle und verlören ihren Schein.
 */
const hellShader = /* glsl */ `
  #include <common>
  uniform highp sampler2D inputBuffer;
  uniform float threshold;
  uniform float smoothing;
  void main() {
    ivec2 ecke = ivec2(gl_FragCoord.xy) * 2;
    ivec2 rand = textureSize(inputBuffer, 0) - 1;
    vec4 summe = vec4(0.0);
    for (int i = 0; i < 4; i++) {
      vec4 c = texelFetch(inputBuffer, min(ecke + ivec2(i % 2, i / 2), rand), 0);
      summe += c * smoothstep(threshold, threshold + smoothing, luminance(c.rgb));
    }
    gl_FragColor = summe * 0.25;
  }
`;

/**
 * Bloom, der erst ab halber Größe rechnet. Der von `postprocessing` sucht die hellen Stellen in voller Größe und zeichnet
 * sie in acht Stufen weich, die erste davon halb so groß wie das Bild. Dieser sucht sie gleich in halber Größe und beginnt
 * mit einem Viertel: eine Stufe weniger, die gröbste (und damit die Breite des Lichtscheins) bleibt. Das füllt in der
 * ganzen Nachbearbeitung knapp die Hälfte der Pixel; im Bild weicht nur der schmale Saum um helle Flächen etwas ab.
 */
export class HalberBloom extends BloomEffect {
  constructor() {
    super({ mipmapBlur: true, luminanceThreshold: 0.7, luminanceSmoothing: 0.15, intensity: 0.7, levels: 7 });
    this.luminanceMaterial.fragmentShader = hellShader;
  }

  override setSize(width: number, height: number) {
    const [w, h] = [Math.ceil(width / 2), Math.ceil(height / 2)];
    this.luminancePass.setSize(w, h);
    this.mipmapBlurPass.setSize(w, h);
  }
}

/** Lichtschein um helle Stellen (ab „mittel“) */
export function Leuchten() {
  const bloom = useMemo(() => new HalberBloom(), []);
  useEffect(() => () => bloom.dispose(), [bloom]);
  return <primitive object={bloom} />;
}
