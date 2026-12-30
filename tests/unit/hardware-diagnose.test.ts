import { describe, expect, it } from "vitest";
import { aufwand, diagnoseAlsText, diagnoseFazit, FUNKTIONEN, LAEUFE, werteAus } from "@/lib/hardware/diagnose";
import { AUFLOESUNGEN, geraetAus } from "@/lib/hardware/messung";
import { PRESETS } from "@/lib/stage/quality";

const CHIP = geraetAus("V3D 7.1.7");
/** Gerät, auf dem ein Bild `voll` ms kostet und die genannten Funktionen so viel sparen; `waerme`: je Lauf so viel langsamer */
const lauf = (voll: number, spart: Record<string, number>, waerme = 0, wackler = 0) =>
  LAEUFE.map((f, i) => {
    const mitte = !f && i > 0 && i < LAEUFE.length - 1;
    const ms = voll + waerme * i + (mitte ? wackler : 0) - (f ? (spart[f.id] ?? 0) : 0);
    return [
      { fps: Math.min(60, Math.round(1000 / ms)), ms: ms / 2, p95: ms },
      { fps: Math.min(60, Math.round(1000 / ms)), ms, p95: ms },
    ];
  });

describe("Diagnose für „hoch“", () => {
  it("jede Funktion ändert auf „hoch“ wirklich etwas, und jede kommt genau einmal dran", () => {
    for (const { id, ab } of FUNKTIONEN) expect({ ...PRESETS.hoch, ...ab }, id).not.toEqual(PRESETS.hoch);
    // was „hoch“ von „niedrig“ unterscheidet, wird auch gemessen; Auflösung und Zahl der Figuren sind keine Funktion
    const gemessen = new Set(FUNKTIONEN.flatMap((f) => Object.keys(f.ab)));
    const felder = Object.keys(PRESETS.hoch) as (keyof typeof PRESETS.hoch)[];
    const offen = felder.filter(
      (k) => JSON.stringify(PRESETS.hoch[k]) !== JSON.stringify(PRESETS.niedrig[k]) && !gemessen.has(k),
    );
    expect(offen).toEqual(["dpr", "avatars"]);
    const ids = LAEUFE.flatMap((f) => (f ? [f.id] : []));
    expect(ids).toEqual(FUNKTIONEN.map((f) => f.id));
    expect([LAEUFE[0], LAEUFE.at(-1)]).toEqual([null, null]);
    expect(LAEUFE.filter((f) => !f)).toHaveLength(3);
  });

  it("Arbeit je Bild: Mittel ohne die langsamsten 5 %", () => {
    // die Live-Bildschirme zeichnen nur jedes zweite Bild
    const zeiten = Array.from({ length: 100 }, (_, i) => (i < 5 ? 400 : i % 2 ? 10 : 20));
    const a = aufwand(58, zeiten);
    expect(a.ms).toBeGreaterThan(14.5);
    expect(a.ms).toBeLessThan(15.5);
    expect(a).toMatchObject({ fps: 58, p95: 20 });
    expect(aufwand(0, [])).toEqual({ fps: 0, ms: 0, p95: 0 });
    expect(aufwand(2, [500]).ms).toBe(500);
  });

  it("sortiert nach Ersparnis und nennt die zwei teuersten", () => {
    const a = werteAus(lauf(30, { spiegelung: 8, nachbearbeitung: 5, publikum: 2 }));
    expect(a.zeilen.slice(0, 3).map((z) => z.id)).toEqual(["spiegelung", "nachbearbeitung", "publikum"]);
    expect(a.zeilen[0]!.max).toBeCloseTo(8);
    expect(a.zeilen[0]!.fps.at(-1)).toBe(45);
    expect(a.zeilen.filter((z) => z.sicher)).toHaveLength(3);
    const text = diagnoseFazit(a, 30);
    for (const t of ["im Refrain 30,0 ms", "33,3 ms da", "„Spiegelnder Boden“ (8,0 ms)"]) expect(text).toContain(t);
  });

  it("die Tiefenschärfe steht für sich, zählt im Fazit aber nur als Teil der Nachbearbeitung", () => {
    const a = werteAus(lauf(30, { nachbearbeitung: 6, tiefenschaerfe: 5, laser: 1 }));
    expect(a.zeilen[1]!.id).toBe("tiefenschaerfe");
    expect(diagnoseFazit(a, 30)).toContain("(6,0 ms) und „Laser“ (1,0 ms)");
  });

  it("wird das Gerät warm, zählt das nicht als Kosten einer Funktion", () => {
    const a = werteAus(lauf(30, { laser: 3 }, 0.5));
    expect(a.zeilen.find((z) => z.id === "laser")!.spart[1]).toBeCloseTo(3);
    expect(a.zeilen.filter((z) => z.sicher).map((z) => z.id)).toEqual(["laser"]);
  });

  it("schwankt die volle Stufe selbst, gelten kleine Unterschiede als nicht messbar", () => {
    const a = werteAus(lauf(30, {}, 0, 4));
    expect(a.rauschen).toBeCloseTo(4);
    expect(a.zeilen.some((z) => z.sicher)).toBe(false);
    expect(diagnoseFazit(a, 30)).toContain("schwankt stark");
    expect(diagnoseFazit(werteAus(lauf(30, {})), 30)).toContain("Keine einzelne Funktion");
  });

  it("schreibt alles auf, was man zum Vergleichen braucht", () => {
    const a = werteAus(lauf(30, { spiegelung: 8 }));
    const text = diagnoseAlsText(a, AUFLOESUNGEN[0]!, CHIP, 30);
    for (const t of [
      "1280 × 800",
      "V3D",
      "Spiegelnder Boden: Strophe 4,0 ms",
      "(ohne: 45 Bilder/s)",
      "nicht messbar",
      "Refrain 8,0 ms",
    ])
      expect(text).toContain(t);
    expect(diagnoseAlsText(a, AUFLOESUNGEN[0]!, geraetAus("SwiftShader"), 30)).toContain("Kein gültiges Ergebnis");
  });
});
