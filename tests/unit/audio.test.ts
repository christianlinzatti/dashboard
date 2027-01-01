import { describe, expect, it } from "vitest";
import { bandPowers, smooth, spectralFlux } from "@/lib/audio/features";
import { estimateTempo } from "@/lib/audio/tempo";
import { BeatTracker } from "@/lib/audio/beat-tracker";
import { DropDetector, EnergyMeter } from "@/lib/audio/dynamics";

const FR = 100;

/** Synthetische Onset-Hüllkurve: Kicks im Tempo, leichte Offbeats, Rauschen, Timing-Jitter. */
function clicks(bpm: number, seconds: number, opts: { phaseSec?: number; jitter?: number; noise?: number; seed?: number } = {}) {
  let s = opts.seed ?? 7;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const env = new Float32Array(Math.round(seconds * FR));
  const period = 60 / bpm;
  for (let t = opts.phaseSec ?? 0; t < seconds; t += period) {
    const i = Math.round((t + (rand() - 0.5) * (opts.jitter ?? 0)) * FR);
    if (i >= 0 && i < env.length) env[i] = 1;
    const off = Math.round((t + period / 2) * FR);
    if (off < env.length) env[off]! += 0.3; // Hi-Hat auf dem Offbeat
  }
  for (let i = 0; i < env.length; i++) env[i]! += rand() * (opts.noise ?? 0.05);
  return env;
}

describe("Tempo-Schätzung", () => {
  it.each([90, 100, 120, 128, 140, 150])("erkennt %d BPM (±1,5)", (bpm) => {
    const est = estimateTempo(clicks(bpm, 8, { jitter: 0.01 }), FR)!;
    expect(est.bpm).toBeGreaterThan(bpm - 1.5);
    expect(est.bpm).toBeLessThan(bpm + 1.5);
    expect(est.confidence).toBeGreaterThan(0.2);
  });

  it("sehr schnelle Songs (Drum & Bass, 174) dürfen als Halbtempo erkannt werden", () => {
    const est = estimateTempo(clicks(174, 8, { jitter: 0.01 }), FR)!;
    const ok = [174, 87].some((b) => Math.abs(est.bpm - b) < 1.5);
    expect(ok).toBe(true);
    expect(est.confidence).toBeGreaterThan(0.2);
  });

  it("findet die Phase des letzten Schlags", () => {
    // 120 BPM, Schläge bei 0,1 s + k·0,5 s; Hüllkurve endet bei 8,0 s → letzter Schlag 7,6 s → 40 Frames vorher
    const est = estimateTempo(clicks(120, 8, { phaseSec: 0.1 }), FR)!;
    expect(Math.abs(est.framesSinceBeat - 39)).toBeLessThanOrEqual(2);
  });

  it("Rauschen ohne Puls hat geringe Sicherheit, Stille gar kein Ergebnis", () => {
    let s = 3;
    const noise = Float32Array.from({ length: 800 }, () => (s = (s * 16807) % 2147483647) / 2147483647);
    expect(estimateTempo(noise, FR)!.confidence).toBeLessThan(0.2);
    expect(estimateTempo(new Float32Array(800), FR)).toBeNull();
    expect(estimateTempo(new Float32Array(100), FR)).toBeNull();
  });
});

/** Techno: Bassdrum auf jedem Schlag, darüber lauter ein Muster, das alle `sechzehntel` Sechzehntel wiederkommt */
function muster(bpm: number, sechzehntel: number, seconds = 16) {
  const env = new Float32Array(seconds * FR);
  const tief = new Float32Array(seconds * FR);
  const schritt = 15 / bpm;
  for (let k = 0; k * schritt < seconds - 0.02; k++) {
    const i = Math.round(k * schritt * FR);
    if (k % 4 === 0) tief[i] = 1;
    env[i]! += (k % 4 === 0 ? 0.6 : 0) + (k % sechzehntel === 0 ? 1 : 0);
  }
  return { env, tief };
}

