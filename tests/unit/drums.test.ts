import { describe, expect, it } from "vitest";
import { rng } from "@/lib/dance/rng";
import { DrumDetector, HAT_OPEN_CHECK_S, type DrumKind } from "@/lib/audio/drums";

const SR = 48_000;
const FFT = 2048;
const BIN = SR / FFT;
const DT = 0.01;

/** Synthetisches Spektrum: Grundrauschen, dazu abklingende Schläge in ihren Frequenzbereichen */
function simulate(pattern: Array<{ at: number; kind: DrumKind; open?: boolean }>, seconds: number) {
  const r = rng("drums");
  const ranges: Record<DrumKind, Array<[number, number]>> = {
    kick: [[45, 110]],
    snare: [
      [170, 300],
      [2200, 4800],
    ],
    hat: [[7500, 13000]],
    tom: [[130, 260]],
    floor: [[85, 200]],
    ride: [[5000, 7200]],
    crash: [[3000, 16000]],
  };
  const det = new DrumDetector();
  const hits: Array<{ t: number; kind: DrumKind | "hatOpen" }> = [];
  const db = new Float32Array(FFT / 2);
  for (let f = 0; f * DT < seconds; f++) {
    const t = f * DT;
    for (let i = 0; i < db.length; i++) db[i] = -80 + r.next() * 3;
    for (const p of pattern) {
      const age = t - p.at;
      // Becken klingen lange nach
      // Becken und offene Hi-Hat klingen lange nach
      const long = p.kind === "crash" || p.open;
      const decay = p.kind === "crash" ? 0.5 : p.open ? 0.3 : 0.04;
      if (age < 0 || age > (long ? 1.5 : 0.15)) continue;
      const level = 45 * Math.exp(-age / decay);
      for (const [lo, hi] of ranges[p.kind])
        for (let i = Math.floor(lo / BIN); i <= Math.ceil(hi / BIN); i++) db[i] = db[i]! + level;
    }
    const o = det.push(db, SR, FFT, t, DT);
    for (const k of ["kick", "snare", "hat", "tom", "floor", "ride", "crash"] as const) if (o[k]) hits.push({ t, kind: k });
    if (o.hatOpen) hits.push({ t, kind: "hatOpen" });
  }
  return hits;
}

