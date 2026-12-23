/**
 * Schlagzeug aus dem Mikrofon heraushören: Einsätze (Onsets) getrennt nach Frequenzbereich – Bassdrum (tief),
 * Snare (Körper um 200 Hz plus Rauschen 2–5 kHz), Hi-Hat (sehr hoch), Toms (tiefe Mitten stärker als der Bass, ohne
 * Snare-Rauschen), Standtom (Grundton 80–130 Hz über dem Tiefbass der Bassdrum), Ride (der Glockenton zwischen 5 und
 * 7 kHz springt, das Hi-Hat-Band darüber nicht) und Becken (Crash: das ganze
 * Hochband ab 5 kHz springt kräftig, nicht nur das Hi-Hat-Band – ohne Snare-Körper um 200 Hz zählt so ein Sprung nicht als Snare). Je Bereich die positive Änderung des
 * log-Spektrums gegenüber dem letzten Frame (Spectral Flux), verglichen mit dem eigenen gleitenden Mittel und der
 * Streuung – so funktioniert es unabhängig von Lautstärke und Mikrofon-Abstand. Nach einem Treffer ist der Bereich
 * kurz taub (keine Doppel-Treffer aus einem Schlag).
 */
export type DrumKind = "kick" | "snare" | "hat" | "tom" | "floor" | "ride" | "crash";
/** `hatOpen`: der Hi-Hat-Schlag von vor `HAT_OPEN_CHECK_S` klang offen nach (erst dann zu entscheiden) */
export type DrumOnsets = Record<DrumKind, boolean> & { hatOpen: boolean };

/**
 * Offene Hi-Hat: so lange (s) nach dem Schlag wird nachgehört – ist der Pegel im Hi-Hat-Band dann um weniger als
 * `HAT_OPEN_DROP_DB` gefallen, klang sie offen (geschlossen ist sie nach einem Sechzehntel längst verklungen)
 */
export const HAT_OPEN_CHECK_S = 0.1;
const HAT_OPEN_DROP_DB = 18;

/** Snare-Wirbel: Schläge höchstens so weit auseinander (ms), mindestens so viele hintereinander */
export const ROLL_GAP_MS = 170;
export const ROLL_HITS = 4;
export type SnareRoll = { start: number | null; last: number | null; hits: number };
export const NO_ROLL: SnareRoll = { start: null, last: null, hits: 0 };

/** Nächster Snare-Schlag (Songzeit `at`): schließt er dicht an, wächst der Wirbel, sonst beginnt ein neuer */
export function snareRollStep(r: SnareRoll, at: number): SnareRoll {
  if (r.last !== null && at >= r.last && at - r.last <= ROLL_GAP_MS)
    return { start: r.start ?? r.last, last: at, hits: r.hits + 1 };
  return { start: at, last: at, hits: 1 };
}

/** Beginn des Wirbels, sobald er als solcher zählt (`ROLL_HITS` Schläge), sonst null */
export const rollStartOf = (r: SnareRoll) => (r.hits >= ROLL_HITS ? r.start : null);

type Range = readonly [number, number];
const RANGES: Record<DrumKind, readonly Range[]> = {
  kick: [[40, 120]],
  snare: [
    [160, 320],
    [2000, 5000],
  ],
  hat: [[7000, 14000]],
  tom: [[120, 350]],
  floor: [[80, 200]],
  ride: [[5200, 7000]],
  crash: [[5200, 14000]],
};
/** Becken: beide Hälften des Hochbands müssen springen (Hi-Hat allein trifft nur die obere) */
const CRASH_LOW: Range = [5200, 7000];
const CRASH_HIGH: Range = [8000, 14000];
/** Snare-Rauschen: ohne es ist ein Schlag in den tiefen Mitten ein Tom */
const SNARE_NOISE: Range = [2000, 5000];
const SNARE_BODY: Range = [160, 320];
/** Standtom gegen Bassdrum und hohe Toms: sein Grundton (80–130 Hz) liegt über dem Tiefbass der Bassdrum (≤ 60 Hz)
 * und unter den Grundtönen der hängenden Toms (ab 180 Hz) */
const SUB_BASS: Range = [30, 60];
const FLOOR_BODY: Range = [80, 130];
const RACK_BODY: Range = [180, 350];
/** Mindestabstand zweier Treffer (s): Bassdrum/Snare höchstens Sechzehntel bei 180 BPM, Hi-Hat schneller */
const REFRACTORY: Record<DrumKind, number> = {
  kick: 0.09,
  snare: 0.09,
  hat: 0.05,
  tom: 0.08,
  floor: 0.08,
  ride: 0.08,
  crash: 0.25,
};
/** Wie weit über dem Mittel (in Streuungen) ein Einsatz liegen muss */
const SENSITIVITY: Record<DrumKind, number> = { kick: 2.2, snare: 2.4, hat: 2.6, tom: 2.4, floor: 2.4, ride: 2.4, crash: 3 };

