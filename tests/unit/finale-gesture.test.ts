import { describe, expect, it } from "vitest";
import {
  BAND_PICK_UP,
  BAND_PUT_DOWN,
  bandReturnAt,
  bandReturnSteps,
  bandSaluteAt,
  curtainRaiseAt,
  ENCORE_BAND_BARS,
  holdMax,
  holdOf,
  pickUpHands,
  bandMove,
  CURTAIN_BAND_BARS,
  CURTAIN_SPACING,
  curtainCallAt,
  FINALE_HALF_GAP,
  FINALE_KINDS,
  FINALE_ROW_SPACING,
  FINALE_ROW_SWAY,
  rowNeighbours,
  finaleAt,
  finaleHeading,
  finaleKind,
  finaleMoment,
  finalePair,
  finalePositions,
} from "@/lib/dance/gestures";
import { bowAngleAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { Choreography } from "@/lib/dance/typen";
import { EXIT_BARS } from "@/lib/dance/zeit";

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

  it("die Band legt ab, kommt vom Podest an die Enden der Reihe und fasst mit die Hände", () => {
    const band: Record<string, [number, number]> = { gitarre: [-1.6, -2.15], drums: [0.75, -2.35], bass: [2.3, -2.15] };
    const callB = (t: number) => curtainCallAt(c, t, ["lead", "l", "r"], () => crew, band);
    // bricht vor der Crew auf
    const early = callB(exit - CURTAIN_BAND_BARS * c.barMs + c.beatMs);
    expect(early.bandWalk).toBeGreaterThan(0);
    expect(early.walk).toBe(0);
    expect(callB(exit - CURTAIN_BAND_BARS * c.barMs - 10).bandWalk).toBe(0);
    const s = callB(exit + 10);
    expect(s.bandWalk).toBe(1);
    // Reihe: Gitarre links außen, dann Crew, dann Schlagzeug und Bass rechts; um die Mitte der Crew
    const xs = ["gitarre", "l", "lead", "r", "drums", "bass"].map((id) => s.targets[id]![0]);
    xs.forEach((x, i) => i && expect(x - xs[i - 1]!).toBeCloseTo(CURTAIN_SPACING, 9));
    expect(s.targets.gitarre![1]).toBeCloseTo(s.targets.lead![1], 9);
    const bow = callB(end - c.barMs / 2);
    expect(bow.hands.gitarre!.partners).toEqual(["l"]);
    expect(bow.hands.r!.partners).toEqual(["lead", "drums"]);
    expect(bow.hands.bass!.partners).toEqual(["drums"]);
    expect(s.order).toEqual(["gitarre", "l", "lead", "r", "drums", "bass"]);
    // Abholen: der Crew-Nachbar fasst den Musiker auf dem Weg, sobald sie sich nahe sind – nur Crew mit Band
    const ids = new Set(Object.keys(band));
    const walking = callB(exit - c.barMs / 2);
    const near: Record<string, [number, number]> = {
      gitarre: [-1.5, 0],
      l: [-0.7, 0],
      lead: [0, 0.5],
      r: [3, 0],
      drums: [6, 0],
      bass: [6.8, 0],
    };
    const held = pickUpHands(walking, ids, near);
    expect(holdOf(held.gitarre!, "l")).toBe(1);
    expect(holdOf(held.l!, "gitarre")).toBe(1);
    // weit auseinander: noch nicht gefasst; Band unter sich: nicht
    expect(held.r).toBeUndefined();
    expect(held.drums).toBeUndefined();
    expect(holdMax(held.lead)).toBe(0);
    // noch beim Ablegen: niemand fasst
    expect(pickUpHands(callB(exit - CURTAIN_BAND_BARS * c.barMs + 10), ids, near)).toEqual({});
    // zur Verbeugung behält jeder alle Nachbarn
    const bowHeld = pickUpHands(bow, ids, near);
    expect(bowHeld.r!.partners).toEqual(["lead", "drums"]);
    expect(holdOf(bowHeld.r!, "lead")).toBe(1);
    // erst ablegen, dann gehen
    expect(bandMove(BAND_PUT_DOWN)).toBe(0);
    expect(bandMove(1)).toBe(1);
    // Band zu weit weg: sie bleibt am Platz, die Crew bildet ihre Reihe wie ohne Band
    const far = curtainCallAt(c, exit + 10, ["lead", "l", "r"], () => crew, { weit: [9, -2] });
    expect(far.bandWalk).toBe(0);
    expect(far.targets).toEqual(call(exit + 10).targets);
  });

  it("allein oder zu weit: keine Reihe", () => {
    expect(curtainCallAt(c, end - 100, ["lead"], () => crew).walk).toBe(0);
    expect(curtainCallAt(c, end - 100, ["a", "b"], () => ({ a: [-6, 0], b: [6, 0] })).walk).toBe(0);
  });
});

