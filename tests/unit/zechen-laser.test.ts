import { describe, expect, it } from "vitest";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { refrainLaserAt } from "@/lib/stage/refrain-laser";
import { planStaging } from "@/lib/stage/staging";
import { THEMES } from "@/lib/stage/themes";
import {
  flaechenVon,
  forcedZechenfigur,
  lichtFuerLaser,
  MAX_FLAECHEN,
  planZechenlaser,
  ZECHENFIGUREN,
  ZECHENSTRAHLEN,
  zechenstrahlenAt,
} from "@/lib/stage/zechen-laser";

const song = fixtures.neonlicht!;
const c = planChoreography(song, song.music.bpmHint ?? 120);
const schritte = (bis: number) => Array.from({ length: bis * 20 }, (_, i) => i / 20);
const licht = (brightness: number, blackout = 0) => ({
  blackout,
  signal: { brightness, pulse: 0, chase: -1, base: "", accent: "" },
});
/** wie steil Strahl `i` nach oben zeigt */
const steil = (figur: (typeof ZECHENFIGUREN)[number], s: number, i: number) => {
  const { von, bis } = zechenstrahlenAt(figur, s)[i]!;
  return bis[1] - von[1];
};

describe("Laser in der Zeche (lib/stage/zechen-laser.ts)", () => {
  it("in den Refrains der Zeche, jedes Mal eine andere Figur; nicht auf anderen Bühnen und nicht in ruhigen Songs", () => {
    const plan = planStaging(c, THEMES.zeche, null, undefined).zechenlaser!;
    expect(plan.length).toBeGreaterThan(2);
    for (const w of plan) {
      const mitte = (w.startMs + w.endMs) / 2;
      expect(c.phrases.find((p) => mitte >= p.startMs && mitte < p.endMs)?.section).toBe("chorus");
    }
    plan.slice(1).forEach((w, i) => expect(w.figur).not.toBe(plan[i]!.figur));
    const erste = Array.from({ length: 30 }, (_, i) => planZechenlaser({ ...c, trackKey: `demo:song-${i}` })[0]!.figur);
    expect(new Set(erste)).toEqual(new Set(ZECHENFIGUREN));
    expect(planStaging(c, THEMES.zeche, null, undefined, { ruhig: true }).zechenlaser).toBeUndefined();
    expect(planStaging(c, THEMES.hinterhof, null, undefined).zechenlaser).toBeUndefined();
    expect(refrainLaserAt(plan, plan[0]!.startMs + c.barMs, c.beatMs)).toMatchObject({ figur: plan[0]!.figur, hell: 1 });
  });

  it("die Kamera geht im vierten Takt hinter die Menge und zeigt die Strahlen", () => {
    const mit = { ...c, staging: planStaging(c, THEMES.zeche, null, undefined) };
    const t = mit.staging.zechenlaser![0]!.startMs + 4 * c.barMs;
    expect(shotAt(mit, t)).toBe("tunnel");
    expect(shotAt(c, t)).not.toBe("tunnel");
    expect(shotAt(mit, t + 1.5 * c.barMs)).not.toBe("tunnel");
  });

  it("ist es auf der Bühne dunkel, sind auch die Laser aus", () => {
    expect(lichtFuerLaser(licht(0.8))).toBe(1);
    expect(lichtFuerLaser(licht(0.8, 1))).toBe(0);
    // Stromausfall
    expect(lichtFuerLaser(licht(0.02))).toBe(0);
    expect(lichtFuerLaser(null)).toBe(0);
  });

  it("die Strahlen gehen nach vorn über die Menge und bleiben über den Köpfen", () => {
    for (const f of ZECHENFIGUREN)
      for (const s of schritte(16)) {
        const strahlen = zechenstrahlenAt(f, s);
        expect(strahlen).toHaveLength(ZECHENSTRAHLEN);
        for (const { von, bis } of strahlen) {
          expect(bis[2], `${f} ${s}`).toBeGreaterThan(von[2]);
          // die Menge steht bis z ≈ 15, Köpfe bis 1,9 m
          expect(Math.min(bis[1], von[1]), `${f} ${s}`).toBeGreaterThan(2.2);
        }
      }
  });

  it("Schlägel und Eisen: auf jeden Schlag trifft eine andere Seite, die Bündel kreuzen sich über der Bühne", () => {
    for (let s = 0; s < 8; s++) {
      const [dran, frei] = s % 2 ? [8, 0] : [0, 8];
      expect(steil("schlaegel", s, dran), `${s}`).toBeLessThan(1);
      expect(steil("schlaegel", s, frei), `${s}`).toBeGreaterThan(6);
      const strahlen = zechenstrahlenAt("schlaegel", s);
      expect(strahlen[dran]!.hell).toBeGreaterThan(strahlen[frei]!.hell);
      // jeder Strahl läuft auf die andere Seite hinüber
      for (const { von, bis } of strahlen) expect(von[0] * bis[0]).toBeLessThan(0);
    }
  });

  it("Förderkorb: je Schlag eine Sohle, der eine Boden hinauf, der andere hinab", () => {
    // kurz vor dem nächsten Schlag steht der Korb
    const [links, rechts] = [0, 8].map((i) => [0, 1, 2, 3, 4, 5, 6, 7].map((s) => steil("korb", s + 0.99, i)));
    for (let k = 1; k < 4; k++) {
      expect(links![k]).toBeGreaterThan(links![k - 1]! + 1);
      expect(rechts![k]).toBeLessThan(rechts![k - 1]! - 1);
      expect(links![k + 4]).toBeLessThan(links![k + 3]! - 1);
    }
    expect(steil("korb", 2.5, 0)).toBeCloseTo(steil("korb", 2.95, 0), 0);
  });

  it("Seilscheiben: gegenläufig, mit jedem Schlag eine halbe Speiche weiter", () => {
    // nach zwei Schlägen steht jede Speiche dort, wo vorher die nächste war
    for (const i of [0, 9])
      zechenstrahlenAt("rad", 2)[i]!.bis.forEach((x, k) => expect(x).toBeCloseTo(zechenstrahlenAt("rad", 0)[i + 1]!.bis[k]!));
    const [links, rechts] = [zechenstrahlenAt("rad", 1.3)[2]!, zechenstrahlenAt("rad", 1.3)[10]!];
    expect(links.bis[0]).toBeCloseTo(-rechts.bis[0]);
    expect(links.bis[1]).toBeCloseTo(rechts.bis[1]);
  });

  it("Lichtflächen nur zwischen Nachbarn derselben Seite", () => {
    for (const f of ZECHENFIGUREN) {
      expect(flaechenVon(f).length).toBeLessThanOrEqual(MAX_FLAECHEN);
      for (const [a, b] of flaechenVon(f)) {
        expect(b).toBe(a + 1);
        expect(b % 8).not.toBe(0);
      }
    }
  });

  it("kein Stroboskop: jeder Strahl leuchtet höchstens einmal je Schlag auf und geht nie ganz aus", () => {
    for (const f of ZECHENFIGUREN)
      for (let i = 0; i < ZECHENSTRAHLEN; i++) {
        const hell = schritte(16).map((s) => zechenstrahlenAt(f, s)[i]!.hell);
        const auf = hell.flatMap((x, k) => (k && hell[k - 1]! < 0.6 && x >= 0.6 ? [k / 20] : []));
        auf.slice(1).forEach((s, k) => expect(s - auf[k]!, `${f} ${i}`).toBeGreaterThan(0.9));
        expect(Math.min(...hell)).toBeGreaterThan(0.3);
      }
  });

  it("Schalter ?laser=", () => {
    expect(forcedZechenfigur("?laser=korb")).toBe("korb");
    expect(forcedZechenfigur("?laser=zacken")).toBeUndefined();
    expect(planZechenlaser(c, "rad").every((w) => w.figur === "rad")).toBe(true);
  });
});
