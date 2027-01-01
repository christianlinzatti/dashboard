import { estimateTempo } from "./tempo";

export type BeatState = {
  bpm: number;
  confidence: number;
  /** noch zu wenig gehört, um über den Schlag etwas zu sagen (die ersten Sekunden) */
  horcht: boolean;
  /** 0..1 innerhalb des aktuellen Schlags */
  phase: number;
  beatCount: number;
  /** Zeit (s) des letzten Schlags */
  lastBeat: number;
};

/**
 * Laufender Beat-Tracker: sammelt Onset-Werte, schätzt regelmäßig das Tempo und führt
 * ein Schlag-Raster nach (PLL), das sich sanft an die gemessene Phase anpasst.
 *
 * Die Werte liegen nach ihrer Zeit im Puffer, nicht nach ihrer Zahl: Solange die Bühne zeichnet, kommen Bilder zu spät oder fallen
 * aus. Zählte jedes als 10 ms, maß der Tracker ein falsches Tempo.
 */
export class BeatTracker {
  private buf: Float32Array;
  /** dasselbe nur für die Tiefen (Bassdrum) */
  private tief: Float32Array;
  private pos = 0;
  private filled = 0;
  private sinceEstimate = 0;
  private period = 0.5; // s
  private nextBeat = 0;
  private conf = 0;
  private beats = 0;
  private last = 0;
  private started = false;
  /** Platz im Puffer (Zeit mal Bildrate) und Wert des letzten Bilds */
  private platz: number | null = null;
  private wert = 0;
  private wertTief = 0;

  constructor(
    private frameRate = 100,
    windowSec = 8,
    private estimateEvery = 25,
  ) {
    this.buf = new Float32Array(Math.round(frameRate * windowSec));
    this.tief = new Float32Array(this.buf.length);
  }

  /** Neuer Onset-Wert zur Zeit t (s), `tief` nur für die Bassdrum. Gibt true zurück, wenn genau jetzt ein Schlag fällt. */
  push(onset: number, t: number, tief = 0): boolean {
    this.ablegen(onset, tief, t);

    if (this.sinceEstimate >= this.estimateEvery && this.filled >= this.frameRate * 4) {
      this.sinceEstimate = 0;
      this.reestimate(t);
    }

    if (this.started && t >= this.nextBeat) {
      this.last = this.nextBeat;
      this.beats++;
      this.nextBeat += this.period;
      if (this.nextBeat < t) this.nextBeat = t + this.period; // nach Aussetzern neu ansetzen
      return true;
    }
    return false;
  }

  /** Legt den Wert auf den Platz seiner Zeit; ausgefallene Bilder davor bekommen Werte zwischen dem letzten und diesem */
  private ablegen(onset: number, tief: number, t: number) {
    const n = this.buf.length;
    const platz = Math.round(t * this.frameRate);
    const neu = this.platz === null ? 1 : Math.min(platz - this.platz, n);
    if (neu <= 0) {
      // zwei Bilder auf einem Platz: das lautere zählt
      const letzter = (this.pos - 1 + n) % n;
      this.wert = this.buf[letzter] = Math.max(this.buf[letzter]!, onset);
      this.wertTief = this.tief[letzter] = Math.max(this.tief[letzter]!, tief);
      return;
    }
    for (let i = 1; i <= neu; i++) {
      this.buf[this.pos] = this.wert + ((onset - this.wert) * i) / neu;
      this.tief[this.pos] = this.wertTief + ((tief - this.wertTief) * i) / neu;
      this.pos = (this.pos + 1) % n;
    }
    this.filled = Math.min(this.filled + neu, n);
    this.sinceEstimate += neu;
    this.platz = platz;
    this.wert = onset;
    this.wertTief = tief;
  }

  private ordered(buf: Float32Array): Float32Array {
    const out = new Float32Array(this.filled);
    const start = (this.pos - this.filled + this.buf.length) % this.buf.length;
    for (let i = 0; i < this.filled; i++) out[i] = buf[(start + i) % buf.length]!;
    return out;
  }

  private reestimate(t: number) {
    const est = estimateTempo(this.ordered(this.buf), this.frameRate, undefined, this.ordered(this.tief));
    if (!est) return;
    this.conf = this.conf * 0.6 + est.confidence * 0.4;
    if (est.confidence < 0.15) return;
    const period = 60 / est.bpm;
    // Tempo gleitend übernehmen, große Sprünge direkt
    this.period = Math.abs(period - this.period) / this.period > 0.08 ? period : this.period * 0.7 + period * 0.3;
    const measuredLast = t - est.framesSinceBeat / this.frameRate;
    if (!this.started) {
      this.started = true;
      this.nextBeat = measuredLast + this.period;
      while (this.nextBeat < t) this.nextBeat += this.period;
      return;
    }
    // Phasenfehler auf ±halbe Periode falten und teilweise korrigieren
    const predictedLast = this.nextBeat - this.period;
    let err = measuredLast - predictedLast;
    err -= Math.round(err / this.period) * this.period;
    this.nextBeat += err * 0.25;
  }

  state(t: number): BeatState {
    // ohne Schlag am Ende eines Schlags: der Lichtpuls ist dort aus
    const phase = this.started ? ((((t - (this.nextBeat - this.period)) / this.period) % 1) + 1) % 1 : 1;
    const horcht = !this.started && this.filled < this.buf.length;
    return { bpm: 60 / this.period, confidence: this.conf, horcht, phase, beatCount: this.beats, lastBeat: this.last };
  }

  /** Neuer Song: ohne das rastete nach einem Wechsel ohne Pause das Tempo des alten ein */
  reset() {
    this.buf.fill(0);
    this.tief.fill(0);
    this.pos = this.filled = this.sinceEstimate = this.beats = 0;
    this.conf = this.nextBeat = this.last = 0;
    this.period = 0.5;
    this.started = false;
    this.platz = null;
    this.wert = this.wertTief = 0;
  }
}
