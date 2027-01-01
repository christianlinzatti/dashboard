import { afterEach, describe, expect, it } from "vitest";
import { layersAt, partAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { imPlan, planuhr } from "@/lib/dance/planuhr";
import { taktuhr } from "@/lib/dance/taktuhr";
import type { Mitruf } from "@/lib/dance/typen";
import { aufDemSchlag } from "@/lib/live/mitruf-ton";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import type { Live } from "@/lib/song-context/schema";
import { tafelAt } from "@/lib/stage/tafel";
import { lightsAt } from "@/lib/stage/lights";

/** Plan-Uhr (lib/dance/planuhr.ts): mit Mikrofon beginnt jeder Teil des Plans auf dem gehörten Schlag. */
const song = (bpm: number) => demoAnders(fixtures.neonlicht!, { bpm, richtung: "techno" });
const plan = (bpm: number) => planChoreography(song(bpm), bpm);
/** Abstand zum nächsten gehörten Schlag in Schlägen */
const neben = (ms: number, anker: number, beatMs: number) => Math.abs((ms - anker) / beatMs - Math.round((ms - anker) / beatMs));

afterEach(() => void Object.assign(planuhr, { song: "", weg: 0, halte: [] }));

describe("Plan-Uhr", () => {
  it("ohne Mikrofon ist Planzeit gleich Songzeit", () => {
    const c = plan(127);
    for (let t = 0; t < c.durationMs; t += 997) {
      expect(planuhr.stelle(c, t, null)).toBe(t);
      expect(planuhr.weg).toBe(0);
      expect(planuhr.echt(t)).toBe(t);
    }
  });

  const faelle = [95, 127, 143].flatMap((bpm) => [0.1, 0.35, 0.5, 0.8].map((anteil) => [bpm, anteil] as const));
  it.each(faelle)(
    "%i BPM, Schlag bei %d: jeder Teil beginnt auf dem gehörten Schlag, die Zeit läuft ohne Sprung",
    (bpm, anteil) => {
      const c = plan(bpm);
      const anker = anteil * c.beatMs;
      let vorher = planuhr.stelle(c, 9980, null);
      const beginnt = new Map<number, number>();
      let weit = 0;
      for (let t = 10_000; t < c.durationMs; t += 20) {
        const jetzt = planuhr.stelle(c, t, anker);
        const gang = (jetzt - vorher) / 20;
        expect(gang).toBeGreaterThan(0.7);
        expect(gang).toBeLessThan(1.3);
        for (const p of c.phrases) if (vorher < p.startMs && jetzt >= p.startMs) beginnt.set(p.startMs, t);
        vorher = jetzt;
      }
      for (const [ms, t] of beginnt) {
        if (t < 16_000) continue;
        expect(neben(t, anker, c.beatMs) * c.beatMs).toBeLessThan(21);
        expect(Math.abs(t - ms)).toBeLessThan(0.5 * c.beatMs + 21);
        weit = Math.max(weit, Math.abs(t - ms) / c.beatMs);
      }
      expect(beginnt.size).toBeGreaterThan(5);
      // sonst prüfte der Test nichts
      expect(weit).toBeGreaterThan(0.2);
    },
  );

  it("auch mitten im Teil liegen ganze Takte auf dem Schlag", () => {
    const c = plan(127);
    planuhr.stelle(c, 10_000, 200);
    for (const [i, p] of c.phrases.entries()) {
      const takte = Math.round(((c.phrases[i + 1]?.startMs ?? p.endMs) - p.startMs) / c.barMs);
      for (let k = 0; k < takte - 2; k++) expect(neben(planuhr.echt(p.startMs + k * c.barMs), 200, c.beatMs)).toBeLessThan(0.02);
    }
  });

  it("echt ist die Umkehrung von plan", () => {
    const c = plan(143);
    planuhr.stelle(c, 10_000, 170);
    for (let ms = 0; ms < c.durationMs; ms += 333) expect(planuhr.plan(planuhr.echt(ms))).toBeCloseTo(ms, 3);
  });

  it("gemerkte Drops und Breaks liegen schon auf dem Schlag und bleiben, der letzte Takt vor dem Einsatz zählt sauber", () => {
    const c0 = plan(127);
    const anker = 180;
    const auf = (ms: number) => anker + Math.round((ms - anker) / c0.beatMs) * c0.beatMs;
    const c = { ...c0, knownDrops: [auf(61_000)], knownPauses: [{ startMs: auf(90_000), endMs: auf(94_000) }] };
    planuhr.stelle(c, 10_000, anker);
    for (const ms of [auf(61_000), auf(90_000), auf(94_000)]) expect(Math.abs(planuhr.echt(ms) - ms)).toBeLessThan(1);
    for (const b of [1, 2, 3])
      expect(neben(planuhr.echt(auf(94_000) - b * c.beatMs), anker, c.beatMs), `${b} vor dem Einsatz`).toBeLessThan(0.02);
  });

  it("der laufende Teil bleibt bei seinem Schlag, wenn das Raster langsam wandert", () => {
    const c = plan(127);
    let vorher = planuhr.stelle(c, 20_000, 0);
    for (let t = 20_020; t < 80_000; t += 20) {
      // in einer Minute um mehr als einen ganzen Schlag
      const jetzt = planuhr.stelle(c, t, (t - 20_000) * 0.01);
      expect(Math.abs(jetzt - vorher - 20)).toBeLessThan(6);
      vorher = jetzt;
    }
  });

  it("der erste sichere Schlag zieht weich, nach einem Sprung gilt er sofort, im nächsten Song beginnt sie neu", () => {
    const c = plan(127);
    planuhr.stelle(c, 30_000, null);
    planuhr.stelle(c, 30_020, 200);
    expect(Math.abs(planuhr.weg)).toBeLessThan(10);
    planuhr.stelle(c, 90_000, 200);
    const p = c.phrases.find((x) => x.startMs > 90_000)!;
    expect(neben(planuhr.echt(p.startMs), 200, c.beatMs)).toBeLessThan(0.01);
    expect(planuhr.stelle({ ...c, trackKey: "anders" }, 20, null)).toBe(20);
  });

  it("hörbare Rufe kommen mit der Bühne, Antworten auf den Songtext bleiben beim Gesang", () => {
    const c = plan(127);
    planuhr.stelle(c, 10_000, 200);
    const p = c.phrases.find((x) => Math.abs(planuhr.echt(x.startMs) - x.startMs) > 50)!;
    const ruf = (art: string) => ({ art, startMs: p.startMs, endMs: p.endMs, schlaege: [] }) as unknown as Mitruf;
    expect(aufDemSchlag(ruf("hey")).startMs).toBe(planuhr.echt(p.startMs));
    expect(aufDemSchlag(ruf("chor")).startMs).toBe(p.startMs);
  });

  it("die Songzeile auf der Wand folgt dem Gesang, auch wenn der Plan verschoben ist", () => {
    const [s, c] = [song(127), plan(127)];
    const zeilen: number[] = [];
    for (let t = 0; t < c.durationMs; t += 100) {
      const ohne = tafelAt(c, s, t);
      if (ohne?.kind !== "zeile") continue;
      const mit = tafelAt(c, s, t - 200, 0, 200);
      if (mit?.kind !== "zeile") continue;
      zeilen.push(t);
      expect([mit.text, mit.lit]).toEqual([ohne.text, ohne.lit]);
    }
    expect(zeilen.length).toBeGreaterThan(20);
  });

  it("Gehörtes wandert mit in die Planzeit, ohne Versatz bleibt es dasselbe Objekt", () => {
    const live = {
      lastDropMs: 5000,
      gridAnchorMs: null,
      drums: { snare: 4000, kick: null },
      dynamik: { art: "solo", seitMs: 3000, bisMs: null },
    } as unknown as Live;
    expect(imPlan(live, 0)).toBe(live);
    const p = imPlan(live, 100);
    expect([p.lastDropMs, p.gridAnchorMs, p.drums.snare, p.drums.kick]).toEqual([4900, null, 3900, null]);
    expect([p.dynamik?.seitMs, p.dynamik?.bisMs, p.dynamik && "vonMs" in p.dynamik]).toEqual([2900, null, false]);
  });
});

describe("Tänzer mit Plan-Uhr", () => {
  it.each([0.25, 0.5, 0.75])("Schlag bei %d: sie treffen ihn weiter, und kein laufender Tanz springt", (anteil) => {
    const c = plan(127);
    const wer = c.order[0]!;
    const gehoert = anteil * c.beatMs;
    let vor: { clip: string; time: number } | undefined;
    let geprueft = 0;
    for (let t = 20_000; t < 150_000; t += 20) {
      const planMs = planuhr.stelle(c, t, gehoert);
      const { versatzAb } = taktuhr.stelle(c, t, gehoert, planMs);
      if (c.climaxes.some((k) => Math.abs(k.atMs - t) < 6 * c.barMs)) {
        vor = undefined;
        continue;
      }
      const layers = layersAt(c, wer, planMs, { versatzAb });
      const weiter = layers.find((l) => l.clip === vor?.clip);
      if (vor && weiter) expect(Math.abs(weiter.time - vor.time)).toBeLessThan(0.06);
      const { m } = partAt(c, wer, planMs)!;
      vor = layers.length === 1 ? layers[0] : undefined;
      if (!vor || m.half || m.lagMs) continue;
      geprueft++;
      expect(neben(vor.time * 2 - m.offsetBeats, (t - gehoert) / c.beatMs, 1)).toBeLessThan(0.05);
    }
    taktuhr.song = "";
    expect(geprueft).toBeGreaterThan(1000);
  });
});

describe("Licht mit Plan-Uhr", () => {
  // Lichtempfindlichkeit: der Ausgleich vor einem Teil darf die Blitze nicht dichter machen
  it.each([120, 140, 160, 180].flatMap((bpm) => [0.25, 0.5, 0.75].map((a) => [bpm, a] as const)))(
    "%i BPM, Schlag bei %d: am Einsatz höchstens drei Blitze je Sekunde",
    (bpm, anteil) => {
      const [s, c] = [song(bpm), plan(bpm)];
      const zeiten: number[] = [];
      let vorher = 1;
      const einsatz = c.climaxes[0]!.atMs;
      const gehoert = anteil * c.beatMs;
      planuhr.stelle(c, einsatz - 8000, gehoert);
      for (let t = einsatz - 3000; t < einsatz + 4000; t += 10) {
        const planMs = planuhr.stelle(c, t, gehoert);
        const { anchorMs } = taktuhr.stelle(c, t, gehoert, planMs);
        const lf = lightsAt(s, c, 8, { t: planMs, anchorMs, dropMs: null, energy: 1, micActive: true, strobeAllowed: true });
        const hell = Math.max(lf.strobe, lf.blinders);
        if (hell - vorher > 0.2) zeiten.push(t);
        vorher = hell;
      }
      taktuhr.song = "";
      expect(zeiten.length).toBeGreaterThan(1);
      for (const a of zeiten) expect(zeiten.filter((b) => b >= a && b < a + 999).length).toBeLessThanOrEqual(3);
    },
  );
});
