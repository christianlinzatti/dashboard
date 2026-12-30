import { describe, expect, it } from "vitest";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import {
  BODEN_Y,
  ETAGE_H,
  FENSTER_B,
  forcedWandfigur,
  linieAt,
  planWandlaser,
  QUELLEN,
  WANDFIGUREN,
  wandFreiFuerLaser,
  WANDSTRAHLEN,
  wandstrahlenAt,
} from "@/lib/stage/hauswand-laser";
import { refrainLaserAt } from "@/lib/stage/refrain-laser";
import { HAEUSER } from "@/lib/stage/hinterhof";
import { planStaging } from "@/lib/stage/staging";
import { THEMES } from "@/lib/stage/themes";
import type { LightFrame } from "@/lib/stage/typen";

const song = fixtures.neonlicht!;
const c = planChoreography(song, song.music.bpmHint ?? 120);
const plan = planWandlaser(c);
const schritte = (bis: number) => Array.from({ length: bis * 20 }, (_, i) => i / 20);

/** Haus, auf dessen Wand der Punkt liegt */
const hausBei = ([x, y, z]: readonly number[]) =>
  HAEUSER.find(([hx, hz, b, h, t]) => {
    const [dx, dz] = [Math.abs(x! - hx) - b / 2, Math.abs(z! - hz) - t / 2];
    return Math.max(dx, dz) < 1e-6 && Math.max(dx, dz) > -1e-6 && y! > BODEN_Y && y! < BODEN_Y + h;
  });

