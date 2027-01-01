import { afterEach, describe, expect, it } from "vitest";
import { layersAt, partAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { schlagMs, taktAnker, taktuhr, taktZeit } from "@/lib/dance/taktuhr";
import { taktVon } from "@/lib/dance/zeit";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import { planEffects } from "@/lib/stage/effects";
import { grid } from "@/lib/stage/musiker/raster";
import { THEMES } from "@/lib/stage/themes";

/** Ein Takt für alle (lib/dance/taktuhr.ts): echte Songs beginnen ihre Teile neben dem Raster ab Songanfang. */
const plan = (id: string, bpm: number) => planChoreography(demoAnders(fixtures[id]!, { bpm, richtung: "techno" }), bpm);
const FAELLE = Object.keys(fixtures)
  .filter((id) => id !== "instrumental")
  .flatMap((id) => [95, 127, 143].map((bpm) => [id, bpm] as const));
/** Abstand zum nächsten ganzen Schlag */
const neben = (x: number) => Math.abs(x - Math.round(x));

describe("Takt-Uhr im Plan", () => {
  it.each(FAELLE)("%s bei %i BPM: jeder Teil beginnt für Band und Licht auf der Eins, ohne Ruck davor", (id, bpm) => {
    const c = plan(id, bpm);
    let daneben = 0;
    for (const p of c.phrases) {
      daneben = Math.max(daneben, neben(p.startMs / c.beatMs));
      const g = grid(c, p.startMs + 2, taktAnker(c, p.startMs + 2));
      expect(g.beatInBar).toBe(0);
      expect(g.since).toBeLessThan(5);
    }
    // sonst prüfte der Test nichts
    expect(daneben).toBeGreaterThan(0.2);
    let vorher = taktZeit(c, 0);
    for (let t = 20; t < c.durationMs; t += 20) {
      const jetzt = taktZeit(c, t);
      expect(Math.abs((jetzt - vorher) / 20 - 1)).toBeLessThan(0.08);
      // Anker und Uhr zählen denselben Schlag
      expect(neben((jetzt - (t - taktAnker(c, t))) / c.beatMs)).toBeLessThan(0.01);
      vorher = jetzt;
    }
  });

  it.each(FAELLE)("%s bei %i BPM: die Tänzer stehen auf dem Schlag der Band, auch wenn ein Tanz weiterläuft", (id, bpm) => {
    const c = plan(id, bpm);
    const wer = c.order[0]!;
    let geprueft = 0;
    for (let t = c.phrases[1]!.startMs; t < c.durationMs - 4 * c.barMs; t += 370) {
      // vor und nach dem großen Einsatz läuft der Tanz mit Absicht anders (Innehalten, Zeitlupe)
      if (c.climaxes?.some((k) => Math.abs(k.atMs - t) < 6 * c.barMs)) continue;
      const { m } = partAt(c, wer, t)!;
      const l = layersAt(c, wer, t).find((x) => x.clip === m.clip);
      if (!l || m.half || m.lagMs) continue;
      geprueft++;
      const band = (t - taktAnker(c, t)) / c.beatMs;
      expect(neben(l.time * 2 - m.offsetBeats - band)).toBeLessThan(0.01);
    }
    expect(geprueft).toBeGreaterThan(10);
  });

  it("liegt alles auf dem Raster, ändert die Uhr nichts", () => {
    const c = plan("instrumental", 150);
    for (let t = 0; t < c.durationMs; t += 997) {
      expect(taktAnker(c, t)).toBe(0);
      expect(taktZeit(c, t)).toBe(t);
    }
  });

  it("Flammen kommen auf die Eins und nicht doppelt am Ende eines angebrochenen Takts", () => {
    for (const [id, bpm] of FAELLE) {
      const c = plan(id, bpm);
      const starts = planEffects(c, THEMES.festival)
        .filter((q) => q.kind === "flammen")
        .map((q) => q.startMs)
        // am großen Einsatz brennen zwei zugleich
        .filter((s, i, alle) => !i || s - alle[i - 1]! > 1);
      starts.forEach((s, i) => {
        expect(neben((s - taktAnker(c, s + 1)) / c.barMs)).toBeLessThan(0.01);
        if (i) expect(s - starts[i - 1]!).toBeGreaterThan(0.85 * c.barMs);
      });
    }
  });

  it("schlagMs ist die Umkehrung der Uhr", () => {
    const c = plan("neonlicht", 124);
    c.phrases.slice(0, -1).forEach((p, i) => {
      const n = Math.round((c.phrases[i + 1]!.startMs - p.startMs) / c.beatMs);
      for (const b of [0, 1, n - taktVon(c), n - 1, n])
        expect(taktZeit(c, schlagMs(c, i, b)) - taktZeit(c, p.startMs)).toBeCloseTo(b * c.beatMs, 3);
    });
  });
});

describe("Takt-Uhr mit Mikrofon", () => {
  afterEach(() => void (taktuhr.song = ""));
  const c = plan("neonlicht", 124);

  it.each([60, 130, 240, 360, 450])(
    "rückt weich auf den gehörten Schlag (%i ms) und bleibt über alle Teile darauf",
    (gehoert) => {
      taktuhr.stelle(c, 20_000, null);
      let vorher = taktuhr.stelle(c, 20_020, null).taktMs;
      for (let t = 20_040; t < 150_000; t += 20) {
        const f = taktuhr.stelle(c, t, t < 21_000 ? null : gehoert);
        // kein Sprung; schneller als 7 % über dem Takt pulste das Licht zu oft
        expect(f.taktMs - vorher).toBeGreaterThan(0.79 * 20);
        expect(f.taktMs - vorher).toBeLessThan(1.071 * 20);
        vorher = f.taktMs;
        if (t > 28_000) expect(neben((f.anchorMs - gehoert) / c.beatMs)).toBeLessThan(0.05);
        // jeder Teil beginnt auf dem gehörten Schlag, der ihm am nächsten liegt
        if (c.phrases.some((p) => t - p.startMs >= 0 && t - p.startMs < 20))
          expect(Math.abs(f.versatzMs)).toBeLessThan(0.51 * c.beatMs);
      }
    },
  );

  it("die Tänzer treffen den gehörten Schlag, und kein laufender Tanz springt am nächsten Teil", () => {
    const wer = c.order[0]!;
    taktuhr.stelle(c, 20_000, null);
    let vor: { clip: string; time: number } | undefined;
    for (let t = 20_020; t < 150_000; t += 20) {
      const { versatzAb } = taktuhr.stelle(c, t, 240);
      if (c.climaxes?.some((k) => Math.abs(k.atMs - t) < 6 * c.barMs)) {
        vor = undefined;
        continue;
      }
      const layers = layersAt(c, wer, t, { versatzAb });
      const weiter = layers.find((l) => l.clip === vor?.clip);
      if (vor && weiter) expect(Math.abs(weiter.time - vor.time)).toBeLessThan(0.06);
      const { m } = partAt(c, wer, t)!;
      vor = layers.length === 1 ? layers[0] : undefined;
      if (vor && !m.half && !m.lagMs && t > 28_000)
        expect(neben(vor.time * 2 - m.offsetBeats - (t - 240) / c.beatMs)).toBeLessThan(0.05);
    }
  });

  it("ohne Schlag bleibt sie beim letzten, im nächsten Song beginnt sie neu, nach einem Sprung gilt sie sofort", () => {
    taktuhr.stelle(c, 1000, null);
    taktuhr.stelle(c, 60_000, 130);
    const da = taktuhr.stelle(c, 60_020, null).versatzMs;
    expect(da).not.toBe(0);
    expect(neben((taktuhr.ankerMs - 130) / c.beatMs)).toBeLessThan(0.01);
    expect(taktuhr.stelle({ ...c, trackKey: "anders" }, 20, null).versatzMs).toBe(0);
  });
});
