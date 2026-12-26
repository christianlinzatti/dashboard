import { describe, expect, it } from "vitest";
import { cameraAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { aufsGesicht, istChibi } from "@/lib/stage/kopf";
import { liveShotAt } from "@/lib/stage/screens";

const c = planChoreography(fixtures.neonlicht!, 128);
type Bild = { pos: readonly number[]; target: readonly number[]; fov: number };
const weit = (b: Bild) => Math.hypot(...b.pos.map((v, i) => v - b.target[i]!));
/** sichtbare Höhen am Ziel: unterer und oberer Bildrand */
const rand = (b: Bild) => {
  const h = weit(b) * Math.tan((b.fov * Math.PI) / 360);
  return [b.target[1]! - h, b.target[1]! + h] as const;
};

describe("Nahaufnahmen von Chibis", () => {
  it("nur Chibis: die Kamera zielt tiefer und steht weiter weg, sonst bleibt alles gleich", () => {
    const nah = c.phrases.find((p) => shotAt(c, p.startMs + 8000) === "nah")!.startMs + 8000;
    const normal = cameraAt(c, nah, [1, 0]);
    const chibi = cameraAt(c, nah, [1, 0], { chibi: true });
    expect(cameraAt(c, nah, [1, 0], { chibi: false })).toEqual(normal);
    expect(chibi.target[1]).toBeLessThan(normal.target[1] - 0.3);
    expect(weit(chibi)).toBeGreaterThan(weit(normal) * 1.2);
    expect(chibi.fov).toBe(normal.fov);
    // der ganze Kopf passt ins Bild: aufrecht reicht er von etwa 0,8 bis 1,8 m
    expect(rand(chibi)[1]).toBeGreaterThan(1.8);
    expect(rand(chibi)[0]).toBeLessThan(0.8);
  });

  it("Einstellungen auf die ganze Bühne ändern sich nicht", () => {
    const ende = c.phrases.at(-1)!.endMs;
    let geprueft = 0;
    for (let t = 0; t < ende; t += 1000) {
      if (!["totale", "halbnah", "vogel", "publikum"].includes(shotAt(c, t))) continue;
      const i = c.phrases.findIndex((p) => p.startMs <= t && p.endMs > t);
      if (c.phrases[i]!.energy < 2) continue; // weiche Fahrt aus einer Nahaufnahme heraus
      geprueft++;
      expect(cameraAt(c, t, [1, 0], { chibi: true })).toEqual(cameraAt(c, t, [1, 0]));
    }
    expect(geprueft).toBeGreaterThan(10);
  });

  it("LED-Wände: der Kopf passt auch dort ganz ins Bild", () => {
    const t = Array.from({ length: 200 }, (_, i) => i * 1000).find((x) => liveShotAt(c, x, [0, 0]).name === "saenger")!;
    const [unten, oben] = rand(liveShotAt(c, t, [0, 0], true));
    expect(oben).toBeGreaterThan(1.75);
    expect(unten).toBeLessThan(0.8);
    expect(liveShotAt(c, t, [0, 0], false)).toEqual(liveShotAt(c, t, [0, 0]));
  });

  it("anteilig: ohne Anteil bleibt das Bild, wie es ist", () => {
    const b = { pos: [0, 1.6, 3], target: [0, 1.4, 0], fov: 30 } as const;
    expect(aufsGesicht(b, true, 0)).toEqual(b);
    expect(aufsGesicht(b, false)).toBe(b);
    expect([istChibi("chibi-kai"), istChibi("atlas-prism"), istChibi(undefined)]).toEqual([true, false, false]);
  });
});
