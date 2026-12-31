import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { heyZeiten, mitrufText, planMitrufe, tonZeiten } from "@/lib/live/mitruf";
import type { Mitruf } from "@/lib/dance/typen";
import { beginntMs, istDran, istSprung } from "@/lib/live/mitruf-ton";
import { pfiffeVorDrop, spannungskurve } from "@/lib/live/pfeife";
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

  it("Techno: schwillt bis zum Drop an, Jubel mit Trillerpfeife, danach pfeift es in jedem zweiten Takt, solange der Lichttunnel steht", () => {
    const c = planChoreography(instrumental, 132);
    const plan = planMitrufe(c, instrumental, "techno");
    expect(c.rave!.length).toBeGreaterThan(1);
    for (const r of c.rave!) {
      const spannung = nur(plan, "spannung").find((m) => m.endMs === r.dropMs)!;
      expect(spannung.startMs).toBeCloseTo(r.dropMs - 4 * c.barMs);
      const jubel = nur(plan, "jubel").find((m) => m.startMs > r.dropMs && m.startMs < r.dropMs + 500)!;
      expect(jubel.triller).toBe(true);
      const pfeifen = nur(plan, "pfeife").filter((m) => m.startMs > r.dropMs && m.startMs < r.endMs);
      expect(pfeifen.length).toBeGreaterThan(1);
      expect(pfeifen[0]!.startMs).toBeCloseTo(r.dropMs + 2 * c.barMs);
      expect(pfeifen.at(-1)!.endMs).toBeLessThanOrEqual(r.endMs + 1);
      pfeifen.slice(1).forEach((m, i) => expect(m.startMs - pfeifen[i]!.startMs).toBeCloseTo(2 * c.barMs));
    }
    // nie über das Ende des Tunnels hinaus
    for (const m of nur(plan, "pfeife")) expect(c.rave!.some((r) => m.startMs > r.dropMs && m.endMs <= r.endMs + 1)).toBe(true);
    expect(new Set(plan.map((m) => m.art))).toEqual(new Set(["spannung", "jubel", "pfeife"]));
    // Drop gleich am Anfang: nichts vor Songbeginn
    const frueh = planMitrufe({ ...c, rave: [{ ...c.rave![0]!, startMs: 0, dropMs: 500, endMs: 9000 }] }, instrumental, "techno");
    expect(frueh.every((m) => m.startMs >= 0)).toBe(true);
    expect(nur(frueh, "spannung")).toEqual([]);
  });

  it("Deutschrock: „Ohoho“ nur, wo die Band nach dem Refrain ohne Gesang spielt, und nicht mehr in den Applaus", () => {
    const oho = nur(planMitrufe(rock, neonlicht, "deutschrock"), "oho");
    expect(oho).toHaveLength(4);
    const outro = rock.phrases.find((p) => p.section === "outro")!;
    expect(oho[0]!.startMs).toBeCloseTo(outro.startMs + 2 * rock.barMs);
    const ruhig = { ...rock, crowdStyle: "ballade" as const };
    expect(nur(planMitrufe(ruhig, neonlicht, "deutschrock"), "oho")).toEqual([]);
    expect(nur(planMitrufe(rap, neonlicht, "rap"), "oho")).toEqual([]);
    // singt die Band im Ausklang weiter, bleibt die Menge still; ohne Songtext weiß sie es nicht
    const { lines } = neonlicht.lyrics!;
    const gesang = { ...lines.at(-1)!, startMs: oho[1]!.startMs + 500, endMs: oho[1]!.endMs };
    const mit = { lyrics: { ...neonlicht.lyrics!, lines: [...lines, gesang] } };
    expect(nur(planMitrufe(rock, mit, "deutschrock"), "oho")).toEqual([]);
    expect(nur(planMitrufe(rock, { lyrics: undefined }, "deutschrock"), "oho")).toEqual([]);
    // kurzer Ausklang: hört rechtzeitig auf
    const kurz = {
      ...rock,
      phrases: rock.phrases.filter((p) => p.endMs <= outro.startMs + 1).concat({ ...outro, endMs: outro.startMs + 21_000 }),
    };
    const rest = nur(planMitrufe(kurz, neonlicht, "deutschrock"), "oho");
    expect(rest.length).toBeGreaterThan(1);
    expect(rest.at(-1)!.endMs).toBeLessThanOrEqual(outro.startMs + 21_000 - 8000 + 1);
    expect(rest.length).toBeLessThan(4);
  });

  it("Rap: in der Strophe eine Reaktion je vier Zeilen, dort wo der Rapper Luft holt; nicht im Cypher", () => {
    const { lines } = neonlicht.lyrics!;
    const r = nur(planMitrufe(rap, neonlicht, "rap"), "reaktion");
    expect(r).toHaveLength(1);
    // nach der vierten Zeile ist die längste Pause
    expect(r[0]!.startMs - lines[3]!.endMs).toBeGreaterThan(0);
    expect(r[0]!.startMs - lines[3]!.endMs).toBeLessThan(200);
    const ohneCypher = nur(planMitrufe({ ...rap, cypher: undefined }, neonlicht, "rap"), "reaktion");
    expect(ohneCypher).toHaveLength(2);
    expect(ohneCypher[0]!.vowel).not.toBe(ohneCypher[1]!.vowel);
    expect(nur(planMitrufe({ ...rap, crowdStyle: "ballade" }, neonlicht, "rap"), "reaktion")).toEqual([]);
    expect(nur(planMitrufe(rock, neonlicht, "deutschrock"), "reaktion")).toEqual([]);
    // rappt er fast ohne Luft durch, ruft niemand dazwischen
    const dicht = lines.map((l, i) => {
      const endMs = (lines[i + 1]?.startMs ?? Infinity) - 200;
      return { ...l, endMs, words: l.words?.map((w, k, a) => (k === a.length - 1 ? { ...w, endMs } : w)) };
    });
    const ohneLuft = planMitrufe({ ...rap, cypher: undefined }, { lyrics: { ...neonlicht.lyrics!, lines: dicht } }, "rap");
    expect(nur(ohneLuft, "reaktion")).toEqual([]);
  });
});

