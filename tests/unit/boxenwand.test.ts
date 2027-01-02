import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import { boxen, boxenRuckAt, forcedBoxenwand, GEHAEUSE, hatBoxenwand, staubAt, stossAt } from "@/lib/stage/boxenwand";

const song = (bpm: number) => demoAnders(fixtures.neonlicht!, { remix: "Hardtekk", bpm });
const plan = (bpm: number): Choreography => ({ ...planChoreography(song(bpm), bpm, {}), boxenwand: true });
const c = plan(160);
const rave = c.rave![0]!;
const laut = c.phrases.find((p) => p.energy >= 3 && p.startMs >= rave.endMs)!;
const leise = c.phrases.find((p) => p.section === "verse")!;
const cam = { pos: [0, 2, 10], target: [0, 1, 0] } as Parameters<typeof boxenRuckAt>[3];
const zeiten = (von: number, bis: number, schritt: number) =>
  Array.from({ length: Math.floor((bis - von) / schritt) }, (_, i) => von + i * schritt);

describe("Boxenwand: wo sie steht", () => {
  it("nur bei hartem Techno und nur in der Fabrikhalle; der Schalter holt sie bei jeder Musik dorthin", () => {
    expect(hatBoxenwand(song(160), "lagerhalle")).toBe(true);
    expect(hatBoxenwand(song(160), "club")).toBe(false);
    expect(hatBoxenwand(song(160), undefined)).toBe(false);
    expect(hatBoxenwand(fixtures.instrumental!, "lagerhalle")).toBe(false);
    expect(hatBoxenwand(fixtures.neonlicht!, "lagerhalle")).toBe(false);
    expect(forcedBoxenwand("?boxen=1")).toBe(true);
    expect(forcedBoxenwand("?demo=neonlicht")).toBe(false);
  });

  it("links und rechts gleich, hinter den Tänzern und neben dem Pult", () => {
    const { gehaeuse, membranen, hoerner } = boxen();
    expect(gehaeuse.length).toBe(28);
    expect(membranen.length).toBe(36);
    expect(hoerner.length).toBe(8);
    for (const g of gehaeuse) {
      expect(gehaeuse.some((h) => h.x === -g.x && h.y === g.y && h.z === g.z)).toBe(true);
      // das Podest des DJs reicht bis 0,9 m, die Crew nie weiter zurück als 1,3 m, die Hallenwand steht bei -3,3 m
      expect(Math.abs(g.x) - GEHAEUSE.breite / 2).toBeGreaterThan(0.95);
      expect(g.z).toBeLessThan(-1.6);
      expect(g.z - GEHAEUSE.tiefe).toBeGreaterThan(-3.3);
    }
    // gestapelt, nicht ineinander
    for (const g of gehaeuse)
      for (const h of gehaeuse)
        if (g !== h) expect(Math.abs(g.x - h.x) >= GEHAEUSE.breite || Math.abs(g.y - h.y) >= GEHAEUSE.hoehe).toBe(true);
    // jede Membran sitzt ganz in einem Gehäuse
    for (const m of membranen)
      expect(
        gehaeuse.some(
          (g) =>
            g.z === m.z &&
            Math.abs(g.x - m.x) + 1.1 * m.r <= GEHAEUSE.breite / 2 &&
            Math.abs(g.y - m.y) + 1.1 * m.r <= GEHAEUSE.hoehe / 2,
        ),
      ).toBe(true);
  });
});

describe("Boxenwand: Membranen", () => {
  it.each([95, 133, 160, 190])("bei %i BPM mit jeder Bassdrum heraus und dazwischen zurück", (bpm) => {
    const p = plan(bpm);
    const ab = p.phrases.find((x) => x.section === "verse")!.startMs;
    // zwölf Schläge: bei 95 BPM beginnt danach schon der Breakdown
    for (let i = 0; i < 12; i++) {
      const schlag = ab + i * p.beatMs;
      expect(stossAt(p, schlag + 15, { anchorMs: ab })).toBeGreaterThan(0.6);
      expect(stossAt(p, schlag + 0.8 * p.beatMs, { anchorMs: ab })).toBeLessThan(0.3);
    }
  });

  it("auch in ruhigen Teilen auf jedem Schlag, im Intro ohne Energie nicht", () => {
    const mit = (energy: 0 | 1) => ({ ...c, rave: undefined, phrases: c.phrases.map((p) => ({ ...p, energy })) });
    const stoss = (energy: 0 | 1) => [0, 1, 2, 3].map((i) => stossAt(mit(energy), leise.startMs + i * c.beatMs + 15));
    expect(Math.min(...stoss(1))).toBeGreaterThan(0.6);
    expect(Math.max(...stoss(0))).toBe(0);
  });

  it("stehen im Breakdown still, mit Mikrofon zählt nur, was zu hören ist", () => {
    const pause = zeiten(rave.startMs + c.barMs, rave.dropMs - c.barMs, 50);
    expect(Math.max(...pause.map((t) => stossAt(c, t)))).toBe(0);
    const still = { kick: null, snare: null, hat: null };
    expect(Math.max(...zeiten(laut.startMs, laut.endMs, 20).map((t) => stossAt(c, t, { heard: still })))).toBe(0);
  });
});

describe("Boxenwand: Staub und Ruck", () => {
  it("Staub rieselt nur in lauten Teilen, nach dem Drop am meisten, und verweht danach", () => {
    expect(staubAt(c, leise.startMs + c.barMs)).toBe(0);
    expect(staubAt(c, rave.dropMs + c.barMs)).toBe(1);
    expect(staubAt(c, laut.endMs - 10)).toBeCloseTo(0.6, 1);
    expect(staubAt(c, laut.endMs + c.barMs)).toBeGreaterThan(0.1);
    expect(staubAt(c, laut.endMs + 2.1 * c.barMs)).toBe(0);
  });

  it("und kommt und geht ohne Sprung", () => {
    const werte = zeiten(0, 200_000, 50).map((t) => staubAt(c, t));
    werte.slice(1).forEach((w, i) => expect(Math.abs(w - werte[i]!)).toBeLessThan(0.1));
  });

  it("das Bild ruckt winzig, nur auf der Eins lauter Teile", () => {
    const eins = laut.startMs + 2 * c.barMs;
    const ruck = (t: number, p = c) => Math.abs(boxenRuckAt(p, t, laut.startMs, cam));
    expect(ruck(eins + 1)).toBeGreaterThan(0.02);
    for (const i of [1, 2, 3]) expect(ruck(eins + i * c.beatMs + 1)).toBe(0);
    expect(Math.max(...zeiten(laut.startMs, laut.endMs, 10).map((t) => ruck(t)))).toBeLessThan(0.05);
    expect(ruck(eins + 1, { ...c, boxenwand: undefined })).toBe(0);
    expect(Math.abs(boxenRuckAt(c, leise.startMs + 2 * c.barMs + 1, leise.startMs, cam))).toBe(0);
    // im Breakdown fehlt die Bassdrum, auch in einem lauten Teil
    const ueberall = { ...c, phrases: [{ ...laut, startMs: rave.startMs, endMs: rave.endMs }] };
    expect(ruck(rave.startMs + 2 * c.barMs + 1, ueberall)).toBe(0);
    // doppelt so weit weg, doppelt so viel: auf dem Bildschirm immer gleich groß
    const weit = { pos: [0, 3, 20], target: [0, 1, 0] } as typeof cam;
    expect(boxenRuckAt(c, eins + 1, laut.startMs, weit) / boxenRuckAt(c, eins + 1, laut.startMs, cam)).toBeCloseTo(2, 1);
  });
});
