import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { layersAt } from "@/lib/dance/evaluate";
import { fixtures } from "@/lib/song-context/fixtures";
import { grooveAt } from "@/lib/stage/groove";
import { clipSize } from "@/lib/dance/clip-wahl";
import { momentFor } from "@/lib/dance/plan-regeln";
import { isHalftime, moveParts } from "@/lib/dance/bewegung";

const r = (v: number) => ({ next: () => v });
const c = planChoreography(fixtures.neonlicht!, 124);
const i = c.phrases.findIndex((p) => p.moment === "kontrast");
const contrast = c.phrases[i]!;
const [lead, ...crew] = c.order;
const beat = c.beatMs;

describe("Kontrast: Lead in vollem Tempo, Crew halb so schnell (KONZEPT Stufe 19, neue Gruppenmuster)", () => {
  it("kommt in Strophe, Vorrefrain und ruhigem Instrumental vor – nie im Refrain", () => {
    expect(momentFor("verse", 1, 1, r(0.7))).toBe("kontrast");
    expect(momentFor("prechorus", 2, 0, r(0.9))).toBe("kontrast");
    expect(momentFor("instrumental", 2, 1, r(0.9))).toBe("kontrast");
    expect(momentFor("instrumental", 3, 1, r(0.9))).not.toBe("kontrast");
    expect(momentFor("chorus", 2, 1, r(0.7))).not.toBe("kontrast");
    expect(contrast).toBeDefined();
    expect(contrast.section).toBe("verse");
  });

  it("Crew auf halber Geschwindigkeit, der Lead nicht – die Phrase zählt nicht als Halftime", () => {
    expect(isHalftime(contrast)).toBe(false);
    for (const { part } of moveParts(contrast.moves[lead!]!, contrast.startMs, contrast.endMs)) expect(part.half).toBeUndefined();
    for (const id of crew)
      for (const { part } of moveParts(contrast.moves[id]!, contrast.startMs, contrast.endMs)) expect(part.half).toBe(true);
    // über zwei Schläge: Lead einen ganzen Clip-Schlag weiter als die Crew
    const t = contrast.startMs + 4 * beat;
    const step = (id: string) => {
      const a = layersAt(c, id, t).at(-1)!;
      const b = layersAt(c, id, t + 2 * beat).at(-1)!;
      expect(a.clip).toBe(b.clip);
      return b.time - a.time;
    };
    expect(step(lead!)).toBeCloseTo(2 * step(crew[0]!), 6);
  });

  it("Groove: Lead federt auf jedem Schlag, die Crew nur auf jedem zweiten", () => {
    const on = Math.ceil(contrast.startMs / (2 * beat)) * 2 * beat + 4 * beat;
    const g = (id: string, at: number) => grooveAt(c, at + 1, { id }).squash;
    expect(g(lead!, on + beat)).toBeCloseTo(g(lead!, on), 6);
    expect(g(crew[0]!, on)).toBeGreaterThan(0);
    expect(g(crew[0]!, on + beat)).toBeLessThan(g(crew[0]!, on) / 2);
  });

  it("danach tanzt die Crew wieder im vollen Tempo", () => {
    const next = c.phrases[i + 1]!;
    if (next.moment !== "kontrast" && !isHalftime(next))
      for (const id of crew)
        for (const { part } of moveParts(next.moves[id]!, next.startMs, next.endMs)) expect(part.half).toBeUndefined();
  });

  it("der Lead nimmt im Kontrast größere Figuren als in freien Strophen", () => {
    const leadSize = (moment: string) => {
      const sizes: number[] = [];
      for (let k = 0; k < 40; k++) {
        const s = planChoreography({ ...fixtures.instrumental!, trackKey: `kontrast-${k}` }, 124);
        for (const p of s.phrases)
          if (p.section === "verse" && p.moment === moment) sizes.push(clipSize(p.moves[s.order[0]!]!.clip));
      }
      return sizes.reduce((a, b) => a + b, 0) / sizes.length;
    };
    expect(leadSize("kontrast")).toBeGreaterThan(leadSize("frei") + 0.1);
  });
});
