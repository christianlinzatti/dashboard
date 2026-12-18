import { describe, expect, it } from "vitest";
import { OUTFITS } from "@/lib/avatars/outfits";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SectionKind } from "@/lib/song-context/schema";
import { crowdAt } from "@/lib/stage/crowd";
import {
  dressForKostuem,
  KOSTUEM_CHANCE,
  KOSTUEM_DARK_BARS,
  KOSTUEM_VEIL,
  kostuemSwapped,
  nextOutfit,
  planKostuem,
} from "@/lib/stage/kostuem";
import { lightsAt, type LightInput } from "@/lib/stage/lights";

const song = fixtures.neonlicht!;
const neon = planChoreography(song, 124);
const forced = planChoreography(song, 124, { kostuem: true });
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

describe("Kostümwechsel (lib/stage/kostuem.ts)", () => {
  it("Demos (Opener) ohne; erzwungen ändert sich sonst nichts am Plan", () => {
    expect(neon.kostuem).toBeUndefined();
    const { kostuem, ...rest } = forced;
    expect(kostuem).toBeDefined();
    expect(rest).toEqual(neon);
  });

  it("zu Beginn der Bridge zwei Takte dunkel, Wechsel in der Mitte, neues Outfit", () => {
    const k = forced.kostuem!;
    expect(forced.phrases.find((p) => p.startMs === k.startMs)?.section).toBe("bridge");
    expect(k.endMs - k.startMs).toBeCloseTo(KOSTUEM_DARK_BARS * forced.barMs);
    expect(k.swapMs).toBeGreaterThan(k.startMs);
    expect(k.swapMs).toBeLessThan(k.endMs);
    const lead = song.cast.find((c) => c.role === "lead")!;
    expect(k.outfit).not.toBe(lead.outfit);
    expect(kostuemSwapped(forced, k.swapMs - 1)).toBe(false);
    expect(kostuemSwapped(forced, k.swapMs)).toBe(true);
  });

  it("nur Steigerung/Höhepunkt, selten, mit langer Bridge", () => {
    type P = { section: SectionKind; startMs: number; endMs: number };
    const ph: P[] = [
      { section: "verse", startMs: 0, endMs: 8000 },
      { section: "bridge", startMs: 8000, endMs: 12000 },
      { section: "bridge", startMs: 12000, endMs: 16000 },
      { section: "chorus", startMs: 16000, endMs: 24000 },
    ];
    const ok = { phase: "hoehepunkt" as const, roll: 0, pick: 0 };
    expect(planKostuem(ph, 2000, "gold", ok)).toMatchObject({ startMs: 8000, swapMs: 10000, endMs: 12000 });
    expect(planKostuem(ph, 2000, "gold", { ...ok, phase: "auftakt" })).toBeNull();
    expect(planKostuem(ph, 2000, "gold", { ...ok, phase: "zugabe" })).toBeNull();
    expect(planKostuem(ph, 2000, "gold", { ...ok, roll: KOSTUEM_CHANCE })).toBeNull();
    // Bridge zu kurz (4 s = 2 Takte)
    expect(planKostuem(ph.slice(0, 2).concat(ph[3]!), 2000, "gold", ok)).toBeNull();
    expect(planKostuem([ph[0]!, ph[3]!], 2000, "gold", ok)).toBeNull();
  });

  it("neues Outfit immer ein anderes; Lead und Crew wechseln, Gäste nicht", () => {
    for (const o of [undefined, ...OUTFITS.map((x) => x.id)])
      for (const p of [0, 0.3, 0.99]) expect(nextOutfit(o, p)).not.toBe(o);
    const cast = [
      { role: "lead" as const, artistId: "a", outfit: "gold" },
      { role: "backup" as const, outfit: "gold" },
      { role: "feature" as const, artistId: "b" },
    ];
    expect(dressForKostuem(cast, "nacht").map((c) => c.outfit)).toEqual(["nacht", "nacht", undefined]);
  });

  it("im Dunkel: Licht aus, Schleier, Menge gespannt; danach ein Blitz", () => {
    const k = forced.kostuem!;
    const mid = (k.startMs + k.endMs) / 2;
    const lf = lightsAt(song, forced, 6, { ...base, t: mid });
    expect(lf.heads.every((h) => h.intensity === 0)).toBe(true);
    expect(lf.blackout).toBeGreaterThanOrEqual(KOSTUEM_VEIL);
    expect(lf.wall.level).toBe(0);
    expect(crowdAt(forced, mid).jump).toBe(0);
    expect(crowdAt(forced, mid).phones).toBeGreaterThan(0.6);
    expect(lightsAt(song, forced, 6, { ...base, t: k.endMs + 20 }).surge).toBeGreaterThan(0.9);
    // Kamera: beim Wechsel aufs Publikum, danach wieder auf die Bühne
    expect(shotAt(forced, k.swapMs)).toBe("publikum");
    expect(shotAt(forced, k.endMs + 10)).not.toBe("publikum");
  });
});
