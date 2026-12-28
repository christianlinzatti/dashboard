import { describe, expect, it } from "vitest";
import { DreierOhr } from "@/lib/audio/dreier";
import { memorySchema, mergeObservation, observationSchema, type SongMemory } from "@/lib/song-memory/memory";
import { dreierPasst, mitDreier, taktwechselAb } from "@/lib/song-memory/taktwechsel";
import { tempoVorab } from "@/lib/song-memory/tempo";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { taktOf } from "@/lib/song-context/takt";
import { rng } from "@/lib/dance/rng";

const FFT = 2048;
const RATE = 44100;
const BIN = RATE / FFT;

type Schlag = { bass?: number; mitte?: number; hoch?: number };

/** Ein Song aus dB-Spektren: je Schlag ein Muster (Anstieg in dB), das nachklingt, dazu Rauschen */
function hoere(ohr: DreierOhr, muster: Schlag[], { bpm = 100, dauerS = 80, abS = 0, bilder = 100, seed = "a" } = {}) {
  const r = rng(seed);
  const db = new Float32Array(FFT / 2);
  const treffer: { t: number; bpm: number }[] = [];
  for (let n = 0; n < dauerS * bilder; n++) {
    const t = n / bilder;
    const schlag = (t * bpm) / 60;
    const k = Math.floor(schlag);
    const klang = Math.exp((-(schlag - k) * 60) / bpm / 0.08);
    const s = muster[k % muster.length]!;
    for (let i = 0; i < db.length; i++) {
      const hz = i * BIN;
      const hub = hz < 250 ? s.bass : hz < 2000 ? s.mitte : s.hoch;
      db[i] = -70 + (hub ?? 0) * klang + r.next() * 4;
    }
    const h = ohr.push(db, RATE, FFT, abS + t);
    if (h) treffer.push({ t, bpm: h });
  }
  return treffer;
}

const WALZER: Schlag[] = [{ bass: 30 }, { mitte: 18, hoch: 12 }, { mitte: 18, hoch: 12 }];
const VIERER: Schlag[] = [{ bass: 30 }, { mitte: 20, hoch: 25 }, { bass: 26 }, { mitte: 20, hoch: 25 }];

describe("Dreiertakt aus dem Klang (lib/audio/dreier.ts)", () => {
  it.each([84, 100, 126, 168])("hört den Walzer bei %i BPM, und erst nach zwei Treffern aus verschiedener Musik", (bpm) => {
    const treffer = hoere(new DreierOhr(), WALZER, { bpm });
    expect(treffer.length).toBeGreaterThan(1);
    expect(treffer[0]!.t).toBeGreaterThanOrEqual(49);
    expect(treffer[0]!.t).toBeLessThan(61);
    for (const x of treffer) expect(Math.abs(x.bpm / bpm - 1)).toBeLessThan(0.02);
  });

  it("auch mit nur 30 Bildern je Sekunde (langsames Gerät)", () => {
    expect(hoere(new DreierOhr(), WALZER, { bilder: 30 }).length).toBeGreaterThan(1);
  });

  it.each([84, 100, 126, 168])("ein gerader Takt bei %i BPM ist keiner", (bpm) => {
    expect(hoere(new DreierOhr(), VIERER, { bpm })).toEqual([]);
  });

  it("gleichförmige Schläge und Stille auch nicht", () => {
    expect(hoere(new DreierOhr(), [{ bass: 30, hoch: 20 }])).toEqual([]);
    expect(hoere(new DreierOhr(), [{}])).toEqual([]);
  });

  it("ein Songwechsel fängt von vorn an", () => {
    const ohr = new DreierOhr();
    expect(hoere(ohr, WALZER).length).toBeGreaterThan(0);
    ohr.reset();
    expect(hoere(ohr, VIERER, { abS: 80 })).toEqual([]);
    ohr.reset();
    expect(hoere(ohr, WALZER, { abS: 160 })[0]!.t).toBeGreaterThanOrEqual(49);
  });
});

const lied = (title: string, genres: string[] = [], dreier?: { bpm: number }) => ({
  track: { title },
  music: { genres },
  memory: { dreier },
});

