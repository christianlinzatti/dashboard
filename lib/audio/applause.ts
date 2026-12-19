import { clamp01, smooth } from "./features";

/**
 * Applaus im Raum erkennen (Mikrofon, nur in der Pause nach dem Song): Klatschen und Jubel sind breites Rauschen ohne
 * Tonhöhe – das Spektrum zwischen 1 und 8 kHz ist flach (geometrisches ≈ arithmetisches Mittel), Sprache und Musik
 * haben Obertöne und damit Spitzen. Dazu muss es deutlich lauter sein als die Stille im Raum (Grundrauschen).
 */

/** ab dieser Flachheit zählt es als Rauschen (Sprache ≈ 0,05–0,2, Rauschen ≈ 0,4–0,56) */
export const FLAT_FROM = 0.18;
export const FLAT_FULL = 0.38;
/** so viele dB über dem Grundrauschen beginnt Applaus, so viele dB darüber ist er voll */
export const LOUD_FROM_DB = 8;
export const LOUD_SPAN_DB = 18;
/** Einschwingen schnell (ein Klatscher), Ausklingen langsam: hält durch die Lücken zwischen den Klatschern */
export const APPLAUSE_ATTACK_S = 0.05;
export const APPLAUSE_RELEASE_S = 0.5;
/** so langsam steigt das gelernte Grundrauschen (s); nach unten folgt es sofort */
export const FLOOR_RISE_S = 30;

/** Flachheit wird je Oktave gemessen und gemittelt: so stört die Neigung des Spektrums (Mikrofon, Raum) kaum */
export const APPLAUSE_OCTAVES: ReadonlyArray<readonly [number, number]> = [
  [1000, 2000],
  [2000, 4000],
  [4000, 8000],
];

/** Pegel (dB) und spektrale Flachheit (0..1) des Applaus-Bereichs aus einem dB-Spektrum (`getFloatFrequencyData`) */
export function applauseSpectrum(db: ArrayLike<number>, sampleRate: number, fftSize: number): { db: number; flatness: number } {
  const binHz = sampleRate / fftSize;
  let total = 0;
  let bins = 0;
  let flat = 0;
  for (const [lo, hi] of APPLAUSE_OCTAVES) {
    const a = Math.max(1, Math.floor(lo / binHz));
    const b = Math.min(db.length - 1, Math.ceil(hi / binHz) - 1);
    let sum = 0;
    let logSum = 0;
    let n = 0;
    for (let i = a; i <= b; i++) {
      const d = Math.max(db[i]!, -140);
      sum += Math.pow(10, d / 10);
      logSum += d;
      n++;
    }
    if (!n) continue;
    total += sum;
    bins += n;
    // geometrisches Mittel der Leistung = 10^(Mittel der dB / 10)
    flat += clamp01(Math.pow(10, logSum / n / 10) / Math.max(sum / n, 1e-30));
  }
  if (!bins) return { db: -140, flatness: 0 };
  return { db: 10 * Math.log10(Math.max(total / bins, 1e-14)), flatness: flat / APPLAUSE_OCTAVES.length };
}

/**
 * Applaus-Pegel 0..1 über die Zeit: wie laut das Rauschen über der gelernten Stille liegt, mal wie flach es ist.
 * `learn`: das Grundrauschen nur lernen, wenn keine Musik läuft – sonst hielte es die Musik für Stille.
 */
export class ApplauseMeter {
  private floor: number | null = null;
  private level = 0;

  push(db: number, flatness: number, dt: number, learn: boolean): number {
    if (this.floor === null) this.floor = db;
    else if (learn) this.floor = db < this.floor ? db : smooth(this.floor, db, dt, FLOOR_RISE_S);
    const loud = clamp01((db - this.floor - LOUD_FROM_DB) / LOUD_SPAN_DB);
    const flat = clamp01((flatness - FLAT_FROM) / (FLAT_FULL - FLAT_FROM));
    const raw = loud * flat;
    this.level = smooth(this.level, raw, dt, raw > this.level ? APPLAUSE_ATTACK_S : APPLAUSE_RELEASE_S);
    return this.level;
  }
}
