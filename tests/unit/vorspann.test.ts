import { describe, expect, it } from "vitest";
import { ENTRANCE_BARS, entranceAt, cameraAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { fixtures } from "@/lib/song-context/fixtures";
import { clapRateAt, crowdAt } from "@/lib/stage/crowd";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { effectsThrough, transitionAt } from "@/lib/stage/transition";
import { AUFTRITT_BARS, planVorspann, vorspannAt } from "@/lib/stage/vorspann";
import { zoneAt } from "@/lib/stage/zones";

const song = fixtures.neonlicht!;
const c = planChoreography(song, 124);
const v = c.vorspann!;
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };
const light = (t: number) => lightsAt(song, c, 6, { ...base, t });

describe("Vorspann beim ersten Song (lib/stage/vorspann.ts)", () => {
  it("nur beim Opener: Saallicht und Warten, ein Takt dunkel, Einsatz auf dem Takt – Platz für den Auftritt bleibt", () => {
    expect(AUFTRITT_BARS).toBe(ENTRANCE_BARS);
    expect(v.einsatzMs - v.dunkelMs).toBeCloseTo(c.barMs);
    expect(v.einsatzMs / c.barMs).toBeCloseTo(Math.round(v.einsatzMs / c.barMs));
    const intro = c.phrases.find((p) => p.section !== "intro")!.startMs;
    expect(v.einsatzMs + ENTRANCE_BARS * c.barMs).toBeLessThanOrEqual(intro + 1);
    expect(planChoreography(song, 124, { phase: "steigerung" }).vorspann).toBeUndefined();
  });

  it("Kurzfassung bei kurzen Intros, keiner ohne Platz", () => {
    const bar = 2000;
    expect(planVorspann(12_000, bar)).toEqual({ dunkelMs: 4000, einsatzMs: 6000 });
    // unter 8 s: nur der dunkle Takt
    expect(planVorspann(7_900, 1800)).toEqual({ dunkelMs: 0, einsatzMs: 1800 });
    expect(planVorspann(6_000, bar)).toBeNull();
    // lange Intros: höchstens vier Takte Warten
    expect(planVorspann(40_000, bar)!.dunkelMs).toBe(4 * bar);
  });

  it("die Band ruht bis zum Einsatz; der Auftritt beginnt erst danach", () => {
    const first = c.phrases[0]!;
    expect(first.endMs).toBeCloseTo(v.einsatzMs);
    for (const m of Object.values(first.moves)) expect(m.clip).toBe(IDLE_CLIP);
    const crew = c.order[1]!;
    expect(entranceAt(c, crew, v.einsatzMs - 1)).toBe(0);
    expect(entranceAt(c, crew, v.einsatzMs + ENTRANCE_BARS * c.barMs)).toBe(1);
  });

  it("Licht: Bühne dunkel, Saallicht an, im dunklen Takt Schleier; mit dem Einsatz fährt das Licht hoch", () => {
    const wait = light(v.dunkelMs / 2);
    expect(wait.house).toBe(1);
    expect(wait.heads.every((h) => h.intensity === 0)).toBe(true);
    expect(wait.lasers.on).toBe(false);
    expect(wait.blackout).toBe(0);
    const dark = light(v.dunkelMs + c.barMs / 2);
    expect(dark.house).toBe(0);
    expect(dark.blackout).toBeGreaterThan(0.5);
    expect(light(v.einsatzMs + 2 * c.barMs).house).toBeUndefined();
    expect(transitionAt(c, v.einsatzMs + c.barMs / 2).phase).toBe("einlauf");
    expect(
      effectsThrough([{ kind: "pyro", startMs: 0, durationMs: 1000, intensity: 1, seed: 1, ageMs: 0 }], transitionAt(c, 100)),
    ).toEqual([]);
  });

  it("Publikum: ungeduldig klatschen (zuletzt doppelt so schnell), im Dunkeln kreischen mit Handys", () => {
    const early = crowdAt(c, 200);
    const late = crowdAt(c, v.dunkelMs - c.barMs - 10);
    expect(late.clap).toBeGreaterThan(early.clap);
    expect(clapRateAt(c, 200)).toBe(1);
    expect(clapRateAt(c, v.dunkelMs - c.barMs / 2)).toBe(2);
    const scream = crowdAt(c, v.dunkelMs + c.barMs / 2);
    expect(scream.hands).toBeGreaterThan(0.6);
    expect(scream.phones).toBeGreaterThan(0.7);
    expect(scream.clap).toBe(0);
    expect(vorspannAt(c, v.einsatzMs)).toBeNull();
  });

  it("Kamera schwebt über der Menge und fliegt erst mit dem Einsatz auf die Bühne", () => {
    expect(zoneAt(c, 100)).toBe("publikum");
    const hover = cameraAt(c, v.dunkelMs);
    expect(hover.pos[2]).toBeGreaterThan(15);
    expect(cameraAt(c, v.einsatzMs - 1).pos[2]).toBeCloseTo(hover.pos[2]);
    expect(cameraAt(c, v.einsatzMs + 4 * c.barMs).pos[2]).toBeLessThan(hover.pos[2] - 3);
  });
});
