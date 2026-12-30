import { describe, expect, it } from "vitest";
import { parsePerfSample, perfGrade, perfMessage, summarizeHaenger, summarizePerf, perfAdvice } from "@/lib/live/perf-samples";

describe("Leistungsproben (Bildrate je Bühne)", () => {
  it("schreibt und liest eine Probe; ältere Proben ohne Mindestwert/Bühne bleiben lesbar", () => {
    const haenger = [
      { ms: 412, ursache: "buehne", umstand: "songwechsel" },
      { ms: 180, ursache: "grafik" },
    ] as const;
    const msg = perfMessage({ fps: 31, minFps: 18, quality: "mittel", theme: "club", p95: 40, haenger }, "1280×800");
    expect(msg).toBe(
      "31 fps (min 18), Qualität mittel, Bühne club, 1280×800, 95 % unter 40 ms, Hänger 2: 412 ms Bühne rechnet (Songwechsel); 180 ms Grafikchip",
    );
    expect(parsePerfSample({ source: "leistung", message: msg, at: 5 })).toEqual({
      at: 5,
      fps: 31,
      minFps: 18,
      quality: "mittel",
      theme: "club",
      p95: 40,
      haenger: { zahl: 2, laengste: haenger },
    });
    expect(parsePerfSample({ source: "leistung", message: "24 fps, Qualität niedrig, 1024×600", at: 1 })).toEqual({
      at: 1,
      fps: 24,
      minFps: 24,
      quality: "niedrig",
      theme: "?",
    });
    const ruhig = perfMessage({ fps: 60, minFps: 58, quality: "hoch", theme: "jazz", p95: 17, haenger: [] }, "1280×800");
    expect(parsePerfSample({ source: "leistung", message: ruhig, at: 1 })?.haenger).toEqual({ zahl: 0, laengste: [] });
    // auch der schlimmste Fall passt ins Protokoll (höchstens 500 Zeichen je Meldung)
    const viele = Array.from({ length: 60 }, () => ({ ms: 12_345, ursache: "skript", umstand: "stufenwechsel" }) as const);
    expect(
      perfMessage({ fps: 1, minFps: 1, quality: "niedrig", theme: "lagerhalle", p95: 9999, haenger: viele }, "1920×1200 @1.5x")
        .length,
    ).toBeLessThan(500);
    expect(parsePerfSample({ source: "js", message: "31 fps", at: 1 })).toBeNull();
    expect(parsePerfSample({ source: "leistung", message: "kaputt", at: 1 })).toBeNull();
  });

  it("fasst je Bühne und Stufe zusammen, schwächste zuerst; Bewertung flüssig/knapp/ruckelt", () => {
    const s = (fps: number, minFps: number, theme: string, at: number) => ({ at, fps, minFps, quality: "mittel", theme });
    const g = summarizePerf([s(30, 25, "club", 1), s(26, 14, "club", 3), s(45, 40, "jazz", 2)]);
    expect(g).toEqual([
      { theme: "club", quality: "mittel", samples: 2, avgFps: 28, minFps: 14, lastAt: 3 },
      { theme: "jazz", quality: "mittel", samples: 1, avgFps: 45, minFps: 40, lastAt: 2 },
    ]);
    expect([perfGrade(30), perfGrade(22), perfGrade(12)]).toEqual(["flüssig", "knapp", "ruckelt"]);
  });
});

describe("Hänger aus den Leistungsproben", () => {
  it("fasst je Bühne zusammen und zählt, woran es hing; alte Proben stören nicht", () => {
    const probe = (message: string, at: number) => parsePerfSample({ source: "leistung", message, at })!;
    const kopf = "30 fps (min 25), Qualität mittel, Bühne club, 1280×800";
    const samples = [
      probe(kopf, 1),
      probe(`${kopf}, 95 % unter 38 ms, Hänger 7: 300 ms Bühne rechnet (Songwechsel); 90 ms Grafikchip`, 2),
      probe(`${kopf}, 95 % unter 52 ms, Hänger 1: 480 ms Bühne rechnet (Songwechsel)`, 3),
    ];
    expect(summarizePerf(samples)).toMatchObject([{ samples: 3, p95: 52, haenger: 8 }]);
    expect(summarizeHaenger(samples)).toEqual([
      { ursache: "buehne", umstand: "songwechsel", zahl: 2, laengster: 480 },
      { ursache: "grafik", umstand: undefined, zahl: 1, laengster: 90 },
    ]);
  });
});

describe("Empfehlungen aus dem Bildratenverlauf", () => {
  const g = (theme: string, quality: string, avgFps: number, minFps: number, samples = 3) => ({
    theme,
    quality,
    avgFps,
    minFps,
    samples,
    lastAt: 0,
  });
  it("ruckelnde Bühne: Stufe runter bzw. andere Bühne; Einbrüche; sehr flüssig → hoch probieren", () => {
    expect(perfAdvice([])[0]).toMatch(/zu wenig Daten/);
    expect(perfAdvice([g("club", "mittel", 17, 9, 1)])[0]).toMatch(/zu wenig Daten/); // nur eine Probe
    expect(perfAdvice([g("club", "mittel", 17, 9)])).toEqual([expect.stringMatching(/„club“ ruckelt auf „mittel“.*„niedrig“/)]);
    expect(perfAdvice([g("stadion", "niedrig", 15, 9)])[0]).toMatch(/selbst auf „niedrig“.*andere Bühne/);
    expect(perfAdvice([g("jazz", "mittel", 29, 12)])[0]).toMatch(/Einbrüche bis 12 fps/);
    expect(perfAdvice([g("jazz", "mittel", 55, 40), g("club", "mittel", 50, 33)])).toEqual([
      expect.stringMatching(/„hoch“ ausprobieren/),
    ]);
    expect(perfAdvice([g("jazz", "mittel", 31, 25)])).toEqual(["Alles im grünen Bereich – keine Änderung nötig."]);
  });
});
