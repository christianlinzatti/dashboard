import { BloomEffect } from "postprocessing";
import { describe, expect, it } from "vitest";
import { HalberBloom } from "@/components/stage/Leuchten";

type Ziel = { width: number; height: number };
type Innen = {
  luminancePass: { renderTarget: Ziel };
  mipmapBlurPass: { downsamplingMipmaps: Ziel[]; upsamplingMipmaps: Ziel[] };
};

/** Bildflächen, die der Bloom je Bild füllt (ohne das Schlussbild) */
function flaechen(b: BloomEffect, w: number, h: number) {
  b.setSize(w, h);
  const { luminancePass, mipmapBlurPass } = b as unknown as Innen;
  return [luminancePass.renderTarget, ...mipmapBlurPass.downsamplingMipmaps, ...mipmapBlurPass.upsamplingMipmaps];
}
const pixel = (z: Ziel[]) => z.reduce((s, { width, height }) => s + width * height, 0);
const vorgabe = () => new BloomEffect({ luminanceThreshold: 0.7, luminanceSmoothing: 0.15, intensity: 0.7 });

describe("Lichtschein ab halber Größe", () => {
  it("füllt nichts in voller Größe und höchstens ein Viertel der Pixel der Vorgabe", () => {
    const z = flaechen(new HalberBloom(), 1280, 800);
    expect(z[0]).toMatchObject({ width: 640, height: 400 });
    expect(Math.max(...z.map((x) => x.width))).toBe(640);
    expect(pixel(z)).toBeLessThan(pixel(flaechen(vorgabe(), 1280, 800)) * 0.26);
  });

  it("reicht so weit wie die Vorgabe: dieselbe gröbste Stufe, dieselbe Schwelle und Stärke", () => {
    const [neu, alt] = [new HalberBloom(), vorgabe()];
    const kleinste = (b: BloomEffect) => Math.min(...flaechen(b, 1280, 800).map((x) => x.width));
    expect(kleinste(neu)).toBe(kleinste(alt));
    expect(neu.mipmapBlurPass.radius).toBe(alt.mipmapBlurPass.radius);
    expect(neu.intensity).toBe(alt.intensity);
    for (const wert of ["threshold", "smoothing"] as const) expect(neu.luminanceMaterial[wert]).toBe(alt.luminanceMaterial[wert]);
  });

  it("deckt auch bei ungerader Bildgröße das ganze Bild ab", () => {
    expect(flaechen(new HalberBloom(), 1023, 599)[0]).toMatchObject({ width: 512, height: 300 });
  });
});
