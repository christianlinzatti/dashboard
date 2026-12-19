import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SectionKind } from "@/lib/song-context/schema";
import { rolePosition } from "@/lib/stage/band";
import {
  DUELL_AT,
  DUELL_CHANCE,
  DUELL_DARK_SIDE,
  DUELL_TOGETHER_BARS,
  DUELL_TURN_BARS,
  duellAt,
  duellLights,
  duellLookAt,
  duellSpot,
  duellTogetherSinceMs,
  duellWatchTurn,
  forcedDuell,
  planDuell,
} from "@/lib/stage/duell";
import { lightsAt, type LightFrame, type LightInput } from "@/lib/stage/lights";
import { soloAt } from "@/lib/stage/musicians";
import { zoneAt } from "@/lib/stage/zones";

const song = fixtures.funkenflug!;
const bpm = song.music.bpmHint ?? 132;
const plain = planChoreography(song, bpm);
const forced = planChoreography(song, bpm, { duell: true });
const d = forced.duell!;
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

type P = { section: SectionKind; startMs: number; endMs: number; solo?: string };
const ph: P[] = [
  { section: "verse", startMs: 0, endMs: 8000 },
  { section: "instrumental", startMs: 8000, endMs: 16000, solo: "gitarre" },
  { section: "instrumental", startMs: 16000, endMs: 24000, solo: "schlagzeug" },
  { section: "chorus", startMs: 24000, endMs: 32000 },
];
const ok = { band: "rock" as const, phase: "steigerung" as const, roll: 0 };

