import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { micCheckSyllables, vorspannChantSyllables } from "@/lib/live/crowd-sound";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { encoreFistAt } from "@/lib/stage/name-calls";
import { EINRICHTEN_MAX_BARS, einrichtenAt, headOnAt, headRank, planEinrichten, RIG_LIFT } from "@/lib/stage/einrichten";
import { chantName, micCheckOf, roadieAt, ROADIE_FROM_X, ROADIE_MIC, vorspannChant } from "@/lib/stage/vorspann-show";

const neon = planChoreography(fixtures.neonlicht!, 124);
const instr = planChoreography(fixtures.instrumental!, 132);
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

describe("Vorspann: Roadie und Sprechchor (lib/stage/vorspann-show.ts)", () => {
  it("Sprechchor: Künstlername im Takt bis zum Dunkel, Schlag 4 frei; ohne Roadie ab dem zweiten Takt", () => {
    const v = neon.vorspann!;
    const chant = vorspannChant(neon, chantName(fixtures.neonlicht!));
    expect(chant.map((s) => s.text)).toEqual(["Mi", "ra"]);
    expect(chant[0]!.atMs).toBeCloseTo(neon.barMs);
    expect(chant[1]!.atMs - chant[0]!.atMs).toBeCloseTo(neon.beatMs);
    expect(chant.at(-1)!.last).toBe(true);
    for (const s of chant) expect(s.atMs + s.durMs).toBeLessThan(v.dunkelMs);
    // Fäuste auf die Silben
    expect(encoreFistAt(chant, chant[0]!.atMs + 10).punch).toBeGreaterThan(0.9);
    // kein Warten (Kurzfassung) oder kein Name: kein Chor
    expect(vorspannChant({ ...neon, vorspann: { dunkelMs: 0, einsatzMs: neon.barMs } }, "Mira")).toEqual([]);
    expect(vorspannChant(neon, "")).toEqual([]);
  });

  it("Roadie nur bei genug Zeit: hin zur Mitte, Mikrofon prüfen, ab – vor dem Dunkel weg", () => {
    expect(micCheckOf(neon)).toBeNull();
    expect(roadieAt(neon, 1000)).toBeNull();
    const check = micCheckOf(instr)!;
    expect(check.words.map((w) => w.text)).toEqual(["Check", "eins", "zwei"]);
    expect(check.taps).toHaveLength(2);
    const v = instr.vorspann!;
    const start = roadieAt(instr, 0)!;
    expect(start.x).toBeCloseTo(ROADIE_FROM_X);
    expect(start.phase).toBe("hin");
    const at = roadieAt(instr, check.words[0]!.atMs + 10)!;
    expect(at.phase).toBe("pruefen");
    expect([at.x, at.z]).toEqual([...ROADIE_MIC]);
    expect(at.mic).toBeGreaterThan(0.9);
    expect(roadieAt(instr, check.taps[0]! + 5)!.tap).toBeGreaterThan(0.9);
    expect(roadieAt(instr, check.thumbMs + 300)!.thumb).toBeGreaterThan(0.9);
    // während die Menge zu rufen beginnt, geht er ab – im letzten Takt vor dem Dunkel ist die Bühne leer
    const chant = vorspannChant(instr, chantName(fixtures.instrumental!));
    expect(chant[0]!.atMs).toBeGreaterThanOrEqual(check.words.at(-1)!.atMs + check.words.at(-1)!.durMs);
    expect(roadieAt(instr, chant[0]!.atMs + 100)!.phase).toBe("zurueck");
    expect(roadieAt(instr, v.dunkelMs - instr.barMs + 1)).toBeNull();
    // er geht, statt zu rennen
    const dist = Math.abs(ROADIE_MIC[0] - ROADIE_FROM_X);
    expect(dist / (check.taps[0]! / 1000)).toBeLessThan(3.5);
  });

  it("Ton: Chor wird mit jedem Ruf voller, der Roadie spricht allein; Vergangenes fällt weg", () => {
    const chant = vorspannChant(instr, "Mira Sol");
    const syl = vorspannChantSyllables(chant, 0);
    expect(syl).toHaveLength(chant.length);
    expect(syl.at(-1)!.voices!).toBeGreaterThan(syl[0]!.voices!);
    expect(vorspannChantSyllables(chant, chant[2]!.atMs)).toHaveLength(chant.length - 2);
    const words = micCheckSyllables(micCheckOf(instr), 0);
    expect(words.map((w) => w.voices)).toEqual([1, 1, 1]);
    expect(micCheckSyllables(null, 0)).toEqual([]);
  });
});

describe("Bühnenbild im Intro späterer Songs (lib/stage/einrichten.ts)", () => {
  const later = planChoreography(fixtures.neonlicht!, 124, { phase: "steigerung" });
  const e = later.einrichten!;
  const light = (t: number) => lightsAt(fixtures.neonlicht!, later, 6, { ...base, t, energy: 0.8 });

  it("nur spätere Songs mit Intro, höchstens vier Takte", () => {
    expect(neon.einrichten).toBeUndefined();
    expect(planChoreography(fixtures.neonlicht!, 124, { phase: "zugabe" }).einrichten).toBeUndefined();
    expect(e.endMs / later.barMs).toBeLessThanOrEqual(EINRICHTEN_MAX_BARS);
    expect(planEinrichten("hoehepunkt", 1000, 2000)).toBeNull();
    expect(planEinrichten("durchatmen", undefined, 2000)).toBeNull();
    expect(planEinrichten("durchatmen", 30_000, 2000)).toEqual({ endMs: 8000 });
    expect(einrichtenAt(later, e.endMs)).toBeNull();
  });

  it("Lampen gehen von der Mitte nach außen nacheinander auf den Schlag an", () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => headRank(i, 6))).toEqual([4, 2, 0, 1, 3, 5]);
    const beats = e.endMs / later.beatMs;
    const ons = [0, 1, 2, 3, 4, 5].map((i) => headOnAt(i, 6, beats));
    for (const u of ons) expect((u * beats) % 1).toBeCloseTo(0);
    expect(ons[2]).toBeLessThan(ons[0]!);
  });

  it("Licht: Traverse senkt sich ins Bild, zuerst alles dunkel, am Ende normal", () => {
    const first = light(10);
    expect(first.rig).toBeGreaterThan(RIG_LIFT * 0.9);
    expect(first.heads.every((h) => h.intensity === 0)).toBe(true);
    expect(first.lasers.on).toBe(false);
    const mid = light(e.endMs * 0.6);
    expect(mid.rig).toBeCloseTo(0);
    const lit = mid.heads.filter((h) => h.intensity > 0).length;
    expect(lit).toBeGreaterThan(0);
    expect(lit).toBeLessThan(6);
    // danach wie ohne Aufbau
    const plain = planChoreography(fixtures.neonlicht!, 124, { phase: "steigerung" });
    delete plain.einrichten;
    expect(light(e.endMs + 100)).toEqual(lightsAt(fixtures.neonlicht!, plain, 6, { ...base, t: e.endMs + 100, energy: 0.8 }));
  });
});
