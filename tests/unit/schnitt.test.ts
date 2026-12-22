import { describe, expect, it } from "vitest";
import { cameraAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography, type Phrase } from "@/lib/dance/plan";
import { crowdShots, CROWD_SHOTS, cutBarsFor, cutShotAt, MIN_SHOT_MS } from "@/lib/dance/schnitt";
import { rng } from "@/lib/dance/rng";
import { fixtures } from "@/lib/song-context/fixtures";
import { HANDSCHRIFTEN } from "@/lib/stage/handschrift";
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
        const plan = planChoreography(s, 124, { handschrift });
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