describe("„Ohoho“ und Trillerpfeife auf dem gehörten Schlag", () => {
  it("jeder Ton liegt auf dem Raster, „Ohoho“ füllt zwei Takte, die Pfeife einen", () => {
    const oho = tonZeiten({ art: "oho", startMs: 8000, endMs: 12_000 }, 500, 130);
    expect(oho.map((t) => t.ms)).toEqual([8130, 8630, 9130, 10_130, 10_630, 11_130]);
    const pfeife = tonZeiten({ art: "pfeife", startMs: 8000, endMs: 10_000 }, 500, 130);
    expect(pfeife.map((t) => t.ms)).toEqual([8130, 8630, 9130, 9380, 9630]);
    // kein Ton läuft in den nächsten
    for (const l of [oho, pfeife]) l.slice(1).forEach((t, i) => expect(l[i]!.ms + l[i]!.durMs).toBeLessThanOrEqual(t.ms));
    expect(pfeife.at(-1)!.ms + pfeife.at(-1)!.durMs).toBeLessThan(10_130);
  });
  it("im Dreiertakt oder ohne Tempo bleibt sie still", () => {
    expect(tonZeiten({ art: "oho", startMs: 8000, endMs: 11_000 }, 500, 0)).toEqual([]);
    expect(tonZeiten({ art: "pfeife", startMs: 8000, endMs: 10_000 }, 0, 0)).toEqual([]);
  });
  it("vor dem Drop wird es immer lauter und dichter, zum Drop ist Ruhe", () => {
    const kurve = spannungskurve(8);
    const laut = kurve.slice(0, -1).map(([, v]) => v);
    expect(laut).toEqual([...laut].sort((a, b) => a - b));
    expect(kurve.at(-1)![1]).toBe(0);
    expect(kurve.at(-1)![0]).toBeLessThan(8.3);
    const pfiffe = pfiffeVorDrop(8);
    expect(pfiffe.every((s) => s > 0 && s < 8)).toBe(true);
    const abstand = pfiffe.slice(1).map((s, i) => s - pfiffe[i]!);
    expect(abstand).toEqual([...abstand].sort((a, b) => b - a));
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
  it("hängt das Bild beim Einsatz, steigt der Chor verspätet ein – kurze Rufe entfallen", () => {
    const chor = { art: "chor" as const, startMs: 10_000, endMs: 14_000, silben: [] };
    const ruf = { ...chor, art: "ruf" as const };
    const dran = (m: Parameters<typeof istDran>[0], ms: number, offset = 0) => istDran(m, ms, offset);
    expect([9_500, 9_600, 10_000, 11_200, 13_500, 13_600].map((ms) => dran(chor, ms))).toEqual([
      false,
      true,
      true,
      true,
      true,
      false,
    ]);
    expect([9_500, 9_600, 10_000, 10_001].map((ms) => dran(ruf, ms))).toEqual([false, true, true, false]);
    // die Verschiebung der Lyrics gilt auch für das Ende
    expect(dran(chor, 13_900, 500)).toBe(true);
  });
  it("ein Hänger ist kein Sprung im Song", () => {
    const vorher = { positionMs: 80_000, uhrMs: 5000 };
    expect(istSprung(vorher, { positionMs: 83_000, uhrMs: 8000 })).toBe(false);
    expect(istSprung(vorher, { positionMs: 90_000, uhrMs: 5100 })).toBe(true);
    expect(istSprung(vorher, { positionMs: 60_000, uhrMs: 5100 })).toBe(true);
  });
  it("nur Worte aus dem Songtext folgen der Verschiebung der Lyrics", () => {
    expect(beginntMs({ art: "chor", startMs: 1000, endMs: 2000, silben: [] }, 300)).toBe(1300);
    expect(beginntMs({ art: "reaktion", startMs: 1000, endMs: 1300, vowel: "o" }, 300)).toBe(1300);
    expect(beginntMs({ art: "jubel", startMs: 1000 }, 300)).toBe(1000);
    expect(beginntMs({ art: "oho", startMs: 1000, endMs: 5000 }, 300)).toBe(1000);
  });
});
