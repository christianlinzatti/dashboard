import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { forcedLaserfigur, LASERFIGUREN, STRAHLEN, strahlenAt, type Laserfigur } from "@/lib/stage/laser-show";
import { lightsAt } from "@/lib/stage/lights";
import { raveAt, withRave } from "@/lib/stage/rave";

const techno = fixtures.instrumental!;
const plan = (trackKey = techno.trackKey, laser?: Laserfigur) => planChoreography({ ...techno, trackKey }, 132, { laser });
const c = plan();
const drop = c.rave![0]!;
const schritte = (bis: number) => Array.from({ length: bis * 50 }, (_, i) => i / 50);

describe("Laserfiguren im Techno (lib/stage/laser-show.ts)", () => {
  it("jeder Drop eines Songs hat eine andere Figur, und Songs fangen verschieden an", () => {
    expect(c.rave!.length).toBeGreaterThan(1);
    expect(new Set(c.rave!.map((r) => r.figur)).size).toBe(c.rave!.length);
    const erste = Array.from({ length: 30 }, (_, i) => plan(`demo:song-${i}`).rave![0]!.figur);
    expect(new Set(erste)).toEqual(new Set(LASERFIGUREN));
    expect(plan().rave).toEqual(c.rave);
  });

  it("der Schalter erzwingt eine Figur und ändert sonst nichts; Unbekanntes zählt nicht", () => {
    const gitter = plan(techno.trackKey, "gitter");
    expect(gitter.rave!.every((r) => r.figur === "gitter")).toBe(true);
    expect({ ...gitter, rave: c.rave }).toEqual(c);
    expect(forcedLaserfigur("?laser=welle")).toBe("welle");
    expect(forcedLaserfigur("?laser=toString")).toBeUndefined();
    expect(forcedLaserfigur("")).toBeUndefined();
  });

  it("die Decke kündigt die Figur an, in der zweiten Hälfte des Drops lösen die Strahlen die Tore ab", () => {
    const bei = (b: number) => raveAt(c, drop.dropMs + b * c.barMs)!;
    expect(bei(-3)).toMatchObject({ figur: drop.figur, laser: 0 });
    expect(bei(2)).toMatchObject({ figur: drop.figur, laser: 0, tunnel: 1 });
    expect(bei(5)).toMatchObject({ figur: drop.figur, laser: 1, tunnel: 0 });
    for (let b = 0; b < 8; b += 0.05) expect(Math.min(bei(b).tunnel, bei(b).laser)).toBe(0);
  });

  it("ein gehörter Drop bekommt auch eine Figur, zwei Takte Tore und zwei Takte Laser", () => {
    const ms = drop.endMs + 10 * c.barMs;
    expect(raveAt(c, ms + c.barMs, ms)).toMatchObject({ tunnel: 1, laser: 0 });
    const s = raveAt(c, ms + 2.5 * c.barMs, ms)!;
    expect(s).toMatchObject({ tunnel: 0, laser: 1 });
    expect(LASERFIGUREN).toContain(s.figur);
  });

  it("solange die Figur läuft, ruhen die Laser der Bühne – außer sie zeichnen gerade", () => {
    const t = drop.dropMs + 5 * c.barMs;
    const licht = lightsAt(techno, c, 6, {
      t,
      anchorMs: 0,
      dropMs: null,
      energy: 0.9,
      micActive: false,
      strobeAllowed: true,
      lasers: true,
    });
    const an = { ...licht, lasers: { ...licht.lasers, on: true, figure: null, title: null } };
    expect(withRave(an, c, t).lasers.on).toBe(false);
    const figure = { digit: 3 as const, draw: 1 };
    expect(withRave({ ...an, lasers: { ...an.lasers, figure } }, c, t).lasers.on).toBe(true);
  });

  it("die Strahlen gehen über die Köpfe hinweg und über beide Farben", () => {
    for (const f of LASERFIGUREN)
      for (const s of schritte(16)) {
        const strahlen = strahlenAt(f, s);
        expect(strahlen).toHaveLength(STRAHLEN);
        expect(new Set(strahlen.map((x) => x.seite)).size).toBe(2);
        // Köpfe bis 1,9 m, die Menge steht bis z ≈ 15
        for (const { von, bis } of strahlen) {
          const u = Math.min(1, (15 - von[2]) / (bis[2] - von[2]));
          expect(Math.min(von[1], von[1] + u * (bis[1] - von[1])), `${f} ${s}`).toBeGreaterThan(2);
        }
      }
  });

  it("kein Stroboskop: jeder Strahl wird höchstens einmal je Schlag schlagartig heller und geht nie ganz aus", () => {
    for (const f of LASERFIGUREN)
      for (let i = 0; i < STRAHLEN; i++) {
        const hell = schritte(16).map((s) => strahlenAt(f, s)[i]!);
        const spruenge = hell.flatMap((x, k) => (k && x.hell - hell[k - 1]!.hell > 0.2 ? [k / 50] : []));
        for (const s of spruenge) expect(s % 1, `${f} ${i}`).toBeCloseTo(0);
        if (f !== "gitter") expect(Math.min(...hell.map((x) => x.hell))).toBeGreaterThan(0.3);
      }
  });

  it("die Strahlen wandern stetig; springt einer im Gitter an den Anfang, ist er dabei dunkel", () => {
    for (const f of LASERFIGUREN) {
      let vorher = strahlenAt(f, 0);
      for (let s = 0.01; s < 16; s += 0.01) {
        const jetzt = strahlenAt(f, s);
        jetzt.forEach((x, i) => {
          const weg = Math.hypot(...x.bis.map((v, k) => v - vorher[i]!.bis[k]!));
          if (weg > 2) expect(Math.min(x.hell, vorher[i]!.hell), `${f} ${i} ${s}`).toBeLessThan(0.05);
        });
        vorher = jetzt;
      }
    }
  });
});
