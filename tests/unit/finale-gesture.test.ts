import { describe, expect, it } from "vitest";
import {
  CURTAIN_SPACING,
  curtainCallAt,
  FINALE_HALF_GAP,
  finaleAt,
  finaleHeading,
  finaleKind,
  finaleMoment,
  finalePair,
  finalePositions,
} from "@/lib/dance/gestures";
import { EXIT_BARS } from "@/lib/dance/evaluate";
import { planChoreography, type Choreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";

const c = planChoreography(fixtures.neonlicht!, 124);
const beat = c.beatMs;
const pos: Record<string, [number, number]> = { lead: [0.5, 0.5], feat: [-2, -0.5] };
const at = (t: number, ch: Choreography = c) => finaleAt(ch, t, ["lead", "feat"], () => pos);

describe("Gesten: Finale am Ende des letzten Refrains", () => {
  it("Zeitpunkt: Ende des letzten Refrains; energiegeladen Rücken an Rücken, ruhig Umarmung", () => {
    expect(finaleMoment(c)).toBe(144_000);
    expect(finaleKind(c, 144_000)).toBe("ruecken");
    const calm: Choreography = { ...c, phrases: c.phrases.map((p) => ({ ...p, energy: p.energy > 1 ? 1 : p.energy })) };
    expect(finaleKind(calm, 144_000)).toBe("umarmen");
    expect(at(144_000, calm)!.kind).toBe("umarmen");
    expect(finaleMoment({ ...c, phrases: c.phrases.map((p) => ({ ...p, section: "verse" as const })) })).toBeNull();
  });

  it("beide laufen in die Mitte, stehen links und rechts, halten und gehen zurück", () => {
    expect(at(144_000 - 4.1 * beat)).toBeNull();
    const s = at(144_000)!;
    expect(s.ids).toEqual(["feat", "lead"]); // nach x sortiert
    expect(s.walk).toBe(1);
    expect(s.pose).toBe(1);
    expect(s.targets.feat![0]).toBeCloseTo(-0.75 - FINALE_HALF_GAP.ruecken, 9);
    expect(s.targets.lead![0]).toBeCloseTo(-0.75 + FINALE_HALF_GAP.ruecken, 9);
    expect(s.targets.lead![1]).toBeCloseTo(0, 9);
    // Rücken an Rücken: links schaut nach links hinaus, rechts nach rechts
    expect(s.headings.feat!).toBeLessThan(0);
    expect(s.headings.lead!).toBeGreaterThan(0);
    // Pose hält noch nach dem Refrainende, dann zurück
    expect(at(144_000 + 2.5 * beat)!.pose).toBe(1);
    expect(at(144_000 + 4.2 * beat)!.pose).toBe(0);
    expect(at(144_000 + 5 * beat)!.walk).toBeGreaterThan(0);
    expect(at(144_000 + 5 * beat)!.walk).toBeLessThan(1);
    expect(at(144_000 + 6.6 * beat)).toBeNull();
    // Umarmung: einander zugewandt
    const calm: Choreography = { ...c, phrases: c.phrases.map((p) => ({ ...p, energy: 0 as const })) };
    const hug = at(144_000, calm)!;
    expect(hug.headings.feat!).toBeCloseTo(Math.PI / 2, 9);
    expect(hug.headings.lead!).toBeCloseTo(-Math.PI / 2, 9);
  });

  it("Plätze und Blick gleiten weich; ohne Finale unverändert", () => {
    const s = at(144_000 - 2.75 * beat)!;
    expect(s.walk).toBeGreaterThan(0);
    expect(s.walk).toBeLessThan(1);
    const p = finalePositions(pos, s);
    expect(p.lead![0]).toBeLessThan(0.5);
    expect(p.lead![0]).toBeGreaterThan(s.targets.lead![0]);
    expect(finalePositions(pos, null)).toBe(pos);
    expect(finaleHeading("lead", 0.3, null)).toBe(0.3);
    expect(finaleHeading("x", 0.3, at(144_000))).toBe(0.3);
    expect(finaleHeading("lead", 0.3, at(144_000))).toBeCloseTo(at(144_000)!.headings.lead!, 9);
  });

  it("fällt aus bei zu weitem Weg, ohne Paar und wenn es in den Abgang reichte", () => {
    expect(finaleAt(c, 144_000, ["a", "b"], () => ({ a: [-4, 0], b: [4, 0] }))).toBeNull();
    expect(finaleAt(c, 144_000, null, () => pos)).toBeNull();
    expect(at(144_000, { ...c, durationMs: 144_000 + 4 * beat })).toBeNull();
  });

  it("Paar: Duett-Sänger mit Figur, sonst Lead und erster Tänzer", () => {
    const avatarOf = (a: string | undefined) => (a === "mira" ? "m" : a === "kai" ? "k" : undefined);
    expect(finalePair(["m", "x", "k"], ["mira", "kai"], avatarOf)).toEqual(["m", "k"]);
    expect(finalePair(["m", "x"], ["mira", "nobody"], avatarOf)).toEqual(["m", "x"]);
    expect(finalePair(["m", "x"], undefined, avatarOf)).toEqual(["m", "x"]);
    expect(finalePair(["m"], undefined, avatarOf)).toBeNull();
  });
});

describe("Gesten: Verbeugung als Reihe beim Abgang", () => {
  const end = c.durationMs;
  const exit = end - EXIT_BARS * c.barMs;
  const crew: Record<string, [number, number]> = { lead: [0, 0.5], l: [-2, -0.5], r: [2, -0.5] };
  const call = (t: number) => curtainCallAt(c, t, ["lead", "l", "r"], () => crew);

  it("einen Takt vor dem Abgang in die Reihe, Hände erst zur Verbeugung gefasst", () => {
    expect(call(exit - c.barMs - 10).walk).toBe(0);
    const mid = call(exit - c.barMs / 2);
    expect(mid.walk).toBeGreaterThan(0);
    expect(mid.walk).toBeLessThan(1);
    const wave = call(exit + c.barMs / 2);
    expect(wave.walk).toBe(1);
    expect(wave.hands).toEqual({});
    expect(wave.targets.l![0]).toBeCloseTo(-CURTAIN_SPACING, 9);
    expect(wave.targets.r![0]).toBeCloseTo(CURTAIN_SPACING, 9);
    const bow = call(end - c.barMs / 2);
    expect(bow.hands.lead).toEqual({ partners: ["l", "r"], amount: 1 });
    expect(bow.hands.l!.partners).toEqual(["lead"]);
    // nach dem Song nichts mehr
    expect(call(end).walk).toBe(0);
  });

  it("allein oder zu weit: keine Reihe", () => {
    expect(curtainCallAt(c, end - 100, ["lead"], () => crew).walk).toBe(0);
    expect(curtainCallAt(c, end - 100, ["a", "b"], () => ({ a: [-6, 0], b: [6, 0] })).walk).toBe(0);
  });
});