describe("Schlagzeug aus dem Mikrofon", () => {
  it("trennt Bassdrum, Snare und Hi-Hat und trifft den Zeitpunkt", () => {
    // 120 BPM, zwei Takte: Bassdrum auf 1 und 3, Snare auf 2 und 4, Hi-Hat in Achteln
    const pattern: Array<{ at: number; kind: DrumKind }> = [];
    for (let beat = 0; beat < 8; beat++) {
      const at = 1 + beat * 0.5;
      pattern.push({ at, kind: beat % 2 === 0 ? "kick" : "snare" });
      pattern.push({ at: at + 0.25, kind: "hat" });
    }
    const hits = simulate(pattern, 5.5);
    for (const kind of ["kick", "snare", "hat"] as const) {
      const want = pattern.filter((p) => p.kind === kind).map((p) => p.at);
      const got = hits.filter((h) => h.kind === kind).map((h) => h.t);
      expect(got).toHaveLength(want.length);
      got.forEach((t, i) => expect(Math.abs(t - want[i]!)).toBeLessThan(0.025));
    }
  });

  it("erkennt Toms und Becken – auch zusammen mit Bassdrum und Hi-Hat, ohne Snare und Hi-Hat zu verwechseln", () => {
    // Takt mit Groove, dann Fill über die Toms (Sechzehntel bei 120 BPM) und Crash mit Bassdrum auf der nächsten Eins
    const pattern: Array<{ at: number; kind: DrumKind }> = [];
    for (let beat = 0; beat < 4; beat++) {
      const at = 1 + beat * 0.5;
      pattern.push({ at, kind: beat % 2 === 0 ? "kick" : "snare" });
      pattern.push({ at, kind: "hat" });
      pattern.push({ at: at + 0.25, kind: "hat" });
    }
    const fill = [3, 3.125, 3.25, 3.375, 3.5, 3.625, 3.75, 3.875];
    for (const at of fill) pattern.push({ at, kind: "tom" });
    pattern.push({ at: 4, kind: "crash" }, { at: 4, kind: "kick" });
    for (let k = 1; k < 4; k++)
      pattern.push({ at: 4 + k * 0.5, kind: k % 2 ? "snare" : "kick" }, { at: 4 + k * 0.5, kind: "hat" });
    const hits = simulate(pattern, 6);
    const of = (kind: DrumKind) => hits.filter((h) => h.kind === kind).map((h) => h.t);
    expect(of("tom")).toHaveLength(fill.length);
    of("tom").forEach((t, i) => expect(Math.abs(t - fill[i]!)).toBeLessThan(0.025));
    expect(of("crash")).toHaveLength(1);
    expect(Math.abs(of("crash")[0]! - 4)).toBeLessThan(0.025);
    // Snare + Hi-Hat zugleich ist kein Becken, Snare kein Tom
    expect(of("snare").length).toBe(pattern.filter((p) => p.kind === "snare").length);
  });

  it("trennt das Standtom von Bassdrum und hängenden Toms", () => {
    // Fill: zwei Schläge auf den hängenden Toms, zwei auf dem Standtom, dann Bassdrum allein und mit Standtom im Wechsel
    const pattern: Array<{ at: number; kind: DrumKind }> = [
      { at: 1, kind: "tom" },
      { at: 1.125, kind: "tom" },
      { at: 1.25, kind: "floor" },
      { at: 1.375, kind: "floor" },
      { at: 1.5, kind: "kick" },
      { at: 2, kind: "floor" },
      { at: 2.5, kind: "kick" },
      { at: 3, kind: "floor" },
    ];
    const hits = simulate(pattern, 4);
    const of = (kind: DrumKind) => hits.filter((h) => h.kind === kind).map((h) => h.t);
    const want = (kind: DrumKind) => pattern.filter((p) => p.kind === kind).map((p) => p.at);
    for (const kind of ["tom", "floor", "kick"] as const) {
      expect(of(kind)).toHaveLength(want(kind).length);
      of(kind).forEach((t, i) => expect(Math.abs(t - want(kind)[i]!)).toBeLessThan(0.025));
    }
    expect(of("snare")).toEqual([]);
  });

  it("trennt Ride und Hi-Hat – auch neben Snare und Crash", () => {
    // Achtel auf dem Ride, Hi-Hat-Viertel versetzt, Snare auf 2 und 4, dann ein Crash
    const pattern: Array<{ at: number; kind: DrumKind }> = [];
    for (let k = 0; k < 8; k++) pattern.push({ at: 1 + k * 0.25, kind: "ride" });
    for (let k = 0; k < 4; k++) pattern.push({ at: 1.125 + k * 0.5, kind: "hat" });
    pattern.push({ at: 1.5, kind: "snare" }, { at: 2.5, kind: "snare" }, { at: 3.5, kind: "crash" });
    const hits = simulate(pattern, 5);
    const of = (kind: DrumKind) => hits.filter((h) => h.kind === kind).map((h) => h.t);
    const want = (kind: DrumKind) => pattern.filter((p) => p.kind === kind).map((p) => p.at);
    for (const kind of ["ride", "hat", "snare", "crash"] as const) {
      expect(of(kind)).toHaveLength(want(kind).length);
      of(kind).forEach((t, i) => expect(Math.abs(t - want(kind)[i]!)).toBeLessThan(0.025));
    }
  });

  it("offene Hi-Hat: klingt nach – erkannt ein Sechzehntel nach dem Schlag; geschlossene nicht", () => {
    const pattern = [
      { at: 1, kind: "hat" as const },
      { at: 1.5, kind: "hat" as const, open: true },
      { at: 2.5, kind: "hat" as const },
      { at: 3, kind: "hat" as const, open: true },
    ];
    const hits = simulate(pattern, 4.5);
    expect(hits.filter((h) => h.kind === "hat").map((h) => h.t)).toHaveLength(4);
    const open = hits.filter((h) => h.kind === "hatOpen").map((h) => h.t - HAT_OPEN_CHECK_S);
    expect(open).toHaveLength(2);
    expect(Math.abs(open[0]! - 1.5)).toBeLessThan(0.025);
    expect(Math.abs(open[1]! - 3)).toBeLessThan(0.025);
  });

  it("Rauschen allein löst nichts aus; ein Schlag gibt genau einen Treffer", () => {
    expect(simulate([], 4)).toEqual([]);
    expect(simulate([{ at: 2, kind: "kick" }], 4).map((h) => h.kind)).toEqual(["kick"]);
  });
});
