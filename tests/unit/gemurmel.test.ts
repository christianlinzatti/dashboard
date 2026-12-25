import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GEMURMEL_ANSTIEG_MS,
  GEMURMEL_AUSKLANG_MS,
  GEMURMEL_MAX_MS,
  GEMURMEL_RATE,
  GEMURMEL_RMS,
  gemurmelAb,
  gemurmelPegel,
  gemurmelRechnen,
} from "@/lib/live/gemurmel";
import { RAUM_WINDOW_MS } from "@/lib/live/raum-jubel";
import { PAUSE_AB_MS } from "@/lib/show/pause";

function schleife(seed?: number) {
  const g = gemurmelRechnen(seed);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

describe("Gemurmel in der Umbaupause", () => {
  it("beginnt mit der Umbaupause, schwillt an und klingt nach ein paar Minuten von selbst aus", () => {
    expect(gemurmelPegel(PAUSE_AB_MS)).toBe(0);
    expect(gemurmelPegel(PAUSE_AB_MS + 1000)).toBeGreaterThan(0);
    const voll = gemurmelPegel(PAUSE_AB_MS + GEMURMEL_ANSTIEG_MS);
    expect(voll).toBeCloseTo(0.8);
    expect(gemurmelPegel(PAUSE_AB_MS + GEMURMEL_MAX_MS + GEMURMEL_AUSKLANG_MS / 2)).toBeCloseTo(voll / 2);
    expect(gemurmelPegel(PAUSE_AB_MS + GEMURMEL_MAX_MS + GEMURMEL_AUSKLANG_MS)).toBe(0);
    // zur La-Ola lebhafter
    expect(gemurmelPegel(60_000, PAUSE_AB_MS, 1)).toBeCloseTo(1);
  });

  it("lässt nach einem ausgespielten Song erst das Mikrofon auf Applaus hören", () => {
    expect(gemurmelAb({ micActive: true, finished: true })).toBe(RAUM_WINDOW_MS);
    expect(gemurmelAb({ micActive: false, finished: true })).toBe(PAUSE_AB_MS);
    expect(gemurmelAb({ micActive: true, finished: false })).toBe(PAUSE_AB_MS);
  });

  it("Schleife: gleichmäßig laut, ohne Übersteuern, ohne Knacks an der Naht, beide Seiten verschieden", () => {
    const [l, r] = schleife();
    expect(Math.hypot(rms(l), rms(r)) / Math.SQRT2).toBeCloseTo(GEMURMEL_RMS, 3);
    for (const ch of [l, r]) {
      expect(ch.every((v) => Math.abs(v) < 1)).toBe(true);
      // keine Lücken: jede halbe Sekunde ist etwas zu hören
      for (let i = 0; i + GEMURMEL_RATE / 2 <= ch.length; i += GEMURMEL_RATE / 2)
        expect(rms(ch.slice(i, i + GEMURMEL_RATE / 2))).toBeGreaterThan(GEMURMEL_RMS * 0.3);
      let groesster = 0;
      for (let i = 1; i < ch.length; i++) groesster = Math.max(groesster, Math.abs(ch[i]! - ch[i - 1]!));
      expect(Math.abs(ch[0]! - ch.at(-1)!)).toBeLessThan(groesster);
    }
    let gleich = 0;
    for (let i = 0; i < l.length; i++) gleich += l[i]! * r[i]!;
    expect(gleich / l.length / (rms(l) * rms(r))).toBeLessThan(0.95);
    expect(schleife()[0]).toEqual(l);
  });

  it("klingt dumpf: das meiste liegt im Bereich der Stimmen, kaum Höhen", () => {
    const [l] = schleife();
    // Differenz zum gleitenden Mittel über 6 Werte ≈ alles über 1 kHz
    let hoch = 0;
    let alles = 0;
    for (let i = 6; i < l.length; i++) {
      const mittel = (l[i]! + l[i - 1]! + l[i - 2]! + l[i - 3]! + l[i - 4]! + l[i - 5]!) / 6;
      hoch += (l[i - 3]! - mittel) ** 2;
      alles += l[i]! ** 2;
    }
    expect(hoch / alles).toBeLessThan(0.5);
  });
});

describe("Gemurmel abspielen", () => {
  afterEach(() => vi.unstubAllGlobals());

  function falschesAudio() {
    const quellen: { gestartet: boolean; gestoppt: boolean }[] = [];
    const ziele: number[] = [];
    const param = () => ({ value: 0, setTargetAtTime: (v: number) => ziele.push(v) });
    const node = () => {
      const n = { gain: param(), frequency: param(), Q: param(), type: "", connect: (x: unknown) => x, disconnect: vi.fn() };
      return n;
    };
    class FakeAudio {
      state = "running";
      currentTime = 0;
      sampleRate = 8000;
      destination = {};
      createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
      createGain = node;
      createBiquadFilter = node;
      createBufferSource = () => {
        const q = { gestartet: false, gestoppt: false };
        quellen.push(q);
        return {
          ...node(),
          playbackRate: param(),
          start: () => (q.gestartet = true),
          stop: () => (q.gestoppt = true),
        };
      };
    }
    vi.stubGlobal("window", { AudioContext: FakeAudio });
    vi.stubGlobal("AudioContext", FakeAudio);
    return { quellen, ziele };
  }

  it("meldet sich beim Mikrofon an, verstummt mit der Musik und startet danach nichts mehr", async () => {
    vi.resetModules();
    const { quellen, ziele } = falschesAudio();
    const { starteGemurmel } = await import("@/lib/live/gemurmel");
    const { crowdQuietAt } = await import("@/lib/live/crowd-sound");
    const g = starteGemurmel()!;
    g.pegel(1);
    expect(crowdQuietAt()).toBeGreaterThan(performance.now() + 1000);
    await vi.waitFor(() => expect(quellen.filter((q) => q.gestartet)).toHaveLength(2), { timeout: 4000 });
    g.stopp();
    expect(ziele.at(-1)).toBe(0);
    expect(quellen.every((q) => q.gestoppt)).toBe(true);
    // Pause schon vorbei, bevor die Schleife da ist: es klingt nichts nach
    const vorher = quellen.length;
    starteGemurmel()!.stopp();
    await new Promise((ok) => setTimeout(ok, 20));
    expect(quellen).toHaveLength(vorher);
  });

  it("ohne WebAudio bleibt es still", async () => {
    vi.resetModules();
    vi.stubGlobal("window", {});
    const { starteGemurmel } = await import("@/lib/live/gemurmel");
    expect(starteGemurmel()).toBeNull();
  });
});
