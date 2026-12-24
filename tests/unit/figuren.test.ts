import { readdirSync } from "node:fs";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { loadFigure } from "./figur";

type Punkt = [number, number, number];
type Teil = { positions: number[]; skins: [string, number][][]; indices: number[] };
type Figur = {
  base: string;
  proportions?: object;
  body(b: { parts: Map<string, Teil> }, J: Record<string, Punkt>, F: Record<string, Punkt>): void;
};

const ORDNER = "../../scripts/avatars";
const { Builder } = (await import(`${ORDNER}/geometry.mjs`)) as { Builder: new () => { parts: Map<string, Teil> } };
const { schultern } = (await import(`${ORDNER}/parts.mjs`)) as {
  schultern: (b: { parts: Map<string, Teil> }, J: Record<string, Punkt>, mat: string) => void;
};
const figuren: [string, Figur][] = [];
for (const datei of readdirSync("scripts/avatars/figuren"))
  if (datei !== "chibi.mjs") {
    const { default: alle } = (await import(`${ORDNER}/figuren/${datei}`)) as { default: Record<string, Figur> };
    figuren.push(...Object.entries(alle));
  }

/** Körper in der Grundhaltung: Dreiecke mit dem stärksten Knochen je Ecke (ohne verschobene Gesichter und Proportionen) */
function koerper(f: Figur) {
  const { joints } = loadFigure(`avatars/${f.base}.glb`);
  const J = Object.fromEntries(joints.map((j) => [j.name, j.getWorldPosition(new Vector3()).toArray() as Punkt]));
  const b = new Builder();
  f.body(b, J, J);
  const ecken: { p: Vector3; knochen: string }[] = [];
  const dreiecke: [number, number, number][] = [];
  for (const t of b.parts.values()) {
    const ab = ecken.length;
    t.skins.forEach((s, i) =>
      ecken.push({
        p: new Vector3().fromArray(t.positions, i * 3),
        knochen: s.reduce((a, c) => (c[1] > a[1] ? c : a))[0],
      }),
    );
    for (let i = 0; i < t.indices.length; i += 3)
      dreiecke.push([ab + t.indices[i]!, ab + t.indices[i + 1]!, ab + t.indices[i + 2]!]);
  }
  return { J, ecken, dreiecke };
}

describe("selbst gebaute Figuren hängen zusammen", () => {
  it.each(figuren)("%s: Arme am Rumpf, Kopf auf dem Hals", (_, f) => {
    const { J, ecken, dreiecke } = koerper(f);
    const rumpf = /^(Hips|Spine|Chest|LeftShoulder|RightShoulder)$/;
    for (const seite of ["LeftArm", "RightArm"]) {
      const gelenk = new Vector3(...J[seite]!);
      const nah = Math.min(...ecken.filter((e) => rumpf.test(e.knochen)).map((e) => e.p.distanceTo(gelenk)));
      expect(nah, `Lücke zwischen Rumpf und ${seite} (schultern() in parts.mjs)`).toBeLessThan(0.07);
    }
    // auf jeder Höhe zwischen Brust und Kopf muss in der Mitte etwas sein
    for (let y = 0.4; y <= 0.62; y += 0.01) {
      const da = dreiecke.some((d) => {
        const p = d.map((i) => ecken[i]!.p);
        return p.every((q) => Math.abs(q.x) < 0.2) && Math.min(...p.map((q) => q.y)) <= y && Math.max(...p.map((q) => q.y)) >= y;
      });
      expect(da, `Lücke am Hals bei y = ${y.toFixed(2)}`).toBe(true);
    }
  });

  it("die Schulterpartie ist oben geschlossen – die Kamera schaut oft von schräg oben", () => {
    const b = new Builder();
    schultern(b, { LeftArm: [0.26, 0.44, 0], Head: [0, 0.57, 0] }, "Stoff");
    const { positions, indices } = b.parts.get("Stoff")!;
    const kanten = new Map<string, number>();
    for (let i = 0; i < indices.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const kante = [indices[i + k]!, indices[i + ((k + 1) % 3)]!].sort((a, c) => a - c).join("-");
        kanten.set(kante, (kanten.get(kante) ?? 0) + 1);
      }
    // Randkanten (nur ein Dreieck) sind nur unten erlaubt, dort steckt sie im Rumpf – oder am winzigen Loch im Deckel
    const offen = [...kanten].filter(([, n]) => n === 1).map(([k]) => k.split("-").map(Number));
    const oben = offen.filter(([a]) => positions[a! * 3 + 1]! > 0.3 && Math.abs(positions[a! * 3]!) > 0.002);
    expect(oben).toEqual([]);
  });
});
