import { lastStartedIndex } from "@/lib/song-context/derive";
import type { Choreography } from "./typen";

/**
 * Takt-Uhr: ein Schlag für alle. Tänze, Rufe, Akzente und Flammen zählen ab dem Beginn ihrer Phrase, Band, Licht, Publikum und
 * Bodenringe ab dem Songanfang – in echten Songs beginnt fast kein Abschnitt genau auf diesem Raster, und beide liefen bis
 * zu einem halben Schlag nebeneinander her.
 *
 * Die Uhr legt die Eins auf den Beginn jeder Phrase. Was bis dahin nicht aufgeht (höchstens ein halber Schlag), verteilt sie auf die
 * letzten Takte davor: alle ziehen gemeinsam kaum merklich an oder werden langsamer, statt am Einsatz zu springen. Mit
 * Mikrofon rückt alles zusammen auf den gehörten Schlag.
 */
type Plan = Pick<Choreography, "phrases" | "beatMs" | "barMs">;

/** So viele Takte vor dem Einsatz gleicht die Uhr aus: höchstens 7 % Tempo, auch für Blitze und Pulse noch langsam genug */
const AUSGLEICH_TAKTE = 2;

/** Ausgleich am Ende von Phrase `i`: Länge, was übrig bleibt (ms, ± ½ Schlag), und über welche Strecke */
function ausgleich(c: Plan, i: number): { len: number; rest: number; strecke: number } {
  const p = c.phrases[i]!;
  const next = c.phrases[i + 1];
  const len = (next?.startMs ?? p.endMs) - p.startMs;
  const rest = next ? len - Math.round(len / c.beatMs) * c.beatMs : 0;
  // Rundung auf ganze Millisekunden ist kein Versatz
  return { len, rest: Math.abs(rest) < 1 ? 0 : rest, strecke: Math.min(AUSGLEICH_TAKTE * c.barMs, len) };
}

/** Wie viel von `rest` bis zur Zeit `seit` in der Phrase schon ausgeglichen ist */
const davon = (a: ReturnType<typeof ausgleich>, seit: number) =>
  a.rest && a.strecke > 0 ? a.rest * Math.max(0, Math.min(1, (seit - (a.len - a.strecke)) / a.strecke)) : 0;

/** Songzeit auf der Uhr des Takts (ms): zwischen zwei Phrasenanfängen liegen immer ganze Schläge */
export function taktZeit(c: Plan, t: number): number {
  const i = Math.max(lastStartedIndex(c.phrases, t), 0);
  if (!c.phrases.length) return t;
  let weg = 0;
  for (let k = 0; k < i; k++) weg += ausgleich(c, k).rest;
  return t - weg - davon(ausgleich(c, i), t - c.phrases[i]!.startMs);
}

/** Songzeit, zu der in Phrase `i` der Schlag `schlag` fällt (Umkehrung von `taktZeit`) */
export function schlagMs(c: Plan, i: number, schlag: number): number {
  const a = ausgleich(c, i);
  const x = schlag * c.beatMs;
  const ab = a.len - a.strecke;
  return c.phrases[i]!.startMs + (x <= ab || !a.rest ? x : ab + (x - ab) / (1 - a.rest / a.strecke));
}

/**
 * Anker für alles, was Schläge als `(t − Anker) / beatMs` zählt: Die Eins liegt auf dem Phrasenbeginn. Auf ganze Takte gekürzt – wo ein
 * Song auf seinem Raster liegt, ist er 0.
 */
export function taktAnker(c: Plan, t: number): number {
  const i = Math.max(lastStartedIndex(c.phrases, t), 0);
  const p = c.phrases[i];
  if (!p) return 0;
  const a = ((p.startMs % c.barMs) + c.barMs) % c.barMs;
  return (a < 1 || c.barMs - a < 1 ? 0 : a) + davon(ausgleich(c, i), t - p.startMs);
}

/**
 * So schnell darf der Takt der Bühne laufen, während sie zum gehörten Schlag rückt (samt Ausgleich im Plan): langsamer ruhig deutlich,
 * schneller kaum – sonst blitzte und pulste das Licht öfter als dreimal je Sekunde (lib/stage/licht-tempo.ts)
 */
