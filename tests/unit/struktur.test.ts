import { describe, expect, it } from "vitest";
import { klangbild, KLANGBILD_FFT, TOENE } from "@/lib/audio/klangbild";
import { planChoreography } from "@/lib/dance/plan";
import { abschnitteOf, aufbauQuelle, forcedStruktur, mitStruktur } from "@/lib/song-context/abschnitte";
import { derive } from "@/lib/song-context/derive";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { SongStatic } from "@/lib/song-context/schema";
import { mergeObservation, observationSchema } from "@/lib/song-memory/memory";
import { aufTakte, mergeStruktur, strukturAus, STRUKTUR_BIN_MS, type Struktur } from "@/lib/song-memory/struktur";
import { rng } from "@/lib/dance/rng";

const RATE = 48_000;

/** dB-Spektrum aus einzelnen Tönen (Hz) über einem Rauschteppich; jeder Ton so breit wie im Browser (Blackman-Fenster) */
function spektrum(toene: number[], db = -30, boden = -90) {
  const out = new Float32Array(KLANGBILD_FFT / 2).fill(boden);
  for (const hz of toene) {
    const m = (hz / RATE) * KLANGBILD_FFT;
    for (let i = Math.floor(m) - 2; i <= Math.ceil(m) + 2; i++) out[i] = Math.max(out[i]!, db - 6 * (i - m) ** 2);
  }
  return out;
}
const staerkste = (v: number[], n: number) =>
  v
    .slice(0, TOENE)
    .map((x, k) => [x, k] as const)
    .sort((a, b) => b[0] - a[0])
    .slice(0, n)
    .map(([, k]) => k)
    .sort((a, b) => a - b);

describe("Klangbild", () => {
  it("erkennt die Töne eines Akkords, egal in welcher Oktave und wie laut", () => {
    // C-Dur: c (0), e (4), g (7)
    expect(staerkste(klangbild(spektrum([130.8, 329.6, 784]), RATE), 3)).toEqual([0, 4, 7]);
    expect(staerkste(klangbild(spektrum([261.6, 164.8, 392], -70, -110), RATE), 3)).toEqual([0, 4, 7]);
    // a-Moll: c, e, a
    expect(staerkste(klangbild(spektrum([220, 261.6, 659.3]), RATE), 3)).toEqual([0, 4, 9]);
  });

  it("Rauschen hat keine Töne, aber einen Pegel", () => {
    const v = klangbild(new Float32Array(KLANGBILD_FFT / 2).fill(-40), RATE);
    expect(v.slice(0, TOENE).every((x) => x === 0)).toBe(true);
    expect(v.slice(TOENE).every((x) => Math.abs(x + 40) < 0.5)).toBe(true);
  });
});

/** Teile mit eigener Akkordfolge (Grundtöne, je 2 s), Lautstärke (dB) und Länge (s) */
const TEILE: Record<string, { folge: number[]; db: number }> = {
  i: { folge: [0, 0, 5, 5], db: -42 },
  v: { folge: [0, 9, 5, 7], db: -34 },
  p: { folge: [2, 4, 5, 11], db: -32 },
  c: { folge: [5, 0, 7, 9], db: -28 },
  b: { folge: [10, 3, 8, 1], db: -36 },
  o: { folge: [0, 5, 0, 5], db: -44 },
};
function song(form: [string, number][], opts: { lauter?: number; tonart?: (i: number) => number } = {}) {
  const { next: r } = rng("struktur");
  const bins: number[][] = [];
  const grenzen: number[] = [];
  form.forEach(([k, s], nr) => {
    grenzen.push(bins.length * STRUKTUR_BIN_MS);
    const { folge, db } = TEILE[k]!;
    for (let i = 0; i < s * 2; i++) {
      const g = folge[Math.floor(i / 4) % 4]! + (opts.tonart?.(nr) ?? 0);
      const ton = Array.from({ length: TOENE }, () => 0.002 + r() * 0.004);
      for (const x of [0, 4, 7]) ton[(g + x) % 12]! += 0.03 * (0.7 + r() * 0.6);
      bins.push([...ton, ...Array.from({ length: 5 }, () => db + (opts.lauter ?? 0) + r() * 3)]);
    }
  });
  return { bins, ms: bins.length * STRUKTUR_BIN_MS, grenzen };
}
const FORM: [string, number][] = [
  ["i", 10],
  ["v", 24],
  ["p", 12],
  ["c", 24],
  ["v", 24],
  ["p", 12],
  ["c", 24],
  ["b", 16],
  ["c", 24],
  ["o", 12],
];