describe("Duell im Instrumentalteil (lib/stage/duell.ts)", () => {
  it("Demos (Opener) ohne; erzwungen ändert sich sonst nichts am Plan", () => {
    for (const f of Object.values(fixtures)) expect(planChoreography(f, 124).duell).toBeUndefined();
    const { duell, ...rest } = forced;
    expect(duell).toBeDefined();
    expect(rest).toEqual(plain);
  });

  it("nur mit Rock-Band (Gitarre und Bass) und Band-Solo", () => {
    expect(planChoreography(fixtures.neonlicht!, 124, { duell: true }).duell).toBeUndefined();
    expect(planChoreography(fixtures.instrumental!, 124, { duell: true }).duell).toBeUndefined();
    expect(planDuell(ph, 2000, { ...ok, band: "dj" })).toBeNull();
    expect(
      planDuell(
        ph.map((p) => ({ ...p, solo: undefined })),
        2000,
        ok,
      ),
    ).toBeNull();
  });

  it("über den ganzen ersten Solo-Lauf: Züge je zwei Takte, zum Schluss zusammen", () => {
    const solos = forced.phrases.filter((p) => p.solo);
    expect(d.startMs).toBe(solos[0]!.startMs);
    expect(d.endMs).toBe(solos.at(-1)!.endMs);
    expect(d.turnMs).toBeCloseTo(DUELL_TURN_BARS * forced.barMs);
    const turns = (d.togetherMs - d.startMs) / d.turnMs;
    expect(turns).toBeCloseTo(Math.round(turns));
    expect(turns).toBeGreaterThanOrEqual(4);
    expect(d.endMs - d.togetherMs).toBeGreaterThanOrEqual(DUELL_TOGETHER_BARS * forced.barMs - 1e-6);
    expect(d.endMs - d.togetherMs).toBeLessThan((DUELL_TOGETHER_BARS + DUELL_TURN_BARS) * forced.barMs);
    // 8 Takte: drei Züge + zwei Takte zusammen
    expect(planDuell(ph, 2000, ok)).toEqual({ startMs: 8000, togetherMs: 20000, endMs: 24000, turnMs: 4000, first: "gitarre" });
  });

  it("nur ab dem zweiten Song, oft, nicht neben anderen Momenten", () => {
    expect(planDuell(ph, 2000, { ...ok, phase: "auftakt" })).toBeNull();
    expect(planDuell(ph, 2000, { ...ok, phase: undefined })).toBeNull();
    for (const phase of ["steigerung", "hoehepunkt", "durchatmen", "zugabe"] as const)
      expect(planDuell(ph, 2000, { ...ok, phase })).not.toBeNull();
    expect(planDuell(ph, 2000, { ...ok, roll: DUELL_CHANCE })).toBeNull();
    expect(planDuell(ph, 2000, { ...ok, phase: "auftakt", roll: 0.99, force: true })).not.toBeNull();
    expect(planDuell(ph, 2000, { ...ok, busy: [{ startMs: 20000, endMs: 22000 }] })).toBeNull();
    expect(planDuell(ph, 2000, { ...ok, busy: [null, { startMs: 24000, endMs: 30000 }] })).not.toBeNull();
    // zu kurz für zwei Züge und den Schluss
    expect(planDuell(ph.slice(0, 2), 2000, ok)).toBeNull();
    // im Abend: bei manchen Songs ja, bei manchen nein (eigener Zufall je Song)
    const keys = Array.from({ length: 30 }, (_, i) => `rock-${i}`);
    const got = keys.filter((k) => planChoreography({ ...song, trackKey: k }, bpm, { phase: "steigerung" }).duell);
    expect(got.length).toBeGreaterThan(5);
    expect(got.length).toBeLessThan(25);
  });

  it("wer dran ist, spielt wie im Solo; abwechselnd, mit Schritt nach vorn und zurück", () => {
    const at = (k: number, beats: number) => d.startMs + k * d.turnMs + beats * forced.beatMs;
    expect(soloAt(forced, at(0, 2))).toEqual({ role: "gitarre", w: 1 });
    expect(soloAt(forced, at(1, 2))).toEqual({ role: "bass", w: 1 });
    expect(soloAt(forced, at(2, 2))).toEqual({ role: "gitarre", w: 1 });
    expect(soloAt(forced, at(1, 0.5))!.w).toBeCloseTo(0.5);
    expect(soloAt(forced, at(1, 7.5))!.w).toBeCloseTo(0.5);
    // ohne Duell: das geplante Solo
    expect(soloAt(plain, at(1, 2))?.role).toBe("gitarre");
    // der Wartende dreht sich zum Spielenden
    const s = duellAt(forced, at(1, 2));
    expect(duellWatchTurn(s, "gitarre")).toBeGreaterThan(0);
    expect(duellWatchTurn(s, "bass")).toBe(0);
    expect(duellWatchTurn(duellAt(forced, at(0, 2)), "bass")).toBeLessThan(0);
  });

  it("zum Schluss beide einander zugewandt in der Mitte, mit einem Blitz", () => {
    const mid = (d.togetherMs + d.endMs) / 2;
    expect(duellAt(forced, mid)).toEqual({ turn: null, w: 0, together: 1 });
    expect(soloAt(forced, mid)).toBeNull();
    expect(zoneAt(forced, mid)).toBe("bandpodest");
    expect(duellAt(forced, d.togetherMs)!.together).toBe(0);
    expect(duellAt(forced, d.endMs - 1)!.together).toBeLessThan(0.01);
    expect(duellAt(forced, d.endMs)).toBeNull();
    const g = duellSpot("gitarre");
    const b = duellSpot("bass");
    expect(g.x).toBeLessThan(DUELL_AT[0]);
    expect(b.x).toBeGreaterThan(DUELL_AT[0]);
    // Gitarrist schaut nach rechts (+), Bassist nach links
    expect(g.turn).toBeGreaterThan(0);
    expect(b.turn).toBeLessThan(0);
    expect(duellTogetherSinceMs(forced, d.togetherMs + 100)).toBeCloseTo(100);
    const flash = lightsAt(song, forced, 8, { ...base, t: d.togetherMs + 50, energy: 0.8 });
    expect(flash.surge ?? 0).toBeGreaterThan(0.5);
  });

  it("Licht wechselt die Seite: links für die Gitarre, rechts für den Bass", () => {
    const heads = Array.from({ length: 5 }, () => ({ pan: 0, tilt: 0, color: "#fff", intensity: 1, y: 0 }));
    const lf = { heads } as unknown as LightFrame;
    const left = duellLights(lf, { turn: "gitarre", w: 1, together: 0 }).heads.map((h) => h.intensity);
    expect(left[0]).toBe(1);
    expect(left[4]).toBeCloseTo(DUELL_DARK_SIDE);
    const right = duellLights(lf, { turn: "bass", w: 1, together: 0 }).heads.map((h) => h.intensity);
    expect(right[4]).toBe(1);
    expect(right[0]).toBeCloseTo(DUELL_DARK_SIDE);
    expect(duellLights(lf, { turn: null, w: 0, together: 1 })).toBe(lf);
    expect(duellLights(lf, null)).toBe(lf);
  });

  it("die Menge schaut zu dem, der dran ist, zum Schluss zur Mitte", () => {
    const at = (k: number, beats: number) => d.startMs + k * d.turnMs + beats * forced.beatMs;
    const gx = rolePosition("rock", "gitarre")!;
    const bx = rolePosition("rock", "bass")!;
    expect(duellLookAt(forced, at(0, 2))).toMatchObject({ from: gx, to: gx, look: 1 });
    expect(duellLookAt(forced, at(1, 2))).toMatchObject({ from: gx, to: bx });
    expect(duellLookAt(forced, at(1, 2))!.beats).toBeCloseTo(2);
    expect(duellLookAt(forced, (d.togetherMs + d.endMs) / 2)!.to).toEqual(DUELL_AT);
    expect(duellLookAt(forced, d.startMs)!.look).toBe(0);
    expect(duellLookAt(forced, d.endMs)).toBeNull();
    expect(duellLookAt(plain, at(1, 2))).toBeNull();
  });

  it("?duell=1 erzwingt es", () => {
    expect(forcedDuell("?duell=1")).toBe(true);
    expect(forcedDuell("?duell=0")).toBe(false);
    expect(forcedDuell("")).toBe(false);
    expect(forcedDuell(undefined)).toBe(false);
  });
});
