import { describe, expect, it } from "vitest";
import { EinsOhr } from "@/lib/audio/eins-ohr";
import { FFT, MicAnalyse } from "@/lib/audio/mic";
import { planChoreography } from "@/lib/dance/plan";
import { taktAnker } from "@/lib/dance/taktuhr";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { einsenImSong, forcedEinsen } from "@/lib/song-memory/eins-im-song";
import { abschnitteAufEins, aufEins, EinsenSammler, mergeEinsen } from "@/lib/song-memory/einsen";
import { mergeObservation } from "@/lib/song-memory/memory";
import { einsatzFuer } from "@/lib/stage/uebergabe";

const RATE = 48_000;
const HZ = RATE / FFT;
const BPM = 120;
const SCHLAG_S = 60 / BPM;

type Takt = {
  bass: readonly number[];
  snare: readonly number[];
  grundton: (takt: number) => number;
  /** was am Schlag `n` (gezählt ab der ersten Eins) spielt; ohne Angabe alles */
  spielt?: (n: number) => { bass: boolean; hihat: boolean };
};
const POP: Takt = { bass: [0, 2], snare: [1, 3], grundton: (takt) => [0, 5, 7, 9][takt % 4]! };
const TECHNO: Takt = { bass: [0, 1, 2, 3], snare: [], grundton: () => 0 };

/** Techno, in dem Bassdrum und Hi-Hat abwechselnd aus- und wieder einsetzen, an den genannten Schlägen */
const mitUmbruechen = (an: readonly number[]): Takt => ({
  ...TECHNO,
  spielt: (n) => {
    const teil = an.filter((a) => n >= a).length % 4;
    return { bass: teil !== 3, hihat: teil !== 1 };
  },
});

/** Spielt dem Ohr Takte vor, deren Eins auf `eins` (gezählte Schläge ab 0) liegt; gibt die gehörten Einsen (s) zurück */
function hoere(ohr: EinsOhr, was: Takt, eins: number, schlaege: number, ab = 0): number[] {
  const out: number[] = [];
  for (let i = 0; i < schlaege * SCHLAG_S * 50; i++) {
    const t = ab + i / 50;
    const q = i / 50 / SCHLAG_S;
    const n = Math.floor(q + 1e-9);
    const stelle = (((n - eins) % 4) + 4) % 4;
    const seit = (q - n) * SCHLAG_S;
    const klingt = (an: boolean, dauer: number) => (an && seit < dauer ? 40 : 0);
    const spielt = was.spielt?.(n - eins) ?? { bass: true, hihat: true };
    const hihat = spielt.hihat && (seit * 1000) % 250 < 25 ? 30 : 0;
    const db = Float32Array.from({ length: FFT / 2 }, (_, k) => {
      const hz = k * HZ;
      if (hz < 150) return -90 + klingt(spielt.bass && was.bass.includes(stelle), 0.1);
      if (hz > 1200 && hz < 6000) return -90 + klingt(was.snare.includes(stelle), 0.08);
      return hz > 6000 ? -90 + hihat : -90;
    });
    ohr.bild(db, RATE, FFT, t);
    if (i % 6 === 0) {
      const ton = was.grundton(Math.floor((n - eins + 8) / 4));
      const klasse = Array.from({ length: 12 }, (_, k) => (k === ton ? 1 : 0.05));
      ohr.ton(klasse, klasse, t + 0.17);
    }
    if (i % 12 === 0) {
      const e = ohr.schlag(ab + n * SCHLAG_S, BPM, t);
      if (e !== null) out.push(e);
    }
  }
  return out;
}
const stelleVon = (s: number) => Math.round(s / SCHLAG_S) % 4;