describe("Songstruktur aus Wiederholungen", () => {
  it("findet Intro, Strophe, Vorrefrain, Refrain, Bridge und Outro", () => {
    const { bins, ms, grenzen } = song(FORM);
    const s = strukturAus(bins, ms)!;
    expect(s.sections.map((x) => x.kind)).toEqual([
      "intro",
      "verse",
      "prechorus",
      "chorus",
      "verse",
      "prechorus",
      "chorus",
      "bridge",
      "chorus",
      "outro",
    ]);
    // Refrains setzen hörbar ein und sitzen genau; fast gleich laute Übergänge (Strophe → Vorrefrain) sind unschärfer
    s.sections.forEach((x, i) => expect(Math.abs(x.startMs - grenzen[i]!)).toBeLessThanOrEqual(x.kind === "chorus" ? 0 : 1500));
    // lückenlos bis zum Ende
    s.sections.slice(1).forEach((x, i) => expect(x.startMs).toBe(s.sections[i]!.endMs));
    expect(s.sections.at(-1)!.endMs).toBe(ms);
  });

  it("die Lautstärke der Anlage spielt keine Rolle", () => {
    const a = song(FORM);
    const b = song(FORM, { lauter: -25 });
    expect(strukturAus(b.bins, b.ms)!.sections).toEqual(strukturAus(a.bins, a.ms)!.sections);
  });

  it("letzter Refrain zwei Halbtöne höher (Rückung) ist immer noch der Refrain", () => {
    const { bins, ms } = song(FORM, { tonart: (i) => (i === 8 ? 2 : 0) });
    expect(strukturAus(bins, ms)!.sections.filter((s) => s.kind === "chorus")).toHaveLength(3);
  });

  it("ohne Wiederholung, bei Gleichförmigem, zu kurz oder halb gehört: lieber nichts", () => {
    const einmalig = song([
      ["i", 20],
      ["v", 30],
      ["c", 30],
      ["b", 30],
    ]);
    expect(strukturAus(einmalig.bins, einmalig.ms)).toBeNull();
    const gleich = song([["v", 180]]);
    expect(strukturAus(gleich.bins, gleich.ms)).toBeNull();
    const { bins, ms } = song(FORM);
    expect(strukturAus(bins.slice(0, 60), 30_000)).toBeNull();
    expect(strukturAus(bins.slice(0, 200), ms)).toBeNull();
    expect(strukturAus([], ms)).toBeNull();
  });

  it("kurze Lücken (pausiert) stören nicht", () => {
    const { bins, ms } = song(FORM);
    const luecke = bins.map((b, i) => (i > 100 && i < 108 ? null : b));
    expect(strukturAus(luecke, ms)!.sections.filter((s) => s.kind === "chorus")).toHaveLength(3);
  });

  it("Grenzen rücken gemeinsam aufs Taktraster, ohne Raster bleiben sie", () => {
    // Takte bei 300 + k × 2000, gemessen mit bis zu 0,4 s Fehler
    const wahr = [8300, 24_300, 40_300, 56_300, 72_300, 88_300];
    const fehler = [200, -300, 400, -100, -400, 200];
    const g = aufTakte(
      wahr.map((w, i) => w + fehler[i]!),
      2000,
    );
    g.forEach((x, i) => expect(Math.abs(x - wahr[i]!)).toBeLessThan(60));
    const wild = [0, 500, 1000, 1500];
    expect(aufTakte(wild, 2000)).toEqual(wild);
    expect(aufTakte([1000, 5000, 9000], 0)).toEqual([1000, 5000, 9000]);
  });
});

const S = (sicher: number, start = 40_000, ende = 200_000): Struktur => ({
  sicher,
  sections: [
    { kind: "verse", startMs: 0, endMs: start },
    { kind: "chorus", startMs: start, endMs: start + 30_000 },
    { kind: "verse", startMs: start + 30_000, endMs: 120_000 },
    { kind: "chorus", startMs: 120_000, endMs: 150_000 },
    { kind: "outro", startMs: 150_000, endMs: ende },
  ],
});

