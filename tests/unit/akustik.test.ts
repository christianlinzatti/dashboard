import { describe, expect, it } from "vitest";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { AKUSTIK_MAX_BARS, akustikAt } from "@/lib/stage/akustik";
import { crowdAt } from "@/lib/stage/crowd";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { B_STAGE_Z, planStaging, runwayAt, runwayPlanAt, runwayPoint } from "@/lib/stage/staging";
import {
  AKUSTIK_GUITAR_SPOT,
  AKUSTIK_GUITAR_TURN,
  akustikGuitarAt,
  akustikGuitarPoint,
  akustikGuitarTurn,
  akustikGuitarWalk,
} from "@/lib/stage/akustik-gitarre";
import { THEMES } from "@/lib/stage/themes";
import type { Choreography } from "@/lib/dance/typen";

const plan = (key: "abendrot" | "neonlicht") => {
  const s = fixtures[key]!;
  return planChoreography(s, s.music.bpmHint ?? 120);
};
const ballad = plan("abendrot");
const staged = (c: Choreography, ...rest: Parameters<typeof planStaging> extends [unknown, ...infer R] ? R : never) => ({
  ...c,
  staging: planStaging(c, ...rest),
});
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

describe("Akustik-Moment auf der B-Bühne (lib/stage/akustik.ts)", () => {
  it("nur bei Balladen auf Bühnen mit Laufsteg, nicht im Opener, nicht unter den Drohnen; erzwingbar", () => {
    expect(staged(ballad, THEMES.festival, "auftakt", undefined).staging.akustik).toBeUndefined();
    expect(staged(ballad, THEMES.festival, null, undefined).staging.akustik).toBeUndefined();
    expect(staged(ballad, THEMES.club, "durchatmen", undefined).staging.akustik).toBeDefined();
    // Bühne ohne Laufsteg
    const noRunway = (Object.keys(THEMES) as (keyof typeof THEMES)[]).find(
      (id) => !["club", "festival", "stadion", "lagerhalle", "hinterhof", "zeche"].includes(id),
    )!;
    expect(staged(ballad, THEMES[noRunway], "durchatmen", undefined).staging.akustik).toBeUndefined();
    // keine Ballade – nur erzwungen
    const neon = plan("neonlicht");
    expect(staged(neon, THEMES.festival, "durchatmen", undefined).staging.akustik).toBeUndefined();
    const forced = staged(neon, THEMES.festival, "auftakt", undefined, { akustik: true }).staging.akustik!;
    // erster ruhiger Teil nach dem ersten Refrain: die zweite Strophe
    const verse2 = neon.phrases.find((p) => p.section === "verse" && p.startMs > 40_000)!;
    expect(forced.outStartMs).toBe(verse2.startMs);
    // Zugabe bei Nacht: Drohnen im Outro haben Vorrang
    expect(staged(ballad, THEMES.festival, "zugabe", undefined).staging.drones).not.toBeNull();
    expect(staged(ballad, THEMES.festival, "zugabe", undefined).staging.akustik).toBeUndefined();
    // Demos (Opener) bleiben, wie sie sind
    expect(staged(ballad, THEMES.festival, "auftakt", undefined).staging).not.toHaveProperty("akustik");
  });

  it("Abendrot: im Outro, höchstens 16 Takte; Sänger draußen, Crew ruht, Spot, Menge mit Lichtern", () => {
    const c = staged(ballad, THEMES.festival, "durchatmen", undefined);
    const a = c.staging.akustik!;
    const outro = ballad.phrases.find((p) => p.section === "outro")!;
    expect(a.outStartMs).toBe(outro.startMs);
    expect(a.backEndMs - a.outStartMs).toBeCloseTo(AKUSTIK_MAX_BARS * ballad.barMs);
    const mid = (a.outEndMs + a.backStartMs) / 2;
    expect(akustikAt(c, a.outStartMs - 1)).toBe(0);
    expect(akustikAt(c, mid)).toBe(1);
    expect(akustikAt(c, a.backEndMs)).toBe(0);
    expect(runwayAt(runwayPlanAt(c.staging, mid), mid)?.phase).toBe("draussen");
    expect(["bbuehne", "nah"]).toContain(shotAt(c, mid));
    const lead = c.order[0]!;
    const crew = c.order[1]!;
    const crewLayers = layersAt(c, crew, mid);
    expect(crewLayers.find((l) => l.clip === IDLE_CLIP)?.weight).toBe(1);
    expect(crewLayers.filter((l) => l.clip !== IDLE_CLIP).every((l) => l.weight === 0)).toBe(true);
    expect(layersAt(c, lead, mid).some((l) => l.clip === IDLE_CLIP && l.weight === 1)).toBe(false);
    const lf = lightsAt(fixtures.abendrot!, c, 6, { ...base, t: mid });
    expect(lf.akustikSpot).toBe(1);
    expect(lf.heads.every((h) => h.intensity === 0)).toBe(true);
    expect(lightsAt(fixtures.abendrot!, c, 6, { ...base, t: a.outStartMs - 1 }).akustikSpot).toBeUndefined();
    const crowd = crowdAt(c, mid);
    expect(crowd.phones).toBeGreaterThan(0.8);
    expect(crowd.jump).toBe(0);
    expect(crowd.sway).toBe(1);
  });

  it("ruhige Rock-Songs (Rock-Ballade) dürfen auch hinaus – sonst nur Balladen", () => {
    const rock = plan("neonlicht");
    expect(staged(rock, THEMES.festival, "durchatmen", undefined, { ruhig: true }).staging.akustik).toBeDefined();
    expect(staged(rock, THEMES.festival, "auftakt", undefined, { ruhig: true }).staging.akustik).toBeUndefined();
  });

  it("der Gitarrist geht einen Schlag nach dem Sänger hinaus und einen vor ihm zurück, draußen links neben ihm", () => {
    const c = staged(ballad, THEMES.festival, "durchatmen", undefined);
    const a = c.staging.akustik!;
    const b = c.beatMs;
    expect(akustikGuitarAt(c, a.outStartMs + b / 2)).toBeNull();
    expect(akustikGuitarAt(c, a.outStartMs + b + 1)?.phase).toBe("hin");
    expect(akustikGuitarAt(c, a.outEndMs + b + 1)?.phase).toBe("draussen");
    expect(akustikGuitarAt(c, a.backStartMs - b + 1)?.phase).toBe("zurueck");
    expect(akustikGuitarAt(c, a.backEndMs - b / 2)).toBeNull();
    expect(akustikGuitarAt(plan("abendrot"), a.outEndMs + b)).toBeNull();
    // unterwegs nie auf dem Sänger (er ist auf dem Hinweg vorn, auf dem Rückweg hinten)
    const from: [number, number] = [-1.6, -2.15];
    const leadFrom: [number, number] = [0, 0.5];
    for (let t = a.outStartMs; t < a.backEndMs; t += 100) {
      const g = akustikGuitarAt(c, t);
      const l = runwayAt(a, t);
      if (!g || !l) continue;
      const [gx, gz] = akustikGuitarPoint(from, g.u);
      const [lx, lz] = runwayPoint(leadFrom, l.u);
      if (gz > 3.4) expect(Math.hypot(gx - lx, gz - lz)).toBeGreaterThan(0.5);
    }
    // draußen: an seinem Platz auf der B-Bühne, halb zum Sänger gedreht, spielt (geht nicht)
    const out = akustikGuitarPoint(from, 1);
    expect(out[0]).toBeCloseTo(AKUSTIK_GUITAR_SPOT[0]);
    expect(out[1]).toBeCloseTo(B_STAGE_Z + AKUSTIK_GUITAR_SPOT[1]);
    expect(akustikGuitarTurn(from, { u: 1, phase: "draussen" })).toBeCloseTo(AKUSTIK_GUITAR_TURN);
    expect(akustikGuitarWalk(1)).toBe(0);
    expect(akustikGuitarWalk(0)).toBe(0);
    expect(akustikGuitarWalk(0.5)).toBe(1);
    // unterwegs: hin Richtung Publikum (+z), zurück Richtung Bühne
    expect(Math.cos(akustikGuitarTurn(from, { u: 0.6, phase: "hin" }))).toBeGreaterThan(0.9);
    expect(Math.cos(akustikGuitarTurn(from, { u: 0.6, phase: "zurueck" }))).toBeLessThan(-0.9);
    expect(akustikGuitarTurn(from, { u: 0, phase: "hin" })).toBe(0);
  });
});
