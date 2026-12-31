import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { huelle, plattenTempo, pultDran, spielePult } from "@/lib/live/pult-ton";
import type { Abgang, Uebergabe } from "@/lib/show/auswahl";
import { mitUebergabe } from "@/lib/show/dj-set";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { setlistStore } from "@/lib/stage/setlist";
import { scratchAt } from "@/lib/stage/musiker/tasten";
import { pultToene, type PultTon } from "@/lib/stage/uebergabe";

beforeEach(() => setlistStore.getState().reset());

describe("Geräusche vom Pult: wann", () => {
  const p = planChoreography(neonlicht, 124, { phase: "steigerung" });
  const toene = (raus?: Abgang, rein?: Uebergabe) => pultToene(mitUebergabe(p, rein, raus));
  const ton = (raus?: Abgang) => toene(raus)[0] ?? null;

  it("nur wenn die Richtung wechselt: Rauschen und Wirbel bis zum letzten Schlag, die Platte bis zum Schluss", () => {
    expect([undefined, "mix"].map((r) => ton(r as Abgang | undefined))).toEqual([null, null]);
    expect(ton("anzaehler")).toEqual({ art: "stoecke", startMs: p.durationMs - p.barMs, endMs: p.durationMs });
    const vorbei = p.durationMs - p.beatMs;
    expect(ton("aufdrehen")).toEqual({ art: "anstieg", startMs: p.durationMs - 4 * p.barMs, endMs: vorbei });
    expect(ton("wirbel")).toMatchObject({ art: "wirbel", endMs: vorbei });
    expect(ton("bremse")).toEqual({ art: "bremse", startMs: p.durationMs - 2 * p.barMs, endMs: p.durationMs });
  });

  it("Cut: am Ende zwei Takte Scratch, vor dem Einsatz einer; der Schlag vor dem Dunkel ist ein langer Zug", () => {
    const { beatMs, barMs, durationMs: ende } = p;
    expect(toene("cut")).toEqual([
      { art: "scratch", startMs: ende - 2 * barMs, endMs: ende - 2 * beatMs },
      { art: "zug", startMs: ende - 2 * beatMs, endMs: ende - beatMs },
    ]);
    const c = mitUebergabe(p, "cut", "mix");
    const einsatz = c.uebergabe!.rein!.einsatzMs;
    expect(einsatz).toBeGreaterThan(0);
    expect(pultToene(c)).toEqual([
      { art: "scratch", startMs: einsatz - barMs, endMs: einsatz - 2 * beatMs },
      { art: "zug", startMs: einsatz - 2 * beatMs, endMs: einsatz - beatMs },
    ]);
    // singt er gleich los, gibt es nichts zu scratchen
    expect(pultToene({ ...c, uebergabe: { rein: { art: "cut", einsatzMs: 0 } } })).toEqual([]);
  });

  it("gescratcht wird nur mit sicherem Tempo, der Zug braucht keins und übersteht einen Hänger", () => {
    const raster = { schlagMs: 500, ankerMs: 0 };
    const scratch: PultTon = { art: "scratch", startMs: 10_000, endMs: 13_000 };
    expect([pultDran(scratch, 9800, null), pultDran(scratch, 9800, raster)]).toEqual([false, true]);
    // gezählt auch nicht
    const stoecke: PultTon = { art: "stoecke", startMs: 10_000, endMs: 12_000 };
    expect([pultDran(stoecke, 9100, null), pultDran(stoecke, 9100, raster)]).toEqual([false, true]);
    const zug: PultTon = { art: "zug", startMs: 13_000, endMs: 13_500 };
    expect([11_900, 12_100, 13_200, 13_300].map((t) => pultDran(zug, t, null))).toEqual([false, true, true, false]);
  });

  it("wird kurz vorher eingeplant, steigt nach einem Hänger verspätet ein, aber nicht mehr ganz am Ende", () => {
    const b = { art: "bremse" as const, startMs: 10_000, endMs: 14_000 };
    expect([9000, 9700, 12_000, 13_000, 13_500, 15_000].map((t) => pultDran(b, t, null))).toEqual([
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
  it("der Scratch klingt, wie die Hand auf der Bühne geht: im gehörten Raster, still an den Wendepunkten", () => {
    const c = mitUebergabe(planChoreography(neonlicht, 124, { phase: "steigerung" }), undefined, "cut");
    const ankerMs = 137;
    const hand = (t: number) => scratchAt(c, t, ankerMs);
    for (const p of pultToene(c)) {
      if (p.art !== "scratch" && p.art !== "zug") throw new Error(p.art);
      const tempo = plattenTempo(p, p.startMs, { schlagMs: c.beatMs, ankerMs });
      const schritt = (p.endMs - p.startMs) / (tempo.length - 1);
      const wege = tempo.map((_, i) => hand(p.startMs + i * schritt + 1) - hand(p.startMs + i * schritt - 1));
      // beim Zug holt die Hand erst aus; an den Rändern wechselt die Bewegung
      const ab = p.art === "zug" ? Math.ceil(tempo.length * 0.16) : 1;
      const max = Math.max(...wege.slice(ab, -1).map(Math.abs));
      for (let i = ab; i < tempo.length - 1; i++) expect(tempo[i]).toBeCloseTo(wege[i]! / max, 1);
      expect(Math.max(...tempo.map(Math.abs))).toBeCloseTo(1, 1);
      if (p.art === "zug") expect(Math.max(...tempo.slice(1, -1))).toBeLessThan(0);
    }
  });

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

  const kurven: { k: number[]; t: number; dauer: number }[] = [];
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
      setValueCurveAtTime: (k: Float32Array, t: number, dauer: number) => void kurven.push({ k: [...k], t, dauer }),
    };
  };
  const quellen: { playbackRate?: ReturnType<typeof regler>; von?: number; bis?: number }[] = [];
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
    createOscillator = () => {
      const q: (typeof quellen)[number] = {};
      quellen.push(q);
      return this.knoten(
        Object.assign(q, { type: "", frequency: regler(), start: (t: number) => (q.von = t), stop: (t: number) => (q.bis = t) }),
      );
    };
    createBufferSource = () => {
      const q: (typeof quellen)[number] = { playbackRate: regler(1) };
      quellen.push(q);
      return this.knoten(Object.assign(q, { start: (t: number) => (q.von = t), stop: (t: number) => (q.bis = t) }));
    };
  }
  beforeEach(() => {
    quellen.length = filter.length = kurven.length = 0;
    vi.stubGlobal("window", { AudioContext: Klang });
    vi.stubGlobal("AudioContext", Klang);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("die Platte dreht sich langsamer und klingt dumpfer, das Rauschen vor dem Drop wird heller", () => {
    const spiele = (art: "anstieg" | "bremse", positionMs: number) =>
      spielePult({ art, startMs: 10_000, endMs: 14_000 }, { positionMs, raster: null });
    spiele("bremse", 9800);
    // beginnt mit dem Bild und endet mit dem Song
    expect(quellen[0]!.von).toBeCloseTo(100.25);
    expect(quellen[0]!.bis).toBeCloseTo(104.35);
    const tempo = quellen[0]!.playbackRate!.plan;
    expect([tempo[0]![1], tempo[1]![1]]).toEqual([1, 0.02]);
    const hz = () => filter.at(-1)!.frequency.plan.map(([, v]) => v);
    expect(hz()[1]!).toBeLessThan(hz()[0]! / 10);
    spiele("anstieg", 9800);
    expect(hz()[1]!).toBeGreaterThan(hz()[0]! * 10);
    expect(quellen[1]!.playbackRate!.plan).toEqual([]);
    // verspätet: sofort, und trotzdem pünktlich vorbei
    spiele("bremse", 12_000);
    expect(quellen[2]!.von).toBeCloseTo(100.05);
    expect(quellen[2]!.bis).toBeCloseTo(102.15);
    expect(spiele("bremse", 14_000)).toBeUndefined();
  });

  it("Stockschläge: vier kurze im gehörten Raster; wer zu spät kommt, hört nur den Rest", () => {
    const p: PultTon = { art: "stoecke", startMs: 10_000, endMs: 12_000 };
    const raster = { schlagMs: 500, ankerMs: 100 };
    const zeiten = (positionMs: number) => {
      quellen.length = 0;
      spielePult(p, { positionMs, raster });
      return quellen.map((q) => q.von! - 100.05 + positionMs / 1000);
    };
    expect(zeiten(9200)).toEqual([10.1, 10.6, 11.1, 11.6].map((s) => expect.closeTo(s)));
    expect(zeiten(10_700)).toEqual([11.1, 11.6].map((s) => expect.closeTo(s)));
  });

  it("Scratch: Lautstärke, Klang und Tonhöhe folgen der Hand; verspätet geht es an derselben Stelle weiter", () => {
    const p: PultTon = { art: "scratch", startMs: 10_000, endMs: 13_000 };
    const raster = { schlagMs: 500, ankerMs: 0 };
    spielePult(p, { positionMs: 9800, raster });
    const [laut, klang, hoehe] = kurven.splice(0);
    for (const x of [laut!, klang!, hoehe!]) expect([x.t, x.dauer]).toEqual([expect.closeTo(100.25), expect.closeTo(3)]);
    // am Anfang und Ende stumm, sonst knackte es
    expect([laut!.k[0], laut!.k.at(-1)]).toEqual([0, 0]);
    // je Schlag zweimal vor und zurück: ein Achtelschlag nach dem Anschlag steht die Hand
    const bei = (x: typeof laut, ms: number) => x!.k[Math.round((ms / 3000) * (x!.k.length - 1))]!;
    expect(bei(laut, 500)).toBeCloseTo(1, 1);
    expect(bei(laut, 562.5)).toBeLessThan(0.1);
    expect(bei(laut, 625)).toBeCloseTo(0.6, 1);
    for (const x of [klang, hoehe]) expect(bei(x, 500)).toBeGreaterThan(5 * bei(x, 562.5));
    expect(quellen.map((q) => q.bis! - q.von!)).toEqual([expect.closeTo(3), expect.closeTo(3)]);
    // 1,1 s verspätet
    spielePult(p, { positionMs: 11_100, raster });
    expect(kurven[1]!.dauer).toBeCloseTo(1.9);
    expect(kurven[1]!.k[0]).toBeCloseTo(bei(klang, 1100), -2);
  });
});
