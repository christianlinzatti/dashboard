import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { planMitrufe, tonZeiten } from "@/lib/live/mitruf";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { wandTafelAt } from "@/lib/stage/albumabend";
import { tafelAt } from "@/lib/stage/tafel";
import { mitmachTafelAt, roehrenAt } from "@/lib/stage/wand-rufe";

const rockPlan = planChoreography(neonlicht, 124, { deutschrock: true });
const rock = { ...rockPlan, mitrufe: planMitrufe(rockPlan, neonlicht, "deutschrock") };
const technoPlan = planChoreography(instrumental, 132);
const techno = { ...technoPlan, mitrufe: planMitrufe(technoPlan, instrumental, "techno") };
const rapPlan = planChoreography(neonlicht, 124, { rap: true });
const rap = { ...rapPlan, mitrufe: planMitrufe(rapPlan, neonlicht, "rap") };
const ohos = rock.mitrufe.filter((m) => m.art === "oho");
const drop = techno.mitrufe.find((m) => m.art === "spannung") as { startMs: number; endMs: number };

describe("Die Wand macht bei den Rufen mit", () => {
  it("„Ohoho“: jede Silbe leuchtet mit ihrem Ton auf, je Takt eine Zeile", () => {
    const toene = tonZeiten(ohos[0]!, rock.beatMs, ohos[0]!.startMs);
    expect(toene).toHaveLength(6);
    // im zweiten „Ohoho“ gibt es keine Blende mehr davor
    const versatz = ohos[1]!.startMs - ohos[0]!.startMs;
    toene.forEach(({ ms }, i) => {
      const x = tafelAt(rock, neonlicht, ms + versatz + 5)!;
      expect(x).toMatchObject({ kind: "ohoho", text: i < 3 ? "O-HO-HOOO" : "O-HO-HO!", lit: (i % 3) + 1, amount: 1 });
      expect(x.pulse).toBeGreaterThan(0.9);
    });
  });

  it("… steht ohne Lücke über alle Wiederholungen und blendet nur außen", () => {
    const [ab, bis] = [ohos[0]!.startMs, ohos.at(-1)!.endMs];
    expect(tafelAt(rock, neonlicht, ab)!.amount).toBe(0);
    for (let t = ab + 200; t < bis - rock.beatMs; t += 53) expect(tafelAt(rock, neonlicht, t)!.amount).toBe(1);
    expect(tafelAt(rock, neonlicht, bis - 1)!.amount).toBeLessThan(0.01);
    expect(mitmachTafelAt(rock, bis)).toBeNull();
    expect(mitmachTafelAt({ ...rock, mitrufe: undefined }, ab + 500)).toBeNull();
  });

  it("vor dem Drop kommt mit jedem Schlag ein Balken dazu, der letzte halbe Schlag ist dunkel", () => {
    const bei = (schlag: number) => tafelAt(techno, instrumental, drop.startMs + schlag * techno.beatMs)!;
    for (let k = 0; k < 16; k++) expect(bei(k + 0.1)).toMatchObject({ kind: "balken", balken: { voll: k + 1, von: 16 } });
    expect(bei(15.4).amount).toBe(1);
    expect(bei(15.99).amount).toBeLessThan(0.05);
    // höchstens ein Aufleuchten je Schlag
    expect(bei(8.01).pulse).toBeGreaterThan(0.9);
    expect(bei(8.9).pulse).toBeLessThan(0.2);
    expect(mitmachTafelAt(techno, drop.endMs)).toBeNull();
  });

  it("die Leuchtröhren laufen im ersten Schlag leer und füllen sich dann bis zum Drop", () => {
    const bei = (schlag: number) => roehrenAt(techno, drop.startMs + schlag * techno.beatMs)!;
    expect(bei(0).hoehe).toBe(1);
    expect(bei(1).hoehe).toBeCloseTo(1 / 16);
    expect(bei(8).hoehe).toBeCloseTo(0.5);
    expect(bei(15.5)).toMatchObject({ hell: 1 });
    expect(bei(15.99).hell).toBeLessThan(0.05);
    expect(roehrenAt(techno, drop.endMs)).toBeNull();
    expect(roehrenAt(rock, ohos[0]!.startMs + 500)).toBeNull();
  });

  it("Rap: „HEY!“ auf jeden Schlag, abwechselnd gekippt; im Cypher auf Zwei und Vier", () => {
    const heys = rap.mitrufe.filter((m) => m.art === "hey");
    const kreis = heys.find((m) => m.jeden === 1)!.startMs;
    const bei = (ab: number, schlag: number, c = rap) => mitmachTafelAt(c, ab + schlag * c.beatMs);
    [-1, 1, -1, 1, -1].forEach((kippt, i) => expect(bei(kreis, i + 0.1)).toMatchObject({ kippt }));
    for (const s of [0, 1, 2, 3]) {
      expect(bei(kreis, s + 0.02)).toMatchObject({ kind: "graffiti", text: "HEY!", amount: 1 });
      expect(bei(kreis, s + 0.02)!.pulse).toBeGreaterThan(0.9);
      // dazwischen verblasst es nur
      expect(bei(kreis, s + 0.97)!.amount).toBeCloseTo(0.3);
    }
    const cypher = heys.find((m) => m.jeden === 2)!.startMs;
    expect(bei(cypher, 0.5)).toBeNull();
    expect(bei(cypher, 1.1)).toMatchObject({ amount: 1, kippt: -1 });
    expect(bei(cypher, 2.5)!.amount).toBeLessThan(0.05);
    expect(bei(cypher, 3.1)).toMatchObject({ amount: 1, kippt: 1 });
  });

  it("… bei sehr schnellen Songs höchstens dreimal je Sekunde", () => {
    const beatMs = 60_000 / 190;
    const c = { beatMs, mitrufe: [{ art: "hey" as const, startMs: 0, endMs: 4 * beatMs, jeden: 1 as const }] };
    const hell = Array.from({ length: 1200 }, (_, t) => mitmachTafelAt(c, t)?.pulse ?? 0);
    expect(hell.filter((v, i) => v > 0.9 && (hell[i - 1] ?? 0) <= 0.9)).toHaveLength(2);
  });

  it("nach der Punchline steht kurz da, was die Leute rufen – mit verschobenen Lyrics entsprechend später", () => {
    const r = rap.mitrufe.find((m) => m.art === "reaktion")!;
    const text = { a: "AHH!", o: "OHH!", e: "EY!", u: "WUH!" }[r.vowel];
    expect(mitmachTafelAt(rap, r.startMs + 300)).toMatchObject({ kind: "graffiti", text, amount: 1 });
    expect(mitmachTafelAt(rap, r.startMs + 1000)!.amount).toBeLessThan(0.3);
    expect(mitmachTafelAt(rap, r.startMs + 1101)).toBeNull();
    expect(tafelAt(rap, neonlicht, r.startMs + 300, 2000)).toBeNull();
    expect(tafelAt(rap, neonlicht, r.startMs + 2300, 2000)).toMatchObject({ text, amount: 1 });
  });

  it("schneidet die Tafel „Im Original von …“ nicht ab", () => {
    const abMs = drop.startMs;
    const song = { ...instrumental, original: { kuenstler: "Erfunden", jahr: 1984, abMs } } as typeof instrumental;
    expect(wandTafelAt(techno, song, drop.startMs + 2 * techno.barMs)?.kind).toBe("original");
    expect(wandTafelAt(techno, instrumental, drop.startMs + 2 * techno.barMs)?.kind).toBe("balken");
  });
});
