import { describe, expect, it } from "vitest";
import { layersAt, shotAt, WALK_CLIP } from "@/lib/dance/evaluate";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SectionKind } from "@/lib/song-context/schema";
import { crowdAt } from "@/lib/stage/crowd";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { BAD_CHANCE, BAD_EDGE, BAD_SURF_Y, carriedAt, planPublikumsbad, publikumsbadAt } from "@/lib/stage/publikumsbad";

const song = fixtures.neonlicht!;
const bpm = song.music.bpmHint ?? 120;
const plain = planChoreography(song, bpm);
const forced = planChoreography(song, bpm, { publikumsbad: true });
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

type P = { section: SectionKind; startMs: number; endMs: number };
const BAR = 2000;
const phrases: P[] = [
  { section: "verse", startMs: 0, endMs: 16_000 },
  { section: "chorus", startMs: 16_000, endMs: 32_000 },
  { section: "bridge", startMs: 32_000, endMs: 40_000 },
  { section: "chorus", startMs: 40_000, endMs: 56_000 },
  { section: "bridge", startMs: 56_000, endMs: 64_000 },
  { section: "bridge", startMs: 64_000, endMs: 72_000 },
  { section: "chorus", startMs: 72_000, endMs: 88_000 },
];

describe("Publikumsbad (lib/stage/publikumsbad.ts)", () => {
  it("Demos (Opener) ohne; erzwungen ändert sich sonst nichts am Plan", () => {
    for (const s of Object.values(fixtures)) expect(planChoreography(s!, s!.music.bpmHint ?? 120).publikumsbad).toBeUndefined();
    const { publikumsbad, ...rest } = forced;
    expect(publikumsbad).toBeDefined();
    expect(rest).toEqual(plain);
  });

  it("nur in Steigerung und Höhepunkt, selten, ohne Feature, in der letzten Bridge, nicht über anderen Momenten", () => {
    const opts = { phase: "hoehepunkt" as const, roll: 0 };
    const b = planPublikumsbad(phrases, BAR, BAR / 4, opts)!;
    // letzte Bridge (zwei Phrasen) bis zum Schlussrefrain
    expect(b.startMs).toBe(56_000);
    expect(b.endMs).toBe(72_000);
    expect(b.edgeMs).toBe(58_000);
    expect(b.landMs).toBe(59_000);
    expect(b.upMs).toBe(70_000);
    expect(b.climbMs).toBe(68_000);
    expect(planPublikumsbad(phrases, BAR, BAR / 4, { ...opts, phase: "auftakt" })).toBeNull();
    expect(planPublikumsbad(phrases, BAR, BAR / 4, { ...opts, roll: BAD_CHANCE })).toBeNull();
    expect(planPublikumsbad(phrases, BAR, BAR / 4, { ...opts, feature: true })).toBeNull();
    expect(planPublikumsbad(phrases, BAR, BAR / 4, { ...opts, busy: [{ startMs: 70_000, endMs: 76_000 }] })).toBeNull();
    expect(planPublikumsbad(phrases, BAR, BAR / 4, { ...opts, busy: [null, { startMs: 32_000, endMs: 36_000 }] })).not.toBeNull();
    // zu kurze Bridge
    expect(planPublikumsbad(phrases.slice(0, 4), BAR, BAR / 4, opts)).toBeNull();
    expect(planPublikumsbad(phrases, BAR, BAR / 4, { roll: 1, feature: true, force: true })).not.toBeNull();
  });

  it("an die Kante, rückwärts hinein, getragen, zurück auf den Platz", () => {
    const b = forced.publikumsbad!;
    const home: [number, number] = [-1, 1];
    expect(publikumsbadAt(b, b.startMs - 1, home)).toBeNull();
    expect(publikumsbadAt(b, b.endMs, home)).toBeNull();
    const start = publikumsbadAt(b, b.startMs, home)!;
    expect(start.pos).toEqual(home);
    expect(start.walked).toBe(0);
    const edge = publikumsbadAt(b, b.edgeMs - 1, home)!;
    expect(edge.pos[0]).toBeCloseTo(BAD_EDGE[0]);
    expect(edge.heading).toBeCloseTo(Math.PI, 1);
    const carried = publikumsbadAt(b, (b.landMs + b.climbMs) / 2, home)!;
    expect(carried.lie).toBe(1);
    expect(carried.y).toBeGreaterThan(BAD_SURF_Y - 0.1);
    expect(carried.pos[1]).toBeGreaterThan(5);
    const end = publikumsbadAt(b, b.endMs - 1, home)!;
    expect(end.pos[0]).toBeCloseTo(home[0], 1);
    expect(end.lie).toBe(0);
    expect(end.heading).toBeCloseTo(0, 1);
  });

  it("Lead geht und liegt, Handkamera, Hände der Menge, Blitz beim Auffangen", () => {
    const b = forced.publikumsbad!;
    const lead = forced.order[0]!;
    const mid = (b.landMs + b.climbMs) / 2;
    expect(layersAt(forced, lead, b.startMs + 500)[0]!.clip).toBe(WALK_CLIP);
    expect(layersAt(forced, lead, mid)).toEqual([{ clip: IDLE_CLIP, time: mid / 1000, weight: 1 }]);
    expect(layersAt(forced, forced.order[1]!, mid)).toEqual(layersAt(plain, forced.order[1]!, mid));
    expect(carriedAt(forced, mid)).toBe(true);
    expect(shotAt(forced, mid)).toBe("handkamera");
    expect(shotAt(forced, b.endMs + 10)).toBe(shotAt(plain, b.endMs + 10));
    expect(crowdAt(forced, mid).hands).toBe(1);
    expect(crowdAt(forced, mid).jump).toBe(0);
    expect(lightsAt(song, forced, 6, { ...base, t: b.landMs + 20 }).surge).toBeGreaterThan(0.9);
  });
});
