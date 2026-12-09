import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import {
  applyAudio,
  audioDrive,
  AUDIO_ROUTES,
  crowdWithAudio,
  QUIET_PHONES,
  quietSurge,
  SURGE_CUT,
  QUIET_RELEASE_MS,
  quietMemoryAt,
  quietAt,
  DECAY_MS,
  fovWithSnare,
  NO_AUDIO,
  pulseWithKick,
  spotWithVocal,
} from "@/lib/stage/audio-map";
import { crowdProfile } from "@/lib/stage/crowd";
import { fixtures } from "@/lib/song-context/fixtures";

const live = (over: Partial<Parameters<typeof audioDrive>[0]> = {}): Parameters<typeof audioDrive>[0] => ({
  micActive: true,
  drums: { kick: null, snare: null, hat: null, tom: null, floor: null, ride: null, crash: null, hatOpen: null },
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
    const d = audioDrive(
      live({
        micActive: false,
        drums: { kick: 100, snare: 100, hat: 100, tom: null, floor: null, ride: null, crash: null, hatOpen: null },
      }),
      110,
    );
    expect(d).toBe(NO_AUDIO);
    expect(applyAudio(frame, d)).toBe(frame);
    expect(pulseWithKick(0.7, d)).toBe(0.7);
    expect(spotWithVocal(60, d)).toBe(60);
  });

  it("Schläge als Impulse: 1 im Moment des Schlags, dann abklingend, vor dem Schlag 0", () => {
    const at = (dt: number) =>
      audioDrive(
        live({ drums: { kick: 1000, snare: 1000, hat: 1000, tom: null, floor: null, ride: null, crash: null, hatOpen: null } }),
        1000 + dt,
      );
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
    const hit = applyAudio(
      frame,
      audioDrive(
        live({ drums: { kick: null, snare: 5000, hat: null, tom: null, floor: null, ride: null, crash: null, hatOpen: null } }),
        5000,
      ),
    );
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
    const d = audioDrive(
      live({ drums: { kick: 0, snare: null, hat: null, tom: null, floor: null, ride: null, crash: null, hatOpen: null } }),
      0,
    );
    expect(pulseWithKick(0.1, d)).toBeCloseTo(1);
  });

  it("Snare: kurzer Kamera-Stoß nur im Refrain/Drop und nur mit Mikrofon", () => {
    const hit = audioDrive(
      live({ drums: { kick: null, snare: 0, hat: null, tom: null, floor: null, ride: null, crash: null, hatOpen: null } }),
      0,
    );
    expect(fovWithSnare(40, "refrain", hit)).toBeLessThan(40);
    expect(fovWithSnare(40, "refrain", hit)).toBeGreaterThan(38);
    expect(fovWithSnare(40, "strophe", hit)).toBe(40);
    expect(fovWithSnare(40, "drop", NO_AUDIO)).toBe(40);
  });

  it("leise Stelle: mehr Handys und Feuerzeuge oben – nicht im Moshpit, nicht ohne Mikrofon", () => {
    const verse = crowdProfile({ section: "verse", energy: 1 });
    const at = (energy: number, frame = verse) => crowdWithAudio(frame, 0, audioDrive(live({ energy }), 0)).crowd.phones;
    expect(quietAt(0.6)).toBe(0);
    expect(quietAt(0.05)).toBe(1);
    expect(at(0.6)).toBe(verse.phones);
    expect(at(0.22)).toBeGreaterThan(verse.phones);
    expect(at(0.22)).toBeLessThan(at(0.05));
    expect(at(0.05)).toBeCloseTo(QUIET_PHONES);
    // wer schon mehr Lichter hat, behält sie
    const lights = { ...verse, phones: 0.95 };
    expect(at(0.05, lights)).toBe(0.95);
    // Moshpit: keine Handys
    const pit = { ...verse, phones: 0, mosh: 1 };
    expect(at(0.05, pit)).toBe(0);
    expect(crowdWithAudio(verse, 0, NO_AUDIO).crowd.phones).toBe(verse.phones);
  });

  it("Wiedereinsatz nach der leisen Stelle: Lichter schlagartig runter, Hände hoch – klingt ab", () => {
    const verse = { ...crowdProfile({ section: "verse", energy: 1 }), phones: 0.5, hands: 0.2, lighter: 1 };
    // Gedächtnis: folgt dem leiser werden sofort, klingt danach ab, vergisst bei Sprüngen
    expect(quietMemoryAt(0, 1, 16)).toBe(1);
    expect(quietMemoryAt(1, 0, 1000)).toBeCloseTo(1 - 1000 / QUIET_RELEASE_MS);
    expect(quietMemoryAt(1, 0, 5000)).toBe(0);
    expect(quietMemoryAt(1, 0, -100)).toBe(0);
    const loud = audioDrive(live({ energy: 0.7 }), 0);
    const now = crowdWithAudio(verse, 0, loud, 1).crowd;
    expect(now.phones).toBe(0);
    expect(now.lighter).toBe(0);
    expect(now.hands).toBe(1);
    const later = crowdWithAudio(verse, 0, loud, 0.4).crowd;
    expect(later.phones).toBeCloseTo(0.3);
    expect(later.hands).toBeCloseTo(0.4);
    // ohne Gedächtnis (oder ohne Mikrofon) wie bisher
    expect(crowdWithAudio(verse, 0, loud, 0).crowd.phones).toBe(0.5);
    expect(crowdWithAudio(verse, 0, NO_AUDIO, 1).crowd).toEqual(verse);
  });

  it("Wiedereinsatz: Stärke aus Gedächtnis und jetziger Lautstärke – ab SURGE_CUT schneidet die Kamera auf die Menge", async () => {
    const { cameraAt, shotAt } = await import("@/lib/dance/evaluate");
    const { planChoreography } = await import("@/lib/dance/plan");
    const { fixtures } = await import("@/lib/song-context/fixtures");
    expect(quietSurge(1, 0.7)).toBe(1);
    expect(quietSurge(1, 0.05)).toBe(0); // noch leise
    expect(quietSurge(0.2, 0.7)).toBeLessThan(SURGE_CUT); // abgeklungen
    const c = planChoreography(fixtures.funkenflug!, 132);
    const t = c.phrases.find((p) => p.section === "verse")!.startMs + 3000;
    expect(shotAt(c, t)).not.toBe("publikum");
    const crowd = cameraAt(c, t, undefined, { crowdCut: true });
    const wide = cameraAt(c, t);
    expect(crowd).not.toEqual(wide);
    // dieselbe Einstellung wie der Schnitt aufs Publikum beim Refrain-Einsatz
    const entry = c.phrases.find((p) => p.section === "chorus")!;
    const bar = c.barMs;
    for (let x = entry.startMs + bar; x < entry.startMs + 3 * bar; x += 200)
      if (shotAt(c, x) === "publikum") {
        expect(cameraAt(c, x).fov).toBeCloseTo(cameraAt(c, t, undefined, { crowdCut: true }).fov, 0);
        break;
      }
  });

  it("Publikum: Bass trägt das Springen, Gesang das Mitsingen, Höhen die Armbänder – nur wo die Szene es vorsieht", () => {
    const chorus = crowdProfile({ section: "chorus", energy: 3 });
    const loud = crowdWithAudio(chorus, 0.8, audioDrive(live({ bands: [1, 1, 0.5, 0.5, 1, 1], vocal: 1 }), 0));
    const soft = crowdWithAudio(chorus, 0.8, audioDrive(live({ bands: [0, 0, 0.5, 0.5, 0, 0], vocal: 0 }), 0));
    expect(loud.crowd.jump).toBeGreaterThan(soft.crowd.jump);
    expect(loud.crowd.bands).toBeGreaterThan(soft.crowd.bands);
    expect(loud.sing).toBeGreaterThan(soft.sing);
    for (const v of [loud.crowd.jump, loud.crowd.bands, loud.sing]) expect(v).toBeLessThanOrEqual(1);
    // Strophe ohne Mitsingen und Ballade ohne Springen bleiben so
    const quiet = crowdProfile({ section: "verse", energy: 0 });
    const q = crowdWithAudio(quiet, 0, audioDrive(live({ bands: [1, 1, 1, 1, 1, 1], vocal: 1 }), 0));
    expect(q.sing).toBe(0);
    expect(quiet.jump).toBe(0);
    expect(q.crowd.jump).toBe(0);
    // ohne Mikrofon unverändert
    expect(crowdWithAudio(chorus, 0.8, NO_AUDIO)).toEqual({ crowd: chorus, sing: 0.8 });
  });

  it("Übersicht nennt jeden Klang mit Ziel", () => {
    for (const r of AUDIO_ROUTES) expect(r.drives.length).toBeGreaterThan(3);
    expect(AUDIO_ROUTES.map((r) => r.key)).toEqual(expect.arrayContaining(["kick", "snare", "hat", "vocal", "bass"]));
  });
});