describe("Laser auf den Hauswänden (lib/stage/hauswand-laser.ts)", () => {
  it("in jedem Refrain und nur dort, jedes Mal eine andere Figur; Songs fangen verschieden an", () => {
    expect(plan.length).toBeGreaterThan(2);
    for (const w of plan) {
      const mitte = (w.startMs + w.endMs) / 2;
      expect(c.phrases.find((p) => mitte >= p.startMs && mitte < p.endMs)?.section).toBe("chorus");
    }
    plan.slice(1).forEach((w, i) => expect(w.figur).not.toBe(plan[i]!.figur));
    const erste = Array.from({ length: 30 }, (_, i) => planWandlaser({ ...c, trackKey: `demo:song-${i}` })[0]!.figur);
    expect(new Set(erste)).toEqual(new Set(WANDFIGUREN));
    expect(planWandlaser(c)).toEqual(plan);
  });

  it("ein langer Refrain wechselt nach acht Takten die Figur; ohne Refrain gelten die lauten Teile", () => {
    const [p] = c.phrases;
    const lang = { ...p!, section: "chorus" as const, startMs: 0, endMs: 16 * c.barMs };
    const teile = planWandlaser({ ...c, phrases: [lang] });
    expect(teile.map((w) => [w.startMs, w.endMs].map((ms) => Math.round(ms / c.barMs)))).toEqual([
      [0, 8],
      [8, 16],
    ]);
    const phrases = [
      { ...lang, section: "verse" as const, energy: 2 as const },
      { ...lang, section: "instrumental" as const, energy: 3 as const, startMs: lang.endMs, endMs: 24 * c.barMs },
    ];
    expect(planWandlaser({ ...c, phrases }).map((w) => w.startMs)).toEqual([lang.endMs]);
  });

  it("nur im Hinterhof und nicht in ruhigen Songs", () => {
    expect(planStaging(c, THEMES.hinterhof, null, undefined).wandlaser).toEqual(plan);
    expect(planStaging(c, THEMES.hinterhof, null, undefined, { ruhig: true }).wandlaser).toBeUndefined();
    expect(planStaging(c, THEMES.festival, null, undefined).wandlaser).toBeUndefined();
  });

  it("die Kamera geht im vierten Takt zurück und zeigt die Häuser", () => {
    const mit = { ...c, staging: planStaging(c, THEMES.hinterhof, null, undefined) };
    const w = plan[0]!;
    expect(shotAt(mit, w.startMs + 4 * c.barMs)).toBe("panorama");
    expect(shotAt(c, w.startMs + 4 * c.barMs)).not.toBe("panorama");
    expect(shotAt(mit, w.startMs + 5.5 * c.barMs)).not.toBe("panorama");
  });

  it("blendet weich ein und aus und ruht, wenn die Laser etwas zeichnen oder die Fenster Equalizer spielen", () => {
    const w = plan[0]!;
    expect(refrainLaserAt(plan, w.startMs - 1, c.beatMs)).toBeNull();
    expect(refrainLaserAt(plan, w.startMs, c.beatMs)?.hell).toBe(0);
    expect(refrainLaserAt(plan, w.startMs + c.barMs, c.beatMs)).toMatchObject({ figur: w.figur, hell: 1 });
    expect(refrainLaserAt(plan, w.endMs - 1, c.beatMs)!.hell).toBeLessThan(0.01);
    const lasers = { on: true, spread: 1, rotation: 0, color: "#fff", intensity: 1 };
    const frei = (l: Partial<LightFrame["lasers"]>, signature: LightFrame["signature"] = null) =>
      wandFreiFuerLaser({ lasers: { ...lasers, ...l }, signature }, c.beatMs);
    expect(frei({})).toBe(1);
    expect(frei({ on: false })).toBe(0);
    expect(frei({ figure: { digit: 3, draw: 1 } })).toBe(0);
    expect(frei({}, { kind: "fensterlicht", level: 1, u: 0.5, rise: 1, sincePeakMs: 4000 })).toBe(0);
    expect(wandFreiFuerLaser(null, c.beatMs)).toBe(0);
  });

  it("jeder Strahl endet auf einer Hauswand, bleibt über den Köpfen und trifft seine Linie", () => {
    for (const f of WANDFIGUREN)
      for (const s of schritte(16)) {
        const an = wandstrahlenAt(f, s).filter((x) => x.hell > 0);
        expect(wandstrahlenAt(f, s)).toHaveLength(WANDSTRAHLEN);
        // zwischen zwei Schlägen steht das Bild: dann leuchtet mehr als die Hälfte
        if (s % 1 > 0.5) expect(an.length, `${f} ${s}`).toBeGreaterThan(WANDSTRAHLEN / 2);
        for (const { von, bis, seite } of an) {
          expect(hausBei(bis), `${f} ${s} ${bis}`).toBeDefined();
          // die Menge steht bis z ≈ 15, Köpfe bis 1,9 m
          expect(bis[1]).toBeGreaterThan(2.2);
          if (f === "fenster") continue;
          const rechts = von === QUELLEN[1] ? 1 : -1;
          let w = Math.atan2((bis[0] - von[0]) * rechts, von[2] - bis[2]);
          if (w < -1.5) w += 2 * Math.PI;
          expect(bis[1] - BODEN_Y).toBeCloseTo(linieAt(f, seite, w, s).y);
        }
      }
  });

  it("Fenster: die Strahlen treffen die Mitte umrahmter Fenster, auf jeden Schlag andere", () => {
    const mitten = (s: number) =>
      wandstrahlenAt("fenster", s)
        .filter((x) => x.hell > 0)
        .map(({ bis: [x, y, z] }) => {
          const [hx, hz, b, , t] = hausBei([x, y, z])!;
          const vorn = Math.abs(Math.abs(z - hz) - t / 2) < 1e-6;
          const [quer, breite] = vorn ? [x - hx + b / 2, b] : [z - hz + t / 2, t];
          const spalte = (quer / breite) * Math.floor(breite / FENSTER_B + 0.5) - 0.5;
          const etage = (y - BODEN_Y) / ETAGE_H - 0.56;
          expect(spalte).toBeCloseTo(Math.round(spalte));
          expect(etage).toBeCloseTo(Math.round(etage));
          expect((Math.round(spalte) + Math.round(etage) + Math.floor(s)) % 4).toBe(0);
          return [x, y, z].join();
        });
    for (let s = 0; s < 16; s++) expect(mitten(s).some((m) => mitten(s + 1).includes(m))).toBe(false);
    expect(mitten(3.1)).toEqual(mitten(3.9));
  });

  it("kein Stroboskop: jeder Strahl leuchtet höchstens einmal je Schlag auf, und in den Lücken zwischen den Häusern geht keiner aus", () => {
    for (const f of WANDFIGUREN)
      for (let i = 0; i < WANDSTRAHLEN; i++) {
        const hell = schritte(16).map((s) => wandstrahlenAt(f, s)[i]!.hell);
        const auf = hell.flatMap((x, k) => (k && hell[k - 1]! < 0.6 && x >= 0.6 ? [k / 20] : []));
        auf.slice(1).forEach((s, k) => expect(s - auf[k]!, `${f} ${i}`).toBeGreaterThan(0.75));
        if (f !== "etagen") expect(Math.min(...hell), `${f} ${i}`).toBeGreaterThan(0.3);
      }
  });

  it("Schalter ?laser=", () => {
    expect(forcedWandfigur("?laser=etagen")).toBe("etagen");
    expect(forcedWandfigur("?laser=gitter")).toBeUndefined();
    expect(planWandlaser(c, "zacken").every((w) => w.figur === "zacken")).toBe(true);
  });
});
