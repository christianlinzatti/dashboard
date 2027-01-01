import { describe, expect, it } from "vitest";
import { mergeObservation, observationSchema, type SongMemory } from "@/lib/song-memory/memory";
import { gemerkterSchlag, mergeRaster, RasterSammler, SchlagWahl } from "@/lib/song-memory/raster";

/** Meldungen wie vom Schlag-Ohr: viermal je Sekunde der letzte Schlag, mit etwas Wackeln; `tempo` in BPM zur Zeit (ms) */
function sammle(abMs: number, bisMs: number, tempo: (ms: number) => number, { start = 300, wackeln = 8, gesucht = 128 } = {}) {
  const s = new RasterSammler();
  let schlag = start;
  let jetzt = abMs;
  for (let i = 0; schlag < bisMs; i++) {
    const naechster = schlag + 60_000 / tempo(schlag);
    for (; jetzt < naechster; jetzt += 250) if (schlag >= abMs) s.dazu(schlag + (i % 3) * wackeln - wackeln, gesucht);
    schlag = naechster;
  }
  return s;
}

const neben = (ms: number, start: number, bpm: number) => {
  const q = ((ms - start) * bpm) / 60_000;
  return Math.abs(q - Math.round(q));
};

describe("Schlag je Song merken", () => {
  it("findet Lage und genaues Tempo, auch wenn mit gerundetem gesucht wurde", () => {
    const r = sammle(3000, 50_000, () => 127.6).raster()!;
    expect(r.bpm).toBeCloseTo(127.6, 1);
    expect(neben(r.ms, 300, 127.6)).toBeLessThan(0.05);
    // zurück bis zum Songanfang gerechnet stimmt er noch
    const m = gemerkterSchlag({ ...r, seen: 2 }, 0, 128)!;
    expect(neben(m.ms, 300, 127.6)).toBeLessThan(0.05);
  });

  it("merkt sich nichts bei zu wenig Musik, schwankendem Tempo oder springendem Schlag", () => {
    expect(new RasterSammler().raster()).toBeNull();
    expect(sammle(3000, 12_000, () => 128).raster()).toBeNull();
    expect(sammle(3000, 60_000, (ms) => 128 + 3 * Math.sin(ms / 6000)).raster()).toBeNull();
    const springt = sammle(3000, 30_000, () => 128);
    for (let i = 0; i < 80; i++) springt.dazu(30_300 + 234 + i * 468.75, 128);
    expect(springt.raster()).toBeNull();
  });

  it("fängt das Ohr auf der Hi-Hat an und rückt dann, zählt der lange Teil", () => {
    const s = new RasterSammler();
    for (let i = 0; i < 10; i++) s.dazu(3000 + 234 + i * 468.75, 128);
    for (let i = 10; i < 90; i++) s.dazu(3000 + i * 468.75, 128);
    expect(neben(s.raster()!.ms, 3000, 128)).toBeLessThan(0.02);
  });

  it("nach Zurückspulen, langer Lücke oder anderem Tempo fängt es von vorn an", () => {
    for (const [ms, bpm] of [
      [5000, 128],
      [55_000, 128],
      [30_500, 96],
    ] as const) {
      const s = sammle(3000, 30_000, () => 128);
      expect(s.raster()).not.toBeNull();
      s.dazu(ms, bpm);
      expect(s.raster()).toBeNull();
    }
  });

  it("gilt erst, wenn zwei Abspielungen dieselbe Stelle nennen – eine andere nimmt eine Stimme weg", () => {
    const schlag = 60_000 / 128;
    const a = mergeRaster(undefined, { ms: 3000, bpm: 128 })!;
    expect(gemerkterSchlag(a, 3100, 128)).toEqual({ ms: 3000, sicher: false });
    // dieselbe Stelle, zehn Schläge später gemessen und 20 ms daneben
    const b = mergeRaster(a, { ms: 3000 + 10 * schlag + 20, bpm: 128.1 })!;
    expect(b).toMatchObject({ ms: 3010, seen: 2 });
    expect(gemerkterSchlag(b, 3100, 128)!.sicher).toBe(true);
    const c = mergeRaster(b, { ms: 3000 + schlag / 2, bpm: 128 })!;
    expect(c).toEqual({ ...b, seen: 1 });
    expect(mergeRaster(c, { ms: 3000 + schlag / 2, bpm: 128 })).toEqual({ ms: 3000 + schlag / 2, bpm: 128, seen: 1 });
    expect(mergeRaster(b, undefined)).toBe(b);
  });

  it("nur nahe der gemessenen Stelle und im selben Tempo", () => {
    const r = { ms: 3000, bpm: 128, seen: 3 };
    expect(gemerkterSchlag(r, 40_000, 127)).not.toBeNull();
    expect(gemerkterSchlag(r, 90_000, 128)).toBeNull();
    expect(gemerkterSchlag(r, 3000, 96)).toBeNull();
    expect(gemerkterSchlag(undefined, 3000, 128)).toBeNull();
  });

  it("steht im Song-Gedächtnis neben dem Rest und verträgt ältere Einträge", () => {
    const obs = { trackKey: "x", drops: [], raster: { ms: 3000, bpm: 128 } };
    expect(observationSchema.parse(obs).raster).toEqual(obs.raster);
    expect(observationSchema.safeParse({ ...obs, raster: { ms: -5, bpm: 128 } }).success).toBe(false);
    const alt: SongMemory = { drops: [], plays: 4, bpm: 128, bpmSeen: 3 };
    const eins = mergeObservation(alt, obs);
    expect(eins.raster).toEqual({ ms: 3000, bpm: 128, seen: 1 });
    expect(mergeObservation(eins, obs).raster!.seen).toBe(2);
    expect(mergeObservation(eins, { drops: [] }).raster).toEqual(eins.raster);
  });

  it("der gemerkte gilt sofort, das Ohr übernimmt – ein Widerspruch muss sich erst halten", () => {
    const gemerkt = { ms: 1000, sicher: true };
    const einig = new SchlagWahl();
    expect(einig.push(null, gemerkt, 900, 470)).toBe(1000);
    expect(einig.push(1030, gemerkt, 1100, 470)).toBe(1030);
    expect(einig.push(null, gemerkt, 1200, 470)).toBeNull();

    const hihat = new SchlagWahl();
    expect(hihat.push(1235, gemerkt, 3000, 470)).toBe(1000);
    expect(hihat.push(1235, gemerkt, 8900, 470)).toBe(1000);
    expect(hihat.push(1235, gemerkt, 9000, 470)).toBe(1235);
    hihat.neuerSong();
    expect(hihat.push(null, gemerkt, 500, 470)).toBe(1000);

    // unbestätigt zählt nur das Ohr
    const neu = new SchlagWahl();
    expect(neu.push(null, { ms: 1000, sicher: false }, 900, 470)).toBeNull();
    expect(neu.push(1235, { ms: 1000, sicher: false }, 3000, 470)).toBe(1235);
  });
});
