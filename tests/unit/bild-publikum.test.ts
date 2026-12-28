import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { rng } from "@/lib/dance/rng";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import {
  anlaesse,
  ballonAt,
  BALLONS,
  bildPublikumAt,
  crowdMitBild,
  schirmTraeger,
  type BildPublikum,
  type Strecke,
} from "@/lib/stage/bild-publikum";
import { crowdAt, crowdSpots } from "@/lib/stage/crowd";
import { ballAt, ballMitFlamingos, BALLS, flamingoAt, FLAMINGOS } from "@/lib/stage/crowd-props";

/** Song mit Strophen von je 20 s, dazwischen `pause` ms ohne Gesang; je Strophe vier gleiche Zeilen */
const lied = (strophen: string[], pause = 0): SongStatic => {
  const vorlage = fixtures.neonlicht!;
  const ab = (i: number) => i * (20_000 + pause);
  return {
    ...vorlage,
    track: { ...vorlage.track, title: "x" },
    show: undefined,
    lyrics: {
      ...vorlage.lyrics!,
      lines: strophen.flatMap((text, i) =>
        [0, 1, 2, 3].map((k) => ({
          ...vorlage.lyrics!.lines[0]!,
          text,
          words: undefined,
          startMs: ab(i) + k * 5000,
          endMs: ab(i) + k * 5000 + 4500,
        })),
      ),
      sections: strophen.map((_, i) => ({ kind: "verse" as const, startMs: ab(i), endMs: ab(i) + 20_000 })),
    },
  } as SongStatic;
};
const NICHTS: BildPublikum = { regen: 0, strand: 0, sterne: 0, feuerwerk: 0, ballons: 0 };

describe("Publikum reagiert auf das Wandbild", () => {
  it.each([
    ["Der Regen fällt", "regen"],
    ["Donner und Blitz", "regen"],
    ["Wir liegen am Strand", "strand"],
    ["Unter tausend Sternen", "sterne"],
    ["Ein Feuerwerk für dich", "feuerwerk"],
    ["Neunundneunzig Luftballons", "ballons"],
  ] as const)("„%s“ → %s", (text, anlass) => {
    expect(bildPublikumAt(lied([text]), 10_000)).toEqual({ ...NICHTS, [anlass]: 1 });
  });

  it("im Regen am Strand fliegen keine Bälle", () => {
    expect(bildPublikumAt(lied(["Regen am Strand"]), 10_000)).toEqual({ ...NICHTS, regen: 1 });
  });

  it("setzt weich ein und aus und bleibt über kurze Pausen", () => {
    const kurz = lied(["Der Regen fällt", "Der Regen auf dem Meer"], 4000);
    expect(anlaesse(kurz).regen).toEqual([[0, 44_000]]);
    expect(bildPublikumAt(kurz, 22_000).regen).toBe(1);
    expect(bildPublikumAt(kurz, 0).regen).toBe(0);
    expect(bildPublikumAt(kurz, 1250).regen).toBeCloseTo(0.5);
    expect(bildPublikumAt(kurz, 43_000).regen).toBeCloseTo(0.5);
    expect(anlaesse(lied(["Der Regen fällt", "Der Regen auf dem Meer"], 10_000)).regen).toHaveLength(2);
  });

  it("hebt Handys unter Sternen und Wunderkerzen beim Feuerwerk, sonst bleibt die Regie, wie sie ist", () => {
    const song = fixtures.neonlicht!;
    const c = planChoreography(song, song.music.bpmHint ?? 120);
    const t = 20_000;
    const ohne = crowdAt(c, t);
    expect(crowdAt(c, t, { bild: NICHTS })).toEqual(ohne);
    expect(crowdAt(c, t, { bild: { ...NICHTS, sterne: 1 } }).phones).toBeGreaterThan(ohne.phones + 0.2);
    const fest = crowdAt(c, t, { bild: { ...NICHTS, feuerwerk: 1 } });
    expect(fest.phones).toBeCloseTo(0.35);
    expect(fest.hands).toBeGreaterThanOrEqual(0.6);
  });

  it("nimmt nichts weg, was schon stärker ist", () => {
    const voll = crowdAt(planChoreography(fixtures.neonlicht!, 124), 45_000);
    const f = { ...voll, phones: 0.9, hands: 1, jump: 1, sway: 1 };
    expect(crowdMitBild(f, { ...NICHTS, sterne: 1, feuerwerk: 1 })).toEqual(f);
  });
});