describe("Beat-Tracker", () => {
  it.each([
    [115, 5],
    [125, 5],
    [132, 5],
    [150, 6],
  ])("%i BPM: ein lautes Muster alle %i Sechzehntel täuscht den Schlag nicht vor", (bpm, sechzehntel) => {
    const { env, tief } = muster(bpm, sechzehntel);
    const tracker = new BeatTracker(FR);
    env.forEach((v, i) => tracker.push(v, i / FR, tief[i]!));
    expect(Math.abs(tracker.state(16).bpm - bpm)).toBeLessThan(2);
  });

  it("rastet auf Tempo und Phase ein und meldet Schläge im Takt", () => {
    const bpm = 125;
    const env = clicks(bpm, 20, { phaseSec: 0.23, jitter: 0.012, noise: 0.08 });
    const tracker = new BeatTracker(FR);
    const beats: number[] = [];
    env.forEach((v, i) => tracker.push(v, i / FR) && beats.push(i / FR));
    const st = tracker.state(20);
    expect(st.bpm).toBeGreaterThan(bpm - 2);
    expect(st.bpm).toBeLessThan(bpm + 2);
    // Schläge der letzten 6 s liegen nah am echten Raster
    const period = 60 / bpm;
    const late = beats.filter((t) => t > 14);
    expect(late.length).toBeGreaterThan(10);
    for (const t of late) {
      const err = (((t - 0.23) % period) + period) % period;
      expect(Math.min(err, period - err)).toBeLessThan(0.06);
    }
  });

  it.each([95, 125, 140])("misst %d BPM auch, wenn die Bilder ungleichmäßig kommen (die Bühne zeichnet)", (bpm) => {
    const env = clicks(bpm, 20, { phaseSec: 0.23, noise: 0.08 });
    const tracker = new BeatTracker(FR);
    // 30 Bilder je Sekunde, jedes hält die Abfrage 20 ms auf; gehört wird dann das Lauteste seit dem letzten Mal
    let letzt = 0;
    for (let i = 1; i < env.length; i++) {
      if ((i * 10) % 33 < 20) continue;
      tracker.push(Math.max(...env.slice(letzt + 1, i + 1)), i / FR);
      letzt = i;
    }
    const st = tracker.state(20);
    expect(Math.abs(st.bpm - bpm)).toBeLessThan(2);
    expect(st.confidence).toBeGreaterThan(0.3);
    // und die Schläge liegen auf dem Raster
    const neben = (((st.lastBeat - 0.23) * bpm) / 60 + 100.5) % 1;
    expect(Math.abs(neben - 0.5)).toBeLessThan(0.12);
  });

  it("mehrere Bilder auf einmal zählen wie eins", () => {
    const einzeln = new BeatTracker(FR);
    const doppelt = new BeatTracker(FR);
    clicks(120, 12).forEach((v, i) => {
      einzeln.push(v, i / FR);
      doppelt.push(v, i / FR);
      doppelt.push(v / 2, i / FR + 0.001);
    });
    expect(doppelt.state(12).bpm).toBeCloseTo(einzeln.state(12).bpm, 1);
  });

  it("passt sich einem Tempowechsel an", () => {
    const tracker = new BeatTracker(FR);
    const a = clicks(100, 15);
    const b = clicks(140, 15, { seed: 11 });
    [...a, ...b].forEach((v, i) => tracker.push(v, i / FR));
    expect(Math.abs(tracker.state(30).bpm - 140)).toBeLessThan(3);
  });

  it("neuer Song: nach reset() zählt nur noch, was er selbst spielt; bis dahin horcht der Tracker", () => {
    const wechsel = (frisch: boolean) => {
      const tracker = new BeatTracker(FR);
      [...clicks(100, 15)].forEach((v, i) => tracker.push(v, i / FR));
      if (frisch) tracker.reset();
      const nach = [...clicks(140, 5, { seed: 11 })].map((v, i) => {
        tracker.push(v, 15 + i / FR);
        return tracker.state(15 + i / FR);
      });
      return { gleich: nach[100]!, spaeter: nach.at(-1)! };
    };
    const alt = wechsel(false);
    expect(alt.gleich).toMatchObject({ horcht: false, bpm: expect.closeTo(100, 0) });
    expect(alt.gleich.confidence).toBeGreaterThan(0.3);
    const neu = wechsel(true);
    // ohne Schlag bleibt der Lichtpuls aus: (1 − Phase)³
    expect(neu.gleich).toMatchObject({ horcht: true, confidence: 0, phase: 1 });
    expect(neu.spaeter).toMatchObject({ horcht: false, bpm: expect.closeTo(140, -1) });
    expect(Math.abs(neu.spaeter.bpm - 140)).toBeLessThan(3);
  });
});

