import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { lightsAt } from "@/lib/stage/lights";
import {
  leitmotivAt,
  leitmotivForm,
  leitmotivFormen,
  leitmotivGesteAt,
  leitmotivGesten,
  leitmotivHandPunkt,
  leitmotivIndex,
  leitmotivRadius,
  leitmotivStrecken,
} from "@/lib/stage/leitmotiv";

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

describe("Leitmotiv im Licht und in der Crew", () => {
  const base = { anchorMs: 0, dropMs: null, energy: 0.6, micActive: false, strobeAllowed: true };

  it("Umriss: Spitze oben bei 1, Kreis überall 1, Stern innen enger", () => {
    for (const f of leitmotivFormen) expect(leitmotivRadius(f, Math.PI / 2)).toBeCloseTo(1, 5);
    expect(leitmotivRadius("kreis", 1.234)).toBe(1);
    expect(leitmotivRadius("stern", Math.PI / 2 + Math.PI / 5)).toBeCloseTo(0.45, 5);
  });

  it("Gobo: im Refrain jede zweite Lampe mit der Form, im Finale alle, in der Strophe keine", () => {
    const c = plans.neonlicht!;
    const gobos = (t: number) => lightsAt(fixtures.neonlicht!, c, 6, { ...base, t }).heads.map((h) => h.gobo);
    const refrain = gobos(50_000);
    expect(refrain.filter((g) => g === 4)).toHaveLength(3);
    expect(gobos(130_000).every((g) => g === 4)).toBe(true);
    expect(gobos(30_000)).not.toContain(4);
    const h = lightsAt(fixtures.neonlicht!, c, 6, { ...base, t: 50_000 }).heads.find((x) => x.gobo === 4)!;
    expect(h.goboForm).toBe(leitmotivIndex(leitmotivForm(c.trackKey)));
  });

  it("Handgeste im dritten Takt jeder Entfaltung und Verwandlung, nach dem Jubel", () => {
    const c = plans.neonlicht!;
    const g = leitmotivGesten(c);
    expect(g.map((x) => x.stufe)).toEqual([1, 1, 2]);
    expect(g[0]!.atMs).toBeCloseTo(40_000 + 2 * c.barMs, 0);
    expect(leitmotivGesteAt(c, g, g[0]!.atMs - 1)).toBeNull();
    expect(leitmotivGesteAt(c, g, g[0]!.atMs + c.barMs / 2)).toMatchObject({ stufe: 1, amount: 1 });
  });

  it("Hände: oben an der Spitze los, unten in der Mitte zusammen", () => {
    for (const f of leitmotivFormen) {
      const [x0, y0] = leitmotivHandPunkt(f, 0.1);
      expect(x0).toBeCloseTo(0, 5);
      expect(y0).toBeCloseTo(1, 5);
      const [x1, y1] = leitmotivHandPunkt(f, 0.95);
      expect(x1).toBeCloseTo(0, 5);
      expect(y1).toBeLessThan(0);
    }
  });
});
