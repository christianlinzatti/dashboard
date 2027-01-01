import { describe, expect, it } from "vitest";
import { cameraAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import {
  bildTakte,
  crowdShots,
  CROWD_SHOTS,
  cutBarsFor,
  cutShotAt,
  HALT_MAX_MS,
  MIN_SHOT_MS,
  ohneReste,
  ohneStillstand,
} from "@/lib/dance/schnitt";
import { rng } from "@/lib/dance/rng";
import { fixtures } from "@/lib/song-context/fixtures";
import { HANDSCHRIFTEN, type CameraPreset, type Choreography, type Phrase } from "@/lib/dance/typen";
import { demoAnders } from "@/lib/song-context/demo-song";
import { clearOfFoh } from "@/lib/stage/staging";

/** Schnittlänge nach Energie und Winkel aus dem Publikum (KONZEPT Stufe 20) */
const BAR = 2000;
const phrase = (over: Partial<Phrase>): Phrase => ({
  startMs: 0,
  endMs: 16 * BAR,
  section: "verse",
  energy: 1,
  sync: false,
  moment: "frei",
  formation: "linie" as Phrase["formation"],
  camera: "halbnah",
  cut: "fan",
  turn: false,
  moves: {},
  positions: {},
  ...over,
});
const c = { barMs: BAR };

describe("Schnittlänge nach Energie", () => {
  it("je mehr Energie, desto kürzer stehen die Einstellungen; ohne Energie kein Schnitt", () => {
    const bars = ([0, 1, 2, 3] as const).map((energy) => cutBarsFor(phrase({ energy, section: "chorus" }), c));
    expect(bars).toEqual([Infinity, 8, 4, 2]);
    // kurze ruhige Phrase: zwei gleich lange Einstellungen statt gar keiner
    expect(cutBarsFor(phrase({ endMs: 8 * BAR }), c)).toBe(4);
    expect(cutShotAt(phrase({ energy: 0 }), 15 * BAR, c)).toBe("halbnah");
  });

  it("wild schneidet schneller, ruhig langsamer – aber nie unter der kürzesten Einstellung", () => {
    const top = phrase({ energy: 3, section: "chorus" });
    expect(cutBarsFor(top, { barMs: BAR, handschrift: "wild" })).toBe(1);
    expect(cutBarsFor(top, { barMs: MIN_SHOT_MS - 1, handschrift: "wild" })).toBe(2);
    expect(cutBarsFor(top, { barMs: BAR, handschrift: "ruhig" })).toBe(4);
    // im Band-Solo bleibt die Kamera vier Takte am Musiker
    expect(cutBarsFor({ ...top, section: "instrumental", solo: "guitar" as Phrase["solo"] }, c)).toBe(4);
  });

  it("jeder zweite Schnitt geht auf die dritte Einstellung", () => {
    const p = phrase({ energy: 2, third: "rand" });
    expect([0, 4, 8, 12].map((b) => cutShotAt(p, b * BAR + 1, c))).toEqual(["halbnah", "fan", "halbnah", "rand"]);
  });
});

describe("Winkel aus dem Publikum", () => {
  it("nur in Phrasen mit Schnitt; ruhig ohne wackelndes Handy; gleicher Zufallsverbrauch", () => {
    const r = rng("x");
    expect(crowdShots(phrase({ cut: undefined }), r).third).toBeUndefined();
    for (let i = 0; i < 40; i++) {
      const p = crowdShots(phrase({}), r, "ruhig");
      expect([p.cut, p.third]).not.toContain("handy");
      expect([p.cut, p.third]).toContain("rand");
    }
    const [a, b] = [rng("y"), rng("y")];
    crowdShots(phrase({ cut: undefined }), a);
    crowdShots(phrase({}), b);
    expect(a.next()).toBe(b.next());
  });

  it("dokumentarisch filmt öfter aus der Menge als ruhig, und beide neuen Winkel kommen vor", () => {
    const songs = Object.values(fixtures).flatMap((s) =>
      Array.from({ length: 8 }, (_, k) => ({ ...s!, trackKey: `w${k}${s!.trackKey}` })),
    );
    const crowd = new Set<string>([...CROWD_SHOTS, "fan", "ueberkopf"]);
    const share = HANDSCHRIFTEN.map((handschrift) => {
      let n = 0;
      let all = 0;
      for (const s of songs) {
        // Laserdecke und Lichttunnel im Techno geben die Kamera vor, egal bei welcher Handschrift
        const plan = { ...planChoreography(s, 124, { handschrift }), rave: undefined };
        for (let t = 0; t < plan.durationMs; t += 1000, all++) if (crowd.has(shotAt(plan, t))) n++;
      }
      return n / all;
    });
    expect(share[1]).toBeGreaterThan(share[0]! * 1.5);
    const seen = new Set(songs.flatMap((s) => planChoreography(s, 124).phrases.flatMap((p) => [p.cut, p.third])));
    for (const x of CROWD_SHOTS) expect(seen).toContain(x);
  });

  it("die Kamera steht dabei in der Menge, frei vom Mischpult-Turm, und schneidet hart hinein und zurück", () => {
    for (const cut of CROWD_SHOTS) {
      const base = planChoreography(fixtures.abendrot!, 120);
      const p = { ...base.phrases[0]!, ...phrase({ camera: "halbnah", cut, section: "verse", endMs: 16 * base.barMs }) };
      const plan = { ...base, phrases: [p], climaxes: [], staging: undefined, singAlong: null, vorspann: undefined };
      const at = (bar: number) => cameraAt(plan, bar * base.barMs + 1, [0, 0]);
      const cam = at(8);
      expect(shotAt(plan, 8 * base.barMs + 1)).toBe(cut);
      expect(cam.pos[2]).toBeGreaterThan(7);
      expect(clearOfFoh(cam.pos)).toEqual([...cam.pos]);
      const dist = (a: typeof cam, b: typeof cam) => Math.hypot(...a.pos.map((v, i) => v - b.pos[i]!));
      expect(dist(at(7.99), cam)).toBeGreaterThan(1);
    }
  });
});

describe("kein Bild steht zu lange (KONZEPT 12.7)", () => {
  /** längste Zeit in derselben Einstellung, ohne die selbst bewegten (Kran, Zoom, Kreisfahrt, Solo) */
  const laengste = (plan: ReturnType<typeof planChoreography>) => {
    let max = 0;
    let von = 0;
    let shot = "";
    for (let t = 0; t <= plan.durationMs; t += 100) {
      const s = shotAt(plan, t);
      if (s !== shot) [shot, von] = [s, t];
      if (!["kran", "zoom", "kreisfahrt", "solo"].includes(s)) max = Math.max(max, t - von);
    }
    return max;
  };

  it("in keinem Demo-Song steht die Kamera länger als HALT_MAX_MS – auch nicht in langen Ausklängen", () => {
    for (const bpm of [96, 120, 124, 140])
      for (const s of Object.values(fixtures)) {
        const plan = planChoreography(s!, bpm);
        // zwei Takte Zugabe: vor einem Refrain-Einsatz zeigt die Kamera immer die Totale
        expect(laengste(plan)).toBeLessThanOrEqual(HALT_MAX_MS + 2 * plan.barMs);
      }
  });

  it("ändert nur die Einstellung: Tänze, Aufstellung und Phrasen bleiben, kurze Teile auch in der Kamera", () => {
    const basis = planChoreography(fixtures.abendrot!, 120);
    const ohne = basis.phrases.map((p) => ({ ...p, wechsel: undefined }));
    const mit = ohneStillstand(ohne, basis.barMs);
    expect(mit.map((p) => ({ ...p, wechsel: undefined }))).toEqual(ohne);
    expect(mit.some((p) => p.wechsel)).toBe(true);
    const kurz = [phrase({ cut: undefined, camera: "totale", startMs: 0, endMs: 16_000 })];
    expect(ohneStillstand(kurz, 2000)).toEqual(kurz);
  });

  it("wechselt weich, auf der Eins und nie auf dieselbe Einstellung", () => {
    const plan = planChoreography(fixtures.abendrot!, 120);
    for (const p of plan.phrases)
      for (const w of p.wechsel ?? []) {
        expect((w.atMs - p.startMs) % plan.barMs).toBeCloseTo(0, 3);
        expect(shotAt(plan, w.atMs - 1)).not.toBe(w.shot);
        // kein Schnitt: ein Zehntel nach dem Wechsel steht die Kamera fast noch, wo sie war
        const [a, b] = [cameraAt(plan, w.atMs - 50, [0, 0]), cameraAt(plan, w.atMs + 100, [0, 0])];
        expect(Math.hypot(...a.pos.map((v, i) => v - b.pos[i]!))).toBeLessThan(0.1);
      }
  });

  it("„ruhig“ hält länger, aber auch nicht endlos", () => {
    const s = fixtures.abendrot!;
    const ruhig = laengste(planChoreography(s, 124, { handschrift: "ruhig" }));
    expect(ruhig).toBeLessThanOrEqual(36_000);
    const wechsel = (h?: "ruhig") => planChoreography(s, 124, { handschrift: h }).phrases.flatMap((p) => p.wechsel ?? []).length;
    expect(wechsel("ruhig")).toBeLessThan(wechsel());
  });
});

describe("Kamera in schnellen Songs und neben dem Takt", () => {
  const BASIS = fixtures.neonlicht!;
  const schnitte = (c: Choreography) => {
    const liste: { shot: CameraPreset; atMs: number; ms: number }[] = [];
    for (let t = 0; t < c.durationMs; t += 20) {
      const shot = shotAt(c, t);
      if (liste.at(-1)?.shot !== shot) liste.push({ shot, atMs: t, ms: 0 });
      liste.at(-1)!.ms = t + 20 - liste.at(-1)!.atMs;
    }
    return liste;
  };
  const faelle = [95, 110, 124, 140, 150, 165, 180, 190].flatMap((bpm) =>
    (["techno", "deutschrock"] as const).map((richtung) => ({ bpm, richtung })),
  );
  it.each(faelle)("$richtung bei $bpm BPM: kein Bild blitzt nur kurz auf", ({ bpm, richtung }) => {
    const c = planChoreography(demoAnders({ ...BASIS, trackKey: `${BASIS.trackKey}-3` }, { bpm, richtung }), bpm);
    const liste = schnitte(c);
    // nur ein Moment selbst darf einen Takt dauern
    for (const s of liste) expect(s.ms, `${s.shot} bei ${s.atMs}`).toBeGreaterThanOrEqual(Math.min(1600, c.barMs) - 40);
    // … und das ist die Ausnahme
    expect(liste.filter((s) => s.ms < 1560).length / liste.length).toBeLessThan(0.1);
    expect(liste.length).toBeGreaterThan(12);
  });

  it("unter 1,6 s steht ein Takt-Bild zwei Takte, der schnelle Schnitt geht unter 2,8 s auf vier Takte", () => {
    expect([2000, 1600, 1599, 1263].map(bildTakte)).toEqual([1, 1, 2, 2]);
    const top = { section: "chorus", energy: 3, startMs: 0, endMs: 60_000 } as Phrase;
    expect([2000, 1400, 1399, 1263].map((barMs) => cutBarsFor(top, { barMs }))).toEqual([2, 2, 4, 4]);
  });

  it("ein Rest übernimmt das vorige Bild, am Beginn einer Phrase das nächste; Momente bleiben", () => {
    const phrases = [{ startMs: 0 }, { startMs: 10_000 }] as Phrase[];
    const folge =
      (...teile: [number, CameraPreset, boolean?][]) =>
      (t: number) => {
        const [, shot, moment] = teile.findLast(([ab]) => t >= ab)!;
        return { shot, moment: !!moment };
      };
    const rest = folge([0, "totale"], [5000, "pit", true], [7000, "seite"], [7400, "nah", true]);
    expect([6999, 7000, 7200, 7399, 7400].map((t) => ohneReste({ phrases }, t, rest))).toEqual([
      "pit",
      "pit",
      "pit",
      "pit",
      "nah",
    ]);
    const eins = folge([0, "totale"], [10_000, "seite"], [10_500, "tunnel", true], [13_000, "seite"]);
    expect([9999, 10_000, 10_499, 13_000].map((t) => ohneReste({ phrases }, t, eins))).toEqual([
      "totale",
      "tunnel",
      "tunnel",
      "seite",
    ]);
    // ein Bild, das nur zu seinem Moment passt, steht nicht länger: dann lieber das nächste
    const figur = folge([0, "figur", true], [7000, "seite"], [7400, "totale"]);
    expect(ohneReste({ phrases }, 7200, figur)).toBe("totale");
    // kurzer Moment: bleibt
    const moment = folge([0, "totale"], [7000, "publikum", true], [7500, "totale"]);
    expect(ohneReste({ phrases }, 7200, moment)).toBe("publikum");
  });
});
