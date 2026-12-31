import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { huelle, pultDran, spielePult } from "@/lib/live/pult-ton";
import type { Abgang } from "@/lib/show/auswahl";
import { mitUebergabe } from "@/lib/show/dj-set";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { setlistStore } from "@/lib/stage/setlist";
import { pultTon } from "@/lib/stage/uebergabe";

beforeEach(() => setlistStore.getState().reset());

describe("Geräusche vom Pult: wann", () => {
  const p = planChoreography(neonlicht, 124, { phase: "steigerung" });
  const ton = (raus?: Abgang) => pultTon(mitUebergabe(p, undefined, raus));

  it("nur wenn die Richtung wechselt: Rauschen und Wirbel bis zum letzten Schlag, die Platte bis zum Schluss", () => {
    expect([undefined, "mix", "cut", "anzaehler"].map((r) => ton(r as Abgang | undefined))).toEqual([null, null, null, null]);
    const vorbei = p.durationMs - p.beatMs;
    expect(ton("aufdrehen")).toEqual({ art: "anstieg", startMs: p.durationMs - 4 * p.barMs, endMs: vorbei });
    expect(ton("wirbel")).toMatchObject({ art: "wirbel", endMs: vorbei });
    expect(ton("bremse")).toEqual({ art: "bremse", startMs: p.durationMs - 2 * p.barMs, endMs: p.durationMs });
  });

  it("wird kurz vorher eingeplant, steigt nach einem Hänger verspätet ein, aber nicht mehr ganz am Ende", () => {
    const b = { art: "bremse" as const, startMs: 10_000, endMs: 14_000 };
    expect([9000, 9700, 12_000, 13_000, 13_500, 15_000].map((t) => pultDran(b, t))).toEqual([
      false,
      true,
      true,
      true,
      false,
      false,
    ]);
  });
});

describe("Geräusche vom Pult: wie", () => {
  it("Anstieg und Wirbel werden immer lauter und reißen am Ende ab, die Platte läuft aus", () => {
    for (const art of ["anstieg", "wirbel"] as const) {
      const h = huelle(art, 7);
      const steigt = h.slice(0, -1).map(([, v]) => v);
      expect(steigt).toEqual([...steigt].sort((a, b) => a - b));
      expect(h.at(-2)).toEqual([7, 1]);
      expect(h.at(-1)![1]).toBe(0);
      expect(h.at(-1)![0] - 7).toBeLessThan(0.1);
    }
    const b = huelle("bremse", 4);
    expect(b.at(-1)).toEqual([4, 0]);
    expect(b[1]).toEqual([0.25, 1]);
    // auch kurze Reste bleiben in der richtigen Reihenfolge
    const zeiten = huelle("bremse", 0.8).map(([s]) => s);
    expect(zeiten).toEqual([...zeiten].sort((x, y) => x - y));
  });

  /** Merkt sich, was an jedem Regler geplant wird */
  const regler = (value = 0) => {
    const plan: [string, number, number][] = [];
    const merke = (art: string) => (v: number, t: number) => void plan.push([art, v, t]);
    return {
      value,
      plan,
      setValueAtTime: merke("setzt"),
      linearRampToValueAtTime: merke("linear"),
      exponentialRampToValueAtTime: merke("exp"),
    };
  };
  const quellen: { playbackRate: ReturnType<typeof regler>; von?: number; bis?: number }[] = [];
  const filter: { frequency: ReturnType<typeof regler> }[] = [];
  class Klang {
    currentTime = 100;
    sampleRate = 100;
    state = "running";
    destination = {};
    knoten = <T extends object>(x: T) => ({ connect: (ziel: unknown) => ziel, ...x });
    createGain = () => this.knoten({ gain: regler(1) });
    createBuffer = () => ({ getChannelData: () => new Float32Array(4) });
    createBiquadFilter = () => {
      const f = this.knoten({ type: "", frequency: regler(), Q: regler() });
      filter.push(f);
      return f;
    };
    createBufferSource = () => {
      const q: (typeof quellen)[number] = { playbackRate: regler(1) };
      quellen.push(q);
      return this.knoten(Object.assign(q, { start: (t: number) => (q.von = t), stop: (t: number) => (q.bis = t) }));
    };
  }
  beforeEach(() => {
    quellen.length = filter.length = 0;
    vi.stubGlobal("window", { AudioContext: Klang });
    vi.stubGlobal("AudioContext", Klang);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("die Platte dreht sich langsamer und klingt dumpfer, das Rauschen vor dem Drop wird heller", () => {
    const spiele = (art: "anstieg" | "bremse", positionMs: number) =>
      spielePult({ art, startMs: 10_000, endMs: 14_000 }, positionMs);
    spiele("bremse", 9800);
    // beginnt mit dem Bild und endet mit dem Song
    expect(quellen[0]!.von).toBeCloseTo(100.25);
    expect(quellen[0]!.bis).toBeCloseTo(104.35);
    const tempo = quellen[0]!.playbackRate.plan;
    expect([tempo[0]![1], tempo[1]![1]]).toEqual([1, 0.02]);
    const hz = () => filter.at(-1)!.frequency.plan.map(([, v]) => v);
    expect(hz()[1]!).toBeLessThan(hz()[0]! / 10);
    spiele("anstieg", 9800);
    expect(hz()[1]!).toBeGreaterThan(hz()[0]! * 10);
    expect(quellen[1]!.playbackRate.plan).toEqual([]);
    // verspätet: sofort, und trotzdem pünktlich vorbei
    spiele("bremse", 12_000);
    expect(quellen[2]!.von).toBeCloseTo(100.05);
    expect(quellen[2]!.bis).toBeCloseTo(102.15);
    expect(spiele("bremse", 14_000)).toBeUndefined();
  });
});
