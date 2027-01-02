import { describe, expect, it } from "vitest";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { crowdAt } from "@/lib/stage/crowd";
import { mitLichtdecke } from "@/lib/stage/lichtdecke";
import { lightsAt } from "@/lib/stage/lights";
import { forcedRave, planRave, raveAt, raveShotAt, withRave } from "@/lib/stage/rave";

const plan = (s: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(s, s.music.bpmHint ?? 120, opts);
const techno = fixtures.instrumental!;
// im Club: dort gibt es immer die Laserdecke (die Leuchtstäbe der Fabrikhalle: lichtdecke.test.ts)
const c = mitLichtdecke(plan(techno), "club");
const [erster, letzter] = [c.rave![0]!, c.rave!.at(-1)!];
const licht = (t: number) =>
  lightsAt(techno, c, 6, { t, anchorMs: 0, dropMs: null, energy: 0.6, micActive: false, strobeAllowed: true, lasers: true });
const phrase = (energy: number, startMs: number, endMs: number) => ({ energy, startMs, endMs });
const drop = (atMs: number, finale = false) => ({ atMs, finale });

describe("Techno-Momente: Laserdecke und Lichttunnel (lib/stage/rave.ts)", () => {
  it("nur im Techno, nicht zum Durchatmen; der Schalter ändert sonst nichts am Plan", () => {
    for (const [name, s] of Object.entries(fixtures)) expect(!!plan(s).rave, name).toBe(s === techno);
    expect(plan(techno, { phase: "durchatmen" }).rave).toBeUndefined();
    const song = fixtures.neonlicht!;
    const { rave, ...rest } = plan(song, { rave: true });
    expect(rave!.length).toBeGreaterThan(0);
    expect(rest).toEqual(plan(song));
    expect(forcedRave("?rave=1")).toBe(true);
    expect(forcedRave("?demo=neonlicht")).toBe(false);
  });

  it("rund um den ersten großen Einsatz und das Finale: acht Takte Decke, acht Takte Tunnel", () => {
    const gross = c.climaxes.filter((k) => k.countdown).map((k) => k.atMs);
    expect(c.rave!.map((r) => r.dropMs)).toEqual(gross);
    expect((erster.dropMs - erster.startMs) / c.barMs).toBeCloseTo(8);
    expect((erster.endMs - erster.dropMs) / c.barMs).toBeCloseTo(8);
    expect(letzter.endMs).toBeLessThanOrEqual(c.durationMs);
  });

  it("dunkel wird es nie in einem lauten Teil; zu wenig Platz oder ein anderer Moment: nur der Tunnel", () => {
    const bar = 2000;
    const decke = (vorher: ReturnType<typeof phrase>[], busy: Parameters<typeof planRave>[4] = []) => {
      const r = planRave([...vorher, phrase(3, 40_000, 80_000)], [drop(40_000)], [], bar, busy)[0];
      return r && (r.dropMs - r.startMs) / bar;
    };
    expect(decke([phrase(2, 0, 40_000)])).toBe(8);
    expect(decke([phrase(3, 0, 30_000), phrase(1, 30_000, 40_000)])).toBe(5);
    expect(decke([phrase(3, 0, 36_000), phrase(1, 36_000, 40_000)])).toBe(0);
    expect(decke([phrase(2, 0, 40_000)], [{ startMs: 26_000, endMs: 30_000 }])).toBe(0);
    expect(decke([phrase(2, 0, 40_000)], [{ startMs: 42_000, endMs: 44_000 }])).toBeUndefined();
  });

  it("bekannte Drops kommen dazu, aber nicht dicht neben einen geplanten und höchstens drei", () => {
    const lang = [phrase(2, 0, 400_000)];
    const drops = (bekannt: number[]) => planRave(lang, [drop(40_000), drop(300_000, true)], bekannt, 2000).map((r) => r.dropMs);
    expect(drops([])).toEqual([40_000, 300_000]);
    expect(drops([44_000, 120_000, 200_000])).toEqual([40_000, 120_000, 300_000]);
  });

  it("die Decke steigt bis zum Drop und reißt kurz davor ab, dann leuchtet der Tunnel", () => {
    const hoehen = [1, 3, 5, 7].map((b) => raveAt(c, erster.startMs + b * c.barMs)!.hoehe);
    expect(hoehen).toEqual([...hoehen].sort((a, b) => a - b));
    expect(raveAt(c, erster.dropMs - c.beatMs)!.decke).toBeCloseTo(1);
    expect(raveAt(c, erster.dropMs - 5)!.decke).toBeLessThan(0.05);
    expect(raveAt(c, erster.dropMs + 100)).toMatchObject({ decke: 0, tunnel: 1, abMs: erster.dropMs });
    expect(raveAt(c, erster.endMs + 1)).toBeNull();
    expect(raveAt(c, erster.startMs - 1)).toBeNull();
  });

  it("ein gehörter Drop, den der Plan nicht kannte: vier Takte Tunnel, nur im Techno", () => {
    const ms = erster.endMs + 10 * c.barMs;
    expect(raveAt(c, ms + c.barMs, ms)?.tunnel).toBe(1);
    expect(raveAt(c, ms + 4 * c.barMs + 1, ms)).toBeNull();
    expect(raveAt(plan(fixtures.neonlicht!), ms + c.barMs, ms)).toBeNull();
  });

  it("unter der Decke fast dunkel, die Bühnenlaser aus, viel Nebel; sonst bleibt das Licht, wie es ist", () => {
    const t = erster.startMs + 3 * c.barMs;
    const [vorher, lf] = [licht(t), withRave(licht(t), c, t)];
    const summe = (x: typeof lf) => x.heads.reduce((s, h) => s + h.intensity, 0);
    expect(summe(lf)).toBeLessThan(0.3 * summe(vorher));
    expect(lf.wall.level).toBeLessThan(0.3 * vorher.wall.level + 0.01);
    expect(lf.lasers.on).toBe(false);
    expect(lf.fog).toBeGreaterThanOrEqual(0.9);
    const nachher = licht(erster.dropMs + c.barMs);
    expect(withRave(nachher, c, erster.dropMs + c.barMs)).toBe(nachher);
  });

  it("die Menge steht still, und immer mehr Hände greifen nach der Decke", () => {
    const [frueh, spaet] = [2, 3.9].map((b) => crowdAt(c, erster.startMs + b * c.barMs));
    expect(frueh!.jump).toBeCloseTo(0);
    expect(spaet!.jump).toBeCloseTo(0);
    expect(spaet!.hands).toBeGreaterThan(frueh!.hands);
    expect(crowdAt({ ...c, rave: [] }, erster.startMs + 2 * c.barMs).jump).toBeGreaterThan(0.3);
  });

  it("die Kamera zeigt Decke und Tunnel, den ersten Takt des Drops lässt sie der Bühne", () => {
    const bei = (b: number) => shotAt(c, erster.dropMs + b * c.barMs);
    expect([bei(-6), bei(-2), bei(2)]).toEqual(["tunnel", "tunnel", "tunnel"]);
    expect(bei(0.5)).not.toBe("tunnel");
    expect(raveShotAt(c, erster.dropMs + 4.5 * c.barMs)).toBe(false);
    // … und nach dem ersten Takt der Laserfigur noch einmal unter die Strahlen
    expect(bei(6)).toBe("tunnel");
    expect(raveShotAt(c, erster.dropMs + 7.5 * c.barMs)).toBe(false);
  });
});
