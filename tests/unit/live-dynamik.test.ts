import { describe, expect, it } from "vitest";
import { type DynamikArt, leadOf } from "@/lib/audio/live-dynamik";
import { FFT, MicAnalyse } from "@/lib/audio/mic";

/** Künstliche Band (Mono, 24 kHz – reicht bis 12 kHz): was gespielt wird, bestimmt `an` je Zeitpunkt */
const RATE = 24_000;
const BPM = 120;
const BEAT = 60 / BPM;
type Spur = "kick" | "snare" | "hat" | "bass" | "flaeche" | "stimme" | "melodie" | "toms" | "fill";

const rauschen = (() => {
  let s = 7;
  return Float32Array.from({ length: RATE }, () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1);
})();
const n = (i: number) => rauschen[i % RATE]!;
const sin = (f: number, t: number) => Math.sin(2 * Math.PI * f * t);
/** Ton mit Obertönen */
const ton = (f: number, t: number) => sin(f, t) + 0.5 * sin(2 * f, t) + 0.3 * sin(3 * f, t);
const trommel = (f: number, u: number) => (u < 0 ? 0 : Math.exp(-u / 0.06) * sin(f * (1 + 0.6 * Math.exp(-u / 0.02)), u));

function band(sekunden: number, an: (t: number) => readonly Spur[]): Float32Array {
  const out = new Float32Array(Math.round(sekunden * RATE));
  let spuren: ReadonlySet<Spur> = new Set();
  let hoch = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    if (i % 240 === 0) spuren = new Set(an(t));
    const imBeat = t % BEAT;
    const im8 = t % (BEAT / 2);
    const im16 = t % (BEAT / 4);
    const beat = Math.floor(t / BEAT);
    let v = 0.0004 * n(i); // Raumrauschen
    if (spuren.has("kick")) v += 0.9 * trommel(55, imBeat);
    if (spuren.has("snare") && beat % 2 === 1) v += 0.35 * trommel(200, imBeat) + 0.3 * Math.exp(-imBeat / 0.07) * n(i * 3);
    // Hi-Hat: Rauschen mit Hochpass (Differenz)
    if (spuren.has("hat")) v += 0.12 * Math.exp(-im8 / 0.03) * (n(i) - hoch);
    hoch = n(i);
    if (spuren.has("bass")) v += 0.35 * ton([55, 55, 65.4, 49][Math.floor(t / 2) % 4]!, t);
    if (spuren.has("flaeche")) for (const f of [220, 277, 330]) v += 0.04 * ton(f, t);
    // Stimme: Silben mit Lücken, ohne tiefen Grundton
    if (spuren.has("stimme")) {
      const silbe = t % 0.6;
      const auf = silbe < 0.38 ? Math.min(1, silbe / 0.03, (0.38 - silbe) / 0.05) : 0;
      if (auf > 0) v += 0.16 * auf * ton([330, 392, 440, 349][Math.floor(t / 0.6) % 4]!, t);
    }
    if (spuren.has("melodie")) v += 0.3 * ton([659, 784, 880, 988, 880, 740][Math.floor(t / 0.25) % 6]!, t);
    if (spuren.has("toms")) v += 0.8 * trommel([170, 210, 105, 140][Math.floor(t / (BEAT / 4)) % 4]!, im16);
    if (spuren.has("fill")) v += 0.6 * trommel(200, im16) + 0.4 * Math.exp(-im16 / 0.04) * n(i * 3);
    out[i] = v * 0.4;
  }
  return out;
}

// Tabellen für Fenster (Blackman wie `AnalyserNode`), Umordnung und Drehfaktoren – je Bild neu gerechnet wäre es zu langsam
const FENSTER = Float64Array.from(
  { length: FFT },
  (_, i) => 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / FFT) + 0.08 * Math.cos((4 * Math.PI * i) / FFT),
);
const COS = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / FFT));
const SIN = Float64Array.from({ length: FFT / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / FFT));
const UMGEKEHRT = Uint16Array.from({ length: FFT }, (_, i) => {
  let j = 0;
  for (let b = 1, k = i; b < FFT; b <<= 1, k >>= 1) j = (j << 1) | (k & 1);
  return j;
});

