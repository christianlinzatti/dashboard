import { describe, expect, it } from "vitest";
import { DIALOG_SPREAD, DIALOG_TURN, duetAt, duetPlan, duetPositions, duetTurn } from "@/lib/dance/duet";
import { fixtures } from "@/lib/song-context/fixtures";

const song = fixtures.neonlicht!;
const plan = duetPlan(song)!;
const beat = 60_000 / 124;
const s = (sec: number) => sec * 1000;

describe("Duett-Dialog bei Feature-Songs", () => {
  it("nur bei Features mit zwei Sängern", () => {
    expect(plan).not.toBeNull();
    expect(duetPlan({ ...song, track: { ...song.track, isFeature: false } })).toBeNull();
    const solo = { ...song.lyrics!, lines: song.lyrics!.lines.map((l) => ({ ...l, agent: "v1" })) };
    expect(duetPlan({ ...song, lyrics: solo })).toBeNull();
  });

  it("Dialog dort, wo sich die Sänger Zeile um Zeile abwechseln – nicht bei langen Strophen eines Sängers", () => {
    // zweiter Refrain (88,5–104,5 s): Mira und Kai im Wechsel; die Strophen davor singt jeder allein
    const chorus = plan.dialogs.find((d) => d.startMs <= s(88.5) && d.endMs >= s(104.5));
    expect(chorus).toMatchObject({ a: "demo-mira", b: "demo-kai" });
    expect(duetAt(plan, s(70), beat).dialog).toBe(0);
    expect(duetAt(plan, s(96), beat)).toMatchObject({ dialog: 1, a: "demo-mira", b: "demo-kai" });
    // weich hinein und heraus
    const into = duetAt(plan, s(88.5) - beat, beat).dialog;
    expect(into).toBeGreaterThan(0);
    expect(into).toBeLessThan(1);
  });

  it("Übergabe: beim Sängerwechsel reicht der Bisherige an den Nächsten weiter", () => {
    // 92,5 s: Kai übernimmt von Mira
    const at = duetAt(plan, s(92.5), beat);
    expect(at).toMatchObject({ from: "demo-mira", to: "demo-kai" });
    expect(at.handover).toBeCloseTo(1, 5);
    expect(duetAt(plan, s(92.5) + 2 * beat, beat).handover).toBe(0);
    // Wechsel mit 4 s Pause (Refrainende 56,5 s → Kai 60,5 s) zählt gerade noch als Übergabe
    expect(duetAt(plan, s(60.5), beat).from).toBe("demo-mira");
    // gleich gerechnet, egal wie oft
    expect(duetAt(plan, s(96.3), beat)).toEqual(duetAt(plan, s(96.3), beat));
  });

  it("Plätze und Drehung: beide vorn links und rechts vom Lead-Platz, zueinander gedreht", () => {
    const pos = { mira: [0.4, 0.2] as [number, number], kai: [2, -1] as [number, number], crew: [-2, -1] as [number, number] };
    const lead: [number, number] = [0, 0.5];
    const full = duetPositions(pos, lead, "mira", "kai", 1);
    expect(full.mira![0]).toBeCloseTo(-DIALOG_SPREAD, 9);
    expect(full.mira![1]).toBeCloseTo(0.5, 9);
    expect(full.kai![0]).toBeCloseTo(DIALOG_SPREAD, 9);
    expect(full.kai![1]).toBeCloseTo(0.5, 9);
    expect(full.crew).toEqual(pos.crew);
    expect(duetPositions(pos, lead, "mira", "kai", 0)).toBe(pos);
    const half = duetPositions(pos, lead, "mira", "kai", 0.5);
    expect(half.kai![0]).toBeCloseTo((2 + DIALOG_SPREAD) / 2, 6);
    const st = { dialog: 1, a: "mira", b: "kai", handover: 0 };
    expect(duetTurn("mira", st)).toBe(DIALOG_TURN);
    expect(duetTurn("kai", st)).toBe(-DIALOG_TURN);
    expect(duetTurn("crew", st)).toBe(0);
  });

  it("Randfälle: ohne Duett nichts, lange Pause ohne Übergabe, Crew bleibt unberührt", () => {
    expect(duetAt(null, s(96), beat)).toEqual({ dialog: 0, handover: 0 });
    const long = {
      lines: [
        { startMs: 0, endMs: 1000, singer: "x" },
        { startMs: 6000, endMs: 7000, singer: "y" },
      ],
      dialogs: [],
    };
    expect(duetAt(long, 6000, beat).handover).toBe(0);
    const st = duetAt(plan, s(96), beat);
    expect(duetTurn("irgendwer", st)).toBe(0);
  });
});
