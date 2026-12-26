import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { crowdAt } from "@/lib/stage/crowd";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import {
  AUSKLANG_FASSUNGEN,
  AUSKLANG_SPOT,
  ausklangOf,
  ERSTER_JUMP,
  finaleWhite,
  forcedAusklang,
  refrainArtOf,
} from "@/lib/stage/refrain-gesicht";
import { showArcAt } from "@/lib/stage/show-arc";
import type { Choreography } from "@/lib/dance/typen";

const plan = planChoreography(neonlicht, 124);
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };
const light = (c: Choreography, t: number) => lightsAt(neonlicht, c, 6, { ...base, t });
/** erste Songzeit (ms, in Schritten eines Takts) mit diesem Schritt des Spannungsbogens */
const firstAt = (step: string) => {
  for (let t = 0; t < plan.durationMs; t += plan.barMs / 4) if (showArcAt(plan, t).step === step) return t;
  throw new Error(step);
};

describe("Gesicht des Refrains", () => {
  it("erster, weiterer, letzter Refrain und Zugabe", () => {
    expect(refrainArtOf({ step: "refrain", level: 0.86, chorus: 0 }, false)).toBe("erster");
    expect(refrainArtOf({ step: "refrain", level: 0.9, chorus: 1 }, false)).toBe("weiterer");
    expect(refrainArtOf({ step: "finale", level: 1, chorus: 2 }, false)).toBe("letzter");
    expect(refrainArtOf({ step: "finale", level: 1, chorus: 2 }, true)).toBe("zugabe");
    expect(refrainArtOf({ step: "strophe", level: 0.72, chorus: -1 }, true)).toBeNull();
  });

  it("Licht: erster einfarbig, letzter mit Weißblitz auf der „1“, Zugabe in Gold", () => {
    const first = firstAt("refrain") + 4 * plan.barMs;
    expect(new Set(light(plan, first).heads.map((h) => h.color)).size).toBe(1);
    expect(finaleWhite(0)).toBe(1);
    expect(finaleWhite(0.6)).toBe(0);
    // Finale: auf der „1“ eines Takts heller (näher an Weiß) als auf der „3“
    const fin = firstAt("finale") + 4 * plan.barMs;
    const bar = Math.ceil(fin / plan.barMs) * plan.barMs;
    const sum = (hex: string) => [1, 3, 5].reduce((a, i) => a + parseInt(hex.slice(i, i + 2), 16), 0);
    const lit = light(plan, bar + 10).heads.filter((h) => h.intensity > 0);
    const later = light(plan, bar + 2 * plan.beatMs + 10).heads.filter((h) => h.intensity > 0);
    expect(sum(lit[0]!.color)).toBeGreaterThan(sum(later[0]!.color));
    // Zugabe: dieselbe Stelle in Gold (Rot und Grün kräftig, Blau schwach)
    const encore = { ...plan, staging: { ...plan.staging!, encore: true } };
    const gold = light(encore, bar + 2 * plan.beatMs + 10).heads.find((h) => h.intensity > 0)!.color;
    expect(parseInt(gold.slice(1, 3), 16)).toBeGreaterThan(parseInt(gold.slice(5, 7), 16));
  });

  it("Menge: erster zögernd, letzter alle, Zugabe mit Handys", () => {
    const first = firstAt("refrain") + 4 * plan.barMs;
    // nach dem Mitsing-Moment (dort hält die Menge still und singt)
    const fin = Math.max(firstAt("finale") + 4 * plan.barMs, (plan.singAlong?.endMs ?? 0) + plan.barMs);
    expect(crowdAt(plan, first).jump).toBeLessThanOrEqual(ERSTER_JUMP);
    expect(crowdAt(plan, fin).hands).toBeGreaterThanOrEqual(0.95);
    expect(crowdAt(plan, fin).jump).toBeGreaterThanOrEqual(0.85);
    const encore = { ...plan, staging: { ...plan.staging!, encore: true } };
    expect(crowdAt(encore, fin).phones).toBeGreaterThanOrEqual(0.8);
    expect(crowdAt(plan, fin).phones).toBeLessThan(0.8);
  });

  it("Ausklang in drei Fassungen, fest je Song", () => {
    const seen = new Set(Array.from({ length: 30 }, (_, i) => ausklangOf(`song-${i}`)));
    expect(seen).toEqual(new Set(AUSKLANG_FASSUNGEN));
    expect(ausklangOf("abc")).toBe(ausklangOf("abc"));
    expect(forcedAusklang("?ausklang=glut")).toBe("glut");
    expect(forcedAusklang("?ausklang=x")).toBeNull();
    // Spot: nur die beiden mittleren Lampen, warmweiß
    const spotKey = Array.from({ length: 30 }, (_, i) => `song-${i}`).find((k) => ausklangOf(k) === "spot")!;
    const t = firstAt("ausklang") + 2 * plan.barMs;
    const on = light({ ...plan, trackKey: spotKey }, t).heads.filter((h) => h.intensity > 0);
    expect(on).toHaveLength(2);
    expect(on.every((h) => h.color === AUSKLANG_SPOT)).toBe(true);
  });
});