describe("Eins im Takt hören", () => {
  it.each([0, 1, 2, 3])("findet die Eins auf Schlag %i an Bassdrum, Snare und Akkordwechsel", (eins) => {
    const gehoert = hoere(new EinsOhr(), POP, eins, 40);
    expect(gehoert.length).toBeGreaterThan(5);
    expect(new Set(gehoert.map(stelleVon))).toEqual(new Set([eins]));
  });

  it("schweigt, wenn nichts die Eins verrät: gleichmäßige Bassdrum mit Hi-Hat", () => {
    expect(hoere(new EinsOhr(), TECHNO, 0, 48)).toEqual([]);
  });

  it.each([0, 1, 2, 3])("Techno: wo Bassdrum und Hi-Hat ein- und aussetzen, liegt die Eins (Schlag %i)", (eins) => {
    const gehoert = hoere(new EinsOhr(), mitUmbruechen([16, 32, 48, 64]), eins, 84);
    expect(gehoert.length).toBeGreaterThan(5);
    expect(new Set(gehoert.map(stelleVon))).toEqual(new Set([eins]));
  });

  it("Umbrüche an wechselnden Stellen im Takt verraten nichts", () => {
    expect(hoere(new EinsOhr(), mitUmbruechen([16, 33, 50, 67]), 0, 84)).toEqual([]);
  });

  it("zählt neu, wenn der Schlag springt, und behält den alten Song nicht", () => {
    const ohr = new EinsOhr();
    hoere(ohr, POP, 0, 30);
    // anderer Song, einen halben Schlag versetzt: die ersten 16 Schläge bleibt es still
    const ab = 30.5 * SCHLAG_S;
    expect(hoere(ohr, POP, 1, 16, ab)).toEqual([]);
  });

  it("nach dem Spulen gilt das Gehörte nicht mehr", () => {
    const einsen = (sprungMs: number) => {
      const a = new MicAnalyse(RATE);
      const ohr = (a as unknown as { eins: EinsOhr }).eins;
      hoere(ohr, POP, 0, 30);
      const still = new Float32Array(FFT / 2).fill(-90);
      const kontext = { gesang: null, beatS: SCHLAG_S, bpm: BPM };
      a.push(still, 15, 0.01, { ...kontext, songMs: 15_000 });
      a.push(still, 15.01, 0.01, { ...kontext, songMs: 15_010 + sprungMs });
      return hoere(ohr, POP, 2, 12, 15.02).length;
    };
    expect(einsen(0)).toBeGreaterThan(0);
    expect(einsen(40_000)).toBe(0);
  });
});

/** je 8 s eine Eins im Takt von 120 BPM (2 s), `weg` Schläge versetzt */
const einsen = (weg = 0, zahl = 20) => ({
  stellen: Array.from({ length: zahl }, (_, i) => 1000 + i * 8000 + weg * 500),
  bpm: 120,
});

describe("Einsen merken", () => {
  it("sammelt alle acht Sekunden eine und lässt weg, was den Nachbarn widerspricht", () => {
    const s = new EinsenSammler();
    expect(s.einsen()).toBeNull();
    expect(s.dazu(1000, 120)).toBe(true);
    expect(s.dazu(3000, 120)).toBe(false);
    s.dazu(9000, 120);
    s.dazu(17_500, 120); // ein Schlag daneben
    s.dazu(25_000, 120);
    expect(s.einsen()!.stellen).toEqual([3000, 9000, 25_000]);
    // anderes Tempo: die alten zählen nicht mehr
    s.dazu(33_000, 90);
    expect(s.einsen()).toEqual({ stellen: [33_000], bpm: 90 });
  });

  it("bestätigt beim nächsten Abspielen; eine andere Stelle braucht erst die Mehrheit", () => {
    const eins = mergeEinsen(undefined, einsen());
    const zwei = mergeEinsen(eins, einsen());
    expect(zwei!.seen).toBe(2);
    const dagegen = mergeEinsen(zwei, einsen(2));
    expect(dagegen).toEqual({ ...einsen(), seen: 1 });
    expect(mergeEinsen(dagegen, einsen(2))).toEqual({ ...einsen(2), seen: 1 });
    expect(mergeObservation(null, { drops: [], eins: einsen() }).eins!.seen).toBe(1);
  });
});

const song = fixtures.neonlicht!;
const bpm = song.music.bpmHint!;
const takt = 240_000 / bpm;
/** Abstand (Schläge) der Phrasen nach dem Songanfang zur Eins, die `n` Schläge nach dem Taktbeginn der Demo liegt */
const versatz = (s: SongStatic, n: number) =>
  planChoreography(s, bpm)
    .phrases.filter((p) => p.startMs > 0)
    .map((p) => {
      const q = (((p.startMs - (n * takt) / 4) % takt) + takt) % takt;
      return Math.round((Math.min(q, takt - q) / takt) * 4 * 10) / 10;
    });

