/**
 * Schlagzeug aus dem Mikrofon heraushören: Einsätze (Onsets) getrennt nach Frequenzbereich – Bassdrum (tief),
 * Snare (Körper um 200 Hz plus Rauschen 2–5 kHz), Hi-Hat (sehr hoch), Toms (tiefe Mitten stärker als der Bass, ohne
 * Snare-Rauschen) und Becken (Crash: das ganze Hochband ab 5 kHz springt kräftig, nicht nur das Hi-Hat-Band –
 * ohne Snare-Körper um 200 Hz zählt so ein Sprung nicht als Snare). Je Bereich die positive Änderung des
 * log-Spektrums gegenüber dem letzten Frame (Spectral Flux), verglichen mit dem eigenen gleitenden Mittel und der
 * Streuung – so funktioniert es unabhängig von Lautstärke und Mikrofon-Abstand. Nach einem Treffer ist der Bereich
 * kurz taub (keine Doppel-Treffer aus einem Schlag).
 */
export type DrumKind = "kick" | "snare" | "hat" | "tom" | "crash";
export type DrumOnsets = Record<DrumKind, boolean>;

type Range = readonly [number, number];
const RANGES: Record<DrumKind, readonly Range[]> = {
  kick: [[40, 120]],
  snare: [
    [160, 320],
    [2000, 5000],
  ],
  hat: [[7000, 14000]],
  tom: [[120, 350]],
  crash: [[5200, 14000]],
};
/** Becken: beide Hälften des Hochbands müssen springen (Hi-Hat allein trifft nur die obere) */
const CRASH_LOW: Range = [5200, 7000];
const CRASH_HIGH: Range = [8000, 14000];
/** Snare-Rauschen: ohne es ist ein Schlag in den tiefen Mitten ein Tom */
const SNARE_NOISE: Range = [2000, 5000];
const SNARE_BODY: Range = [160, 320];
/** Mindestabstand zweier Treffer (s): Bassdrum/Snare höchstens Sechzehntel bei 180 BPM, Hi-Hat schneller */
const REFRACTORY: Record<DrumKind, number> = { kick: 0.09, snare: 0.09, hat: 0.05, tom: 0.08, crash: 0.25 };
/** Wie weit über dem Mittel (in Streuungen) ein Einsatz liegen muss */
const SENSITIVITY: Record<DrumKind, number> = { kick: 2.2, snare: 2.4, hat: 2.6, tom: 2.4, crash: 3 };

/** Mindestens so viel (dB im Mittel über den Bereich) muss der Pegel springen – Rauschen und Hall bleiben darunter */
const MIN_RISE_DB = 3;
/** Becken springen kräftiger als ein Hi-Hat-Schlag */
const MIN_RISE: Record<DrumKind, number> = {
  kick: MIN_RISE_DB,
  snare: MIN_RISE_DB,
  hat: MIN_RISE_DB,
  tom: MIN_RISE_DB,
  crash: 6,
};

class Onset {
  private mean = 0;
  private dev = 1;
  private last = -Infinity;
  private warm = 0;
  constructor(
    private readonly k: number,
    private readonly refractory: number,
    private readonly minRise = MIN_RISE_DB,
  ) {}

  push(flux: number, t: number, dt: number): boolean {
    // gleitendes Mittel und mittlere Abweichung über ~0,5 s
    const a = Math.min(1, dt / 0.5);
    const hit =
      this.warm > 0.5 && flux > this.mean + this.k * this.dev && flux > this.minRise && t - this.last >= this.refractory;
    this.mean += (flux - this.mean) * a;
    this.dev += (Math.abs(flux - this.mean) - this.dev) * a;
    this.warm += dt;
    if (hit) this.last = t;
    return hit;
  }
}

export class DrumDetector {
  private prev: Float32Array | null = null;
  private readonly onsets = Object.fromEntries(
    (Object.keys(RANGES) as DrumKind[]).map((k) => [k, new Onset(SENSITIVITY[k], REFRACTORY[k], MIN_RISE[k])]),
  ) as Record<DrumKind, Onset>;

  /** Ein Frame: dB-Spektrum (AnalyserNode), Audio-Zeit t (s), Abstand dt (s) */
  push(db: ArrayLike<number>, sampleRate: number, fftSize: number, t: number, dt: number): DrumOnsets {
    const binHz = sampleRate / fftSize;
    if (!this.prev || this.prev.length !== db.length) {
      this.prev = Float32Array.from(db, (v) => Math.max(v, -100));
      return { kick: false, snare: false, hat: false, tom: false, crash: false };
    }
    const flux = (ranges: readonly Range[]) => {
      let sum = 0;
      let n = 0;
      for (const [lo, hi] of ranges) {
        const a = Math.max(1, Math.floor(lo / binHz));
        const b = Math.min(db.length - 1, Math.ceil(hi / binHz));
        for (let i = a; i <= b; i++) {
          const d = Math.max(db[i]!, -100) - this.prev![i]!;
          if (d > 0) sum += d;
          n++;
        }
      }
      return n ? sum / n : 0;
    };
    const low = flux(RANGES.kick);
    const mid = flux(RANGES.tom);
    // tiefe Mitten stärker als der Bass und kein Snare-Rauschen: ein Tom (die Bänder überlappen, sonst zählte er als Bassdrum)
    const tomLike = mid > low && flux([SNARE_NOISE]) < MIN_RISE_DB;
    const kick = this.onsets.kick.push(low, t, dt) && !tomLike;
    // Becken reichen mit ihrem Rauschen bis ins Snare-Band – ohne Snare-Körper ist es keine Snare
    const crashLike = flux([CRASH_LOW]) > MIN_RISE_DB && flux([CRASH_HIGH]) > MIN_RISE_DB;
    const snare = this.onsets.snare.push(flux(RANGES.snare), t, dt) && !(crashLike && flux([SNARE_BODY]) < MIN_RISE_DB);
    const hat = this.onsets.hat.push(flux(RANGES.hat), t, dt);
    // Tom und Becken laufen immer mit (gleitendes Mittel), zählen aber nur, wenn die Nachbarn sie nicht erklären
    const tom = this.onsets.tom.push(mid, t, dt) && tomLike && !snare;
    const crash = this.onsets.crash.push(flux(RANGES.crash), t, dt) && crashLike && !snare;
    const out = { kick, snare, hat, tom, crash };
    for (let i = 0; i < db.length; i++) this.prev[i] = Math.max(db[i]!, -100);
    return out;
  }
}
