import { describe, expect, it } from "vitest";
import { layersAt } from "@/lib/dance/evaluate";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { crowdAt } from "@/lib/stage/crowd";
import type { SectionKind } from "@/lib/song-context/schema";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import {
  planStromausfall,
  STROMAUSFALL_CHANCE,
  STROMAUSFALL_MAX_BARS,
  STROMAUSFALL_VEIL,
  stromausfallAt,
} from "@/lib/stage/stromausfall";

const song = fixtures.neonlicht!;
const neon = planChoreography(song, 124);
const forced = planChoreography(song, 124, { stromausfall: true });
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };
const lines = { lines: [{ startMs: 0, endMs: 1e9 }] };

describe("Stromausfall (lib/stage/stromausfall.ts)", () => {
  it("Demos (Opener) bleiben verschont; erzwungen ändert sich sonst nichts am Plan", () => {
    expect(neon.stromausfall).toBeUndefined();
    expect(planChoreography(fixtures.instrumental!, 132).stromausfall).toBeUndefined();
    const { stromausfall, ...rest } = forced;
    expect(stromausfall).toBeDefined();
    // (die Zuschauergruppen in derselben Strophe weichen ihm aus)
    expect({ ...rest, gruppen: undefined }).toEqual({ ...neon, gruppen: undefined });
  });

  it("in der zweiten Strophe bis zum Refrain-Einsatz, auf dem Takt, höchstens acht Takte", () => {
    const s = forced.stromausfall!;
    const verses = forced.phrases.filter((p) => p.section === "verse");
    const chorus = forced.phrases.find((p) => p.startMs === s.endMs);
    expect(chorus?.section).toBe("chorus");
    const inVerse = forced.phrases.find((p) => p.startMs <= s.startMs && p.endMs > s.startMs)!;
    expect(inVerse.section).toBe("verse");
    // nicht in der ersten Strophe
    expect(s.startMs).toBeGreaterThan(verses[0]!.startMs + forced.barMs);
    expect(forced.phrases.some((p) => p.section === "chorus" && p.endMs <= s.startMs)).toBe(true);
    expect(s.endMs - s.startMs).toBeLessThanOrEqual(STROMAUSFALL_MAX_BARS * forced.barMs + 1);
    expect(Math.abs(((s.startMs - inVerse.startMs) / forced.barMs) % 1)).toBeLessThan(1e-6);
  });

  it("nur Mitte des Abends, selten, mit Gesang und Refrain danach", () => {
    type P = { section: SectionKind; startMs: number; endMs: number };
    const ph: P[] = [
      { section: "verse" as const, startMs: 0, endMs: 8000 },
      { section: "chorus" as const, startMs: 8000, endMs: 16000 },
      { section: "verse" as const, startMs: 16000, endMs: 32000 },
      { section: "chorus" as const, startMs: 32000, endMs: 40000 },
    ];
    const ok = { phase: "steigerung" as const, roll: 0 };
    expect(planStromausfall(ph, 2000, lines, ok)).toEqual({ startMs: 24000, endMs: 32000 });
    expect(planStromausfall(ph, 2000, lines, { ...ok, phase: "auftakt" })).toBeNull();
    expect(planStromausfall(ph, 2000, lines, { ...ok, phase: "zugabe" })).toBeNull();
    expect(planStromausfall(ph, 2000, lines, { ...ok, roll: STROMAUSFALL_CHANCE })).toBeNull();
    // ohne Gesang im Ausfall
    expect(planStromausfall(ph, 2000, { lines: [{ startMs: 0, endMs: 5000 }] }, ok)).toBeNull();
    // Bridge statt Refrain danach
    expect(planStromausfall(ph.with(3, { ...ph[3]!, section: "bridge" }), 2000, lines, ok)).toBeNull();
    // Vorrefrain dazwischen: dunkel bis zum Refrain
    const pre: P[] = [...ph.slice(0, 3), { section: "prechorus", startMs: 32000, endMs: 36000 }, { ...ph[3]!, startMs: 36000 }];
    expect(planStromausfall(pre, 2000, lines, ok)).toEqual({ startMs: 24000, endMs: 36000 });
  });

  it("Bühne dunkel (nach kurzem Flackern), Menge mit Handys, Tänzer ruhen; zum Refrain ein Blitz", () => {
    const s = forced.stromausfall!;
    const mid = (s.startMs + s.endMs) / 2;
    const lfOut = lightsAt(song, forced, 6, { ...base, t: mid });
    const lfOn = lightsAt(song, neon, 6, { ...base, t: mid });
    expect(lfOut.heads.every((h) => h.intensity === 0)).toBe(true);
    expect(lfOut.wall.level).toBe(0);
    expect(lfOut.lasers.on).toBe(false);
    expect(lfOut.blackout).toBeGreaterThanOrEqual(STROMAUSFALL_VEIL);
    expect(lfOn.wall.level).toBeGreaterThan(0);
    // Flackern im ersten Schlag
    const flick = [0.1, 0.2, 0.35, 0.48, 0.7].map((u) => stromausfallAt(forced, s.startMs + u * forced.beatMs)!.off);
    expect(flick).toEqual([1, 0, 1, 0, 1]);
    // Publikum: Handys hoch, Armbänder aus
    const crowd = crowdAt(forced, mid);
    expect(crowd.phones).toBeGreaterThan(0.8);
    expect(crowd.bands).toBe(0);
    // Tänzer: nur noch Ruhehaltung, zum Einsatz wieder im Tanz
    const id = forced.order[0]!;
    expect(layersAt(forced, id, mid).find((l) => l.clip === IDLE_CLIP)?.weight).toBe(1);
    expect(layersAt(forced, id, s.endMs + 10).some((l) => l.clip === IDLE_CLIP && l.weight > 0)).toBe(false);
    // Rückkehr: Blitz der Strahler (auch Signal für den Jubel)
    const back = lightsAt(song, forced, 6, { ...base, t: s.endMs + 20 });
    expect(back.surge).toBeGreaterThan(0.9);
    expect(back.blinders).toBeGreaterThan(0.9);
    expect(lightsAt(song, forced, 6, { ...base, t: s.endMs + 3 * forced.beatMs }).surge).toBeUndefined();
  });
});
