import { describe, expect, it } from "vitest";
import { AUFLOESUNGEN, eigenerBildschirm, geraetAus, messwert, STELLEN, type Messwert } from "@/lib/hardware/messung";
import {
  alsText,
  dauerAlsText,
  dauerFazit,
  dauerKriterien,
  fazit,
  kriterien,
  urteil,
  type StufenErgebnis,
} from "@/lib/hardware/urteil";
import { dprParam } from "@/lib/stage/resolution";
import { THEMES } from "@/lib/stage/themes";

const abstaende = (fps: number, sekunden: number) => Array<number>(Math.round(fps * sekunden)).fill(1000 / fps);
/** ein gleichmäßig laufendes Gerät */
const ruhig = (fps: number, anders: Partial<Messwert> = {}): Messwert => ({
  ...messwert(abstaende(fps, 8)),
  haenger: 0,
  ...anders,
});
const stufe = (name: StufenErgebnis["stufe"], ...fps: number[]): StufenErgebnis => ({
  stufe: name,
  werte: fps.map((f) => ruhig(f)),
});
const CHIP = geraetAus("ANGLE (Intel, Mesa Intel(R) Graphics (ADL-N))");

describe("Hardware-Test", () => {
  it("misst Mittel, schwächste Sekunde, Zeit je Bild und Hänger", () => {
    expect(messwert(abstaende(60, 8))).toEqual({ fps: 60, tief: 60, p95: 17, haenger: 0, laengstes: 17, sekunden: 8 });
    const w = messwert([...abstaende(60, 4), 500, ...abstaende(60, 3.5)]);
    expect(w.fps).toBeGreaterThan(50);
    expect(w.fps).toBeLessThan(60);
    expect(w.tief).toBeLessThan(45);
    // ein einzelner Hänger verschiebt p95 nicht, steht aber für sich da
    expect(w).toMatchObject({ p95: 17, haenger: 1, laengstes: 500 });
    expect(messwert([])).toEqual({ fps: 0, tief: 0, p95: 0, haenger: 0, laengstes: 0, sekunden: 0 });
  });

  it("jedes zehnte Bild doppelt so lang: die Bildrate sieht noch gut aus, p95 nicht", () => {
    const w = messwert(Array.from({ length: 480 }, (_, i) => (i % 10 ? 16.7 : 33.3)));
    expect(w.fps).toBe(54);
    expect(w.p95).toBe(33);
    expect(urteil({ stufe: "hoch", werte: [w] }, 30)).toBe("stabil");
    expect(urteil({ stufe: "hoch", werte: [w] }, 60)).toBe("grenzwertig");
  });

  it("es zählt die schwächste Stelle; Einbrüche und Hänger machen aus stabil grenzwertig", () => {
    expect(urteil(stufe("mittel", 60, 45, 30), 30)).toBe("stabil");
    expect(urteil(stufe("mittel", 60, 45, 24), 30)).toBe("grenzwertig");
    expect(urteil(stufe("mittel", 60, 45, 12), 30)).toBe("nicht stabil");
    expect(urteil({ stufe: "mittel", werte: [ruhig(50, { tief: 11 })] }, 30)).toBe("grenzwertig");
    expect(urteil({ stufe: "mittel", werte: [ruhig(50, { haenger: 1 })] }, 30)).toBe("stabil");
    expect(urteil({ stufe: "mittel", werte: [ruhig(50, { haenger: 5, laengstes: 180 })] }, 30)).toBe("grenzwertig");
  });

  it("die Schwelle ist wählbar: 40 Bilder reichen für 30, nicht für 60", () => {
    const e = stufe("hoch", 44, 40, 41);
    expect([urteil(e, 30), urteil(e, 45), urteil(e, 60)]).toEqual(["stabil", "grenzwertig", "grenzwertig"]);
    expect(urteil(stufe("hoch", 35), 60)).toBe("nicht stabil");
    expect(urteil(stufe("hoch", 60), 60)).toBe("stabil");
    expect(kriterien(e, 60)[0]).toEqual({ name: "Bilder pro Sekunde", soll: "mindestens 56", ist: "40", ok: false });
  });

  it("nennt die höchste stabile Stufe, sonst die höchste grenzwertige samt Grund", () => {
    const n = stufe("niedrig", 60, 58, 55);
    const f = fazit([n, stufe("mittel", 40, 36, 34), stufe("hoch", 22, 21, 20)], CHIP, 30);
    expect(f).toMatchObject({ art: "stabil", stufe: "mittel" });
    expect(f.text).toContain("34 Bilder");
    const g = fazit([stufe("niedrig", 26, 24, 23), stufe("mittel", 9)], CHIP, 30);
    expect(g).toMatchObject({ art: "grenzwertig", stufe: "niedrig" });
    expect(g.text).toContain("Bilder pro Sekunde 23 statt mindestens 28");
    expect(fazit([stufe("niedrig", 12, 11, 9)], CHIP, 30)).toMatchObject({ art: "nicht stabil" });
  });

  it("ohne Grafikbeschleunigung gibt es kein Urteil über das Gerät", () => {
    for (const g of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)", "llvmpipe (LLVM 15.0.7)"])
      expect(fazit([stufe("niedrig", 8)], geraetAus(g), 30).art).toBe("ungültig");
    expect(geraetAus("V3D 7.1.7").software).toBe(false);
  });

  it("eine Stelle spielt auf der Bühne mit spiegelndem Boden, sonst fehlt „hoch“ die Spiegelung", () => {
    expect(STELLEN.some((s) => THEMES[s.buehne].floor === "spiegel")).toBe(true);
  });

  it("schreibt alles auf, was man zum Vergleichen braucht", () => {
    const text = alsText([stufe("niedrig", 60, 58, 55), stufe("mittel", 18, 15, 14)], AUFLOESUNGEN[0]!, CHIP, 30);
    for (const t of [
      "1280 × 800",
      "Ziel 30",
      "ADL-N",
      "niedrig: Strophe 60",
      "Finale 14",
      "p95 17 ms",
      "nicht stabil",
      "„niedrig“ stabil",
    ])
      expect(text).toContain(t);
    expect(alsText([], eigenerBildschirm(412, 915, 2.625), CHIP, 60)).toContain(
      "412 × 915 (dieser Bildschirm, Pixeldichte 2,63)",
    );
  });

  it("Dauertest: vergleicht Anfang und Ende", () => {
    const minuten = (...fps: number[]) => fps.map((f) => ruhig(f, { sekunden: 57 }));
    const f = (...fps: number[]) => dauerFazit(minuten(...fps), "mittel", CHIP, 30);
    expect(f(42, 41, 42, 41, 40, 41, 41)).toMatchObject({ art: "stabil" });
    // läuft noch, aber nur, solange es nicht wärmer wird
    expect(f(55, 55, 54, 48, 40, 38, 38, 38)).toMatchObject({ art: "grenzwertig" });
    expect(f(34, 34, 33, 28, 24, 18, 18, 18)).toMatchObject({ art: "nicht stabil" });
    expect(f(22, 22, 22, 22, 21, 22, 22).text).toContain("hält sein Tempo");
    const { text } = f(34, 34, 33, 28, 24, 22, 22, 22);
    expect(text).toContain("von 34 auf 22");
    expect(text).toContain("eine Stufe niedriger");
    // unter „niedrig“ gibt es nichts mehr
    expect(dauerFazit(minuten(34, 34, 33, 28, 24, 22, 22, 22), "niedrig", CHIP, 30).text).not.toContain("Stufe niedriger");
  });

  it("Dauertest: Ruckler und Hänger zählen über die ganze Zeit; ohne Grafikbeschleunigung kein Urteil", () => {
    const lauf = (ruckler: number, haenger: number) =>
      Array.from({ length: 20 }, (_, i) => ruhig(45, { sekunden: 57, tief: i < ruckler ? 12 : 40, haenger }));
    expect(dauerFazit(lauf(2, 3), "mittel", CHIP, 30).art).toBe("stabil");
    expect(dauerFazit(lauf(3, 3), "mittel", CHIP, 30).art).toBe("grenzwertig");
    expect(dauerFazit(lauf(0, 12), "mittel", CHIP, 30).art).toBe("grenzwertig");
    expect(dauerKriterien(lauf(3, 3), 30).filter((k) => !k.ok)).toMatchObject([{ ist: "3 von 20", soll: "höchstens 2" }]);
    expect(dauerFazit(lauf(0, 0), "mittel", geraetAus("SwiftShader"), 30).art).toBe("ungültig");
    const text = dauerAlsText(lauf(3, 3), "mittel", AUFLOESUNGEN[0]!, CHIP, 30);
    for (const t of ["45, 45, 45", "verfehlt: Minuten mit einer Sekunde unter 20 3 von 20"]) expect(text).toContain(t);
  });

  it("?dpr= hält die Pixeldichte in vernünftigen Grenzen", () => {
    expect(dprParam("0.5")).toBe(0.5);
    for (const v of [undefined, "", "abc", "0", "9"]) expect(dprParam(v)).toBeUndefined();
  });
});
