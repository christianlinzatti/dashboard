import { describe, expect, it } from "vitest";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography, type Choreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { AKUSTIK_MAX_BARS, akustikAt } from "@/lib/stage/akustik";
import { crowdAt } from "@/lib/stage/crowd";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { planStaging, runwayAt, runwayPlanAt } from "@/lib/stage/staging";
import { THEMES } from "@/lib/stage/themes";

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
      (id) => !["club", "festival", "stadion", "lagerhalle"].includes(id),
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
});
