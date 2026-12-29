import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SectionKind } from "@/lib/song-context/basis";
import {
  GAST_CHANCE,
  GAST_FALLBACK,
  GAST_FROM_X,
  GAST_OFFSET,
  gastAt,
  gastFor,
  gastSpot,
  gastLaserAt,
  planGast,
} from "@/lib/stage/gastauftritt";
import { lightsAt, type LightInput } from "@/lib/stage/lights";

const song = fixtures.funkenflug!;
const bpm = song.music.bpmHint ?? 120;
const plain = planChoreography(song, bpm);
const forced = planChoreography(song, bpm, { gast: true });
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

describe("Gastauftritt (lib/stage/gastauftritt.ts)", () => {
  it("Demos (Opener) ohne; erzwungen ändert sich sonst nichts am Plan", () => {
    expect(plain.gast).toBeUndefined();
    expect(planChoreography(fixtures.neonlicht!, 124).gast).toBeUndefined();
    // der Circle Pit weicht ihm aus, sonst bleibt alles gleich
    const { gast, pits: _, ...rest } = forced;
    const { pits: __, ...ohne } = plain;
    expect(gast).toBeDefined();
    expect(rest).toEqual(ohne);
  });

  it("kommt im Takt vor dem letzten Refrain, geht nach ihm – vor dem Abgang der Band", () => {
    const g = forced.gast!;
    const lastChorus = forced.phrases.findLast((p) => p.section === "chorus")!;
    expect(g.offMs).toBe(lastChorus.endMs);
    expect(forced.phrases.find((p) => p.startMs === g.onMs)?.section).toBe("chorus");
    expect(g.onMs - g.inMs).toBeCloseTo(forced.barMs);
    expect(g.outMs).toBeLessThanOrEqual(song.track.durationMs - 3 * forced.barMs);
    expect(gastAt(g, g.inMs - 1)).toBeNull();
    expect(gastAt(g, (g.onMs + g.offMs) / 2)).toEqual({ phase: "da", u: 1 });
    expect(gastAt(g, g.outMs)).toBeNull();
  });

  it("nur Steigerung/Höhepunkt, selten, nicht bei Feature-Songs", () => {
    type P = { section: SectionKind; startMs: number; endMs: number };
    const ph: P[] = [
      { section: "verse", startMs: 0, endMs: 16000 },
      { section: "chorus", startMs: 16000, endMs: 32000 },
      { section: "outro", startMs: 32000, endMs: 48000 },
    ];
    const ok = { phase: "steigerung" as const, roll: 0, feature: false };
    expect(planGast(ph, 2000, 48000, ok)).toEqual({ inMs: 14000, onMs: 16000, offMs: 32000, outMs: 34000 });
    expect(planGast(ph, 2000, 48000, { ...ok, phase: "auftakt" })).toBeNull();
    expect(planGast(ph, 2000, 48000, { ...ok, roll: GAST_CHANCE })).toBeNull();
    expect(planGast(ph, 2000, 48000, { ...ok, feature: true })).toBeNull();
    // Refrain bis zum Schluss: kein Platz vor dem Abgang
    expect(planGast(ph.slice(0, 2), 2000, 32000, ok)).toBeNull();
  });

  it("Gast: zuerst „Neu für dich“, dann ähnliche Künstler, nie aus dem Song selbst; sonst Special Guest", () => {
    const taken = new Set(song.cast.map((c) => c.avatarId));
    expect(gastFor(song, taken).name).toBe(GAST_FALLBACK);
    const own = song.artists[0]!.name;
    const withData = {
      ...song,
      discover: [{ name: own }],
      user: { artists: {}, ...song.user, similar: ["Nachbarin", "Zweiter"] },
    };
    const who = gastFor(withData, taken);
    expect(who.name).toBe("Nachbarin");
    expect(taken.has(who.avatarId)).toBe(false);
  });

  it("Weg: von rechts an den Platz neben dem Lead, dort zum Publikum", () => {
    const lead: [number, number] = [0, 0.5];
    const start = gastSpot({ phase: "kommt", u: 0 }, lead, 0);
    expect(start.pos[0]).toBeCloseTo(GAST_FROM_X);
    expect(start.walking).toBe(true);
    const there = gastSpot({ phase: "da", u: 1 }, lead, 0);
    expect(there.pos).toEqual([GAST_OFFSET[0], 0.5 + GAST_OFFSET[1]]);
    expect(there.heading).toBe(0);
    expect(gastSpot({ phase: "kommt", u: 0.999 }, lead, 0).heading).toBeCloseTo(0, 1);
    expect(gastSpot({ phase: "geht", u: 1 }, lead, 0).pos[0]).toBeCloseTo(GAST_FROM_X);
  });

  it("Laser schreiben den Namen zum Einsatz, Blitz der Strahler", () => {
    const g = forced.gast!;
    expect(gastLaserAt(plain, g.onMs)).toBeNull();
    expect(gastLaserAt(forced, g.inMs - 1)).toBeNull();
    expect(gastLaserAt(forced, (g.inMs + g.onMs) / 2)).toMatchObject({ text: "gast", level: 1 });
    expect(gastLaserAt(forced, g.onMs + 10)).toMatchObject({ draw: 1, level: 1 });
    expect(gastLaserAt(forced, g.onMs + forced.barMs + 2 * forced.beatMs)).toBeNull();
    expect(lightsAt(song, forced, 6, { ...base, t: g.onMs + 20 }).surge).toBeGreaterThan(0.9);
  });
});
