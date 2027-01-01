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

/** So weit (ms) liegt `a` neben dem Raster durch `b`, auf ±½ Schlag gefaltet */
export const neben = (a: number, b: number, schlagMs: number) => a - b - Math.round((a - b) / schlagMs) * schlagMs;

/** so viel von der Abweichung übernimmt das Raster je gehörtem Schlag */
const NACHFUEHREN = 0.5;

/**
 * Raster-Anker in Songzeit: wird bei jedem sicher gehörten Schlag (lib/audio/schlag-ohr.ts) sanft nachgeführt. Gefaltet wird auf ±½ des
 * kürzeren Schlags (Musik oder Tanz), damit die Pose nie springt. Tanzt die Crew im halben Tempo, bleibt sie so auf denselben
 * Schlägen, auch wenn der Schlag dazwischen gemeldet wird.
 */
export function updateAnchor(anchor: number | null, beatSongMs: number, schlagMs: number, danceBeatMs: number): number {
  if (anchor === null) return beatSongMs;
  const ms = Math.min(schlagMs, danceBeatMs);
  return anchor + neben(beatSongMs, anchor, ms) * NACHFUEHREN;
}

/** weicht ein neues Tempo nicht mehr als das (Anteil) ab, ist es dasselbe, nur genauer */
export const GENAUER = 0.03;

/**
 * Raster nach einem Tempowechsel: Kennt das Mikrofon das Tempo nur genauer, gilt es weiter, gezählt ab dem letzten Schlag vor
 * `songMs` – von einem Anker am Songanfang aus läge ein halbes BPM mehr nach einer Minute einen Schlag daneben. Sonst ist es unbekannt.
 */
export function ankerNachWechsel(anchor: number, altBpm: number, neuBpm: number, songMs: number, takt: Takt = 4): number | null {
  if (Math.abs(neuBpm / altBpm - 1) > GENAUER) return null;
  const ms = rasterMs(altBpm, takt);
  return anchor + Math.floor((songMs - anchor) / ms) * ms;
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
