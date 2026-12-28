import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { brilleAt, einlageAt, einlageName, einlagen, type Einlage } from "@/lib/stage/bild-crew";
import { anlaesse } from "@/lib/stage/bild-publikum";

/** Neonlicht, in jeder Zeile derselbe Text; `von`/`bis` (ms) grenzen ihn ein, sonst steht dort nichts Bildhaftes */
const lied = (text: string, von = 0, bis = Infinity): SongStatic => {
  const v = fixtures.neonlicht!;
  const lines = v.lyrics!.lines.map((l) => ({
    ...l,
    words: undefined,
    text: l.startMs >= von && l.startMs < bis ? text : "la la la",
  }));
  return { ...v, track: { ...v.track, title: "x" }, show: undefined, lyrics: { ...v.lyrics!, lines } } as SongStatic;
};
const tanz = (s: SongStatic) => planChoreography(s, s.music.bpmHint ?? 120);
const REGEN = lied("Der Regen fällt");
const c = tanz(REGEN);
const schneidet = (a: Einlage, b: { startMs: number; endMs: number }) => a.startMs < b.endMs && a.endMs > b.startMs;

describe("Crew reagiert auf das Wandbild", () => {
  it.each([
    ["Der Regen fällt", "schirm", 4],
    ["Wir liegen am Strand", "brille", 2],
    ["Ein Feuerwerk für dich", "feuerwerk", 2],
    ["Unter tausend Sternen", "sterne", 2],
  ] as const)("„%s“ → %s, %i Takte", (text, art, takte) => {
    const s = lied(text);
    const plan = tanz(s);
    const alle = einlagen(s, plan);
    expect(alle.length).toBeGreaterThan(0);
    expect(alle.length).toBeLessThanOrEqual(3);
    for (const e of alle) {
      expect(e.art).toBe(art);
      expect(e.endMs - e.startMs).toBeCloseTo(takte * plan.barMs);
    }
    expect(einlageName(art)).not.toBe("");
  });

  it("ohne passendes Bild geschieht nichts", () => {
    expect(einlagen(lied("la la la"), c)).toEqual([]);
    expect(einlageName("constructor")).toBe("");
  });

  it("beginnt auf einem Takt des Tanzplans, mit Abstand und nie rund um den großen Einsatz", () => {
    const alle = einlagen(REGEN, c);
    alle.forEach((e, i) => {
      const p = c.phrases.find((x) => e.startMs >= x.startMs && e.endMs <= x.endMs + 1)!;
      expect(["verse", "chorus", "bridge", "instrumental"]).toContain(p.section);
      expect(((e.startMs - p.startMs) / c.barMs) % 1).toBeCloseTo(0);
      for (const k of c.climaxes) expect(schneidet(e, { startMs: k.atMs - c.barMs, endMs: k.atMs + 2 * c.barMs })).toBe(false);
      if (i) expect(e.startMs - alle[i - 1]!.endMs).toBeGreaterThanOrEqual(6 * c.barMs);
    });
  });

  it("weicht Gruppentanz, Laufsteg und Eigenheiten aus", () => {
    const erste = einlagen(REGEN, c)[0]!;
    const { startMs, endMs } = erste;
    const mit: Partial<Choreography>[] = [
      { kreistanz: { startMs, endMs } as Choreography["kreistanz"] },
      { eigenheiten: [{ startMs, endMs }] as Choreography["eigenheiten"] },
      {
        staging: {
          lift: null,
          builds: [],
          drones: null,
          runway: { outStartMs: startMs, outEndMs: startMs + 1, backStartMs: endMs - 1, backEndMs: endMs },
        },
      },
    ];
    for (const m of mit) for (const e of einlagen(REGEN, { ...c, ...m })) expect(schneidet(e, erste)).toBe(false);
  });

  it("blendet die Geste ein und aus und zählt die Schläge", () => {
    const alle = einlagen(REGEN, c);
    const e = alle[0]!;
    expect(einlageAt(alle, e.startMs - 1)).toBeNull();
    expect(einlageAt(alle, e.startMs)).toMatchObject({ art: "schirm", b: 0, amount: 0 });
    const mitte = einlageAt(alle, e.startMs + 2 * c.barMs)!;
    expect(mitte.b).toBeCloseTo(8);
    expect(mitte.amount).toBe(1);
    expect(einlageAt(alle, e.endMs - 1)!.amount).toBeLessThan(0.01);
    expect(einlageAt(alle, e.endMs)).toBeNull();
  });

  it("setzt die Sonnenbrille je Strecke nur einmal auf, auch wenn sie lang ist", () => {
    const s = lied("Wir liegen am Strand");
    const alle = einlagen(s, tanz(s));
    for (const [von, bis] of anlaesse(s).strand)
      expect(alle.filter((e) => e.startMs >= von && e.startMs < bis).length).toBeLessThanOrEqual(1);
  });

  it("die Sonnenbrille kommt mit der Hand, bleibt am Strand auf und steckt danach im Haar", () => {
    const s = lied("Wir liegen am Strand", 0, 40_000);
    const plan = tanz(s);
    const alle = einlagen(s, plan);
    const { strand } = anlaesse(s);
    const [e] = alle;
    const beat = plan.barMs / 4;
    expect(brilleAt(alle, strand, e!.startMs - 1)).toBeNull();
    expect(brilleAt(alle, strand, e!.startMs + beat)).toBeNull();
    expect(brilleAt(alle, strand, e!.startMs + 1.6 * beat)).toBe(0);
    expect(brilleAt(alle, strand, e!.startMs + 4 * beat)).toBe(1);
    const ende = strand[0]![1];
    expect(brilleAt(alle, strand, ende - 1)).toBe(1);
    expect(brilleAt(alle, strand, ende + 1000)).toBe(0);
  });
});
