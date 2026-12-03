import { describe, expect, it } from "vitest";
import { accentAt, accentPlan, breakHoldAt } from "@/lib/dance/accents";
import { layersAt } from "@/lib/dance/evaluate";
import { lifeSeed } from "@/lib/dance/life";
import { planChoreography } from "@/lib/dance/plan";
import { clapInviteAt } from "@/lib/dance/reactions";
import { STYLES, styleOf } from "@/lib/dance/style";
import { fixtures } from "@/lib/song-context/fixtures";
import { crowdAt } from "@/lib/stage/crowd";
import { grooveAt } from "@/lib/stage/groove";

const c = planChoreography(fixtures.neonlicht!, 124);
const beat = c.beatMs;

describe("Bewegungsebenen über dem Clip", () => {
  it("Tanzstil je Figur: fest, und über viele Figuren alle Stile vertreten", () => {
    const ids = Array.from({ length: 60 }, (_, i) => `figur-${i}`);
    expect(styleOf(lifeSeed("sol-groove"))).toBe(styleOf(lifeSeed("sol-groove")));
    expect(new Set(ids.map((id) => styleOf(lifeSeed(id)))).size).toBe(4);
  });

  it("Groove nach Stil: lässig wiegt mehr und liegt hinter dem Schlag, präzise federt schärfer", () => {
    const p = c.phrases.find((x) => x.section === "chorus")!;
    const t = Math.ceil(p.startMs / beat) * beat + 4 * beat + beat / 2;
    const lazy = grooveAt(c, t, { style: STYLES.lässig });
    const exact = grooveAt(c, t, { style: STYLES.präzise });
    expect(Math.abs(lazy.sway)).toBeGreaterThan(Math.abs(exact.sway));
    const on = Math.ceil(p.startMs / beat) * beat + 4 * beat + 5;
    expect(grooveAt(c, on, { style: STYLES.präzise }).squash).toBeGreaterThan(grooveAt(c, on, { style: STYLES.lässig }).squash);
  });

  it("Akzent-Grammatik: ein Motiv je Phrase, keine in Intro, Bridge, Outro und Solo", () => {
    c.phrases.forEach((p, i) => {
      const plan = accentPlan(c, i);
      if (["intro", "bridge", "outro"].includes(p.section) || p.moment === "solo" || p.energy < 1) expect(plan).toBeNull();
      expect(accentPlan(c, i)).toEqual(plan);
    });
    expect(c.phrases.some((_, i) => accentPlan(c, i))).toBe(true);
  });

  it("Lead setzt den Akzent, die Crew greift ihn einen Schlag später auf", () => {
    const i = c.phrases.findIndex((_, k) => accentPlan(c, k)?.pattern.includes(1));
    const p = c.phrases[i]!;
    const plan = accentPlan(c, i)!;
    const style = { ...STYLES.präzise, offbeat: false };
    const hit = p.startMs + c.barMs + 1 * beat + 0.25 * beat; // zweiter Takt, Schlag 2
    const lead = accentAt(c, 0, hit, 0.5, style);
    expect(lead?.motif).toBe(plan.motif);
    expect(lead!.amount).toBeGreaterThan(0.5);
    expect(accentAt(c, 1, hit, 0, style)).toBeNull(); // Crew noch nicht
    const crew = accentAt(c, 1, hit + beat, 0, style);
    expect(crew?.motif).toBe(plan.motif);
    // erster Takt der Phrase: keine Akzente (nur jeder zweite Takt)
    expect(accentAt(c, 0, p.startMs + beat + 0.25 * beat, 0.5, style)).toBeNull();
  });

  it("mit Mikrofon löst die gehörte Snare den Akzent aus", () => {
    const i = c.phrases.findIndex((_, k) => accentPlan(c, k));
    const p = c.phrases[i]!;
    const snare = p.startMs + 0.3 * beat; // erster Takt (ohne Snare: kein Akzent)
    expect(accentAt(c, 0, snare + 0.2 * beat, 0.5, STYLES.präzise, snare)?.amount).toBeGreaterThan(0.5);
    expect(accentAt(c, 1, snare + 1.3 * beat, 0, STYLES.präzise, snare)?.amount).toBeGreaterThan(0.5);
  });

  it("vor dem großen Einsatz halten alle inne: Tanzzeit steht im Blackout-Takt", () => {
    const k = c.climaxes.find((x) => x.countdown)!;
    expect(k).toBeDefined();
    const a = k.atMs - c.barMs + 2 * beat;
    const b = k.atMs - c.barMs + 3 * beat;
    expect(breakHoldAt(c, a)).toBe(1);
    expect(breakHoldAt(c, k.atMs + 10)).toBe(0);
    const id = c.order[0]!;
    expect(layersAt(c, id, a)[0]!.time).toBeCloseTo(layersAt(c, id, b)[0]!.time, 6);
  });

  it("Publikum als Partner: der Lead fordert zum Klatschen auf, das Publikum steigt zwei Schläge später ein", () => {
    const t = Array.from({ length: 4000 }, (_, k) => k * 50).find((x) => clapInviteAt(c, x) > 0.99)!;
    expect(t).toBeDefined();
    const before = crowdAt(c, t - 2 * beat);
    const later = crowdAt(c, t + 2 * beat);
    expect(later.clap).toBeGreaterThan(0.9);
    expect(later.clap).toBeGreaterThanOrEqual(before.clap);
  });
});
