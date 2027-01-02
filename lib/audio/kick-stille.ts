/**
 * Stille vor dem Kick (Hardtekk, Hard Techno): Die Bassdrum läuft gerade durch, reißt für ein, zwei Takte ab und hämmert dann weiter.
 * Oft bleibt es dabei laut, weil eine Stimme oder eine Fläche stehen bleibt – der `BreakDetector` (dynamics.ts) hört auf den Pegel und
 * merkt davon nichts. Hier zählt nur, ob die Schläge im Bass noch kommen: verglichen mit den letzten Bassdrums desselben Songs, also
 * unabhängig von Lautstärke und Mikrofon-Abstand.
 */
export type StilleEreignis = { start?: number; end?: { start: number; len: number }; cancel?: boolean; kick?: true };

/** So weit zurück (s) wird der Anstieg eines Schlags gemessen: länger als das Fenster der Analyse und als eine Lücke zwischen zwei Bildern */
const ANSTIEG_S = 0.07;
/** Ein Schlag zählt ab diesem Anteil der letzten Bassdrums; zurück ist sie erst, wenn sie kräftiger kommt */
const SCHLAG = 0.3;
const ZURUECK = 0.5;
/** So viele Bassdrums ohne Lücke müssen es davor gewesen sein (vier Takte) */
const GERADE = 16;
/** Lücke, ab der es keine gerade Bassdrum mehr ist (Schläge) */
const LUECKE = 1.4;
/** So viele Schläge nach der letzten Bassdrum steht fest, dass sie fehlt */
export const STILLE_AB = 2.3;
/** länger als zwei Takte ist es ein Breakdown, den hört live-dynamik.ts */
export const STILLE_MAX = 9.5;
/** Bezug: so viele Bassdrums zurück */
const BEZUG = 16;

/** Amplitude der Bassdrum (40 bis 130 Hz) aus dem dB-Spektrum */
export function bassAmplitude(db: ArrayLike<number>, sampleRate: number, fftSize: number): number {
  const binHz = sampleRate / fftSize;
  let summe = 0;
  for (let i = Math.floor(40 / binHz); i <= Math.ceil(130 / binHz); i++) summe += 10 ** (Math.max(db[i]!, -140) / 10);
  return Math.sqrt(summe);
}

export class KickStille {
  private bilder: { t: number; a: number }[] = [];
  private staerken: number[] = [];
  private letzte = -Infinity;
  private gerade = 0;
  private start: number | null = null;

  /** neuer Song: seine Bassdrum ist noch unbekannt */
  reset() {
    Object.assign(this, new KickStille());
  }

  /** Musik angehalten oder Tempo unbekannt: eine offene Stille gilt nicht mehr */
  aus(): StilleEreignis {
    const offen = this.start !== null;
    this.reset();
    return offen ? { cancel: true } : {};
  }

  /** `bass`: Amplitude von 40 bis 130 Hz, `t`: Zeit (s), `beatS`: Länge eines Schlags (s) */
  push(bass: number, t: number, beatS: number): StilleEreignis {
    this.bilder.push({ t, a: bass });
    while (this.bilder.length > 2 && this.bilder[1]!.t <= t - ANSTIEG_S) this.bilder.shift();
    const anstieg = bass - this.bilder.reduce((m, b) => Math.min(m, b.a), Infinity);
    const sortiert = [...this.staerken].sort((a, b) => a - b);
    const bezug = sortiert[sortiert.length >> 1] ?? 0;

    // derselbe Schlag steigt noch: seine volle Stärke merken
    if (t - this.letzte < 0.5 * beatS) {
      const i = this.staerken.length - 1;
      if (t - this.letzte < 2 * ANSTIEG_S && anstieg > this.staerken[i]!) this.staerken[i] = anstieg;
      return {};
    }
    if (anstieg > 0 && anstieg >= (this.start === null ? SCHLAG : ZURUECK) * bezug) {
      this.gerade = t - this.letzte <= LUECKE * beatS ? this.gerade + 1 : 1;
      this.letzte = t;
      this.staerken.push(anstieg);
      if (this.staerken.length > BEZUG) this.staerken.shift();
      if (this.start === null) return {};
      const start = this.start;
      this.start = null;
      return { end: { start, len: t - start }, kick: true };
    }
    const seit = (t - this.letzte) / beatS;
    if (this.start !== null) {
      if (seit < STILLE_MAX) return {};
      this.start = null;
      return { cancel: true };
    }
    if (this.gerade < GERADE || seit < STILLE_AB) return {};
    this.gerade = 0;
    // dort fehlte der erste Schlag
    this.start = this.letzte + beatS;
    return { start: this.start, kick: true };
  }
}