describe("Wasserbälle und Flamingos", () => {
  it("fliegen übereinander weg, nicht durcheinander durch, und ohne Sprung", () => {
    let min = 9;
    for (let i = 0; i < BALLS; i++) {
      let vor = ballMitFlamingos(i, 0)[1];
      for (let t = 0; t < 240_000; t += 50) {
        const [x, y, z] = ballMitFlamingos(i, t);
        expect(y).toBeGreaterThanOrEqual(ballAt(i, t)[1]);
        expect(Math.abs(y - vor)).toBeLessThan(0.3);
        vor = y;
        for (let f = 0; f < FLAMINGOS; f++) {
          const [a, b, c] = flamingoAt(f, t).pos;
          // Schwimmreifen samt Hals: gut einen halben Meter breit und hoch
          if (Math.hypot(a - x, c - z) < 1.1) min = Math.min(min, y - b);
        }
      }
    }
    expect(min).toBeGreaterThan(0.95);
    expect(min).toBeLessThan(9);
  });
});

describe("Luftballons", () => {
  const strecken: Strecke[] = [[10_000, 30_000]];
  const alle = (t: number) => Array.from({ length: BALLONS }, (_, i) => ballonAt(i, t, strecken)).filter((b) => b !== null);

  it("steigen erst, wenn das Bild da ist, und danach nur noch zu Ende", () => {
    expect(alle(9_999)).toHaveLength(0);
    expect(alle(25_000).length).toBeGreaterThan(BALLONS * 0.8);
    expect(alle(33_000).length).toBeGreaterThan(0);
    expect(alle(39_100)).toHaveLength(0);
  });

  it("jeder Ballon steigt stetig", () => {
    for (let i = 0; i < BALLONS; i++) {
      let vor: ReturnType<typeof ballonAt> = null;
      for (let t = 10_000; t < 18_000; t += 100) {
        const b = ballonAt(i, t, strecken);
        // eine neue Runde beginnt wieder unten in der Menge
        if (b && vor && b.pos[1] < vor.pos[1]) expect(b.pos[1]).toBeLessThan(0.6);
        vor = b;
      }
    }
  });
});

describe("Regenschirme", () => {
  const spots = crowdSpots(520, rng("publikum").next);
  const spot = Float32Array.from({ length: 520 * 3 }, (_, k) => spots[Math.floor(k / 3) * 7 + (k % 3)]!);
  const plaetze = (s: Float32Array) =>
    [...s.keys()].filter((i) => s[i]! > 0).map((i) => [spot[i * 3]!, spot[i * 3 + 1]!] as const);

  it("stehen nicht ineinander, und auch bei kleinem Publikum gibt es welche", () => {
    const p = plaetze(schirmTraeger(spot, []));
    expect(p.length).toBeGreaterThan(30);
    p.forEach(([x, z], i) => p.slice(i + 1).forEach(([a, b]) => expect(Math.hypot(a - x, b - z)).toBeGreaterThan(0.9)));
    expect([...schirmTraeger(spot, []).subarray(0, 140)].filter((s) => s > 0).length).toBeGreaterThan(12);
  });

  it("wer ein Schild trägt, hat keinen", () => {
    const erste = [...schirmTraeger(spot, []).keys()].filter((i) => schirmTraeger(spot, [])[i]! > 0).slice(0, 5);
    const ohne = schirmTraeger(spot, erste);
    expect(erste.map((i) => ohne[i])).toEqual([0, 0, 0, 0, 0]);
  });
});
