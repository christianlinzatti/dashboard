import { clamp01, smooth } from "./features";

/**
 * Lautheits-Normalisierung (automatische Pegelanpassung): Energie 0..1 relativ zum
 * Pegel der letzten ~20 s – funktioniert unabhängig von Lautstärke und Mikro-Abstand.
 */
export class EnergyMeter {
  private hi = -60;
  private lo = -60;
  private short = 0;
  private long = 0;
  private init = false;

  push(db: number, dt: number) {
    if (!this.init) {
      this.hi = db + 6;
      this.lo = db - 20;
      this.init = true;
    }
    // Hüllkurven: Maximum fällt langsam, Minimum steigt langsam
    this.hi = db > this.hi ? db : this.hi - dt * 0.4;
    this.lo = db < this.lo ? db : this.lo + dt * 0.4;
    if (this.hi - this.lo < 18) this.lo = this.hi - 18;
    const e = clamp01((db - this.lo) / (this.hi - this.lo));
    this.short = smooth(this.short, e, dt, 0.25);
    this.long = smooth(this.long, e, dt, 8);
    return { energy: this.short, longEnergy: this.long };
  }
}

/**
 * Drop-Erkennung: nach einer ruhigeren Phase (Break/Build-up) kommt die Energie
 * mit Bass schlagartig zurück. Mindestabstand zwischen Drops: 15 s.
 */
export class DropDetector {
  private quiet = 0; // s ruhige Phase
  private lastDrop = -Infinity;
  private bass = 0;

  push(energy: number, longEnergy: number, bassRatio: number, t: number, dt: number): boolean {
    this.bass = smooth(this.bass, bassRatio, dt, 0.15);
    if (energy < Math.max(0.45, longEnergy * 0.8)) this.quiet += dt;
    else if (energy > 0.65) {
      const drop = this.quiet >= 2 && energy > longEnergy + 0.15 && this.bass > 0.3 && t - this.lastDrop > 15;
      this.quiet = 0;
      if (drop) {
        this.lastDrop = t;
        return true;
      }
    }
    return false;
  }
}

/** Ein Break kürzer als das ist nur ein Atemzug (Snare-Pause), länger als das ein Songende oder Stillstand */
export const BREAK_MIN_S = 0.35;
export const BREAK_MAX_S = 8;

/**
 * Break-Erkennung: Mitten in einem lauten Teil bricht die Energie schlagartig weg (Stopp, Generalpause, „Break“ vor
 * dem Refrain) und kommt danach zurück. Meldet den Beginn sofort (die Figuren halten inne) und das Ende mit Länge
 * (fürs Song-Gedächtnis). Zu kurze oder zu lange Einbrüche zählen nicht.
 */
export class BreakDetector {
  private start: number | null = null;
  private loud = 0; // s im lauten Teil

  push(
    energy: number,
    longEnergy: number,
    t: number,
    dt: number,
  ): { start?: number; end?: { start: number; len: number }; cancel?: boolean } {
    if (this.start === null) {
      this.loud = energy > 0.4 ? this.loud + dt : Math.max(0, this.loud - dt);
      // Einbruch: vorher mindestens 2 s laut, jetzt kaum noch etwas im Verhältnis zum Pegel davor
      if (this.loud >= 2 && longEnergy > 0.35 && energy < Math.max(0.08, longEnergy * 0.3)) {
        this.start = t;
        return { start: t };
      }
      return {};
    }
    const len = t - this.start;
    if (len > BREAK_MAX_S) {
      // kein Break, sondern Stillstand: vergessen (Gedächtnis), Figuren tanzen wieder
      this.start = null;
      this.loud = 0;
      return { cancel: true };
    }
    if (energy > Math.max(0.3, longEnergy * 0.6)) {
      const start = this.start;
      this.start = null;
      this.loud = 0;
      return len >= BREAK_MIN_S ? { end: { start, len } } : { cancel: true };
    }
    return {};
  }
}
