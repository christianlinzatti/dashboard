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

  it("schneidet die Tafel „Im Original von …“ nicht ab", () => {
    const abMs = drop.startMs;
    const song = { ...instrumental, original: { kuenstler: "Erfunden", jahr: 1984, abMs } } as typeof instrumental;
    expect(wandTafelAt(techno, song, drop.startMs + 2 * techno.barMs)?.kind).toBe("original");
    expect(wandTafelAt(techno, instrumental, drop.startMs + 2 * techno.barMs)?.kind).toBe("balken");
  });
});
