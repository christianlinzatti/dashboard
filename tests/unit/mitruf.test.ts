import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { heyZeiten, mitrufText, planMitrufe, type Mitruf } from "@/lib/live/mitruf";
import { beginntMs } from "@/lib/live/mitruf-ton";
import { planZwischenrufe } from "@/lib/show/zwischenrufe";
import { funkenflug } from "@/lib/song-context/fixtures/funkenflug";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";

const rap = planChoreography(neonlicht, 124, { rap: true });
const rock = planChoreography(neonlicht, 124, { deutschrock: true });
type Von<M, A> = M extends { art: infer X } ? (A extends X ? M : never) : never;
const nur = <A extends Mitruf["art"]>(l: Mitruf[], art: A) => l.filter((m) => m.art === art) as Array<Von<Mitruf, A>>;

describe("Die Menge ruft und singt mit", () => {
  it("nur in Rap, Deutschrock und Techno; Zeiten der Reihe nach", () => {
    expect(planMitrufe(rap, neonlicht, null)).toEqual([]);
    for (const [c, ton] of [
      [rap, "rap"],
      [rock, "deutschrock"],
    ] as const) {
      const starts = planMitrufe(c, neonlicht, ton).map((m) => m.startMs);
      expect(starts.length).toBeGreaterThan(0);
      expect(starts).toEqual([...starts].sort((a, b) => a - b));
    }
  });

  it("Rap: „Hey!“ nach dem Sprung auf jeden Schlag, im Cypher auf Zwei und Vier, kein Chor", () => {
    const plan = planMitrufe(rap, neonlicht, "rap");
    const heys = nur(plan, "hey");
    const { sprungMs } = rap.pits!.find((p) => p.art === "runter")!;
    expect(
      heys.filter((h) => h.jeden === 1 && h.startMs >= sprungMs - 1 && h.startMs < sprungMs + 4 * rap.barMs - 1),
    ).toHaveLength(4);
    const imCypher = heys.filter((h) => h.startMs >= rap.cypher!.startMs - 1 && h.endMs <= rap.cypher!.endMs + 1);
    expect(imCypher).toHaveLength(8);
    expect(imCypher.every((h) => h.jeden === 2)).toBe(true);
    expect(nur(plan, "chor")).toEqual([]);
  });

  it("jubelt auf den Zwischenruf und beim Sprung", () => {
    const jubel = nur(planMitrufe(rap, neonlicht, "rap"), "jubel").map((m) => m.startMs);
    const frage = planZwischenrufe({ ...rap, cypher: undefined }, "rap").find((r) => r.antwort)!;
    expect(jubel.some((ms) => ms > frage.endMs && ms < frage.endMs + 500)).toBe(true);
    for (const p of rap.pits!) expect(jubel.some((ms) => ms > p.sprungMs && ms < p.sprungMs + 500)).toBe(true);
  });

  it("Deutschrock: singt Arm in Arm und allein im letzten Refrain mit, sonst nicht", () => {
    const chor = nur(planMitrufe(rock, neonlicht, "deutschrock"), "chor");
    const fenster = [rock.arminarm!, rock.singAlong!];
    for (const w of fenster) expect(chor.some((m) => m.startMs >= w.startMs - 400 && m.startMs < w.endMs)).toBe(true);
    for (const m of chor) {
      expect(fenster.some((w) => m.startMs >= w.startMs - 400 && m.startMs < w.endMs)).toBe(true);
      // genau zur gesungenen Zeile
      expect(neonlicht.lyrics!.lines.some((l) => Math.abs(l.startMs - m.startMs) < 1)).toBe(true);
      expect(m.silben.every((s) => s.durMs > 0)).toBe(true);
    }
    // ohne Wortzeiten kann niemand mitsingen
    const zeilen = { lyrics: { ...neonlicht.lyrics!, quality: "line" as const } };
    expect(nur(planMitrufe(rock, zeilen, "deutschrock"), "chor")).toEqual([]);
  });

  it("antwortet mit den Worten der Ad-libs, wenn sie dran sind", () => {
    const c = planChoreography(funkenflug, 132);
    expect(c.rufe?.length).toBeGreaterThan(0);
    const rufe = nur(planMitrufe({ ...c, singAlong: null }, funkenflug, "rap"), "ruf");
    expect(rufe).toHaveLength(c.rufe!.length);
    rufe.forEach((m, i) => {
      expect(m.startMs).toBeCloseTo(c.rufe![i]!.startMs);
      expect(m.endMs).toBeCloseTo(c.rufe![i]!.endMs);
    });
  });

  it("das Debug-Panel nennt, was gerade zu hören ist", () => {
    const plan = planMitrufe(rock, neonlicht, "deutschrock");
    expect(mitrufText(plan, rock.arminarm!.startMs + 1000)).toBe("singt mit");
    expect(mitrufText(plan, 1000)).toBe("");
    expect(mitrufText([{ art: "jubel", startMs: 5000 }], 6000)).toBe("jubelt");
    expect(mitrufText([{ art: "jubel", startMs: 5000 }], 9000)).toBe("");
  });

  it("Techno: nur Jubel zum Drop", () => {
    const c = planChoreography(instrumental, 132);
    const plan = planMitrufe(c, instrumental, "techno");
    expect(plan.map((m) => m.art)).toEqual(c.rave!.map(() => "jubel"));
    plan.forEach((m, i) => expect(m.startMs - c.rave![i]!.dropMs).toBeGreaterThan(0));
  });
});

describe("„Hey!“ auf dem gehörten Schlag", () => {
  const takt = { startMs: 8000, endMs: 10_000 };
  it("auf jedem Schlag bzw. auf Zwei und Vier, auch wenn der Song nicht bei null anfängt", () => {
    expect(heyZeiten({ ...takt, jeden: 1 }, 500, 130)).toEqual([8130, 8630, 9130, 9630]);
    expect(heyZeiten({ ...takt, jeden: 2 }, 500, 130)).toEqual([8630, 9630]);
    // kurz vor dem Taktbeginn zählt als Eins
    expect(heyZeiten({ ...takt, jeden: 1 }, 500, 400)).toEqual([7900, 8400, 8900, 9400]);
    expect(heyZeiten({ ...takt, jeden: 1 }, 0, 0)).toEqual([]);
  });
  it("zwei Takte hintereinander: kein Schlag doppelt, keiner fehlt", () => {
    for (let anker = 0; anker < 500; anker += 37) {
      const alle = [
        ...heyZeiten({ ...takt, jeden: 1 }, 500, anker),
        ...heyZeiten({ startMs: 10_000, endMs: 12_000, jeden: 1 }, 500, anker),
      ];
      expect(alle.slice(1).every((t, i) => Math.abs(t - alle[i]! - 500) < 1e-6)).toBe(true);
    }
  });
  it("nur Worte aus dem Songtext folgen der Verschiebung der Lyrics", () => {
    expect(beginntMs({ art: "chor", startMs: 1000, endMs: 2000, silben: [] }, 300)).toBe(1300);
    expect(beginntMs({ art: "jubel", startMs: 1000 }, 300)).toBe(1000);
  });
});
