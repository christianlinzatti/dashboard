import { describe, expect, it } from "vitest";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import {
  DACH,
  forcedLichtdecke,
  lichtdeckeAn,
  lichtdeckeAt,
  lichtdeckePlaetze,
  mitLichtdecke,
  STAB,
  stabAt,
} from "@/lib/stage/lichtdecke";
import { WECHSEL_MAX } from "@/lib/stage/licht-tempo";

const techno = fixtures.instrumental!;
const plan = (trackKey = techno.trackKey, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography({ ...techno, trackKey }, techno.music.bpmHint!, opts);
const c = plan(techno.trackKey, { lichtdecke: true });
const r = c.rave![0]!;
const plaetze = lichtdeckePlaetze(1);
const tiefe = plaetze.at(-1)![1];
type Plan = Parameters<typeof lichtdeckeAt>[0];
type Gehoert = Parameters<typeof lichtdeckeAt>[2];
const alle = (p: Plan, t: number, o: Gehoert = {}) => {
  const s = lichtdeckeAt(p, t, o);
  return plaetze.map(([x, z]) => ({ x, z, ...stabAt(s, x, z, tiefe) }));
};
const hoehen = (t: number, p: Plan = c, o?: Gehoert) => alle(p, t, o).map((s) => s.y);
const mittel = (l: readonly number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const hell = (t: number, p: Plan = c, o?: Gehoert) => mittel(alle(p, t, o).map((s) => s.hell));

describe("Bewegliche Lichtdecke: wann", () => {
  it("bei jedem zweiten Drop, von Song zu Song verschieden; der Schalter ändert sonst nichts am Plan", () => {
    const erste = Array.from({ length: 12 }, (_, i) => plan(`demo:decke-${i}`).rave!);
    for (const l of erste) l.slice(1).forEach((x, i) => expect(x.staebe).toBe(!l[i]!.staebe));
    expect(new Set(erste.map((l) => l[0]!.staebe)).size).toBe(2);
    expect(c.rave!.every((x) => x.staebe)).toBe(true);
    expect({ ...c, rave: undefined }).toEqual({ ...plan(), rave: undefined });
    expect(forcedLichtdecke("?lichtdecke=1")).toBe(true);
    expect(forcedLichtdecke("?demo=instrumental")).toBe(false);
  });

  it("nur in der Fabrikhalle, sonst bleibt es bei der Laserdecke", () => {
    expect(mitLichtdecke(c, "lagerhalle")).toBe(c);
    expect(mitLichtdecke(c, "club").rave!.some((x) => x.staebe)).toBe(false);
    const ohne = plan("demo:x", { phase: "durchatmen" });
    expect(mitLichtdecke(ohne, "club")).toBe(ohne);
  });
});

describe("Bewegliche Lichtdecke: wie", () => {
  it("einige Dutzend Stäbe über Bühne und Menge, auch in der kleinen Halle bis hinten", () => {
    expect(plaetze.length).toBeGreaterThan(70);
    expect(plaetze.length).toBeLessThan(140);
    expect(tiefe).toBeGreaterThan(12);
    expect(lichtdeckePlaetze(0.6).at(-1)![1]).toBeGreaterThan(8);
  });

  it("sinkt im Breakdown, steht im letzten Takt still und schnellt mit dem Drop nach oben", () => {
    const vorher = mittel(hoehen(r.startMs - c.barMs));
    const unten = hoehen(r.dropMs - 0.4 * c.barMs);
    expect(vorher).toBeGreaterThan(4.8);
    expect(mittel(hoehen(r.startMs + 3 * c.barMs))).toBeLessThan(vorher - 1);
    expect(mittel(unten)).toBeLessThan(2.8);
    // über der Menge alle auf einer Höhe
    const menge = alle(c, r.dropMs - 0.4 * c.barMs).filter((s) => s.z > 6);
    expect(Math.max(...menge.map((s) => s.y)) - Math.min(...menge.map((s) => s.y))).toBeLessThan(0.02);
    expect(mittel(hoehen(r.dropMs + c.beatMs))).toBeGreaterThan(4.8);
  });

  it("kommt niemandem zu nah und stößt nie ans Dach", () => {
    for (let t = r.startMs - 2000; t < r.endMs + 2000; t += 170)
      for (const s of alle(c, t)) {
        // Köpfe der Menge bei 0,7 m, der Crew bei 1,8 m (Figuren in der Luft noch höher)
        expect(s.y - STAB / 2).toBeGreaterThanOrEqual(s.z < 4 ? 2.3 : 1.55);
        expect(s.y + STAB / 2).toBeLessThanOrEqual(DACH);
      }
  });

  it("in der Mitte des Breakdowns läuft eine große Welle nach hinten", () => {
    const t = r.startMs + 4 * c.barMs;
    const gang = (ms: number) => alle(c, ms).filter((s) => Math.abs(s.x) < 0.1 && s.z > 6);
    const y = gang(t).map((s) => s.y);
    expect(Math.max(...y) - Math.min(...y)).toBeGreaterThan(1);
    const kamm = (ms: number) => gang(ms).reduce((a, b) => (b.y > a.y ? b : a)).z;
    const orte = Array.from({ length: 5 }, (_, i) => kamm(t + i * 250));
    // der Kamm wandert von der Bühne weg, bis der nächste nachkommt
    expect(orte.slice(1).filter((z, i) => z >= orte[i]!).length).toBeGreaterThanOrEqual(3);
  });

  it("nichts ruckt: von Bild zu Bild nur kleine Wege – außer beim Hochschnellen", () => {
    const anker = { dropMs: null };
    let alt = hoehen(r.startMs - 4000, c, anker);
    let weg = 0;
    for (let t = r.startMs - 4000 + 16; t < r.endMs + 4000; t += 16) {
      const neu = hoehen(t, c, anker);
      if (t < r.dropMs || t > r.dropMs + c.beatMs) weg = Math.max(weg, ...neu.map((y, i) => Math.abs(y - alt[i]!)));
      alt = neu;
    }
    expect(weg).toBeLessThan(0.05);
  });

  it("vor dem Drop ein Atemzug Dunkel, dann alle auf einmal hell", () => {
    expect(hell(r.dropMs - c.beatMs)).toBeGreaterThan(0.35);
    expect(hell(r.dropMs - 5)).toBeLessThan(0.05);
    expect(hell(r.dropMs + 90)).toBeGreaterThan(0.6);
  });

  it("nach der Laserfigur geht es ohne Sprung in die ruhige Welle zurück", () => {
    expect(hell(r.endMs - 10)).toBeGreaterThan(0.1);
    expect(Math.abs(hell(r.endMs + 10) - hell(r.endMs - 10))).toBeLessThan(0.02);
  });

  it("gehört der Breakdown den Lasern, bleiben die Stäbe oben und dunkel", () => {
    const laser = mitLichtdecke(c, "club");
    const t = r.startMs + 4 * c.barMs;
    expect(hell(t, laser)).toBeLessThan(0.01);
    expect(mittel(hoehen(t, laser))).toBeGreaterThan(4.8);
  });

  it("mit Mikrofon: ein gehörter Breakdown zieht sie herunter, ein gehörter Drop schickt sie hoch", () => {
    const ohne = { ...c, rave: [] };
    const t = 60_000;
    const still = { breakdown: 1, acappella: 0, solo: 0, schlagzeugsolo: 0, seitMs: 50_000, vonMs: 50_000 };
    expect(mittel(hoehen(t, ohne, { dynamik: still }))).toBeLessThan(3.6);
    expect(mittel(hoehen(t, ohne))).toBeGreaterThan(4.8);
    expect(hell(t + 60, ohne, { dropMs: t })).toBeGreaterThan(0.6);
    expect(mittel(hoehen(t + c.beatMs, ohne, { dropMs: t }))).toBeGreaterThan(4.8);
  });

  it("die Kamera zeigt, wie sie herunterkommen, stillstehen und hochschnellen", () => {
    const bei = (takte: number) => shotAt(c, r.dropMs + takte * c.barMs);
    expect([bei(-6.5), bei(-0.6), bei(0.3), bei(2)]).toEqual(["tunnel", "tunnel", "tunnel", "tunnel"]);
    expect(bei(-3)).not.toBe("tunnel");
  });

  it("im Finale des Abends erlöschen sie vor dem Schluss", () => {
    const finale = { art: "laser", startMs: 10_000, endMs: 20_000 } as never;
    const mit = { beatMs: 500, staging: { finale } as never };
    expect([lichtdeckeAn(mit, 9000), lichtdeckeAn(mit, 12_000), lichtdeckeAn(mit, 19_500)]).toEqual([1, 1, 0]);
  });
});

describe("Bewegliche Lichtdecke: Helligkeit", () => {
  /** Bilder, in denen es nach einem Abfall um ein Zehntel wieder um ein Zehntel heller wird (wie in licht-tempo.test.ts) */
  const wechsel = (werte: number[]) => {
    const out: number[] = [];
    let [tief, hoch, faellt] = [werte[0]!, werte[0]!, false];
    werte.forEach((x, i) => {
      if (faellt ? x > tief + 0.1 : x < hoch - 0.1) {
        if (faellt) out.push(i);
        faellt = !faellt;
        tief = hoch = x;
      }
      tief = Math.min(tief, x);
      hoch = Math.max(hoch, x);
    });
    return out;
  };
  it.each([124, 140, 160, 168, 180, 200])("%i BPM: kein Stab leuchtet öfter als drei Mal je Sekunde auf", (bpm) => {
    const p = planChoreography(demoAnders(techno, { bpm }), bpm, { lichtdecke: true });
    const k = p.rave![0]!;
    const DT = 15;
    const von = k.startMs;
    const bilder = Array.from({ length: Math.floor((k.endMs - von) / DT) }, (_, i) => lichtdeckeAt(p, von + i * DT));
    for (const [x, z] of [plaetze[0]!, plaetze[50]!, plaetze.at(-1)!]) {
      const auf = wechsel(bilder.map((s) => stabAt(s, x, z, tiefe).hell));
      expect(auf.length).toBeGreaterThan(5);
      for (const a of auf) expect(auf.filter((b) => b >= a && (b - a) * DT < 999).length).toBeLessThanOrEqual(WECHSEL_MAX);
    }
  });
});
