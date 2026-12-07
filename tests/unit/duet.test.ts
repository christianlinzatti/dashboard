import { describe, expect, it } from "vitest";
import {
  DIALOG_SPREAD,
  DIALOG_TURN,
  duetAt,
  duetPlacement,
  duetPlan,
  duetPositions,
  duetTurn,
  UNISON_SPREAD,
} from "@/lib/dance/duet";
import { lipsyncTracks, mouthAt } from "@/lib/dance/lipsync";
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
      unisons: [],
      pair: ["x", "y"] as [string, string],
    };
    expect(duetAt(long, 6000, beat).handover).toBe(0);
    const st = duetAt(plan, s(96), beat);
    expect(duetTurn("irgendwer", st)).toBe(0);
  });
});

describe("Unisono: gemeinsam gesungene Zeilen", () => {
  it("Gruppenzeile (v1000): beide Schulter an Schulter in der Mitte, nach vorn statt einander zugewandt", () => {
    // letzte Refrainzeile 136,5–141 s singen Mira und Kai gemeinsam
    expect(plan.unisons).toEqual([{ startMs: s(136.5), endMs: s(141) }]);
    const st = duetAt(plan, s(138), beat);
    expect(st).toMatchObject({ unison: 1, a: "demo-mira", b: "demo-kai" });
    expect(duetTurn("demo-mira", st)).toBe(0);
    expect(duetPlacement(st)).toEqual({ w: 1, spread: UNISON_SPREAD });
    // vorher Wechselgesang: mit Abstand, zueinander gedreht – weicher Übergang in einem Schlag
    const before = duetAt(plan, s(134), beat);
    expect(before.unison ?? 0).toBe(0);
    expect(duetTurn("demo-mira", before)).toBeCloseTo(DIALOG_TURN, 6);
    expect(duetPlacement(before).spread).toBe(DIALOG_SPREAD);
    const into = duetAt(plan, s(136.5) - beat / 2, beat).unison!;
    expect(into).toBeGreaterThan(0);
    expect(into).toBeLessThan(1);
    // danach wieder auseinander
    expect(duetAt(plan, s(141) + 3 * beat, beat).unison ?? 0).toBe(0);
  });

  it("Gruppenzeile: beide Münder singen voll mit", () => {
    const tracks = lipsyncTracks(song, (id) => id);
    const at = s(137.2);
    const mira = mouthAt(tracks.get("demo-mira"), at).open;
    const kai = mouthAt(tracks.get("demo-kai"), at).open;
    expect(mira).toBeGreaterThan(0.1);
    expect(kai).toBeCloseTo(mira, 6);
  });

  it("Ohne Markierung: zwei Sänger zur selben Zeit gelten als Unisono, knappe Überschneidung nicht", () => {
    const lyrics = song.lyrics!;
    const at = (a: number, b: number, agent: string) => ({ startMs: s(a), endMs: s(b), text: "x", agent });
    const withLines = (lines: ReturnType<typeof at>[]) =>
      duetPlan({ ...song, lyrics: { ...lyrics, together: undefined, lines } })!;
    const same = withLines([at(10, 13, "v1"), at(14, 17, "v2"), at(20, 24, "v1"), at(20.2, 24, "v2")]);
    expect(same.unisons).toEqual([{ startMs: s(20), endMs: s(24) }]);
    // gleichzeitig gesungen ist kein Wechselgesang: der Dialog endet vor der gemeinsamen Zeile
    expect(same.dialogs.every((d) => d.endMs <= s(20))).toBe(true);
    // nur angeschnitten (Sänger setzt etwas zu früh ein): kein Unisono
    expect(withLines([at(10, 13, "v1"), at(12.6, 16, "v2")]).unisons).toEqual([]);
  });
});