describe("Bühne auf der Eins", () => {
  it.each([1, 2, 3])("jeder Teil beginnt auf der gehörten Eins, auch %i Schläge neben dem Songtext", (n) => {
    expect(Math.max(...versatz(song, n))).toBeGreaterThan(0.5);
    expect(Math.max(...versatz(forcedEinsen(song, `?eins=${n}`), n))).toBeLessThan(0.1);
  });

  it.each([1, 2, 3])("auch das Intro zählt auf der Eins: %i Schläge nach dem Songanfang", (n) => {
    const aufDerEins = (t: number) => Math.abs((t * 4) / takt - n - 4 * Math.round(t / takt - n / 4));
    const c = planChoreography(forcedEinsen(song, `?eins=${n}`), bpm, { phase: "steigerung" });
    const [intro, strophe] = c.phrases;
    // nichts fehlt am Anfang: die erste Phrase beginnt höchstens einen Takt vor dem Song
    expect(intro!.startMs).toBeLessThanOrEqual(0);
    expect(intro!.startMs).toBeGreaterThan(-takt);
    for (const t of [0, takt, strophe!.startMs - 2 * takt]) expect(aufDerEins(taktAnker(c, t))).toBeLessThan(0.01);
    // Einsatz nach einer Übergabe und Ende des Lichtaufbaus
    expect(aufDerEins(einsatzFuer(c))).toBeLessThan(0.01);
    expect(aufDerEins(c.einrichten!.endMs)).toBeLessThan(0.01);
  });

  it("bleibt vom ersten Teil nur ein Augenblick, beginnt der zweite vor dem Songanfang", () => {
    const auf = aufEins({ stellen: [40], bpm, seen: 1 }, bpm)!;
    const teil = (kind: "intro" | "verse", startMs: number, endMs: number) => ({ kind, startMs, endMs });
    expect(abschnitteAufEins([teil("intro", 0, 300), teil("verse", 300, 60_000)], auf, takt)).toEqual([
      teil("verse", Math.round(40 - takt), 60_000),
    ]);
  });

  it("zählt auch in langen Teilen auf der Eins weiter, obwohl das Tempo nur auf ganze BPM bekannt ist", () => {
    // wahres Tempo 0,4 % langsamer
    const wahr = takt * 1.004;
    const stellen = Array.from({ length: 40 }, (_, i) => Math.round(i * 2 * wahr));
    const c = planChoreography(
      { ...song, lyrics: undefined, memory: { drops: [], plays: 1, eins: { stellen, bpm, seen: 1 } } } as SongStatic,
      bpm,
    );
    for (const p of c.phrases) expect(Math.abs(p.startMs / wahr - Math.round(p.startMs / wahr))).toBeLessThan(0.02);
  });

  it("trifft sie auch, wenn das Mikrofon das Tempo zwei Prozent zu langsam eingerastet hat", () => {
    const wahr = takt / 1.022;
    const stellen = Array.from({ length: 16 }, (_, i) => Math.round(i * 6 * wahr));
    const c = planChoreography({ ...song, memory: { drops: [], plays: 1, eins: { stellen, bpm, seen: 1 } } }, bpm);
    for (const p of c.phrases) expect(Math.abs(p.startMs / wahr - Math.round(p.startMs / wahr))).toBeLessThan(0.02);
  });

  it("mitten im Song gehört: was schon lief, bleibt, erst der nächste Teil rückt", () => {
    const t = 60_000;
    const neu = { stellen: [(2 * takt) / 4 + 10 * takt], bpm };
    const eins = einsenImSong(song, neu, t)!;
    expect(eins.abMs).toBeGreaterThan(t);
    const mit = { ...song, memory: { drops: [], plays: 0, eins } };
    const [alt, c] = [planChoreography(song, bpm), planChoreography(mit, bpm)];
    const bis = alt.phrases.filter((p) => p.endMs <= t);
    expect(c.phrases.slice(0, bis.length)).toEqual(bis);
    expect(c.phrases.map((p) => p.startMs)).not.toEqual(alt.phrases.map((p) => p.startMs));
    // dieselbe Eins noch einmal ändert nichts, und was aus einem früheren Abspielen bekannt ist, gilt
    expect(einsenImSong(mit, neu, t + 8000)).toBeNull();
    expect(einsenImSong({ ...song, memory: { drops: [], plays: 1, eins: { ...neu, seen: 1 } } }, einsen(), t)).toBeNull();
    // im Dreiertakt gibt es keine vier Schläge
    expect(
      einsenImSong({ ...song, music: { ...song.music, genres: [] }, track: { ...song.track, title: "Walzer" } }, neu, t),
    ).toBeNull();
  });
});
