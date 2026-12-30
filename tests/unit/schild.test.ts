import { describe, expect, it } from "vitest";
import { rueckeNachRechts, weicheAus } from "@/lib/stage/schild";

const MASS = { breite: 100, hoehe: 24 };
const ZEILEN = [
  { rechts: 300, unten: 60 },
  { rechts: 400, unten: 120 },
];
const an = (x: number, y: number) => weicheAus([x, y], MASS, ZEILEN);

describe("Namensschilder weichen der Schrift oben links aus", () => {
  it("bleiben, wo sie sind, wenn nichts im Weg ist", () => {
    expect(an(700, 100)).toEqual({ y: 100, deckkraft: 1 });
    expect(an(200, 300)).toEqual({ y: 300, deckkraft: 1 });
    expect(weicheAus([100, 50], MASS, [])).toEqual({ y: 50, deckkraft: 1 });
  });

  it("überdecken nie sichtbar eine Zeile", () => {
    for (let x = -50; x < 600; x += 7)
      for (let y = -50; y < 200; y += 3) {
        const r = an(x, y);
        const drueber = ZEILEN.some((z) => x - MASS.breite / 2 < z.rechts && r.y - MASS.hoehe / 2 < z.unten);
        if (drueber) expect(r.deckkraft, `${x}/${y}`).toBeLessThan(1);
      }
    // knapp darunter geschoben: ganz sichtbar; viel zu weit oben: weg
    expect(an(200, 110)).toEqual({ y: 138, deckkraft: 1 });
    expect(an(200, 20).deckkraft).toBe(0);
  });

  it("springen nicht, wenn die Figur vorbeigeht", () => {
    for (let x = 0; x < 600; x++) {
      const [a, b] = [an(x, 100), an(x + 1, 100)];
      expect(Math.abs(a.y - b.y)).toBeLessThan(2);
      expect(Math.abs(a.deckkraft - b.deckkraft)).toBeLessThan(0.1);
    }
  });

  it("ohne gemessene Größe (gerade erst eingehängt) bleibt alles, wie es ist", () => {
    expect(weicheAus([100, 50], { breite: 0, hoehe: 0 }, ZEILEN)).toEqual({ y: 50, deckkraft: 1 });
  });
});

describe("„Jetzt nur ihr!“ neben den Zeilen oben links", () => {
  const platz = { oben: 92, breite: 200, bild: 1000, rand: 130 };

  it("steht in der Mitte, solange nichts bis dorthin reicht", () => {
    expect(rueckeNachRechts(platz, ZEILEN.slice(0, 1))).toBe(0);
    // ein langer Titel darüber stört nicht
    expect(rueckeNachRechts(platz, [{ rechts: 900, unten: 94 }])).toBe(0);
  });

  it("rückt neben breite Knopfreihen, aber nie in die Ecke rechts oben", () => {
    const r = rueckeNachRechts(platz, [{ rechts: 520, unten: 120 }]);
    expect(400 + r).toBeGreaterThan(520);
    expect(400 + r).toBeLessThan(560);
    expect(rueckeNachRechts(platz, [{ rechts: 900, unten: 120 }])).toBe(1000 - 130 - 200 - 400);
  });
});
