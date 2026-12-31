import { describe, expect, it } from "vitest";
import { BoxGeometry, Group, Mesh, Vector3 } from "three";
import { schildplatzVon, schildZiel } from "@/components/stage/figur/schildplatz";
import { amOberenRand, folge, rueckeNachRechts, weicheAus } from "@/lib/stage/schild";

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
    // großer Kopf: auch weit heruntergerutscht liegt es noch auf der Stirn
    expect(weicheAus([200, 20], MASS, ZEILEN, 400)).toEqual({ y: 138, deckkraft: 1 });
    expect(weicheAus([200, 20], MASS, ZEILEN, 120).deckkraft).toBe(0);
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

/** Figur aus zwei Gelenken: Hüfte auf 1 m, Kopfgelenk auf 1,5 m */
function figur(hut = 0) {
  const huefte = new Group();
  const kopf = new Group();
  huefte.name = "Hips";
  kopf.name = "Head";
  huefte.position.y = 1;
  kopf.position.y = 0.5;
  huefte.add(kopf);
  if (hut) {
    const teil = new Mesh(new BoxGeometry(0.2, hut, 0.2));
    teil.position.y = 0.3 + hut / 2;
    kopf.add(teil);
  }
  const model = new Group();
  model.add(huefte);
  return { model, huefte, kopf };
}

describe("Namensschild läuft mit dem Kopf mit", () => {
  it("steht knapp über dem Scheitel, auch bei großen Figuren und über einem Hut", () => {
    const y = (hut: number, hoehe: number) => schildZiel(schildplatzVon(figur(hut).model, hoehe)!, new Vector3()).y;
    expect(y(0, 1.8)).toBeCloseTo(1.85);
    expect(y(0, 2)).toBeCloseTo(2.05);
    expect(y(0.4, 1.8)).toBeCloseTo(2.25);
    expect(schildplatzVon(new Group())).toBeNull();
  });

  it("geht mit zur Seite und in die Hocke; steht die Figur kopf, bleibt es über der Hüfte", () => {
    const { model, huefte, kopf } = figur();
    const platz = schildplatzVon(model, 1.8)!;
    huefte.position.set(0.6, 0.7, -0.2);
    expect(schildZiel(platz, new Vector3()).toArray()).toEqual([0.6, expect.closeTo(1.55), -0.2]);
    kopf.position.y = -0.5;
    expect(schildZiel(platz, new Vector3()).y).toBeCloseTo(0.7 + 0.35);
  });

  it("folgt zur Seite schnell und in der Höhe ruhig, im stehenden Bild sofort", () => {
    expect(folge(null, [1, 2, 3], 16)).toEqual([1, 2, 3]);
    expect(folge([0, 0, 0], [1, 2, 3], 16, true)).toEqual([1, 2, 3]);
    const [x, y] = folge([0, 0, 0], [1, 1, 1], 100);
    expect(x).toBeGreaterThan(0.5);
    expect(y).toBeLessThan(0.35);
    // Bildrate egal: zehn kleine Schritte wie ein großer
    let p = folge([0, 0, 0], [1, 1, 1], 10);
    for (let i = 1; i < 10; i++) p = folge(p, [1, 1, 1], 10);
    expect(p[0]).toBeCloseTo(x);
    expect(folge([0, 0, 0], [1, 1, 1], 60_000)[1]).toBeCloseTo(1);
  });

  it("wippt im Takt höchstens halb so stark wie der Kopf", () => {
    let p = folge(null, [0, 0, 0], 0);
    let [tief, hoch] = [0, 0];
    for (let t = 0; t < 8000; t += 16) {
      p = folge(p, [0, 0.05 * Math.sin((2 * Math.PI * t) / 480), 0], 16);
      if (t > 4000) [tief, hoch] = [Math.min(tief, p[1]), Math.max(hoch, p[1])];
    }
    expect(hoch - tief).toBeLessThan(0.05);
  });

  it("bleibt am oberen Rand stehen, solange das Kopfgelenk im Bild ist", () => {
    expect(amOberenRand(200, 300, 24)).toBe(200);
    expect(amOberenRand(-60, 300, 24)).toBe(18);
    expect(amOberenRand(-60, -20, 24)).toBe(-20);
    expect(amOberenRand(-60, -Infinity, 24)).toBe(-60);
  });
});
