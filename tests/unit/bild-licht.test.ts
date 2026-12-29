import { describe, expect, it, vi, afterEach } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { blitzAt, raketenAt, withBild } from "@/lib/stage/bild-licht";
import { withPause } from "@/lib/stage/licht-momente";
import { lightsAt } from "@/lib/stage/lights";
import type { LightFrame } from "@/lib/stage/typen";

/** Neonlicht mit vorgegebenem Bild: eine frische Kopie, die Bilder werden je Song gemerkt */
const mit = (bild: string): SongStatic => {
  vi.stubGlobal("window", { location: { search: `?songbild=${bild}` } });
  return structuredClone(fixtures.neonlicht!);
};
afterEach(() => vi.unstubAllGlobals());
const WAND = { wand: true, himmel: [] };

const c = planChoreography(fixtures.neonlicht!, 124);
const strophe = c.phrases.find((p) => p.section === "verse")!;
const refrain = c.phrases.find((p) => p.section === "chorus")!;
const licht = (t: number) =>
  lightsAt(fixtures.neonlicht!, c, 4, { t, anchorMs: null, dropMs: null, energy: 0.5, micActive: false, strobeAllowed: true });
const lage = (t: number, mehr = {}) => ({ t, bpm: 124, blitzen: true, anteil: 1, flaeche: WAND, ...mehr });
const rot = (f: LightFrame, i = 0) => parseInt(f.heads[i]!.color.slice(1, 3), 16);
const blau = (f: LightFrame, i = 0) => parseInt(f.heads[i]!.color.slice(5, 7), 16);
const abstand = (a: LightFrame, b: LightFrame) => Math.abs(rot(a) - rot(b)) + Math.abs(blau(a) - blau(b));

describe("Bühnenlicht zum Wandbild", () => {
  const t = strophe.startMs + 5000;

  it("ohne Bild, bei Nacht und Wolken bleibt das Licht, wie es ist", () => {
    for (const b of ["0", "stadt,nacht", "huegel,wolken"]) {
      const lf = licht(t);
      expect(withBild(lf, mit(b), c, lage(t))).toBe(lf);
    }
  });

  it("Sonnenuntergang wird warm, Regen kühl – auch die Lampen im Raum", () => {
    const lf = licht(t);
    const sonne = withBild(lf, mit("strand,sonne"), c, lage(t));
    const regen = withBild(lf, mit("stadt,regen"), c, lage(t));
    expect(rot(sonne) - blau(sonne)).toBeGreaterThan(50);
    expect(blau(regen) - rot(regen)).toBeGreaterThan(0);
    expect(sonne.signal.base).not.toBe(lf.signal.base);
    expect(sonne.signal.brightness).toBe(lf.signal.brightness);
    expect(sonne.bild!.level).toBeGreaterThan(0.2);
    expect(regen.bild!.level).toBe(0);
  });

  it("im Refrain gehören die Farben zur Hälfte dem Cover", () => {
    const s = mit("strand,sonne");
    // dasselbe Licht in beiden Teilen, damit nur die Stärke zählt
    const lf = licht(t);
    const r = refrain.startMs + 5000;
    const vers = abstand(withBild(lf, s, c, lage(t)), lf);
    const chor = abstand(withBild(lf, s, c, lage(r)), lf);
    expect(chor).toBeGreaterThan(0);
    expect(chor).toBeLessThan(0.7 * vers);
  });

  it("geht mit der Umbaupause und im Break aus", () => {
    const s = mit("wald,feuer");
    const lf = licht(t);
    expect(withBild(lf, s, c, lage(t, { anteil: 0 }))).toBe(lf);
    const an = withBild(lf, s, c, lage(t));
    expect(withPause(an, 1).bild!.level).toBeLessThan(0.2 * an.bild!.level);
  });

  it("Blitze schlagen auf der Eins ein, höchstens alle 3,5 s, und klingen schnell ab", () => {
    const einschlaege: number[] = [];
    let vor = 0;
    for (let ms = strophe.startMs; ms < strophe.endMs; ms += 10) {
      const { hell } = blitzAt(c, ms, true);
      if (hell > vor + 0.2) einschlaege.push(ms);
      vor = hell;
    }
    expect(einschlaege.length).toBeGreaterThan(2);
    einschlaege.forEach((ms, i) => {
      const takt = (ms - strophe.startMs) / c.barMs;
      expect(Math.abs(takt - Math.round(takt)) * c.barMs).toBeLessThanOrEqual(10);
      if (i) expect(ms - einschlaege[i - 1]!).toBeGreaterThanOrEqual(3490);
      expect(blitzAt(c, ms, true).hell).toBeGreaterThan(0.55);
      expect(blitzAt(c, ms + 1000, true).hell).toBeLessThan(0.02);
    });
  });

  it("ohne Stroboskop wetterleuchtet es nur", () => {
    const t0 = strophe.startMs + 5;
    expect(blitzAt(c, t0, false).hell).toBeLessThan(0.4 * blitzAt(c, t0, true).hell);
  });

  it("der Schein der Bühne ist der Blitz bzw. die hellste Rakete der Wand", () => {
    const start = strophe.startMs + 4 * c.barMs + 5;
    const g = withBild(licht(start), mit("stadt,gewitter"), c, lage(start)).bild!;
    expect(g.blitz).toEqual(blitzAt(c, start, true));
    expect(g.level).toBeGreaterThan(1);
    const f = withBild(licht(t), mit("stadt,feuerwerk"), c, lage(t)).bild!;
    expect(f.raketen).toEqual(raketenAt(t));
    expect(f.level).toBeGreaterThan(0);
    expect(Math.abs(f.x)).toBeLessThanOrEqual(1);
  });
});
