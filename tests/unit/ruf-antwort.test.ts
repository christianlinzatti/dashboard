import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { planMitrufe } from "@/lib/live/mitruf";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { djHolAt, ohohoArmeAt, ohohoMikroAt, ohohoSchwung, punchlineAt } from "@/lib/stage/ruf-antwort";

const mit = (c: ReturnType<typeof planChoreography>, song: typeof neonlicht, ton: "rap" | "deutschrock" | "techno") => ({
  ...c,
  mitrufe: planMitrufe(c, song, ton),
});
const rap = mit(planChoreography(neonlicht, 124, { rap: true }), neonlicht, "rap");
const rock = mit(planChoreography(neonlicht, 124, { deutschrock: true }), neonlicht, "deutschrock");
const techno = mit(planChoreography(instrumental, 132), instrumental, "techno");
const erster = (c: { mitrufe: ReturnType<typeof planMitrufe> }, art: string) =>
  c.mitrufe.find((m) => m.art === art) as { startMs: number; endMs: number };

describe("Die Bühne antwortet auf die Rufe der Menge", () => {
  it("„Ohoho“: der Sänger hält zwei Takte das Mikrofon hin, dann schwenkt er zwei Takte mit; die Crew die ganze Zeit", () => {
    const { startMs } = erster(rock, "oho");
    const bei = (bar: number) => startMs + bar * rock.barMs;
    for (const [bar, mikro] of [
      [1, 1],
      [3, 0],
      [5, 1],
      [7, 0],
    ] as const) {
      expect(ohohoMikroAt(rock, bei(bar))).toBeCloseTo(mikro);
      expect(ohohoArmeAt(rock, bei(bar), true)).toBeCloseTo(1 - mikro);
      expect(ohohoArmeAt(rock, bei(bar), false)).toBe(1);
    }
    expect(ohohoMikroAt(rock, startMs - 1)).toBe(0);
    expect(ohohoArmeAt(rock, startMs - 1, false)).toBe(0);
    // ein Takt hin, einer zurück
    expect(ohohoSchwung(1, 4)).toBeCloseTo(1);
    expect(ohohoSchwung(3, 4)).toBeCloseTo(-1);
  });

  it("vor dem Drop holt der DJ die Menge Takt für Takt höher, zuletzt bleiben die Hände oben", () => {
    const { startMs, endMs } = erster(techno, "spannung");
    const hoechste = [0, 1, 2, 3].map((k) => djHolAt(techno, startMs + (k + 0.7) * techno.barMs)!.hoch);
    expect(hoechste).toEqual([...hoechste].sort((a, b) => a - b));
    expect(new Set(hoechste).size).toBe(4);
    // dazwischen gehen sie wieder hinunter
    expect(djHolAt(techno, startMs + 1.999 * techno.barMs)!.hoch).toBeLessThan(0.05);
    expect(djHolAt(techno, endMs - 1)!).toMatchObject({ weit: 1 });
    expect(djHolAt(techno, endMs - 1)!.hoch).toBeCloseTo(1);
    // nach dem Drop liegen sie wieder am Pult
    expect(djHolAt(techno, endMs + 0.99 * techno.beatMs)!.weit).toBeLessThan(0.05);
    expect(djHolAt(techno, endMs + techno.beatMs)).toBeNull();
    expect(djHolAt(techno, startMs - 1)).toBeNull();
  });

  it("nach der Punchline nickt der Rapper zweimal, ein anderer fächelt sich Luft zu", () => {
    const { startMs } = erster(rap, "reaktion");
    const nicken = Array.from({ length: 90 }, (_, i) => punchlineAt(rap, rap.order, startMs + i * 10)!.nicken);
    const spitzen = nicken.filter((v, i) => v > 0.9 && v > (nicken[i - 1] ?? 0) && v >= (nicken[i + 1] ?? 0));
    expect(spitzen).toHaveLength(2);
    const p = punchlineAt(rap, rap.order, startMs + 900)!;
    expect(p.weit).toBe(1);
    expect(rap.order.slice(1)).toContain(p.wer);
    expect(punchlineAt(rap, rap.order, startMs)!.weit).toBe(0);
    expect(punchlineAt(rap, rap.order, startMs + 1750)).toBeNull();
    // allein auf der Bühne fächelt niemand
    expect(punchlineAt(rap, rap.order.slice(0, 1), startMs + 900)!.wer).toBeUndefined();
  });
});