/** Mindestens so viel (dB im Mittel über den Bereich) muss der Pegel springen – Rauschen und Hall bleiben darunter */
const MIN_RISE_DB = 3;
/** Becken springen kräftiger als ein Hi-Hat-Schlag */
const MIN_RISE: Record<DrumKind, number> = {
  kick: MIN_RISE_DB,
  snare: MIN_RISE_DB,
  hat: MIN_RISE_DB,
  tom: MIN_RISE_DB,
  floor: MIN_RISE_DB,
  ride: MIN_RISE_DB,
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
  /** Anstieg in den tiefen Mitten in diesem Frame (dB) – für Fills (lib/audio/live-dynamik.ts) */
  trommeln = 0;
  private prev: Float32Array | null = null;
  /** letzter Hi-Hat-Schlag: Zeitpunkt und lautester Pegel kurz danach – bis zur Entscheidung offen/geschlossen */
  private hatHit: { t: number; peak: number } | null = null;
  private readonly onsets = Object.fromEntries(
    (Object.keys(RANGES) as DrumKind[]).map((k) => [k, new Onset(SENSITIVITY[k], REFRACTORY[k], MIN_RISE[k])]),
  ) as Record<DrumKind, Onset>;

  /** Ein Frame: dB-Spektrum (AnalyserNode), Audio-Zeit t (s), Abstand dt (s) */
  push(db: ArrayLike<number>, sampleRate: number, fftSize: number, t: number, dt: number): DrumOnsets {
    const binHz = sampleRate / fftSize;
    if (!this.prev || this.prev.length !== db.length) {
      this.prev = Float32Array.from(db, (v) => Math.max(v, -100));
      return { kick: false, snare: false, hat: false, tom: false, floor: false, ride: false, crash: false, hatOpen: false };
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
    this.trommeln = mid;
    // tiefe Mitten stärker als der Bass und kein Snare-Rauschen: ein Tom (die Bänder überlappen, sonst zählte er als Bassdrum)
    const quiet = flux([SNARE_NOISE]) < MIN_RISE_DB;
    // Standtom: sein Grundton überwiegt den Tiefbass (Bassdrum) und die Grundtöne der hängenden Toms
    const floorBody = flux([FLOOR_BODY]);
    const floorLike = quiet && floorBody > flux([SUB_BASS]) && floorBody > flux([RACK_BODY]);
    const tomLike = quiet && !floorLike && mid > low;
    const kick = this.onsets.kick.push(low, t, dt) && !tomLike && !floorLike;
    // Becken reichen mit ihrem Rauschen bis ins Snare-Band – ohne Snare-Körper ist es keine Snare
    const crashLike = flux([CRASH_LOW]) > MIN_RISE_DB && flux([CRASH_HIGH]) > MIN_RISE_DB;
    const snare = this.onsets.snare.push(flux(RANGES.snare), t, dt) && !(crashLike && flux([SNARE_BODY]) < MIN_RISE_DB);
    // ein Crash füllt das Hi-Hat-Band mit – dann ist es kein Hi-Hat-Schlag
    const hat = this.onsets.hat.push(flux(RANGES.hat), t, dt) && !crashLike;
    // Ride: der Glockenton zwischen Snare-Rauschen und Hi-Hat springt, das Band darüber nicht (sonst Crash) – auch
    // zugleich mit der Snare (Ride-Achtel laufen über die Backbeats)
    const rideLike = flux([CRASH_LOW]) > MIN_RISE_DB && flux([CRASH_HIGH]) < MIN_RISE_DB;
    // Tom und Becken laufen immer mit (gleitendes Mittel), zählen aber nur, wenn die Nachbarn sie nicht erklären
    const tom = this.onsets.tom.push(mid, t, dt) && tomLike && !snare;
    const floor = this.onsets.floor.push(flux(RANGES.floor), t, dt) && floorLike && !snare;
    const ride = this.onsets.ride.push(flux(RANGES.ride), t, dt) && rideLike;
    const crash = this.onsets.crash.push(flux(RANGES.crash), t, dt) && crashLike && !snare;
    // offen oder geschlossen: Pegel im Hi-Hat-Band (Mittel in dB) gegen den Höchstwert kurz nach dem Schlag
    let level = 0;
    {
      const a = Math.max(1, Math.floor(RANGES.hat[0]![0] / binHz));
      const b = Math.min(db.length - 1, Math.ceil(RANGES.hat[0]![1] / binHz));
      for (let i = a; i <= b; i++) level += Math.max(db[i]!, -100);
      level /= Math.max(1, b - a + 1);
    }
    let hatOpen = false;
    if (hat) this.hatHit = { t, peak: level };
    else if (this.hatHit) {
      const h = this.hatHit;
      if (t - h.t < 0.03) h.peak = Math.max(h.peak, level);
      else if (t - h.t >= HAT_OPEN_CHECK_S) {
        hatOpen = h.peak - level < HAT_OPEN_DROP_DB;
        this.hatHit = null;
      }
    }
    // ein Crash dazwischen klingt selbst lange – dann ist nicht zu sagen, ob die Hi-Hat offen war
    if (crash) this.hatHit = null;
    const out = { kick, snare, hat, tom, floor, ride, crash, hatOpen };
    for (let i = 0; i < db.length; i++) this.prev[i] = Math.max(db[i]!, -100);
    return out;
  }
}
