import { describe, expect, it } from "vitest";
import { nachklangS, raumImpuls, raumklang, raumText } from "@/lib/live/raumklang";
import { themeIds } from "@/lib/show/auswahl";
import { THEMES } from "@/lib/stage/themes";

const SR = 8000;
const wuerfel = (seed = 7) => {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};
const ohren = (t: Parameters<typeof raumklang>[0], crowd = 0.9) => {
  const r = raumklang(t, crowd);
  const rnd = wuerfel();
  return { r, links: raumImpuls(SR, r, 0, rnd), rechts: raumImpuls(SR, r, 1, rnd) };
};
const energie = (a: Float32Array, vonS = 0, bisS = Infinity) =>
  a.subarray(Math.round(vonS * SR), Math.min(a.length, Math.round(bisS * SR))).reduce((s, v) => s + v * v, 0);

describe("Raumklang je Bühne (lib/live/raumklang.ts)", () => {
  it("draußen kurz, in Hallen länger, in der Kathedrale am längsten; je größer das Publikum, desto länger", () => {
    const [strand, jazz, halle, kirche] = (["strand", "jazz", "lagerhalle", "kathedrale"] as const).map((t) => raumklang(t, 0.8));
    expect(strand!.decayS).toBeLessThan(jazz!.decayS);
    expect(jazz!.decayS).toBeLessThan(halle!.decayS);
    expect(halle!.decayS).toBeLessThan(kirche!.decayS);
    expect(strand!.wet).toBeLessThan(jazz!.wet);
    expect(halle!.wet).toBeLessThan(kirche!.wet);
    expect(raumklang("club", 1).decayS).toBeGreaterThan(raumklang("club", 0.3).decayS);
    // ohne Bühne: mittlerer Raum
    expect(raumklang(undefined).decayS).toBeGreaterThan(0.5);
  });

  it("jede Bühne klingt anders und sagt in Worten, wie", () => {
    const klang = themeIds.map((t) => JSON.stringify(raumklang(t, THEMES[t].crowd)));
    expect(new Set(klang).size).toBe(themeIds.length);
    expect(new Set(themeIds.map(raumText)).size).toBe(themeIds.length);
  });

  it("Hinterhof: Echos springen zwischen den Häusern hin und her und sind nach einer halben Sekunde fast weg", () => {
    const { r, links, rechts } = ohren("hinterhof");
    expect(r.echos.length).toBeGreaterThan(2);
    r.echos.forEach((e, i) => {
      if (i) expect(e.seite).toBe(-r.echos[i - 1]!.seite);
      const [nah, fern] = e.seite < 0 ? [links, rechts] : [rechts, links];
      const da = energie(nah, e.nach, e.nach + 0.012);
      // es kommt von einer Seite und ragt deutlich aus dem Nachhall davor
      expect(da).toBeGreaterThan(4 * energie(fern, e.nach, e.nach + 0.012));
      expect(da).toBeGreaterThan(4 * energie(nah, e.nach - 0.02, e.nach - 0.008));
    });
    expect(energie(links, 0.5) + energie(rechts, 0.5)).toBeLessThan(0.02 * (energie(links) + energie(rechts)));
  });

  it("Zeche: rollt lange nach – nach einer Sekunde ist viel mehr übrig als im Hinterhof", () => {
    const rest = (t: "zeche" | "hinterhof") => {
      const { r, links } = ohren(t);
      return r.wet ** 2 * energie(links, 0.6);
    };
    expect(rest("zeche")).toBeGreaterThan(20 * rest("hinterhof"));
    expect(nachklangS(raumklang("zeche", 0.95))).toBeGreaterThan(3 * nachklangS(raumklang("hinterhof", 0.9)));
  });

  it("gleich laut, egal wie lang der Raum klingt: beide Ohren zusammen haben die Energie 2", () => {
    for (const t of themeIds)
      for (const crowd of [0.3, 1]) {
        const { links, rechts } = ohren(t, crowd);
        expect(energie(links) + energie(rechts), t).toBeGreaterThan(1.6);
        expect(energie(links) + energie(rechts), t).toBeLessThan(2.4);
        expect(raumklang(t, crowd).wet, t).toBeLessThan(0.5);
      }
  });

  it("der Nachhall klingt in seiner Zeit um 60 dB ab, die Höhen zuerst", () => {
    const { r, links } = ohren("kathedrale");
    const ende = r.decayS;
    expect(energie(links, ende - 0.05)).toBeLessThan(1e-5 * energie(links, 0, 0.05));
    /** Sprünge von Wert zu Wert gegenüber der Lautstärke: groß bei hellem Klang */
    const hell = (vonS: number) => {
      const a = links.subarray(vonS * SR, (vonS + 0.2) * SR);
      return a.reduce((s, v, i) => s + (i ? (v - a[i - 1]!) ** 2 : 0), 0) / a.reduce((s, v) => s + v * v, 0);
    };
    expect(hell(2)).toBeLessThan(0.7 * hell(0));
  });

  it("die Menge gilt so lange als hörbar, bis auch das letzte Echo weg ist", () => {
    for (const t of themeIds) {
      const r = raumklang(t, 0.3);
      expect(nachklangS(r)).toBeGreaterThanOrEqual(r.decayS);
      for (const e of r.echos) expect(nachklangS(r)).toBeGreaterThan(e.nach);
      expect(raumImpuls(SR, r, 0, wuerfel()).length / SR).toBeGreaterThanOrEqual(nachklangS(r));
    }
  });
});
