import { describe, expect, it } from "vitest";
import { ROAR_BASE, ROAR_CHEER, applauseSchedule, cheerAtS, encoreSchedule, roarEnvelope } from "@/lib/live/crowd-sound";

describe("Publikumsgeräusche", () => {
  it("Applaus: viele Klatscher, schwillt an und klingt aus, alles innerhalb der Dauer", () => {
    const claps = applauseSchedule(6, 42);
    expect(claps.length).toBeGreaterThan(150);
    expect(claps.every((c) => c.at >= 0 && c.at < 6 && c.gain >= 0 && c.gain <= 1)).toBe(true);
    const count = (from: number, to: number) => claps.filter((c) => c.at >= from && c.at < to).length;
    expect(count(1.5, 2.5)).toBeGreaterThan(count(0, 1)); // anschwellen
    expect(count(1.5, 2.5)).toBeGreaterThan(count(5, 6)); // ausklingen
    expect(applauseSchedule(6, 42)).toEqual(claps); // deterministisch
  });
  it("Zugabe-Klatschen: im Takt (zwei pro Sekunde), wird lauter", () => {
    const claps = encoreSchedule(4);
    const beats = new Set(claps.map((c) => Math.round(c.at * 2)));
    expect(beats.size).toBe(8);
    const avg = (b: number) => {
      const xs = claps.filter((c) => Math.round(c.at * 2) === b);
      return xs.reduce((s, c) => s + c.gain, 0) / xs.length;
    };
    expect(avg(7)).toBeGreaterThan(avg(0));
  });
  it("Jubel: das Rauschen brandet zum letzten Schlag auf und fällt dann auf den Applaus zurück", () => {
    const at = (env: Array<[number, number]>, s: number) => {
      const i = env.findIndex(([x]) => x >= s);
      if (i <= 0) return env[0]![1];
      const [x0, y0] = env[i - 1]!;
      const [x1, y1] = env[i]!;
      return y0 + ((y1 - y0) * (s - x0)) / (x1 - x0);
    };
    const plain = roarEnvelope(6);
    expect(plain).toEqual([
      [0, 0],
      [1.5, ROAR_BASE],
      [6, 0],
    ]);
    const cheer = roarEnvelope(6, 3.6);
    // Zeiten aufsteigend, alles innerhalb der Dauer, Anfang und Ende still
    expect(cheer.every(([s], i) => i === 0 || s > cheer[i - 1]![0])).toBe(true);
    expect(cheer.at(-1)).toEqual([6, 0]);
    expect(at(cheer, 3.85)).toBeCloseTo(ROAR_CHEER);
    expect(at(cheer, 3.85)).toBeGreaterThan(at(plain, 3.85) * 1.5);
    // vorher und danach wie ohne Jubel
    expect(at(cheer, 1.5)).toBeCloseTo(at(plain, 1.5));
    expect(at(cheer, 5.1)).toBeCloseTo(at(plain, 5.1));
    // Jubel schon im Anschwellen: Spitze bleibt bis zum Höhepunkt des Applauses
    const early = roarEnvelope(6, 0.8);
    expect(early.every(([s], i) => i === 0 || s > early[i - 1]![0])).toBe(true);
    expect(Math.max(...early.map(([, v]) => v))).toBeCloseTo(ROAR_CHEER);
    // unbrauchbare Zeiten: normaler Applaus
    expect(roarEnvelope(6, -1)).toEqual(plain);
    expect(roarEnvelope(6, 5.5)).toEqual(plain);
    expect(roarEnvelope(6, Number.NaN)).toEqual(plain);
  });
  it("Jubel-Zeitpunkt: drei Viertel des letzten Schlags vor Songende", () => {
    // 4,5 s vor Ende, 120 bpm (500 ms je Schlag): Jubel nach 4,125 s
    expect(cheerAtS(4500, 500)).toBeCloseTo(4.125);
  });
});