describe("Struktur im Song-Gedächtnis", () => {
  it("die klarere Messung gilt, bei gleicher bleibt die alte; andere Länge = andere Version", () => {
    expect(mergeStruktur(S(1), S(1.1, 50_000))).toEqual(S(1));
    expect(mergeStruktur(S(1), S(2, 50_000))).toEqual(S(2, 50_000));
    expect(mergeStruktur(S(2), S(0.5, 40_000, 230_000))).toEqual(S(0.5, 40_000, 230_000));
    const m = mergeObservation(null, { drops: [], struktur: S(1) });
    expect(m.struktur).toEqual(S(1));
    // ein Abspielen ohne Ergebnis vergisst nichts
    expect(mergeObservation(m, { drops: [1000] }).struktur).toEqual(S(1));
  });

  it("die Schnittstelle nimmt nur gültige Abschnitte", () => {
    const o = { trackKey: "x", drops: [] };
    expect(observationSchema.safeParse({ ...o, struktur: S(1) }).success).toBe(true);
    expect(
      observationSchema.safeParse({ ...o, struktur: { sicher: 1, sections: [{ kind: "refrain", startMs: 0, endMs: 1 }] } })
        .success,
    ).toBe(false);
  });
});

describe("Struktur auf der Bühne", () => {
  const { lyrics, ...rest } = neonlicht;
  const dur = neonlicht.track.durationMs;
  const memory = { drops: [], plays: 1, struktur: { sections: lyrics!.sections, sicher: 1 } };
  const ohneText = { ...rest, memory } as SongStatic;

  it("ohne Lyrics plant die Bühne die Refrains dort, wo sie klingen", () => {
    const refrains = (s: SongStatic) => [
      ...new Set(
        planChoreography(s, 124)
          .phrases.filter((p) => p.section === "chorus")
          .map((p) => p.startMs),
      ),
    ];
    const ersterRefrain = lyrics!.sections.find((s) => s.kind === "chorus")!.startMs;
    expect(refrains(ohneText)[0]).toBe(ersterRefrain);
    expect(refrains({ ...rest } as SongStatic)).toEqual([]);
    expect(derive(ohneText, ersterRefrain + 1000).isChorus).toBe(true);
    expect(aufbauQuelle(ohneText)).toBe("Klang");
    expect(aufbauQuelle({ ...rest } as SongStatic)).toBe("geschätzt");
  });

  it("Lyrics mit Refrain gehen vor, ohne brauchbaren hilft der Klang", () => {
    const mit = { ...neonlicht, memory: { ...memory, struktur: S(1) } } as SongStatic;
    expect(mitStruktur(mit)).toBe(mit);
    expect(abschnitteOf(mit)).toBe(neonlicht.lyrics!.sections);
    for (const kind of ["verse", "chorus"] as const) {
      const block = { ...mit, lyrics: { ...lyrics!, sections: [{ kind, startMs: 0, endMs: dur }] } };
      const neu = mitStruktur<SongStatic>(block);
      expect(neu.lyrics!.sections.filter((s) => s.kind === "chorus")).toHaveLength(2);
      expect(neu.lyrics!.lines).toBe(lyrics!.lines);
      expect(aufbauQuelle(neu)).toBe("Klang");
    }
    // reiner Text ohne Zeiten: die Lyrics bleiben, die Bühne nimmt den Klang
    const text = { ...mit, lyrics: { ...lyrics!, quality: "plain" as const, sections: [] } };
    expect(mitStruktur(text)).toBe(text);
    expect(abschnitteOf(text)).toEqual(S(1).sections);
  });

  it("wo laut Lyrics niemand singt, ist es ein Instrumentalteil", () => {
    const zeilen = lyrics!.lines.filter((l) => l.startMs < 70_000);
    const s = mitStruktur<SongStatic>({
      ...neonlicht,
      memory: { ...memory, struktur: S(1) },
      lyrics: { ...lyrics!, lines: zeilen, sections: [] },
    });
    expect(s.lyrics!.sections.map((x) => x.kind)).toEqual(["verse", "chorus", "instrumental", "chorus", "outro"]);
  });

  it("?struktur=1 nur auf Wunsch", () => {
    expect(forcedStruktur(neonlicht, "")).toBe(neonlicht);
    expect(forcedStruktur(neonlicht, "?struktur=1").lyrics).toBeUndefined();
    expect(abschnitteOf(forcedStruktur(neonlicht, "?struktur=1"))).toEqual(lyrics!.sections);
  });
});