const TEMPO = { min: 0.8, max: 1.07 };
/** so lange Lücken (ms) sind ein Sprung im Song: dort gleich auf den gehörten Schlag */
const SPRUNG_MS = 1500;

/** Takt-Uhr der laufenden Bühne: der Director stellt sie je Bild, Wand und Leuchtschrift lesen `ankerMs` ab */
export const taktuhr = {
  ankerMs: 0,
  /** so viel später (ms) als geplant kommt der gehörte Schlag, über den ganzen Song ohne Sprung gezählt */
  gesamtMs: 0,
  /**
   * Jede Phrase beginnt auf dem gehörten Schlag, der ihr am nächsten liegt (`weg`: dafür abgezogene ganze Schläge in ms). Was schon
   * läuft, zählt mit der Wahl seiner eigenen Phrase weiter – sonst spränge es dort um einen Schlag.
   */
  phrasen: [] as { abMs: number; weg: number }[],
  song: "",
  beatMs: 0,
  lastMs: 0,
  lastTakt: 0,
  /** Versatz für etwas, das zur Songzeit `abMs` begonnen hat (ein Tanz, eine Phrase) */
  versatzAb: (abMs: number): number => taktuhr.gesamtMs - (taktuhr.phrasen.findLast((p) => p.abMs <= abMs + 1)?.weg ?? 0),
  /**
   * `gehoert`: Anker des gehörten Rasters (nur bei eingerastetem Tempo), sonst null – dann bleibt es beim letzten Versatz.
   * `planMs` stellt die Plan-Uhr (planuhr.ts) für dasselbe Bild; was zurückkommt, gilt zusammen mit dieser Zeit (`taktMs` zählt für sich).
   */
  stelle(c: Plan & Pick<Choreography, "trackKey">, t: number, gehoert: number | null, planMs = t) {
    const neu = this.song !== c.trackKey;
    const dt = t - this.lastMs;
    const sprung = neu || dt < 0 || dt > SPRUNG_MS || this.beatMs !== c.beatMs;
    const nah = (ms: number) => ms - Math.round(ms / c.beatMs) * c.beatMs;
    if (sprung) {
      this.gesamtMs = neu ? 0 : nah(this.gesamtMs);
      this.phrasen = [];
    }
    const plan = taktAnker(c, t);
    const uhr = taktZeit(c, t);
    if (gehoert !== null) {
      const fehlt = nah(gehoert - plan - this.gesamtMs);
      const gang = uhr - this.lastTakt;
      const vor = sprung ? Infinity : Math.max(0, TEMPO.max * dt - gang);
      const zurueck = sprung ? Infinity : Math.max(0, gang - TEMPO.min * dt);
      this.gesamtMs += Math.max(-vor, Math.min(zurueck, fehlt));
      if (sprung) this.gesamtMs = nah(this.gesamtMs);
    }
    const abMs = c.phrases[Math.max(lastStartedIndex(c.phrases, planMs), 0)]?.startMs ?? 0;
    if (this.phrasen.at(-1)?.abMs !== abMs) this.phrasen.push({ abMs, weg: this.gesamtMs - nah(this.gesamtMs) });
    this.song = c.trackKey;
    this.beatMs = c.beatMs;
    this.lastMs = t;
    this.lastTakt = uhr;
    const versatz = this.versatzAb(abMs);
    this.ankerMs = plan + versatz;
    const vor = uhr - taktZeit(c, planMs);
    return {
      anchorMs: this.ankerMs - (t - planMs),
      versatzMs: versatz - vor,
      versatzAb: (ms: number) => this.versatzAb(ms) - vor,
      taktMs: uhr - this.gesamtMs,
    };
  },
};

/** Zeit (ms) seit dem letzten Schlag der laufenden Takt-Uhr */
export const seitSchlag = (t: number, beatMs: number) => (((t - taktuhr.ankerMs) % beatMs) + beatMs) % beatMs;
