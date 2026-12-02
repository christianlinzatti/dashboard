import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { applyAudio, audioDrive, AUDIO_ROUTES, DECAY_MS, NO_AUDIO, pulseWithKick, spotWithVocal } from "@/lib/stage/audio-map";
import { fixtures } from "@/lib/song-context/fixtures";

const live = (over: Partial<Parameters<typeof audioDrive>[0]> = {}): Parameters<typeof audioDrive>[0] => ({
  micActive: true,
  drums: { kick: null, snare: null, hat: null },
  bands: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
  vocal: 0,
  energy: 0.6,
  ...over,
});
const warmth = (hex: string) => parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(5, 7), 16);

const song = fixtures.neonlicht!;
const plan = planChoreography(song, 124);
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0.8, micActive: true, strobeAllowed: true };
/** ein Bild im Refrain (Szene „refrain“, kein Blackout) */
const frame = (() => {
  for (let t = 0; t < song.track.durationMs; t += 250) {
    const f = lightsAt(song, plan, 6, { ...base, t });
    if (f.scene === "refrain" && f.blackout === 0 && f.heads.some((h) => h.intensity > 0.1 && h.intensity < 0.8)) return f;
  }
  throw new Error("kein Refrain");
})();

describe("Audio-Mapping (lib/stage/audio-map.ts)", () => {
  it("ohne Mikrofon neutral: Licht, Puls und Spot bleiben wie geplant (Demos und Screenshots unverändert)", () => {
    const d = audioDrive(live({ micActive: false, drums: { kick: 100, snare: 100, hat: 100 } }), 110);
    expect(d).toBe(NO_AUDIO);
    expect(applyAudio(frame, d)).toBe(frame);
    expect(pulseWithKick(0.7, d)).toBe(0.7);
    expect(spotWithVocal(60, d)).toBe(60);
  });

  it("Schläge als Impulse: 1 im Moment des Schlags, dann abklingend, vor dem Schlag 0", () => {
    const at = (dt: number) => audioDrive(live({ drums: { kick: 1000, snare: 1000, hat: 1000 } }), 1000 + dt);
    expect(at(0).kick).toBeCloseTo(1);
    expect(at(DECAY_MS.kick).kick).toBeCloseTo(Math.exp(-1));
    expect(at(-5).kick).toBe(0);
    expect(at(2000).kick).toBe(0);
    // Hi-Hat spitzer als Snare, Snare knapper als Kick
    expect(at(80).hat).toBeLessThan(at(80).snare);
    expect(at(80).snare).toBeLessThan(at(80).kick);
  });

  it("Klangfarbe aus den Bändern: viel Bass dumpf (<0), viele Höhen hell (>0)", () => {
    expect(audioDrive(live({ bands: [0.9, 0.8, 0.3, 0.3, 0.1, 0.05] }), 0).brightness).toBeLessThan(-0.5);
    expect(audioDrive(live({ bands: [0.1, 0.1, 0.3, 0.3, 0.8, 0.7] }), 0).brightness).toBeGreaterThan(0.5);
    expect(audioDrive(live({ bands: [0, 0, 0, 0, 0, 0] }), 0).brightness).toBe(0);
  });

  it("Snare stößt die Moving Heads im Refrain an, ohne über 1 zu gehen", () => {
    const hit = applyAudio(frame, audioDrive(live({ drums: { kick: null, snare: 5000, hat: null } }), 5000));
    const quiet = applyAudio(frame, audioDrive(live(), 5000));
    const lit = frame.heads.findIndex((h) => h.intensity > 0.1 && h.intensity < 0.8);
    expect(lit).toBeGreaterThanOrEqual(0);
    expect(hit.heads[lit]!.intensity).toBeGreaterThan(quiet.heads[lit]!.intensity);
    for (const h of hit.heads) expect(h.intensity).toBeLessThanOrEqual(1);
  });

  it("Bass macht den Nebel dichter, Klangfarbe verschiebt die Farbtemperatur", () => {
    const heavy = applyAudio(frame, audioDrive(live({ bands: [1, 1, 0.3, 0.3, 0.1, 0.1] }), 0));
    const thin = applyAudio(frame, audioDrive(live({ bands: [0, 0, 0.3, 0.3, 0.9, 0.9] }), 0));
    expect(heavy.fog).toBeGreaterThan(thin.fog);
    expect(heavy.fog).toBeLessThanOrEqual(1);
    const h = heavy.heads[0]!.color;
    const c = thin.heads[0]!.color;
    expect(warmth(h)).toBeGreaterThan(warmth(c));
  });

  it("Gesang hebt den Sänger-Spot, Kick trägt den Puls", () => {
    expect(spotWithVocal(60, audioDrive(live({ vocal: 1 }), 0))).toBeGreaterThan(spotWithVocal(60, audioDrive(live(), 0)));
    const d = audioDrive(live({ drums: { kick: 0, snare: null, hat: null } }), 0);
    expect(pulseWithKick(0.1, d)).toBeCloseTo(1);
  });

  it("Übersicht nennt jeden Klang mit Ziel", () => {
    for (const r of AUDIO_ROUTES) expect(r.drives.length).toBeGreaterThan(3);
    expect(AUDIO_ROUTES.map((r) => r.key)).toEqual(expect.arrayContaining(["kick", "snare", "hat", "vocal", "bass"]));
  });
});
