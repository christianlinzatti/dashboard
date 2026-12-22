import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { ANSCHLUSS_MAX_BARS, ANSCHLUSS_PAUSE_MS, anschlussFor, anschlussWeight, introEndOf } from "@/lib/show/anschluss";
import { anschlussOf } from "@/lib/show/transition";
import { crowdAt } from "@/lib/stage/crowd";
import { FLIESSEND_LIGHT, transitionAt } from "@/lib/stage/transition";

const done = { finished: true } as const;

describe("Übergang zwischen Songs: Art", () => {
  it("ohne vorigen, nicht ausgespielten Song oder nach langer Pause: Umbau", () => {
    expect(anschlussFor(undefined, { mood: "mittel" })).toBeNull();
    expect(anschlussFor({ mood: "mittel" }, { mood: "mittel" })).toBeNull();
    expect(anschlussFor({ ...done, mood: "mittel" }, { mood: "mittel" }, ANSCHLUSS_PAUSE_MS + 1)).toBeNull();
  });

  it("ähnlicher Song: fließend (auch ohne Stimmung und Tempo)", () => {
    expect(anschlussFor({ ...done, mood: "mittel", bpm: 120 }, { mood: "mittel", bpm: 124 })).toBe("fliessend");
    expect(anschlussFor({ ...done }, {})).toBe("fliessend");
    expect(anschlussFor({ ...done, mood: "ruhig" }, { mood: "mittel" })).toBe("fliessend");
  });

  it("deutlich wilder oder schneller: hoch – deutlich ruhiger oder langsamer: runter", () => {
    expect(anschlussFor({ ...done, mood: "ruhig" }, { mood: "energetisch" })).toBe("hoch");
    expect(anschlussFor({ ...done, bpm: 90 }, { bpm: 128 })).toBe("hoch");
    expect(anschlussFor({ ...done, mood: "mittel", bpm: 110 }, { mood: "energetisch", bpm: 125 })).toBe("hoch");
    expect(anschlussFor({ ...done, mood: "energetisch" }, { mood: "ruhig" })).toBe("runter");
    expect(anschlussFor({ ...done, bpm: 140 }, { bpm: 100 })).toBe("runter");
    expect(anschlussFor({ ...done, mood: "mittel", bpm: 120 }, { mood: "ruhig", bpm: 104 })).toBe("runter");
  });

  it("der Speicher gibt den Anschluss nur für genau diesen Song heraus (Umbau und Zugabe sind keiner)", () => {
    expect(anschlussOf({ key: "a", kind: "hoch" }, "a")).toBe("hoch");
    expect(anschlussOf({ key: "a", kind: "hoch" }, "b")).toBeUndefined();
    expect(anschlussOf({ key: "a", kind: "umbau" }, "a")).toBeUndefined();
    expect(anschlussOf({ key: "a", kind: "zugabe" }, "a")).toBeUndefined();
  });
});

describe("Übergang zwischen Songs: auf der Bühne", () => {
  const f = fixtures.abendrot!;
  const plain = planChoreography(f, f.music.bpmHint ?? 120, { phase: "steigerung" });
  const plan = (anschluss: "fliessend" | "runter" | "hoch") =>
    planChoreography(f, f.music.bpmHint ?? 120, { phase: "steigerung", anschluss });

  it("ändert sonst nichts am Plan (verbraucht keinen Zufall)", () => {
    for (const a of ["runter", "hoch"] as const) {
      const { anschluss, ...rest } = plan(a);
      expect(anschluss).toBe(a);
      expect(rest).toEqual(plain);
    }
  });

  it("fließend: kein Aufbau im Intro, das Licht steht schon halb", () => {
    expect(plain.einrichten).toBeDefined();
    const c = plan("fliessend");
    expect(c.einrichten).toBeUndefined();
    expect(transitionAt(c, 0).fadeIn).toBeCloseTo(FLIESSEND_LIGHT);
    expect(transitionAt(plain, 0).fadeIn).toBe(0);
  });

  it("runter: das Licht dimmt über zwei Takte auf", () => {
    const c = plan("runter");
    expect(transitionAt(c, 1.5 * c.barMs).phase).toBe("einlauf");
    expect(transitionAt(c, 1.5 * c.barMs).fadeIn).toBeLessThan(1);
    expect(transitionAt(plain, 1.5 * c.barMs).phase).toBe("spiel");
  });

  it("die Menge trägt den Übergang durchs Intro (höchstens vier Takte), danach wie sonst", () => {
    const hoch = plan("hoch");
    const runter = plan("runter");
    const t = hoch.barMs;
    expect(crowdAt(hoch, t).clap).toBe(1);
    expect(crowdAt(plain, t).clap).toBeLessThan(1);
    expect(crowdAt(runter, t).jump).toBe(0);
    expect(crowdAt(runter, t).phones).toBeGreaterThanOrEqual(0.5);
    const end = Math.min(introEndOf(hoch), ANSCHLUSS_MAX_BARS * hoch.barMs);
    expect(anschlussWeight(hoch, end - 1)).toBe(1);
    expect(anschlussWeight(hoch, end + hoch.barMs)).toBe(0);
    expect(crowdAt(hoch, end + 2 * hoch.barMs)).toEqual(crowdAt(plain, end + 2 * hoch.barMs));
  });
});
