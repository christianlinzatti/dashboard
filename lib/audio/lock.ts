import { timeScaleFor } from "@/lib/avatars/catalog";
import type { Takt } from "@/lib/song-context/takt";

/** darunter zählt eine Messung nicht, ab `SICHER` gilt sie ohne Weiteres */
const HOERBAR = 0.15;
const SICHER = 0.3;
/** so lange (s) muss das Tempo gleich bleiben: sicher gemessen, schwankend sicher, oder wenn es das vorher bekannte trifft */
const SICHER_S = 4;
const SCHWANKEND_S = 6;
const BEKANNT_S = 2;
/** so viel Anteil an allem bisher Gehörten braucht ein unbekanntes Tempo (halb und doppelt zählen nicht dagegen) */
const MEHRHEIT = 0.8;
/** ein anderes Tempo (ab 6 % Abstand) gilt, wenn es so viel länger zu hören war als das eingerastete und gerade `WECHSEL_S` steht */
const ANDERES = 0.06;
const VORSPRUNG = 1.2;
/** so viel schwerer wiegt dabei das vorher bekannte Tempo */
const BEKANNT_WIEGT = 3;
const WECHSEL_S = 2;
/** so schnell (s) verblasst, was früher zu hören war: ein echter Tempowechsel im Song soll gewinnen können */
const GEDAECHTNIS_S = 30;
/** Messungen so nah beieinander sind dasselbe Tempo: von Bild zu Bild, im Gedächtnis */
const GLEICH = 0.02;
const GLEICH_GEMERKT = 0.03;

const nah = (a: number, b: number, anteil: number) => Math.abs(a / b - 1) <= anteil;

/**
 * Tempo-Einrasten für die Tanz-Planung: erst wenn das gemessene Tempo einige Sekunden stabil ist, wird es übernommen.
 * So wird die Choreografie pro Song höchstens selten neu geplant.
 *
 * Die Messung kennt nur die letzten acht Sekunden und springt bei manchen Mustern zwischen zwei Deutungen (132 und 88 BPM). Darum
 * merkt sich das Einrasten, welches Tempo wie lange zu hören war (`stimmen`): Ein falscher Anfang fällt, sobald das richtige
 * länger zu hören war, auch wenn es nie lange am Stück stand – und ein lange gehörtes Tempo hält einer kurzen anderen Deutung stand.
 *
 * Trifft die Messung das vorher bekannte Tempo (Deezer, ReccoBeats, Song-Gedächtnis), ist auch eine unsichere glaubwürdig und
 * es geht schneller. Gemessen an 407 Stücken: im Median nach 7 statt 13 s, nie eingerastet 14 statt 48, nicht öfter falsch.
 */
export class TempoLock {
  private candidate = 0;
  private stableFor = 0;
  /** wie lange davon ohne Unterbrechung sicher gemessen */
  private sicherFor = 0;
  /** gehörte Tempi und wie lange (s), ältere verblassen */
  private stimmen: { bpm: number; s: number }[] = [];
  locked: number | null = null;

  /** Gibt das neu eingerastete Tempo zurück (sonst null). `bekannt`: Tempo, das schon vor der Messung feststand */
  push(bpm: number, confidence: number, dt: number, bekannt?: number): number | null {
    const zaehlt = confidence >= HOERBAR && Number.isFinite(bpm) && bpm > 0;
    this.merken(zaehlt ? bpm : null, dt);
    if (confidence < SICHER) this.sicherFor = 0;
    if (!zaehlt) {
      this.stableFor = 0;
      return null;
    }
    if (this.candidate && nah(bpm, this.candidate, GLEICH)) {
      this.stableFor += dt;
      if (confidence >= SICHER) this.sicherFor += dt;
      this.candidate = this.candidate * 0.95 + bpm * 0.05;
    } else {
      this.candidate = bpm;
      this.stableFor = this.sicherFor = 0;
    }
    if (!(this.locked === null ? this.reicht(confidence, bekannt) : this.ueberholt(this.locked, bekannt))) return null;
    return (this.locked = Math.round(this.candidate * 2) / 2); // halbe BPM reichen
  }

  private merken(bpm: number | null, dt: number) {
    const rest = Math.exp(-dt / GEDAECHTNIS_S);
    for (const x of this.stimmen) x.s *= rest;
    if (bpm === null) return;
    let naechste: { bpm: number; s: number } | null = null;
    for (const x of this.stimmen)
      if (nah(bpm, x.bpm, GLEICH_GEMERKT) && (!naechste || Math.abs(bpm - x.bpm) < Math.abs(bpm - naechste.bpm))) naechste = x;
    if (naechste) {
      naechste.bpm += (bpm - naechste.bpm) * 0.02;
      naechste.s += dt;
      return;
    }
    this.stimmen = this.stimmen.filter((x) => x.s > 0.05);
    this.stimmen.push({ bpm, s: dt });
  }

  /** wie lange (s) war dieses Tempo zu hören */
  private gehoert(bpm: number): number {
    return this.stimmen.reduce((summe, x) => summe + (nah(x.bpm, bpm, GLEICH_GEMERKT) ? x.s : 0), 0);
  }

  private reicht(confidence: number, bekannt?: number): boolean {
    const c = this.candidate;
    if (bekannt && nah(c, bekannt, GLEICH)) return this.stableFor >= BEKANNT_S;
    if (this.sicherFor < SICHER_S && (this.stableFor < SCHWANKEND_S || confidence < SICHER)) return false;
    const dagegen = this.stimmen.reduce(
      (summe, x) => summe + ([0.5, 1, 2].some((f) => nah(x.bpm, c * f, GLEICH_GEMERKT)) ? 0 : x.s),
      0,
    );
    const dafuer = this.gehoert(c);
    return dafuer >= MEHRHEIT * (dafuer + dagegen);
  }

  private ueberholt(locked: number, bekannt?: number): boolean {
    const c = this.candidate;
    if (nah(c, locked, ANDERES) || this.stableFor < WECHSEL_S) return false;
    const gewicht = (bpm: number) => this.gehoert(bpm) * (bekannt && nah(bpm, bekannt, GLEICH) ? BEKANNT_WIEGT : 1);
    return gewicht(c) > VORSPRUNG * gewicht(locked);
  }

  reset() {
    this.candidate = 0;
    this.stableFor = this.sicherFor = 0;
    this.stimmen = [];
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
