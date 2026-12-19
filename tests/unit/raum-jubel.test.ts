import { describe, expect, it } from "vitest";
import { ApplauseMeter, applauseSpectrum, LOUD_FROM_DB, LOUD_SPAN_DB } from "@/lib/audio/applause";
import {
  RAUM_DELAY_MS,
  RAUM_ENCORE_LEVEL,
  RAUM_GAP_MS,
  RAUM_ROUND_MS,
  RAUM_START,
  RAUM_WINDOW_MS,
  raumListening,
  raumStep,
  type RaumState,
  type RaumStep,
} from "@/lib/live/raum-jubel";

const SR = 48000;
const FFT = 2048;
const BINS = FFT / 2;
const binHz = SR / FFT;

/** Rauschen: jedes Bin zufällig um den Pegel (exponentialverteilte Leistung wie bei echtem Rauschen) */
function noiseSpectrum(levelDb: number, seed = 1): Float32Array {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return Float32Array.from({ length: BINS }, () => levelDb + 10 * Math.log10(-Math.log(Math.max(rnd(), 1e-9))));
}

/** Rauschen, das zu den Höhen hin abfällt (billiges Mikrofon, Teppich, Vorhänge): `slope` dB je Oktave */
function tiltedNoise(levelDb: number, slope: number): Float32Array {
  const flat = noiseSpectrum(levelDb, 5);
  return flat.map((d, i) => d - slope * Math.log2(Math.max(i * binHz, 20) / 1000));
}

/** Stimme/Ton: Obertöne von 220 Hz als Spitzen über tiefem Grund */
function voiceSpectrum(levelDb: number): Float32Array {
  return Float32Array.from({ length: BINS }, (_, i) => {
    const hz = i * binHz;
    const h = hz / 220;
    return Math.abs(h - Math.round(h)) * 220 < binHz ? levelDb + 15 : levelDb - 40;
  });
}

function run(s: RaumState, level: number, ms: number, dt = 100): { state: RaumState; steps: RaumStep[] } {
  const steps: RaumStep[] = [];
  for (let t = 0; t < ms; t += dt) {
    const step = raumStep(s, level, dt);
    s = step.state;
    steps.push(step);
  }
  return { state: s, steps };
}

describe("Applaus im Raum hören", () => {
  it("Rauschen ist flach, Obertöne (Stimme, Musik) sind es nicht", () => {
    const noise = applauseSpectrum(noiseSpectrum(-50), SR, FFT);
    const voice = applauseSpectrum(voiceSpectrum(-50), SR, FFT);
    expect(noise.flatness).toBeGreaterThan(0.45);
    expect(voice.flatness).toBeLessThan(0.1);
    // auch wenn die Höhen im Raum stark abfallen
    expect(applauseSpectrum(tiltedNoise(-50, 9), SR, FFT).flatness).toBeGreaterThan(0.4);
    expect(noise.db).toBeGreaterThan(-55);
    expect(noise.db).toBeLessThan(-45);
  });

  it("zählt Rauschen nur, wenn es deutlich lauter ist als die gelernte Stille", () => {
    const m = new ApplauseMeter();
    const quiet = applauseSpectrum(noiseSpectrum(-80), SR, FFT);
    for (let i = 0; i < 100; i++) m.push(quiet.db, quiet.flatness, 0.01, true);
    expect(m.push(quiet.db, quiet.flatness, 0.01, true)).toBeLessThan(0.01);
    const clap = applauseSpectrum(noiseSpectrum(-80 + LOUD_FROM_DB + LOUD_SPAN_DB), SR, FFT);
    let level = 0;
    for (let i = 0; i < 50; i++) level = m.push(clap.db, clap.flatness, 0.01, true);
    expect(level).toBeGreaterThan(0.9);
  });

  it("Rufe mit Tonhöhe sind kein Applaus, so laut sie auch sind", () => {
    const m = new ApplauseMeter();
    const quiet = applauseSpectrum(noiseSpectrum(-80), SR, FFT);
    m.push(quiet.db, quiet.flatness, 0.01, true);
    const voice = applauseSpectrum(voiceSpectrum(-30), SR, FFT);
    let level = 0;
    for (let i = 0; i < 50; i++) level = m.push(voice.db, voice.flatness, 0.01, true);
    expect(level).toBeLessThan(0.05);
  });

  it("lernt die Stille nicht aus der Musik", () => {
    const m = new ApplauseMeter();
    m.push(-80, 0.5, 0.01, true);
    // drei Minuten laute Musik (auch rauschig: Becken, Gitarren) – ohne Lernen bleibt die Stille, wo sie war
    for (let i = 0; i < 18000; i++) m.push(-40, 0.5, 0.01, false);
    let level = 0;
    for (let i = 0; i < 50; i++) level = m.push(-55, 0.5, 0.01, true);
    expect(level).toBeGreaterThan(0.5);
  });

  it("hält durch die Lücken zwischen den Klatschern", () => {
    const m = new ApplauseMeter();
    m.push(-80, 0.5, 0.01, true);
    const levels: number[] = [];
    // ein Klatscher alle 150 ms (10 ms laut), dazwischen Stille
    for (let i = 0; i < 300; i++) levels.push(i % 15 === 0 ? m.push(-50, 0.5, 0.01, true) : m.push(-80, 0.5, 0.01, true));
    expect(Math.min(...levels.slice(100))).toBeGreaterThan(0.1);
  });
});

