import { describe, expect, it } from "vitest";
import {
  atemAt,
  ATEM_MS,
  BLICK_KOPF,
  BLICK_RUMPF,
  blickDrehung,
  einsaetzeOf,
  einsatzNickAt,
  fillBlickAt,
  gesangsEinsaetze,
  gesangsFenster,
  mikroAt,
  soloBlickAt,
} from "@/lib/dance/blicke";
import { lipsyncTracks } from "@/lib/dance/lipsync";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { blocksOf } from "@/lib/stage/show-arc";

const seg = (startMs: number, endMs: number) => ({ startMs, endMs, open: 1, round: 0 });

describe("Gesangseinsatz", () => {
  it("zählt nur nach einer Pause", () => {
    expect(einsaetzeOf([seg(5000, 5500), seg(5600, 6000), seg(8000, 8400), seg(9000, 9100)])).toEqual([5000, 8000]);
    expect(einsaetzeOf(undefined)).toEqual([]);
  });

  it("vorher Luft holen, beim Singen ausgeatmet", () => {
    const e = [{ id: "a", atMs: 10_000 }];
    expect(atemAt(e, "a", 10_000 - ATEM_MS - 1)).toBe(0);
    expect(atemAt(e, "a", 9_950)).toBeCloseTo(1);
    expect(atemAt(e, "a", 10_300)).toBe(0);
    expect(atemAt(e, "b", 9_950)).toBe(0);
  });

  it("Mikrofon am Mund, solange gesungen wird – kurze Lücken zählen nicht als Pause", () => {
    const f = gesangsFenster([seg(5000, 5500), seg(6000, 7000), seg(9000, 9400)]);
    expect(f).toEqual([
      [5000, 7000],
      [9000, 9400],
    ]);
    expect(gesangsFenster(undefined)).toEqual([]);
    expect(mikroAt(f, 5000 - ATEM_MS)).toBe(0);
    for (const t of [5000, 5750, 7000]) expect(mikroAt(f, t)).toBe(1);
    expect(mikroAt(f, 8000)).toBe(0);
    expect(mikroAt(f, 20_000)).toBe(0);
    // ohne Sprung hinauf und herunter
    for (let t = 4000; t < 10_500; t += 16) expect(Math.abs(mikroAt(f, t + 16) - mikroAt(f, t))).toBeLessThan(0.07);
  });

  it("die anderen nicken im Schlag davor – nicht, wer selbst einsetzt", () => {
    const e = [
      { id: "a", atMs: 10_000 },
      { id: "b", atMs: 10_100 },
    ];
    expect(einsatzNickAt(e, "c", 9_750, 500)).toBeGreaterThan(0.9);
    expect(einsatzNickAt(e, "c", 9_400, 500)).toBe(0);
    expect(einsatzNickAt(e, "b", 9_750, 500)).toBe(0);
    expect(einsatzNickAt(e.slice(0, 1), "a", 9_750, 500)).toBe(0);
  });

  it("Neonlicht: beide Sänger haben Einsätze", () => {
    const by = new Map(neonlicht.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    const e = gesangsEinsaetze(
      lipsyncTracks(neonlicht, (a) => (a ? by.get(a) : undefined)),
      neonlicht.cast,
      neonlicht.cast[0]!.avatarId,
    );
    expect(new Set(e.map((x) => x.id)).size).toBe(2);
    expect(e[0]!.atMs).toBeGreaterThanOrEqual(12_500);
  });
});

describe("Fill und Solo", () => {
  const c = planChoreography(fixtures.funkenflug!, 132);
  it("Blick zum Schlagzeuger am Abschnittsende, Nicken auf die Eins", () => {
    const refrain = blocksOf(c).find((b) => b.section === "chorus")!.startMs;
    expect(fillBlickAt(c, refrain - 4 * c.beatMs)).toBeNull();
    expect(fillBlickAt(c, refrain - 1.5 * c.beatMs)!.blick).toBe(1);
    expect(fillBlickAt(c, refrain)!.nick).toBeCloseTo(1);
    expect(fillBlickAt(c, refrain + 1.5 * c.beatMs)).toBeNull();
    // mitten im Abschnitt und am Songanfang nichts
    expect(fillBlickAt(c, refrain + 8 * c.beatMs)).toBeNull();
    expect(fillBlickAt(c, 0)).toBeNull();
  });

  it("Zuwenden zum Solisten: zu Beginn ganz, dann immer wieder kurz", () => {
    const solo = c.phrases.find((p) => p.solo)!;
    expect(soloBlickAt(c, solo.startMs - 10, 0)).toBe(0);
    expect(soloBlickAt(c, solo.startMs + 3 * c.beatMs, 0)).toBe(1);
    expect(soloBlickAt(c, solo.startMs + 12 * c.beatMs, 0)).toBe(0);
    // versetzt: nicht alle im selben Bild
    expect(soloBlickAt(c, solo.startMs + 0.5 * c.beatMs, 0.9)).toBe(0);
  });

  it("erst der Kopf, dann der Oberkörper – beide begrenzt", () => {
    expect(blickDrehung(0, [0, 0], [1, 2])).toEqual({ kopf: expect.closeTo(Math.atan2(1, 2)), rumpf: 0 });
    expect(blickDrehung(0, [0, 0], [2, -1])).toEqual({ kopf: BLICK_KOPF, rumpf: BLICK_RUMPF });
    expect(blickDrehung(Math.PI / 2, [0, 0], [1, 0]).kopf).toBeCloseTo(0);
  });
});
