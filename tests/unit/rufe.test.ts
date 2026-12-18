import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { line } from "@/lib/song-context/fixtures/helpers";
import { crowdAt } from "@/lib/stage/crowd";
import { planRufe, RUF_HOLD_MS, RUF_LEAD_MS, rufAt, rufWords, rufWordsOf } from "@/lib/stage/rufe";

const chorusFrom = (ms: number) => (t: number) => t >= ms;

describe("Call-and-Response (lib/stage/rufe.ts)", () => {
  it("erkennt Ad-libs in Klammern, direkte Wiederholungen und mehrfache Ausrufe", () => {
    expect(rufWords(line(0, 4, "wir sind hier (hey ho!)"), new Set())).toEqual([3, 4]);
    expect(rufWords(line(0, 4, "Funkenflug, Funkenflug"), new Set())).toEqual([1]);
    // kein Ruf: verschiedene Wörter, Einbuchstaben-Wiederholung
    expect(rufWords(line(0, 4, "wir tanzen unterm Neonlicht"), new Set())).toEqual([]);
    expect(rufWords(line(0, 4, "Oh, komm her"), new Set(["oh"]))).toEqual([0]);
    expect(rufWords(line(0, 4, "Oh, komm her"), new Set())).toEqual([]);
  });

  it("nur im Refrain, nur Wörter mit Timing, nicht die ganze Zeile; Ausrufe erst ab zwei", () => {
    const lines = [
      line(0, 4, "Oh, Funkenflug, Funkenflug"),
      line(10, 14, "Oh, wir sind da"),
      line(14, 18, "Hey hey"),
      line(18, 22, "Oh, das ist alles (yeah)"),
      line(22, 26, "Hey, was ist los", undefined, false),
    ];
    const rufe = planRufe(lines, chorusFrom(10_000));
    // Zeile 0 liegt vor dem Refrain; „Hey hey“ wäre die ganze Zeile
    expect(rufe.map((r) => [r.lineIdx, r.words])).toEqual([
      [1, [0]],
      [3, [0]],
      [3, [4]],
    ]);
    const w = lines[3]!.words!;
    expect(rufe[2]).toMatchObject({ startMs: w[4]!.startMs, endMs: w[4]!.endMs });
    expect([...rufWordsOf(rufe, 3)]).toEqual([0, 4]);
  });

  it("Antwort: vorher hoch, danach wieder runter", () => {
    const r = [{ startMs: 1000, endMs: 1500, lineIdx: 0, words: [1] }];
    expect(rufAt(r, 1000 - RUF_LEAD_MS - 1)).toBe(0);
    expect(rufAt(r, 1000 - RUF_LEAD_MS / 2)).toBeCloseTo(0.5);
    expect(rufAt(r, 1200)).toBe(1);
    expect(rufAt(r, 1500 + RUF_HOLD_MS / 2)).toBeCloseTo(0.5);
    expect(rufAt(r, 1500 + RUF_HOLD_MS)).toBe(0);
    expect(rufAt(undefined, 1200)).toBe(0);
  });

  it("Demo Funkenflug: „Funkenflug, Funkenflug“ – die Menge ruft die Wiederholung, Arme hoch", () => {
    const s = fixtures.funkenflug!;
    const c = planChoreography(s, s.music.bpmHint ?? 120);
    expect(c.rufe?.length).toBe(2);
    const r = c.rufe![0]!;
    expect(s.lyrics!.lines[r.lineIdx]!.text).toBe("Funkenflug, Funkenflug");
    expect(crowdAt(c, (r.startMs + r.endMs) / 2).hands).toBe(1);
    // andere Demos ohne Rufe
    const n = fixtures.neonlicht!;
    expect(planChoreography(n, n.music.bpmHint ?? 120).rufe).toBeUndefined();
  });
});