describe("Der Raum jubelt mit", () => {
  it("die Menge antwortet, wenn der Applaus eine Runde lang anhält – lauter, je lauter der Raum", () => {
    const short = run(RAUM_START, 0.6, RAUM_ROUND_MS - 100);
    expect(short.steps.some((s) => s.answer)).toBe(false);
    const quiet = run(RAUM_START, 0.4, RAUM_ROUND_MS).steps.find((s) => s.answer)!.answer!;
    const loud = run(RAUM_START, 0.9, RAUM_ROUND_MS).steps.find((s) => s.answer)!.answer!;
    expect(quiet.round).toBe(1);
    expect(loud.gain).toBeGreaterThan(quiet.gain);
    expect(loud.durationS).toBe(quiet.durationS);
  });

  it("kurze Lücken unterbrechen die Runde nicht, lange schon", () => {
    let s = run(RAUM_START, 0.6, RAUM_ROUND_MS / 2).state;
    s = run(s, 0, RAUM_GAP_MS - 100).state;
    expect(run(s, 0.6, RAUM_ROUND_MS / 2).steps.some((x) => x.answer)).toBe(true);
    let t = run(RAUM_START, 0.6, RAUM_ROUND_MS / 2).state;
    t = run(t, 0, RAUM_GAP_MS + 200).state;
    expect(run(t, 0.6, RAUM_ROUND_MS / 2).steps.some((x) => x.answer)).toBe(false);
  });

  it("hält der Applaus nach der Antwort an, ruft die Menge „Zugabe!“ – einmal, und jede Runde länger", () => {
    const { steps } = run(RAUM_START, 0.8, RAUM_ROUND_MS * 4);
    const answers = steps.filter((s) => s.answer).map((s) => s.answer!);
    expect(answers.map((a) => a.round)).toEqual([1, 2, 3, 4]);
    expect(answers[1]!.durationS).toBeGreaterThan(answers[0]!.durationS);
    const encores = steps.flatMap((s, i) => (s.encore ? [i] : []));
    expect(encores).toHaveLength(1);
    expect(steps[encores[0]!]!.answer!.round).toBe(2);
  });

  it("leises Klatschen bekommt eine Antwort, aber keine Zugabe", () => {
    const { steps } = run(RAUM_START, RAUM_ENCORE_LEVEL - 0.1, RAUM_ROUND_MS * 4);
    expect(steps.some((s) => s.answer)).toBe(true);
    expect(steps.some((s) => s.encore)).toBe(false);
  });

  it("hört nur in der Pause nach einem ausgespielten Song, ohne die eigene Menge", () => {
    const base = { micActive: true, finished: true, stoppedAt: 1000, now: 1000 + RAUM_DELAY_MS + 10, quietAt: 0 };
    expect(raumListening(base)).toBe(true);
    // Lautsprecher klingen noch aus
    expect(raumListening({ ...base, now: 1000 + RAUM_DELAY_MS - 10 })).toBe(false);
    // zu lange her
    expect(raumListening({ ...base, now: 1000 + RAUM_WINDOW_MS + 10 })).toBe(false);
    // die eigene Menge jubelt noch
    expect(raumListening({ ...base, quietAt: base.now + 1 })).toBe(false);
    // Musik läuft, Song abgebrochen, kein Mikrofon
    expect(raumListening({ ...base, stoppedAt: null })).toBe(false);
    expect(raumListening({ ...base, finished: false })).toBe(false);
    expect(raumListening({ ...base, micActive: false })).toBe(false);
  });
});