describe("Energie & Drops", () => {
  it("Energie ist relativ zum Pegel (lauter Song und leiser Song ähnlich)", () => {
    const run = (base: number) => {
      const m = new EnergyMeter();
      let r = { energy: 0, longEnergy: 0 };
      for (let i = 0; i < 1500; i++) r = m.push(base + (i % 50 < 25 ? 0 : -15), 0.01);
      return r.longEnergy;
    };
    expect(Math.abs(run(-20) - run(-45))).toBeLessThan(0.05);
  });

  it("erkennt einen Drop nach einem Break, aber nicht im gleichmäßigen Teil", () => {
    const d = new DropDetector();
    const m = new EnergyMeter();
    const drops: number[] = [];
    const dt = 0.01;
    // 20 s laut, 6 s Break (leise, kein Bass), dann Drop
    for (let i = 0; i < 3500; i++) {
      const t = i * dt;
      const inBreak = t >= 20 && t < 26;
      const db = inBreak ? -38 : -15 + (i % 50 < 10 ? 3 : 0);
      const { energy, longEnergy } = m.push(db, dt);
      if (d.push(energy, longEnergy, inBreak ? 0.05 : 0.6, t, dt)) drops.push(t);
    }
    expect(drops).toHaveLength(1);
    expect(drops[0]!).toBeGreaterThan(26);
    expect(drops[0]!).toBeLessThan(27.5);
  });
});

describe("Spektrum", () => {
  it("Bandleistungen und Flux", () => {
    const sr = 48_000;
    const fft = 2048;
    const db = new Float32Array(fft / 2).fill(-100);
    const bin = (hz: number) => Math.round(hz / (sr / fft));
    db[bin(100)] = -10; // Bass
    const p = bandPowers(db, sr, fft);
    expect(p[1]).toBeGreaterThan(p[3]! * 100);

    const prev = new Float32Array(fft / 2).fill(-100);
    expect(spectralFlux(db, prev, sr, fft)).toBeGreaterThan(0);
    expect(spectralFlux(db, prev, sr, fft)).toBe(0); // gleiches Spektrum → kein Onset
  });

  it("Glättung nähert sich dem Ziel", () => {
    let v = 0;
    for (let i = 0; i < 100; i++) v = smooth(v, 1, 0.01, 0.1);
    expect(v).toBeGreaterThan(0.99);
  });
});

