import { describe, expect, it } from "vitest";
import { MOTION } from "@/components/stage/crowd/shared";
import { planChoreography } from "@/lib/dance/plan";
import { clapBpm } from "@/lib/live/crowd-sound";
import { fixtures } from "@/lib/song-context/fixtures";
import { clapRateAt, crowdKindsAt } from "@/lib/stage/crowd";
import { klatschTempo, sprungTempo } from "@/lib/stage/menge-tempo";

const takt = (bpm: number, schlaege = 4) => ({ bpm, beatMs: 60_000 / bpm, barMs: (schlaege * 60_000) / bpm });

describe("Tempo der Menge (lib/stage/menge-tempo.ts)", () => {
  it("springt nie öfter, als eine große Gruppe schafft, und nie langsamer als nötig", () => {
    for (let bpm = 60; bpm <= 220; bpm += 2) {
      const jeSekunde = (bpm / 60) * sprungTempo(takt(bpm));
      expect(jeSekunde, `${bpm} BPM`).toBeLessThanOrEqual(2.8 + 1e-9);
      if (bpm <= 168) expect(sprungTempo(takt(bpm)), `${bpm} BPM`).toBe(1);
      else expect(jeSekunde, `${bpm} BPM`).toBeGreaterThan(1.4);
    }
  });

  it("klatscht in dem Tempo, in dem man die Menge auch hört", () => {
    for (let bpm = 90; bpm <= 220; bpm += 2) expect(bpm * klatschTempo(takt(bpm)), `${bpm} BPM`).toBe(clapBpm(bpm));
  });

  it("im Walzer bleibt es beim ganzen Schlag", () => {
    expect([sprungTempo(takt(180, 3)), klatschTempo(takt(180, 3))]).toEqual([1, 1]);
  });

  it("im Anlauf doppelt so schnell, in schnellen Songs höchstens auf jeden Schlag; kein doppelter Klatscher", () => {
    const raten = (bpm: number) => {
      const c = planChoreography(fixtures.neonlicht!, bpm);
      const zeiten = Array.from({ length: 200 }, (_, i) => i * 1000);
      return [
        [...new Set(zeiten.map((t) => clapRateAt(c, t)))].sort(),
        // alle Fassungen des Klatschens über viele Songs
        new Set(Array.from({ length: 30 }, (_, n) => crowdKindsAt({ ...c, trackKey: `k-${n}` }, 46_000).clap)).has(2),
      ];
    };
    expect(raten(124)).toEqual([[1, 2], true]);
    expect(raten(180)).toEqual([[0.5, 1], false]);
  });

  it("im Shader hängen Hüpfen, Armstöße, Nicken und Rempeln am Sprungtempo", () => {
    for (const f of ["float hop(vec4 r)", "float stoss()", "float nod(vec4 r)"])
      expect(MOTION.slice(MOTION.indexOf(f)).split("\n  }\n")[0]!, f).toContain("huepfer()");
    expect(MOTION).toContain("uBeats * 1.5 * uSprung");
  });
});