/** dB-Spektrum wie `AnalyserNode` (Betrag / N) – einfache Radix-2-FFT */
function spektrum(sig: Float32Array, ende: number): Float32Array {
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let i = 0; i < FFT; i++) re[UMGEKEHRT[i]!] = (sig[ende - FFT + i] ?? 0) * FENSTER[i]!;
  for (let len = 2; len <= FFT; len <<= 1) {
    const halb = len / 2;
    const schritt = FFT / len;
    for (let a = 0; a < FFT; a += len) {
      for (let k = 0; k < halb; k++) {
        const wr = COS[k * schritt]!;
        const wi = SIN[k * schritt]!;
        const p = a + k;
        const q = p + halb;
        const xr = re[q]! * wr - im[q]! * wi;
        const xi = re[q]! * wi + im[q]! * wr;
        re[q] = re[p]! - xr;
        im[q] = im[p]! - xi;
        re[p]! += xr;
        im[p]! += xi;
      }
    }
  }
  const out = new Float32Array(FFT / 2);
  for (let i = 0; i < out.length; i++) out[i] = 20 * Math.log10(Math.hypot(re[i]!, im[i]!) / FFT + 1e-9);
  return out;
}

/** Spektren eines Signals, 100 je Sekunde (je Signal nur einmal gerechnet – manche hört die Analyse mehrmals) */
const gerechnet = new WeakMap<Float32Array, Float32Array[]>();
function spektren(sig: Float32Array): Float32Array[] {
  let s = gerechnet.get(sig);
  if (!s) gerechnet.set(sig, (s = Array.from({ length: Math.ceil(sig.length / 240) }, (_, k) => spektrum(sig, k * 240))));
  return s;
}

/** Die ganze Kette (wie am Mikrofon, 100 Bilder je s): Zustand je Bild und Zeitpunkte der Fills */
function hoeren(sig: Float32Array, gesang: (t: number) => boolean | null, laut = 1) {
  const analyse = new MicAnalyse(RATE);
  const verlauf: Array<{ t: number; art: DynamikArt | null }> = [];
  const fills: number[] = [];
  for (const [k, db] of spektren(laut === 1 ? sig : sig.map((v) => v * laut)).entries()) {
    const t = k * 0.01;
    const f = analyse.push(db, t, 0.01, { gesang: gesang(t), beatS: BEAT, bpm: null });
    verlauf.push({ t, art: f.dynamik.art });
    if (f.dynamik.fill) fills.push(t);
  }
  const wann = (art: DynamikArt) => verlauf.filter((x) => x.art === art).map((x) => x.t);
  return { wann, fills, arten: new Set(verlauf.map((x) => x.art)) };
}

const GROOVE: readonly Spur[] = ["kick", "snare", "hat", "bass", "flaeche"];

