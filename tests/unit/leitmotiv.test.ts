import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { leitmotivAt, leitmotivForm, leitmotivFormen, leitmotivStrecken } from "@/lib/stage/leitmotiv";

const plans = Object.fromEntries(Object.entries(fixtures).map(([k, f]) => [k, planChoreography(f!, f!.music.bpmHint ?? 120)]));

describe("Leitmotiv je Song", () => {
  it("Form fest aus dem Song, über viele Songs alle Formen", () => {
    expect(leitmotivForm("a")).toBe(leitmotivForm("a"));
    const seen = new Set(Array.from({ length: 60 }, (_, i) => leitmotivForm(`song-${i}`)));
    expect([...seen].sort()).toEqual([...leitmotivFormen].sort());
  });

  it("Keim im Intro, Entfaltung im Refrain, Verwandlung zum Schluss – in dieser Reihenfolge", () => {
    for (const c of Object.values(plans)) {
      const s = leitmotivStrecken(c);
      expect(s.length).toBeGreaterThan(0);
      const stufen = s.map((x) => x.stufe);
      expect([...stufen].sort()).toEqual(stufen);
      expect(stufen.at(-1)).toBe(2);
    }
  });

  it("Neonlicht: drei Refrains – die ersten zwei entfalten, der letzte verwandelt", () => {
    const s = leitmotivStrecken(plans.neonlicht!);
    expect(s.map((x) => x.stufe)).toEqual([0, 1, 1, 2]);
  });

  it("nur ein Refrain: er entfaltet, erst das Outro verwandelt", () => {
    const s = leitmotivStrecken(plans.abendrot!);
    expect(s.map((x) => x.stufe)).toEqual([0, 1, 2]);
  });

  it("ohne Refrain tragen die Instrumentalteile das Motiv", () => {
    const s = leitmotivStrecken(plans.instrumental!);
    expect(s.some((x) => x.stufe === 1)).toBe(true);
  });

  it("wartet im Vorspann auf den Einsatz und blendet über einen Takt ein", () => {
    const c = plans.neonlicht!;
    const einsatz = c.vorspann!.einsatzMs;
    expect(leitmotivAt(c, einsatz - 100)).toBeNull();
    expect(leitmotivAt(c, einsatz + c.barMs / 2)!.amount).toBeCloseTo(0.5, 1);
    expect(leitmotivAt(c, einsatz + c.barMs * 1.5)).toMatchObject({ stufe: 0, amount: 1 });
    // zwischen Intro und erstem Refrain (Strophen): nichts
    expect(leitmotivAt(c, 30_000)).toBeNull();
  });

  it("das Finale steht bis zum Songende", () => {
    const c = plans.neonlicht!;
    expect(leitmotivAt(c, c.durationMs! - 10)).toMatchObject({ stufe: 2, amount: 1 });
  });
});
