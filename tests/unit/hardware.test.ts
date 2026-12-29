import { describe, expect, it } from "vitest";
import {
  alsText,
  AUFLOESUNGEN,
  dauerAlsText,
  dauerFazit,
  fazit,
  geraetAus,
  messwert,
  urteil,
  type StufenErgebnis,
} from "@/lib/hardware/messung";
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

  it("Dauertest: vergleicht Anfang und Ende", () => {
    const minuten = (...fps: number[]) => fps.map((f) => ({ fps: f, tief: f }));
    const art = (...fps: number[]) => dauerFazit(minuten(...fps), "mittel", CHIP).art;
    expect(art(42, 41, 42, 41, 40, 41, 41)).toBe("hält");
    expect(art(55, 55, 54, 48, 40, 38, 38, 38)).toBe("langsamer");
    expect(art(34, 34, 33, 28, 24, 22, 22, 22)).toBe("einbruch");
    expect(art(22, 22, 22, 22, 21, 22, 22)).toBe("knapp");
    const { text } = dauerFazit(minuten(34, 34, 33, 28, 24, 22, 22, 22), "mittel", CHIP);
    expect(text).toContain("von 34 auf 22");
    expect(text).toContain("eine Stufe niedriger");
    // unter „niedrig“ gibt es nichts mehr
    expect(dauerFazit(minuten(34, 34, 33, 28, 24, 22, 22, 22), "niedrig", CHIP).text).not.toContain("Stufe niedriger");
  });

  it("Dauertest: nennt Ruckler; ohne Grafikbeschleunigung kein Urteil", () => {
    const werte = Array.from({ length: 8 }, (_, i) => ({ fps: 45, tief: i === 3 ? 12 : 40 }));
    expect(dauerFazit(werte, "mittel", CHIP).text).toContain("Ruckler gab es in 1 von 8");
    expect(dauerFazit(werte, "mittel", geraetAus("SwiftShader")).art).toBe("ungültig");
    expect(dauerAlsText(werte, "mittel", AUFLOESUNGEN[0], CHIP)).toContain("45, 45, 45");
  });

  it("?dpr= hält die Pixeldichte in vernünftigen Grenzen", () => {
    expect(dprParam("0.5")).toBe(0.5);
    for (const v of [undefined, "", "abc", "0", "9"]) expect(dprParam(v)).toBeUndefined();
  });
});