// die Spektren zu rechnen dauert je Signal knapp eine Sekunde – neben den anderen Tests auch länger
describe("Live-Dynamik (lib/audio/live-dynamik.ts)", { timeout: 30_000 }, () => {
  it("der normale Groove, mit und ohne Gesang, ist nichts davon", () => {
    const { arten, fills } = hoeren(
      band(24, (t) => (t % 8 < 4 ? [...GROOVE, "stimme"] : GROOVE)),
      (t) => t % 8 < 4,
    );
    expect([...arten]).toEqual([null]);
    expect(fills).toEqual([]);
  });

  it.each([1, 0.05])("Breakdown: Bass und Schlagzeug weg, Fläche läuft weiter (Lautstärke × %s)", (laut) => {
    const { wann, arten } = hoeren(
      band(24, (t) => (t >= 12 && t < 18 ? ["flaeche"] : GROOVE)),
      () => null,
      laut,
    );
    const b = wann("breakdown");
    expect([...arten].sort()).toEqual(["breakdown", null].sort());
    // erkannt nach spätestens gut zwei Takten, zu Ende mit dem Einsatz
    expect(b[0]).toBeGreaterThan(13);
    expect(b[0]).toBeLessThan(15.5);
    expect(b.at(-1)).toBeGreaterThan(17.8);
    expect(b.at(-1)).toBeLessThan(18.6);
  });

  it("A cappella: nur die Stimme – mit Begleitung bleibt es ein Breakdown, ohne Lyrics auch", () => {
    const stelle = (s: readonly Spur[]) => band(26, (t) => (t >= 12 && t < 20 ? s : [...GROOVE, "stimme"]));
    const allein = hoeren(stelle(["stimme"]), () => true);
    expect(allein.wann("acappella")[0]).toBeLessThan(16);
    expect(allein.wann("acappella").at(-1)).toBeGreaterThan(19.8);
    expect(allein.wann("acappella").at(-1)).toBeLessThan(20.6);
    expect(hoeren(stelle(["stimme", "flaeche"]), () => true).arten.has("acappella")).toBe(false);
    const ohneLyrics = hoeren(stelle(["stimme"]), () => null);
    expect(ohneLyrics.arten.has("acappella")).toBe(false);
    expect(ohneLyrics.arten.has("breakdown")).toBe(true);
  });

  it("Solo: eine Melodie, so laut wie sonst die Stimme, über dem Groove – nur, wenn niemand singt", () => {
    const teil = (s: readonly Spur[]) => band(26, (t) => (t < 12 ? [...GROOVE, "stimme"] : t < 22 ? s : GROOVE));
    const sig = teil([...GROOVE, "melodie"]);
    const solo = hoeren(sig, (t) => t < 12).wann("solo");
    expect(solo[0]).toBeGreaterThan(15);
    expect(solo[0]).toBeLessThan(18);
    expect(solo.at(-1)).toBeGreaterThan(21.5);
    expect(solo.at(-1)).toBeLessThan(25);
    expect(hoeren(sig, () => true).arten.has("solo")).toBe(false);
    expect(hoeren(sig, () => null).arten.has("solo")).toBe(false);
    // nur der Groove mit seiner Fläche: kein Solo, obwohl niemand singt
    expect(hoeren(teil(GROOVE), (t) => t < 12).arten.has("solo")).toBe(false);
  });

  it("Songwechsel: der Schlag des alten Songs ist vergessen", () => {
    const analyse = new MicAnalyse(RATE);
    const alle = spektren(band(10, () => GROOVE));
    let letztes = analyse.push(alle[0]!, 0, 0.01).beatState;
    for (const [k, db] of alle.entries()) letztes = analyse.push(db, k * 0.01, 0.01).beatState;
    expect(letztes).toMatchObject({ horcht: false });
    expect(letztes.confidence).toBeGreaterThan(0.2);
    analyse.neuerSong();
    expect(analyse.push(alle[0]!, 10, 0.01).beatState).toMatchObject({ horcht: true, confidence: 0 });
  });

  it("Schlagzeug-Solo: dichte Toms ohne Melodie", () => {
    const { wann } = hoeren(
      band(24, (t) => (t >= 12 && t < 20 ? ["kick", "toms"] : GROOVE)),
      () => null,
    );
    const s = wann("schlagzeugsolo");
    expect(s[0]).toBeGreaterThan(13);
    expect(s[0]).toBeLessThan(17);
    expect(s.at(-1)).toBeGreaterThan(19);
  });

  it("Fill: Wirbel am Taktende, nur einer gemeldet", () => {
    const { fills } = hoeren(
      band(20, (t) => (t >= 15 && t < 16 ? [...GROOVE, "fill"] : GROOVE)),
      () => null,
    );
    expect(fills).toHaveLength(1);
    expect(fills[0]).toBeGreaterThan(15);
    expect(fills[0]).toBeLessThan(16);
  });

  it("Stille ist kein Breakdown", () => {
    const { arten } = hoeren(
      band(20, (t) => (t >= 14 ? [] : GROOVE)),
      () => null,
    );
    expect([...arten]).toEqual([null]);
  });

  it("die Melodie ragt heraus, Rauschen nicht", () => {
    const m = spektrum(
      band(1, () => ["melodie"]),
      RATE - 100,
    );
    const r = spektrum(Float32Array.from(rauschen), RATE - 100);
    expect(leadOf(m, RATE, FFT).ragtDb).toBeGreaterThan(leadOf(r, RATE, FFT).ragtDb + 10);
  });
});
