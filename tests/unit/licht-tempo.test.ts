import { describe, expect, it } from "vitest";
import { taktAnker } from "@/lib/dance/taktuhr";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import { laserHat, lichtTempo, pulsMs, WECHSEL_MAX } from "@/lib/stage/licht-tempo";
import { lightsAt, stillAt } from "@/lib/stage/lights";
import { planStaging } from "@/lib/stage/staging";
import { THEMES } from "@/lib/stage/themes";

const song = (bpm: number) => demoAnders(fixtures.neonlicht!, { bpm, richtung: "techno" });
function geplant(bpm: number): Choreography {
  const c = planChoreography(song(bpm), bpm);
  return { ...c, staging: planStaging(c, THEMES.club, "steigerung", undefined) };
}
const licht = (c: Choreography, t: number, anchorMs: number | null = null) =>
  lightsAt(song(c.bpm), c, 8, { t, anchorMs, dropMs: null, energy: 1, micActive: false, strobeAllowed: true });

/** Zeiten (Bilder), zu denen es nach einem Abfall um mindestens ein Zehntel wieder um ein Zehntel heller wird */
function wechsel(hell: number[]) {
  const zeiten: number[] = [];
  let tief = hell[0]!;
  let hoch = hell[0]!;
  let faellt = false;
  hell.forEach((x, i) => {
    if (faellt ? x > tief + 0.1 : x < hoch - 0.1) {
      if (faellt) zeiten.push(i);
      faellt = !faellt;
      tief = hoch = x;
    }
    tief = Math.min(tief, x);
    hoch = Math.max(hoch, x);
  });
  return zeiten;
}

describe("Licht in schnellen Songs", () => {
  const DT = 15;
  const jeSekunde = (zeiten: number[]) =>
    Math.max(0, ...zeiten.map((a) => zeiten.filter((b) => b >= a && (b - a) * DT < 999).length));
  /** höchste Zahl von Wechseln je Sekunde für Lampen, Wand und Lampen im Raum */
  const dichte = (c: Choreography, von: number, bis: number, anchorMs: number | null | ((t: number) => number)) => {
    const bilder = Array.from({ length: Math.floor((bis - von) / DT) }, (_, i) => {
      const t = von + i * DT;
      return licht(c, t, typeof anchorMs === "function" ? anchorMs(t) : anchorMs);
    });
    return [
      bilder.map((f) => f.heads.reduce((a, h) => a + h.intensity, 0) / f.heads.length),
      bilder.map((f) => f.wall.level),
      bilder.map((f) => f.signal.brightness * (0.3 + 0.7 * f.signal.pulse)),
    ].map((hell) => jeSekunde(wechsel(hell)));
  };

  it.each([84, 100, 124, 140, 150, 165, 180, 195])(
    "%i BPM: im Aufbau und im Refrain höchstens drei Helligkeitswechsel je Sekunde, aber es pulst",
    (bpm) => {
      const c = geplant(bpm);
      const aufbau = c.staging!.builds[0]!;
      const refrain = c.phrases.find((p) => p.section === "chorus")!.startMs + 2 * c.barMs;
      for (const anchorMs of [null, 90])
        for (const [von, bis] of [
          [aufbau.startMs, aufbau.endMs],
          [refrain, refrain + 4000],
        ] as const)
          for (const n of dichte(c, von, bis, anchorMs)) {
            expect(n).toBeLessThanOrEqual(WECHSEL_MAX);
            expect(n).toBeGreaterThan(0);
          }
    },
  );

  it.each([140, 155, 165, 168])("%i BPM: auch wo die Takt-Uhr vor einem neuen Teil anzieht, höchstens drei je Sekunde", (bpm) => {
    const c = geplant(bpm);
    // der nächste Teil beginnt einen halben Schlag zu früh: die Uhr muss am stärksten anziehen
    const i = c.phrases.findIndex((p) => p.section === "chorus");
    const p = c.phrases[i]!;
    const ende = p.startMs + 31.5001 * c.beatMs;
    const d = {
      ...c,
      climaxes: [],
      phrases: [...c.phrases.slice(0, i), { ...p, endMs: ende }, { ...p, startMs: ende, endMs: 1e9 }],
    };
    for (const n of dichte(d, ende - 3500, ende, (t) => taktAnker(d, t))) expect(n).toBeLessThanOrEqual(WECHSEL_MAX);
  });

  it("über 168 BPM pulst es im halben Tempo, im schnellen Walzer auf die Eins – darunter wie bisher", () => {
    const takt = (bpm: number, schlaege: number) => ({ bpm, beatMs: 60_000 / bpm, barMs: (schlaege * 60_000) / bpm });
    expect([124, 150, 168, 170, 190].map((b) => lichtTempo(takt(b, 4)))).toEqual([1, 1, 1, 0.5, 0.5]);
    expect(lichtTempo(takt(180, 3))).toBeCloseTo(1 / 3);
    expect(lichtTempo(takt(140, 3))).toBe(1);
    expect(pulsMs(120)).toBe(500);
    for (let bpm = 60; bpm <= 220; bpm += 5) expect(pulsMs(bpm), `${bpm} BPM`).toBeGreaterThan(1000 / WECHSEL_MAX);
  });

  it.each([150, 165, 190])("%i BPM: die Lampen fahren am Einsatz nicht schneller als bei 120 BPM", (bpm) => {
    const fahrt = (c: Choreography) => {
      const at = c.climaxes[0]!.atMs;
      let schnell = 0;
      for (let t = at + 20; t < at + c.barMs - 20; t += 20)
        schnell = Math.max(schnell, Math.abs(licht(c, t).heads[7]!.pan - licht(c, t - 20).heads[7]!.pan) / 0.02);
      return schnell;
    };
    expect(fahrt(geplant(bpm))).toBeLessThan(1.1 * fahrt(geplant(120)));
  });

  it("im Stille-Takt bleibt das Licht auch im halben Tempo hell stehen: auf dem Höhepunkt des Pulses", () => {
    for (const bpm of [120, 180]) {
      const c = geplant(bpm);
      const still = { ...c, climaxes: [{ ...c.climaxes[0]!, cue: "stille" as const, countdown: false }] };
      const t = still.climaxes[0]!.atMs - 2 * c.beatMs;
      const halt = stillAt(still, t)!;
      const phase = (halt / c.beatMs) * lichtTempo(c);
      expect(phase - Math.floor(phase), `${bpm} BPM`).toBeCloseTo(0.06, 1);
    }
  });

  it("die Laser antworten höchstens dreimal je Sekunde auf die Hi-Hat, auch bei Sechzehnteln", () => {
    let letzte: number | null = null;
    const blitze = new Set<number>();
    for (let t = 0; t < 4000; t += 90) blitze.add((letzte = laserHat(letzte, t))!);
    expect(blitze.size).toBeGreaterThan(8);
    expect(blitze.size).toBeLessThanOrEqual(12);
    // ruhige Achtel bei 90 BPM kommen alle, nach einem Rücksprung geht es gleich weiter
    expect(laserHat(1000, 1334)).toBe(1334);
    expect(laserHat(50_000, 100)).toBe(100);
    expect(laserHat(null, 100)).toBe(100);
    expect(laserHat(100, null)).toBeNull();
  });
});
