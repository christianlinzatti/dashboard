import { timeScaleFor } from "@/lib/avatars/catalog";
import type { Takt } from "@/lib/song-context/takt";

/**
 * Tempo-Einrasten für die Tanz-Planung: erst wenn das gemessene Tempo einige Sekunden stabil ist,
 * wird es übernommen (und dann nur bei deutlicher, anhaltender Abweichung neu gesetzt).
 * So wird die Choreografie pro Song höchstens selten neu geplant.
 *
 * Trifft die Messung das vorher bekannte Tempo (Deezer, ReccoBeats, Song-Gedächtnis), ist auch eine unsichere glaubwürdig und
 * es geht schneller. Gemessen an 407 Stücken: im Median nach 7 statt 13 s, nie eingerastet 14 statt 48, nicht öfter falsch.
 */
export class TempoLock {
  private candidate = 0;
  private stableFor = 0;
  locked: number | null = null;

  constructor(
    private opts = {
      minConfidence: 0.3,
      lockAfterS: 4,
      relockAfterS: 8,
      tolerance: 0.02,
      relockDeviation: 0.06,
      bekannt: { minConfidence: 0.15, lockAfterS: 2, tolerance: 0.02 },
    },
  ) {}

  /** Gibt das neu eingerastete Tempo zurück (sonst null). `bekannt`: Tempo, das schon vor der Messung feststand */
  push(bpm: number, confidence: number, dt: number, bekannt?: number): number | null {
    const passt = !!bekannt && Math.abs(bpm / bekannt - 1) <= this.opts.bekannt.tolerance;
    const { minConfidence, lockAfterS } = passt ? this.opts.bekannt : this.opts;
    if (confidence < minConfidence || !Number.isFinite(bpm) || bpm <= 0) {
      this.stableFor = 0;
      return null;
    }
    if (this.candidate && Math.abs(bpm - this.candidate) / this.candidate < this.opts.tolerance) {
      this.stableFor += dt;
      this.candidate = this.candidate * 0.95 + bpm * 0.05;
    } else {
      this.candidate = bpm;
      this.stableFor = 0;
    }
    const value = Math.round(this.candidate * 2) / 2; // halbe BPM reichen
    if (this.locked === null && this.stableFor >= lockAfterS) return (this.locked = value);
    if (
      this.locked !== null &&
      Math.abs(this.candidate - this.locked) / this.locked > this.opts.relockDeviation &&
      this.stableFor >= this.opts.relockAfterS
    ) {
      return (this.locked = value);
    }
    return null;
  }

  reset() {
    this.candidate = 0;
    this.stableFor = 0;
    this.locked = null;
  }
}

/**
 * Länge eines Tanz-Schlags (ms) für das Raster – aus demselben auf ganze BPM gerundeten Tempo, mit dem der Tanzplan rechnet
 * (`useStagePlan`). Mit dem eingerasteten halben (125,5) liefen Raster und Tanz auseinander, nach einer Minute um einen
 * halben Schlag.
 */
export const rasterMs = (bpm: number, takt: Takt = 4) => 500 / timeScaleFor(Math.round(bpm), takt);

/**
 * Raster-Anker in Songzeit: wird bei jedem erkannten Schlag sanft nachgeführt.
 * Korrekturen werden auf ±½ Tanz-Schlag gefaltet, damit die Pose nie um einen ganzen Schlag springt.
 */
export function updateAnchor(anchor: number | null, beatSongMs: number, danceBeatMs: number, gain = 0.3): number {
  if (anchor === null) return beatSongMs;
  let err = beatSongMs - anchor;
  err -= Math.round(err / danceBeatMs) * danceBeatMs;
  return anchor + err * gain;
}

/** Bei doppelt so langen Tanz-Schlägen nur jeden zweiten gemessenen Schlag verwenden. */
export function beatStride(danceBeatMs: number, measuredBeatMs: number) {
  return Math.max(1, Math.round(danceBeatMs / measuredBeatMs));
}

/**
 * Oktavfehler auflösen: Die Mikrofon-Erkennung misst manchmal das halbe, doppelte oder 1,5-fache Tempo.
 * Liegt ein Vielfaches nahe am Startwert (z. B. von Deezer), wird es übernommen; sonst bleibt der Messwert.
 */
export function resolveOctave(measured: number, hint: number | undefined, tolerance = 0.06): number {
  if (!hint || !(measured > 0)) return measured;
  const near = (x: number) => Math.abs(x - hint) / hint <= tolerance;
  if (near(measured)) return measured;
  for (const f of [2, 0.5, 1.5, 2 / 3]) if (near(measured * f)) return measured * f;
  return measured;
}
