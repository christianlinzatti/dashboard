import { beforeEach, describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { creditsFor } from "@/lib/show/credits";
import { gelaufeneMomente, highlightsOf, momenteBei, planMomente } from "@/lib/show/momente";
import { currentEvening, recapStore, summarize } from "@/lib/show/recap";
import { fixtures } from "@/lib/song-context/fixtures";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { SELTENE, type LogEntry } from "@/lib/show/protokoll";

const MIN = 60_000;
const song = (m: number, title: string, extra: Partial<LogEntry> = {}): LogEntry => ({
  trackKey: title,
  title,
  artist: "Wanda",
  durationMs: 4 * MIN,
  at: m * MIN,
  ...extra,
});

describe("Showmomente", () => {
  it("Momente der Choreografie; nur wer zusah, zählt", () => {
    expect(planMomente(planChoreography(neonlicht, 124))).toEqual([]);
    const c = planChoreography(neonlicht, 124, { kostuem: true, publikumsbad: true });
    const plan = planMomente(c);
    expect(plan.map((m) => m.art)).toContain("kostuem");
    const k = plan.find((m) => m.art === "kostuem")!;
    expect(k.ms).toBe(c.kostuem!.startMs);
    expect(momenteBei([k], k.ms - 1)).toEqual([]);
    expect(momenteBei([k], k.ms + 500)).toEqual([k]);
    expect(momenteBei([k], k.ms + 30_000)).toEqual([]);
  });

  it("was heute schon lief, kommt nicht noch einmal – sonst ändert sich nichts am Plan", () => {
    // je Song viele Fassungen des Schlüssels: irgendwann schlägt der Zufall an
    let seltene = 0;
    for (const f of [neonlicht, fixtures.funkenflug!])
      for (let i = 0; i < 25; i++) {
        const s = { ...f, trackKey: `${f.trackKey}-${i}` };
        const mit = planChoreography(s, 124, { phase: "hoehepunkt" });
        const ohne = planChoreography(s, 124, { phase: "hoehepunkt", gelaufen: SELTENE });
        seltene += planMomente(mit).filter((m) => (SELTENE as readonly string[]).includes(m.art)).length;
        expect(planMomente(ohne).filter((m) => (SELTENE as readonly string[]).includes(m.art))).toEqual([]);
        expect(ohne.phrases).toEqual(mit.phrases);
      }
    expect(seltene).toBeGreaterThan(0);
  });

  it("gelaufene Momente: nur von anderen Songs dieses Abends, markierte zählen nicht", () => {
    const evening = [
      song(-24 * 60, "Gestern", { momente: [{ art: "duell", at: 0, ms: 0 }] }),
      song(0, "A", { momente: [{ art: "gast", at: 0, ms: 0 }] }),
      song(4, "B", {
        momente: [
          { art: "kostuem", at: 0, ms: 0 },
          { art: "markiert", at: 0, ms: 0 },
        ],
      }),
    ];
    expect(gelaufeneMomente(currentEvening(evening, 5 * MIN), "C")).toEqual(["kostuem", "gast"]);
    expect(gelaufeneMomente(currentEvening(evening, 5 * MIN), "B")).toEqual(["gast"]);
    expect(currentEvening(evening, 24 * 60 * MIN)).toEqual([]);
  });
});

describe("Highlight-Zeitlinie", () => {
  const log = [
    song(0, "A", { momente: [{ art: "markiert", at: 1 * MIN, ms: MIN }] }),
    song(4, "B", { phase: "hoehepunkt", momente: [{ art: "gast", at: 6 * MIN, ms: 2 * MIN }] }),
    song(8, "C", { phase: "zugabe" }),
  ];
  it("Höhepunkt, Zugabe und Momente nach Uhrzeit", () => {
    const r = summarize(log, 9 * MIN)!;
    expect(r.momente.map((m) => [m.at / MIN, m.label, m.title])).toEqual([
      [1, "Euer Moment", "A"],
      [4, "Höhepunkt", "B"],
      [6, "Gastauftritt", "B"],
      [8, "Zugabe", "C"],
    ]);
    const lines = creditsFor(r, { date: "heute" }).map((l) => l.text);
    expect(lines).toContain("Momente des Abends");
    expect(lines).toContain("Gastauftritt");
  });
  it("wird es zu viel, bleiben die markierten und seltenen", () => {
    expect(highlightsOf(log, 2).map((m) => m.art)).toEqual(["markiert", "gast"]);
  });
  it("ohne besonderen Moment keine Zeitlinie", () => {
    const r = summarize(
      log.map((e) => ({ ...e, momente: undefined })),
      9 * MIN,
    )!;
    expect(r.momente).toEqual([]);
    expect(creditsFor(r, { date: "heute" }).map((l) => l.text)).not.toContain("Momente des Abends");
  });
});

describe("Protokoll", () => {
  beforeEach(() => recapStore.setState({ log: [song(0, "A")] }));
  it("hält Momente fest, denselben nur einmal; unbekannter Song: abgelehnt", () => {
    const { moment } = recapStore.getState();
    expect(moment("A", { art: "gast", at: 1, ms: 70_000 })).toBe(true);
    expect(moment("A", { art: "gast", at: 2, ms: 70_000 })).toBe(true);
    expect(moment("A", { art: "markiert", at: 3, ms: 71_000 })).toBe(true);
    expect(moment("A", { art: "markiert", at: 4, ms: 90_000 })).toBe(true);
    expect(moment("X", { art: "gast", at: 5, ms: 0 })).toBe(false);
    expect(recapStore.getState().log[0]!.momente!.map((m) => m.at)).toEqual([1, 3, 4]);
  });
});
