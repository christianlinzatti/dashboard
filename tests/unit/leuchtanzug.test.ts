import { describe, expect, it } from "vitest";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SectionKind } from "@/lib/song-context/basis";
import { crowdAt } from "@/lib/stage/crowd";
import {
  forcedLeuchtanzug,
  LEUCHT_BARS,
  LEUCHT_CHANCE,
  LEUCHT_VEIL,
  leuchtDarkAt,
  NEON_BONES,
  NEON_COLORS,
  planLeuchtanzug,
} from "@/lib/stage/leuchtanzug";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { KIT } from "@/lib/stage/musiker/schlagzeug-teile";
import { NEON_DJ, NEON_KEYS, NEON_KIT, neonGuitar, neonRing } from "@/lib/stage/neon-props";

const song = fixtures.neonlicht!;
const neon = planChoreography(song, 124);
const forced = planChoreography(song, 124, { leuchtanzug: true });
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

type P = { section: SectionKind; startMs: number; endMs: number };
const ph: P[] = [
  { section: "verse", startMs: 0, endMs: 8000 },
  { section: "chorus", startMs: 8000, endMs: 16000 },
  { section: "verse", startMs: 16000, endMs: 24000 },
  { section: "chorus", startMs: 24000, endMs: 28000 },
  { section: "chorus", startMs: 28000, endMs: 32000 },
];
const ok = { phase: "steigerung" as const, roll: 0 };

describe("Leuchtanzug (lib/stage/leuchtanzug.ts)", () => {
  it("Demos (Opener) ohne; erzwungen ändert sich sonst nichts am Plan", () => {
    for (const f of Object.values(fixtures)) expect(planChoreography(f, 124).leuchtanzug).toBeUndefined();
    const { leuchtanzug, ...rest } = forced;
    expect(leuchtanzug).toBeDefined();
    expect(rest).toEqual(neon);
  });

  it("die ersten Takte des zweiten Refrains", () => {
    const l = forced.leuchtanzug!;
    const choruses = forced.phrases.filter((p) => p.section === "chorus").map((p) => p.startMs);
    expect(choruses).toContain(l.startMs);
    expect(l.startMs).toBe(88000);
    expect(l.endMs - l.startMs).toBeCloseTo(LEUCHT_BARS * forced.barMs);
  });

  it("nur Steigerung/Höhepunkt, selten, nicht neben anderen Momenten", () => {
    // aufeinanderfolgende Refrain-Phrasen zählen als ein Refrain
    expect(planLeuchtanzug(ph, 2000, ok)).toEqual({ startMs: 24000, endMs: 32000 });
    expect(planLeuchtanzug(ph, 2000, { ...ok, phase: "hoehepunkt" })).not.toBeNull();
    expect(planLeuchtanzug(ph, 2000, { ...ok, phase: "auftakt" })).toBeNull();
    expect(planLeuchtanzug(ph, 2000, { ...ok, phase: "zugabe" })).toBeNull();
    expect(planLeuchtanzug(ph, 2000, { ...ok, roll: LEUCHT_CHANCE })).toBeNull();
    expect(planLeuchtanzug(ph, 2000, { roll: 0.9, force: true })).not.toBeNull();
    // nur ein Refrain bzw. zweiter Refrain zu kurz
    expect(planLeuchtanzug(ph.slice(0, 3), 2000, ok)).toBeNull();
    expect(planLeuchtanzug(ph.slice(0, 4), 2000, ok)).toBeNull();
    // ein anderer Moment im oder bis einen Takt neben dem Fenster
    expect(planLeuchtanzug(ph, 2000, { ...ok, busy: [{ startMs: 20000, endMs: 22500 }] })).toBeNull();
    expect(planLeuchtanzug(ph, 2000, { ...ok, busy: [{ startMs: 30000, endMs: 31000 }] })).toBeNull();
    expect(planLeuchtanzug(ph, 2000, { ...ok, busy: [null, { startMs: 0, endMs: 21000 }] })).not.toBeNull();
  });

  it("im Dunkel: Licht aus, Schleier fast schwarz, Menge staunt; danach ein Blitz", () => {
    const l = forced.leuchtanzug!;
    const mid = (l.startMs + l.endMs) / 2;
    expect(leuchtDarkAt(forced, l.startMs)).toBe(0);
    expect(leuchtDarkAt(forced, mid)).toBe(1);
    expect(leuchtDarkAt(forced, l.endMs)).toBeNull();
    const lf = lightsAt(song, forced, 6, { ...base, t: mid });
    expect(lf.heads.every((h) => h.intensity === 0)).toBe(true);
    expect(lf.blackout).toBeGreaterThanOrEqual(LEUCHT_VEIL);
    expect(lf.strobe).toBe(0);
    expect(lf.wall.level).toBe(0);
    const crowd = crowdAt(forced, mid);
    expect(crowd.jump).toBe(0);
    expect(crowd.hands).toBeCloseTo(0.8);
    expect(lightsAt(song, forced, 6, { ...base, t: l.endMs + 20 }).surge).toBeGreaterThan(0.9);
    expect(lightsAt(song, forced, 6, { ...base, t: l.endMs + 20 }).blackout).toBeLessThan(0.5);
    // Kamera: Totale, damit alle Figuren im Bild sind
    expect(shotAt(forced, mid)).toBe("totale");
  });

  it("Strichfiguren: Farben verschieden, Knochen aus dem Ziel-Skelett; ?leuchtanzug=1", () => {
    expect(new Set(NEON_COLORS).size).toBe(NEON_COLORS.length);
    const bones = new Set(NEON_BONES.flat());
    for (const b of ["Hips", "Head", "LeftHand", "RightHand", "LeftFoot", "RightFoot"]) expect(bones).toContain(b);
    expect(forcedLeuchtanzug("?demo=neonlicht&leuchtanzug=1")).toBe(true);
    expect(forcedLeuchtanzug("?demo=neonlicht")).toBe(false);
    expect(forcedLeuchtanzug(undefined)).toBe(false);
  });

  it("Instrumente: Umrisse geschlossen, wo sie Flächen sind, und am Platz der Teile", () => {
    const ring = neonRing(1, 2, 3, 0.5);
    expect(ring.closed).toBe(true);
    for (const [x, y, z] of ring.pts) {
      expect(Math.hypot(x - 1, z - 3)).toBeCloseTo(0.5);
      expect(y).toBe(2);
    }
    // jede Trommel zweimal (Ober- und Unterkante), drei Becken, Bassdrum vorn und hinten
    expect(NEON_KIT).toHaveLength(4 * 2 + 3 + 2);
    const snareTop = NEON_KIT[0]!.pts.map((p) => p[1]);
    expect(new Set(snareTop)).toEqual(new Set([KIT.snare.y + KIT.snare.h / 2]));
    // Bass länger als Gitarre (Hals)
    const top = (s: ReturnType<typeof neonGuitar>) => Math.max(...s.flatMap((x) => x.pts.map((p) => p[1])));
    expect(top(neonGuitar(true))).toBeGreaterThan(top(neonGuitar(false)));
    for (const shapes of [NEON_KIT, NEON_KEYS, NEON_DJ, neonGuitar(false)])
      for (const sh of shapes) for (const p of sh.pts) for (const c of p) expect(Number.isFinite(c)).toBe(true);
  });
});