describe("Gehörter Dreiertakt: Taktart und Song-Gedächtnis", () => {
  it("macht aus einem Song ohne passenden Titel einen Walzer", () => {
    expect(taktOf(lied("Unterwegs", ["pop"]), "")).toBe(4);
    expect(taktOf(lied("Unterwegs", ["pop"], { bpm: 98 }), "")).toBe(3);
  });

  it("Titel und Genre, die dagegen sprechen, gelten weiter", () => {
    for (const [titel, genre] of [
      ["Radetzkymarsch", "classical"],
      ["Unterwegs", "german hip hop"],
      ["Unterwegs", "thrash metal"],
      ["Unterwegs", "deutschpunk"],
    ] as const)
      expect(taktOf(lied(titel, [genre], { bpm: 98 }), ""), `${titel}, ${genre}`).toBe(4);
  });

  const gehoert = { drops: [], dreier: 98 };
  const ueberhoert = { drops: [], energy: [40, 50, 60] };
  const nach = (...o: Parameters<typeof mergeObservation>[1][]) =>
    o.reduce<SongMemory | null>((m, x) => mergeObservation(m, x), null)!;

  it("einmal überhört vergisst ihn nicht, zweimal schon", () => {
    expect(nach(gehoert).dreier).toEqual({ bpm: 98, seen: 2 });
    expect(nach(gehoert, ueberhoert).dreier).toEqual({ bpm: 98, seen: 1 });
    expect(nach(gehoert, ueberhoert, ueberhoert).dreier).toBeUndefined();
    // nur kurz reingehört sagt nichts
    expect(nach(gehoert, { drops: [] }, { drops: [] }, { drops: [] }).dreier?.seen).toBe(2);
    // oft gehört: nicht endlos viele Stimmen
    expect(nach(gehoert, gehoert, gehoert, gehoert, gehoert).dreier?.seen).toBe(6);
  });

  it("übersteht Speichern und Melden", () => {
    expect(memorySchema.parse(nach(gehoert)).dreier).toEqual({ bpm: 98, seen: 2 });
    expect(observationSchema.parse({ trackKey: "x", ...gehoert }).dreier).toBe(98);
    expect(observationSchema.safeParse({ trackKey: "x", drops: [], dreier: 9 }).success).toBe(false);
  });

  it("sein Tempo gilt vor der Quelle: die nennt oft punktierte Schläge", () => {
    expect(tempoVorab(59, { bpm: 118, bpmSeen: 3, dreier: { bpm: 178, seen: 2 } })).toEqual({ hint: 178, start: 178 });
  });
});

describe("Mitten im Song in den Walzer wechseln (lib/song-memory/taktwechsel.ts)", () => {
  const song: SongStatic = { ...fixtures.neonlicht!, music: { genres: ["pop"] } as SongStatic["music"] };
  const abschnitte = song.lyrics!.sections;

  it("zum nächsten Abschnitt", () => {
    const refrain = abschnitte[2]!.startMs;
    expect(taktwechselAb(song, refrain - 8000)).toBe(refrain);
  });

  it("sofort, wenn lange keiner kommt oder keiner bekannt ist", () => {
    expect(taktwechselAb({ ...song, lyrics: undefined } as unknown as SongStatic, 50_000)).toBe(50_000);
  });

  it("kurz vor Schluss nicht mehr, und nicht, wenn der Takt schon bekannt ist", () => {
    expect(taktwechselAb(song, song.track.durationMs - 30_000)).toBeNull();
    expect(taktwechselAb(mitDreier(song, 98), 40_000)).toBeNull();
  });

  it("danach tanzt die Crew im Dreiertakt und im gehörten Tempo", () => {
    const neu = mitDreier(song, 98);
    expect(taktOf(neu, "")).toBe(3);
    expect(neu.music.bpmHint).toBe(98);
    expect(dreierPasst(song, 98)).toBe(true);
    expect(dreierPasst({ ...song, music: { ...song.music, genres: ["techno"] } }, 98)).toBe(false);
  });
});
