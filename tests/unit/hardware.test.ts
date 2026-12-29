import { describe, expect, it } from "vitest";
import { alsText, AUFLOESUNGEN, fazit, geraetAus, messwert, urteil, type StufenErgebnis } from "@/lib/hardware/messung";
import { dprParam } from "@/lib/stage/resolution";

const abstaende = (fps: number, sekunden: number) => Array<number>(Math.round(fps * sekunden)).fill(1000 / fps);
const stufe = (name: StufenErgebnis["stufe"], ...fps: number[]): StufenErgebnis => ({
  stufe: name,
  werte: fps.map((f) => ({ fps: f, tief: f })),
});
const CHIP = geraetAus("ANGLE (Intel, Mesa Intel(R) Graphics (ADL-N))");

describe("Hardware-Test", () => {
  it("misst Mittel und schwächste Sekunde, Hänger zählen mit", () => {
    expect(messwert(abstaende(60, 8))).toEqual({ fps: 60, tief: 60 });
    const { fps, tief } = messwert([...abstaende(60, 4), 500, ...abstaende(60, 3.5)]);
    expect(fps).toBeGreaterThan(50);
    expect(fps).toBeLessThan(60);
    expect(tief).toBeLessThan(45);
    expect(messwert([])).toEqual({ fps: 0, tief: 0 });
  });

  it("es zählt die schwächste Stelle; Einbrüche machen aus flüssig knapp", () => {
    expect(urteil(stufe("mittel", 60, 45, 30))).toBe("flüssig");
    expect(urteil(stufe("mittel", 60, 45, 24))).toBe("knapp");
    expect(urteil(stufe("mittel", 60, 45, 12))).toBe("ruckelt");
    expect(urteil({ stufe: "mittel", werte: [{ fps: 50, tief: 11 }] })).toBe("knapp");
  });

  it("nennt die höchste flüssige Stufe, sonst die höchste, die knapp geht", () => {
    const n = stufe("niedrig", 60, 58, 55);
    const f = fazit([n, stufe("mittel", 40, 36, 34), stufe("hoch", 22, 21, 20)], CHIP);
    expect(f).toMatchObject({ art: "gut", stufe: "mittel" });
    expect(f.text).toContain("34 Bilder");
    expect(fazit([stufe("niedrig", 26, 24, 23), stufe("mittel", 9)], CHIP)).toMatchObject({ art: "knapp", stufe: "niedrig" });
    expect(fazit([stufe("niedrig", 12, 11, 9)], CHIP).art).toBe("schwach");
  });

  it("ohne Grafikbeschleunigung gibt es kein Urteil über das Gerät", () => {
    for (const g of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)", "llvmpipe (LLVM 15.0.7)"])
      expect(fazit([stufe("niedrig", 8)], geraetAus(g)).art).toBe("ungültig");
    expect(geraetAus("V3D 7.1.7").software).toBe(false);
  });

  it("schreibt alles auf, was man zum Vergleichen braucht", () => {
    const text = alsText([stufe("niedrig", 60, 58, 55), stufe("mittel", 18, 15, 14)], AUFLOESUNGEN[0], CHIP);
    for (const t of ["1280 × 800", "ADL-N", "niedrig: Strophe 60", "Finale 14", "ruckelt", "„niedrig“ flüssig"])
      expect(text).toContain(t);
  });

  it("?dpr= hält die Pixeldichte in vernünftigen Grenzen", () => {
    expect(dprParam("0.5")).toBe(0.5);
    for (const v of [undefined, "", "abc", "0", "9"]) expect(dprParam(v)).toBeUndefined();
  });
});
