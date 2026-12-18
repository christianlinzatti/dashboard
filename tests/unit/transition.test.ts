import { describe, expect, it } from "vitest";
import { EXIT_BARS } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { ActiveCue } from "@/lib/stage/effects";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { effectsThrough, transitionAt } from "@/lib/stage/transition";

const song = fixtures.neonlicht!;
const plan = planChoreography(song, 124);
const end = plan.durationMs!;
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };
const at = (t: number) => lightsAt(song, plan, 6, { ...base, t });
const total = (t: number) => at(t).heads.reduce((s, h) => s + h.intensity, 0);
const FRAME = 1000 / 60;
/** Einsatz nach dem Vorspann (Opener): ab hier beginnt der Einlauf */
const E = plan.vorspann?.einsatzMs ?? 0;

describe("TransitionDirector (lib/stage/transition.ts)", () => {
  it("Phasen: Einlauf im ersten Takt, Abgang in den letzten Takten, dazwischen Spiel", () => {
    expect(E).toBeGreaterThan(0);
    expect(transitionAt(plan, 0).phase).toBe("vorspann");
    expect(transitionAt(plan, E).phase).toBe("einlauf");
    expect(transitionAt(plan, E + plan.barMs * 0.5).fadeIn).toBeGreaterThan(0);
    expect(transitionAt(plan, E + plan.barMs * 0.5).fadeIn).toBeLessThan(1);
    expect(transitionAt(plan, end / 2).phase).toBe("spiel");
    const exit = transitionAt(plan, end - EXIT_BARS * plan.barMs + 100);
    expect(exit.phase).toBe("abgang");
    expect(exit.exitMs).toBeCloseTo(100);
    expect(exit.fadeOut).toBe(0);
    expect(transitionAt(plan, end - 1).fadeOut).toBeGreaterThan(0.99);
  });

  it("Licht fährt am Anfang hoch und am Ende in der Mitte zusammen und aus – ohne Sprünge", () => {
    expect(total(0)).toBe(0);
    expect(total(E)).toBe(0);
    expect(total(E + plan.barMs + 10)).toBeGreaterThan(total(E + plan.barMs * 0.3));
    const last = at(end - 1);
    expect(last.heads.every((h) => h.intensity < 0.01)).toBe(true);
    expect(last.heads.every((h) => Math.abs(h.pan) < 0.02)).toBe(true);
    expect(last.lasers.on).toBe(false);
    expect(last.wall.level).toBeLessThan(at(end - EXIT_BARS * plan.barMs + 100).wall.level);
    // je Bild nur kleine Änderungen (60 Bilder/s) im Ausblenden
    for (let t = end - plan.barMs; t < end - FRAME; t += FRAME) {
      const [a, b] = [at(t), at(t + FRAME)];
      a.heads.forEach((h, i) => expect(Math.abs(b.heads[i]!.intensity - h.intensity)).toBeLessThan(0.2));
    }
  });

  it("Effekte im Abgang: keine neuen Einsätze, laufende verlöschen, Konfetti bleibt liegen", () => {
    const start = end - EXIT_BARS * plan.barMs;
    const q = (kind: ActiveCue["kind"], startMs: number): ActiveCue => ({
      kind,
      startMs,
      durationMs: 1000,
      intensity: 1,
      seed: 1,
      ageMs: 0,
    });
    const active = [q("pyro", start - 500), q("funken", start + 200), q("konfetti", start - 2000)];
    const late = effectsThrough(active, transitionAt(plan, end - 50));
    expect(late.map((x) => x.kind)).toEqual(["pyro", "konfetti"]);
    expect(late[0]!.intensity).toBeLessThan(0.05);
    expect(late[1]!.intensity).toBe(1);
    // mitten im Song unverändert
    expect(effectsThrough(active, transitionAt(plan, end / 2))).toBe(active);
  });
});