describe("Zugabe: die Band kommt zurück an die Instrumente", () => {
  it("nur zur Zugabe; erst gehen, dann aufnehmen, nach zwei Takten spielt sie", () => {
    expect(bandReturnAt(c, 0)).toBeNull();
    const encore: Choreography = { ...c, staging: { ...c.staging!, encore: true } };
    expect(bandReturnAt(encore, 0)).toBe(0);
    expect(bandReturnAt(encore, ENCORE_BAND_BARS * c.barMs)).toBe(1);
    expect(bandReturnAt(encore, 99_000)).toBe(1);
    expect(bandReturnSteps(0)).toEqual({ move: 0, pick: 0 });
    expect(bandReturnSteps(1 - BAND_PICK_UP)).toEqual({ move: 1, pick: 0 });
    expect(bandReturnSteps(1)).toEqual({ move: 1, pick: 1 });
    const mid = bandReturnSteps(0.5);
    expect(mid.move).toBeGreaterThan(0.5);
    expect(mid.pick).toBe(0);
  });
});

describe("Abschiedsgruß der Band mit den Instrumenten", () => {
  const end = c.durationMs;
  const exit = end - EXIT_BARS * c.barMs;
  it("vor dem Ablegen einen Takt lang (geht sie mit in die Reihe), sonst im Winken", () => {
    const from = exit - (CURTAIN_BAND_BARS + 1) * c.barMs;
    expect(bandSaluteAt(c, from - 1, true)).toBe(0);
    expect(bandSaluteAt(c, from + c.barMs / 2, true)).toBe(1);
    expect(bandSaluteAt(c, from + c.barMs, true)).toBeCloseTo(0, 9);
    expect(bandSaluteAt(c, from + c.barMs / 2, false)).toBe(0);
    expect(bandSaluteAt(c, exit + c.barMs / 2, false)).toBe(1);
    expect(bandSaluteAt(c, exit + c.barMs / 2, true)).toBe(0);
  });
});

describe("Letzter Schlag: die Reihe reißt die Hände hoch", () => {
  const end = c.durationMs;
  it("nach der Verbeugung hinauf, bis zum Songende oben", () => {
    expect(curtainRaiseAt(c, end - c.beatMs)).toBe(0);
    expect(curtainRaiseAt(c, end - 0.5 * c.beatMs)).toBeCloseTo(0.5, 6);
    expect(curtainRaiseAt(c, end - 0.1 * c.beatMs)).toBe(1);
    expect(curtainRaiseAt(c, end)).toBe(0);
    // die Verbeugung ist dann schon fast wieder aufgerichtet
    expect(bowAngleAt(c, end - 0.5 * c.beatMs)).toBeLessThan(0.15);
  });
});

describe("Finale in Fassungen (Reihe Arm in Arm)", () => {
  const crew: Record<string, [number, number]> = { lead: [0.5, 0.5], feat: [-2, -0.5], a: [1.5, 0], b: [-0.5, 1] };
  const row = (ch: Choreography, t: number, p = crew) => finaleAt(ch, t, ["lead", "feat"], () => p, ["lead", "feat", "a", "b"]);
  const reihe: Choreography = { ...c, finale: "reihe" };

  it("die ganze Crew Schulter an Schulter um die gemeinsame Mitte, von links nach rechts, alle zum Publikum", () => {
    const s = row(reihe, 144_000)!;
    expect(s.kind).toBe("reihe");
    expect(s.ids).toEqual(["feat", "b", "lead", "a"]);
    const xs = s.ids.map((id) => s.targets[id]![0]);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeCloseTo(FINALE_ROW_SPACING, 9);
    expect(xs.reduce((a, x) => a + x, 0) / xs.length).toBeCloseTo(-0.125, 1);
    expect(Object.values(s.headings)).toEqual([0, 0, 0, 0]);
    expect(rowNeighbours(s, "b")).toEqual({ left: "feat", right: "lead" });
    expect(rowNeighbours(s, "feat")).toEqual({ left: undefined, right: "b" });
    expect(rowNeighbours(at(144_000), "lead")).toEqual({});
  });

  it("wiegt sich in der Pose im Takt zur Seite, sonst steht sie", () => {
    const xAt = (b: number) => row(reihe, 144_000 + b * beat)!.targets.lead![0];
    expect(xAt(0.5) - xAt(1.5)).toBeCloseTo(2 * FINALE_ROW_SWAY, 6);
    expect(row(reihe, 144_000 - 3.9 * beat)!.pose).toBe(0);
    expect(row(reihe, 144_000 - 3.5 * beat)!.targets.lead![0]).toBeCloseTo(xAt(0), 6);
  });

  it("zu weit für die Reihe: das Paar kommt zusammen; ohne Fassung nach Energie", () => {
    const far = { ...crew, a: [6, 0] as [number, number] };
    expect(row(reihe, 144_000, far)!.kind).toBe("ruecken");
    expect(row(c, 144_000)!.kind).toBe("ruecken");
    expect(row({ ...c, finale: "umarmen" }, 144_000)!.kind).toBe("umarmen");
  });

  it("Planer: Opener und Zugabe nach Energie, sonst Reihe oder die passende Fassung des Paars – reihum", () => {
    const song = fixtures.neonlicht!;
    expect(planChoreography(song, 124).finale).toBeUndefined();
    expect(planChoreography(song, 124, { phase: "zugabe" }).finale).toBeUndefined();
    expect(planChoreography(song, 124, { phase: "steigerung", avoidFinales: new Set(["reihe"]) }).finale).toBe("ruecken");
    expect(planChoreography(song, 124, { phase: "steigerung", avoidFinales: new Set(["ruecken"]) }).finale).toBe("reihe");
    expect(FINALE_KINDS).toContain(planChoreography(song, 124, { phase: "steigerung" }).finale);
  });
});