import { rasterMs, TempoLock, updateAnchor } from "@/lib/audio/lock";
import { layersAt, partAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";

describe("Tempo-Einrasten", () => {
  it("rastet erst nach stabiler Messung ein und reagiert nicht auf Ausreißer", () => {
    const lock = new TempoLock();
    let got: number | null = null;
    for (let i = 0; i < 300; i++) got ??= lock.push(i === 150 ? 90 : 124 + (i % 3) * 0.3, 0.6, 0.01);
    expect(got).toBeNull(); // 3 s reichen nicht (Ausreißer setzt zurück)
    for (let i = 0; i < 500; i++) got ??= lock.push(124.2, 0.6, 0.01);
    expect(got).toBe(124);
  });

  it("ignoriert unsichere Messungen und rastet nur bei anhaltender Abweichung neu ein", () => {
    const lock = new TempoLock();
    for (let i = 0; i < 500; i++) lock.push(120, 0.9, 0.01);
    expect(lock.locked).toBe(120);
    for (let i = 0; i < 2000; i++) lock.push(60, 0.1, 0.01);
    expect(lock.locked).toBe(120);
    let re: number | null = null;
    for (let i = 0; i < 900; i++) re ??= lock.push(140, 0.9, 0.01);
    expect(re).toBe(140);
  });

  it("trifft eine unsichere Messung das bekannte Tempo, rastet sie ein, und zwar schneller; daneben oder unbekannt nicht", () => {
    const nach = (bpm: number, sicher: number, bekannt?: number) => {
      const lock = new TempoLock();
      for (let i = 1; i <= 1000; i++) if (lock.push(bpm, sicher, 0.01, bekannt) !== null) return i / 100;
      return null;
    };
    expect(nach(170.5, 0.2, 170)).toBeCloseTo(2, 1);
    expect(nach(170.5, 0.6, 170)).toBeCloseTo(2, 1);
    expect(nach(170.5, 0.6)).toBeCloseTo(4, 1);
    expect([nach(170.5, 0.2), nach(170.5, 0.2, 160), nach(170.5, 0.1, 170)]).toEqual([null, null, null]);
    // sicher gemessen gilt auch gegen das bekannte Tempo
    expect(nach(153, 0.6, 120)).toBeCloseTo(4, 1);
  });

  /** Messungen nacheinander: [BPM, Sicherheit, Dauer in s]; gibt zurück, was wann (s) einrastete */
  const verlauf = (...teile: [number, number, number][]) => {
    const lock = new TempoLock();
    const neu: [number, number][] = [];
    let t = 0;
    for (const [bpm, sicher, dauer] of teile)
      for (let i = 0; i < dauer * 100; i++, t += 0.01) {
        const l = lock.push(bpm, sicher, 0.01);
        if (l !== null) neu.push([l, Math.round(t)]);
      }
    return neu;
  };
  const springt = (a: number, b: number, sA: number, sB: number, mal: number) =>
    Array.from({ length: mal }, () => [
      [a, 0.5, sA],
      [b, 0.5, sB],
    ]).flat() as [number, number, number][];

  it("ein falscher Anfang fällt, sobald das richtige Tempo länger zu hören war – auch wenn es nie lange am Stück steht", () => {
    const neu = verlauf([90, 0.5, 5], ...springt(135, 90, 5, 2, 8));
    expect(neu.map(([bpm]) => bpm)).toEqual([90, 135]);
    expect(neu[1]![1]).toBeLessThan(25);
  });

  it("ein lange gehörtes Tempo hält einer anderen Deutung für einige Sekunden stand, ein echter Tempowechsel gewinnt", () => {
    expect(verlauf([128, 0.5, 40], [85, 0.5, 12], [128, 0.5, 20])).toEqual([[128, 4]]);
    const neu = verlauf([128, 0.5, 120], [150, 0.5, 40]);
    expect(neu.map(([bpm]) => bpm)).toEqual([128, 150]);
    expect(neu[1]![1]).toBeLessThan(145);
  });

  it("kurze Unsicherheit wirft nicht zurück, ein umstrittenes Tempo wartet", () => {
    const schwankt = Array.from({ length: 10 }, (_, i) => [126, i % 2 ? 0.2 : 0.4, 1] as [number, number, number]);
    expect(verlauf(...schwankt)).toEqual([[126, 6]]);
    expect(verlauf([100, 0.25, 5], [125, 0.5, 5])).toEqual([]);
  });
});

describe("Beat-Raster", () => {
  it("bei halben BPM bleibt der Tanz über den ganzen Song auf dem gehörten Schlag", () => {
    // Song mit 125,2 BPM, eingerastet auf 125,5; der Tanzplan rechnet mit gerundeten BPM (useStagePlan)
    const schlag = 60_000 / 125.2;
    const tanz = planChoreography(neonlicht, Math.round(125.5)).beatMs;
    let a: number | null = null;
    for (let t = 0; t < 200_000; t += schlag) {
      a = updateAnchor(a, t, schlag, rasterMs(125.5));
      const daneben = (t - a) / tanz;
      expect(Math.abs(daneben - Math.round(daneben))).toBeLessThan(0.05);
    }
  });

  it("Anker folgt sanft und springt nie um einen ganzen Schlag", () => {
    let a = updateAnchor(null, 10_000, 500, 500);
    expect(a).toBe(10_000);
    a = updateAnchor(a, 10_520, 500, 500); // 20 ms später als erwartet
    expect(a).toBeCloseTo(10_010);
    a = updateAnchor(a, 30_490, 500, 500); // weit entfernt, aber nur −20 ms Phasenfehler
    expect(a).toBeCloseTo(10_000);
  });

  it("Tanz-Clips laufen mit Mikro am Raster ausgerichtet", () => {
    const plan = planChoreography(neonlicht, 120);
    const lead = plan.order[0]!;
    const plansSchlag = partAt(plan, lead, 40_000)!.m.clipStartMs + 500 * 8;
    // Kommt der gehörte Schlag 123 ms später als geplant, steht der Clip genau dort auf einem Schlag (Vielfaches von 0,5 s)
    for (const t of [plansSchlag + 123, plansSchlag + 623, plansSchlag + 123 + 7 * 500]) {
      const l = layersAt(plan, lead, t, { versatzAb: () => 123 }).at(-1)!;
      expect((l.time * 2) % 1).toBeCloseTo(0, 5);
    }
  });

  it("Drop: zwei Takte Höhepunkt-Clip mit Ein- und Ausblendung", () => {
    const plan = planChoreography(neonlicht, 120);
    const lead = plan.order[0]!;
    const drop = 70_000;
    const during = layersAt(plan, lead, drop + plan.barMs, { dropMs: drop });
    const peak = during.find((l) => l.clip === "Dance_FestivalBounce" || l.clip === "Dance_PowerHit");
    expect(peak?.weight).toBeCloseTo(1);
    // Danach wieder der normale Plan
    const t = drop + 3 * plan.barMs;
    expect(layersAt(plan, lead, t, { dropMs: drop })).toEqual(layersAt(plan, lead, t));
  });
});
