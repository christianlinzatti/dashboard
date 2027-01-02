import { BeatTracker, type BeatState } from "./beat-tracker";
import { BreakDetector, DropDetector, EnergyMeter } from "./dynamics";
import { bandPowers, clamp01, smooth, spectralFlux, toDb } from "./features";
import { DrumDetector, type DrumOnsets } from "./drums";
import { applauseSpectrum } from "./applause";
import { DreierOhr } from "./dreier";
import { bassAmplitude, KickStille, type StilleEreignis } from "./kick-stille";
import { SchlagOhr } from "./schlag-ohr";
import { EinsOhr } from "./eins-ohr";
import { bassToene, klangbild, KLANGBILD_FFT, KLANGBILD_MS, TOENE } from "./klangbild";
import { DynamikDetector, leadOf, type DynamikArt } from "./live-dynamik";

type MicFrame = {
  /** Audio-Zeit (s) */
  t: number;
  dt: number;
  bands: number[];
  energy: number;
  longEnergy: number;
  vocal: number;
  beat: boolean;
  drop: boolean;
  /** Break: Einbruch beginnt (`start`), endet mit Länge in s (`end`) oder war keiner (`cancel`) – Audio-Zeit; `kick`: nur die Bassdrum fehlt */
  pause: StilleEreignis;
  beatState: BeatState;
  /** Zeit (s) eines Schlags im bekannten Tempo, sooft er sicher zu hören ist (etwa alle 0,25 s), sonst null */
  schlag: number | null;
  /** Zeit (s) einer Eins im Viervierteltakt, sooft sie sicher zu hören ist (höchstens einmal je Schlag), sonst null */
  eins: number | null;
  /** Schlagzeug-Einsätze in diesem Frame (Bassdrum, Snare, Hi-Hat) */
  drums: DrumOnsets;
  /** Pegel (dB) und Flachheit des Applaus-Bereichs (s. `ApplauseMeter`) */
  applause: { db: number; flatness: number };
  /** Klangfarbe (dB, geglättet): Mitten und Höhen (500–6000 Hz) gegen Tiefen (60–500 Hz) – Gitarre hell, Bass dunkel */
  klang: number;
  /** Live-Dynamik: Breakdown, A cappella, Solo – null im normalen Groove; `fill`: gerade beginnt ein Fill */
  dynamik: { art: DynamikArt | null; fill: boolean };
  /** Tempo der Schläge, wenn in den letzten 30 s ein Dreiertakt zu hören war (geprüft alle 10 s), sonst null */
  dreier: number | null;
  /** Töne und Klangfarbe für die Songstruktur (alle `KLANGBILD_MS`), gemessen über das lange Fenster vor `t` */
  klangbild?: { werte: number[]; fensterMs: number };
};

/** Was die Bühne über den Song weiß und der Analyse hilft */
export type MicKontext = {
  /** wird gerade gesungen (aus den synchronen Lyrics)? null = unbekannt */
  gesang: boolean | null;
  /** Länge eines Schlags (s) */
  beatS: number;
  /** Tempo, in dem getanzt wird (ganze BPM) – null: nur geraten, oder es läuft nichts */
  bpm: number | null;
  /** Songzeit (ms); springt sie, zählt das Ohr die Schläge neu */
  songMs?: number;
  /** Hardtekk und Hard Techno: ein Break ist, wenn die Bassdrum abreißt, auch wenn es dabei laut bleibt */
  hart?: boolean;
};
const OHNE_KONTEXT: MicKontext = { gesang: null, beatS: 0.5, bpm: null };
/** Songzeit und Uhr liefen so weit (ms) auseinander: gespult oder angehalten (kleiner sind die Korrekturen aus dem Abgleich mit Spotify) */
const GESPULT_MS = 700;

/** Glättung der Klangfarbe (s): Schlagzeug-Spitzen sollen den Wechsel im Duell nicht auslösen */
const KLANG_TAU_S = 0.15;

/** Klangfarbe (dB) aus den Bandleistungen (`bandPowers`), geglättet; null = noch kein Wert */
export function timbreStep(prev: number | null, powers: readonly number[], dt: number): number {
  const low = (powers[1] ?? 0) + (powers[2] ?? 0);
  const high = (powers[3] ?? 0) + (powers[4] ?? 0);
  const now = 10 * Math.log10(Math.max(high, 1e-14) / Math.max(low, 1e-14));
  return prev === null ? now : smooth(prev, now, dt, KLANG_TAU_S);
}

export type MicHandle = { stop(): void; resume(): Promise<void>; neuerSong(): void; context: AudioContext };

export const FFT = 2048;
/** bis hierher (Hz) klingt fast nur die Bassdrum */
const BASSDRUM_HZ = 150;
const FRAME_MS = 10; // 100 Analysen pro Sekunde

/**
 * Die ganze Analyse eines dB-Spektrums (`AnalyserNode.getFloatFrequencyData`, `FFT` Punkte) – ohne Browser, damit Tests
 * und Messungen dieselbe Kette durchlaufen wie das Mikrofon.
 */
export class MicAnalyse {
  private readonly prev = new Float32Array(FFT / 2).fill(-100);
  private readonly prevTief = new Float32Array(FFT / 2).fill(-100);
  private readonly tracker = new BeatTracker(1000 / FRAME_MS);
  private readonly meter = new EnergyMeter();
  private readonly drops = new DropDetector();
  private readonly breaks = new BreakDetector();
  private breakOffen = false;
  private readonly stille = new KickStille();
  private readonly kit = new DrumDetector();
  private readonly dynamik = new DynamikDetector();
  private readonly takt = new DreierOhr();
  private readonly schlag = new SchlagOhr();
  private readonly eins = new EinsOhr();
  /** Songzeit minus Uhr (ms) im letzten Bild */
  private versatz: number | null = null;
  private readonly bandMax = new Array(6).fill(1e-10) as number[];
  private fluxMean = 1;
  private vocal = 0;
  private klang: number | null = null;

  constructor(private readonly sampleRate: number) {}

  /** Songwechsel: Schlag und Groove des neuen Songs sind noch unbekannt */
  neuerSong() {
    this.tracker.reset();
    this.dynamik.reset();
    this.takt.reset();
    this.schlag.reset();
    this.eins.reset();
    this.stille.reset();
    this.versatz = null;
  }

  /** dB-Spektrum mit langem Fenster (`KLANGBILD_FFT`) zur Zeit `t`: gibt das Klangbild zurück, das Ohr für die Eins hört mit */
  toene(db: Float32Array, t: number): number[] {
    const werte = klangbild(db, this.sampleRate);
    this.eins.ton(werte.slice(0, TOENE), bassToene(db, this.sampleRate), t);
    return werte;
  }

  private hoereEins(db: Float32Array, t: number, schlag: number | null, { bpm, songMs }: MicKontext): number | null {
    this.eins.bild(db, this.sampleRate, FFT, t);
    const versatz = songMs === undefined ? null : songMs - t * 1000;
    if (versatz !== null && this.versatz !== null && Math.abs(versatz - this.versatz) > GESPULT_MS) this.eins.neuZaehlen();
    this.versatz = versatz;
    return schlag === null || !bpm ? null : this.eins.schlag(schlag, bpm, t);
  }

  /** Ein Break: im harten Techno zählt die Bassdrum, sonst die Lautstärke. Einen laufenden beendet, wer ihn gemeldet hat. */
  private hoerePause(db: Float32Array, laut: StilleEreignis, t: number, { hart, bpm }: MicKontext): StilleEreignis {
    const offen = this.breakOffen;
    const zaehlt = !!hart && bpm !== null;
    const kick = zaehlt ? this.stille.push(bassAmplitude(db, this.sampleRate, FFT), t, 60 / bpm) : this.stille.aus();
    if (!offen && (zaehlt || kick.cancel)) return kick;
    if (laut.start !== undefined) this.breakOffen = true;
    if (laut.end || laut.cancel) this.breakOffen = false;
    return laut;
  }

  push(db: Float32Array, t: number, dt: number, kontext: MicKontext = OHNE_KONTEXT): MicFrame {
    const rate = this.sampleRate;
    // Schlagzeug vor dem Flux: beide vergleichen mit dem vorigen Frame, der Flux überschreibt `prev`
    const drums = this.kit.push(db, rate, FFT, t, dt);

    const flux = spectralFlux(db, this.prev, rate, FFT);
    this.fluxMean = smooth(this.fluxMean, flux, dt, 3);
    const einsatz = flux / Math.max(this.fluxMean, 1e-6);
    const tief = spectralFlux(db, this.prevTief, rate, FFT, BASSDRUM_HZ);
    const beat = this.tracker.push(einsatz, t, tief);

    const powers = bandPowers(db, rate, FFT);
    const total = powers.reduce((a, b) => a + b, 0);
    const { energy, longEnergy } = this.meter.push(toDb(total), dt);
    // Bänder relativ zu ihrem eigenen (langsam fallenden) Maximum
    const bands = powers.map((p, i) => {
      this.bandMax[i] = Math.max(p, this.bandMax[i]! * Math.exp(-dt / 10));
      return clamp01(Math.sqrt(p / this.bandMax[i]!));
    });
    const bassRatio = (powers[0]! + powers[1]!) / Math.max(total, 1e-14);
    // Stimme: Mitten-Anteil (500–2000 Hz) bei ausreichender Energie
    const midRatio = (powers[2]! * 0.5 + powers[3]!) / Math.max(total, 1e-14);
    this.vocal = smooth(this.vocal, clamp01((midRatio - 0.05) * 6) * clamp01(energy * 1.5), dt, 0.08);
    this.klang = timbreStep(this.klang, powers, dt);
    const schlag = this.schlag.push(einsatz, tief, t, kontext.bpm);
    return {
      t,
      dt,
      bands,
      energy,
      longEnergy,
      vocal: this.vocal,
      beat,
      drop: this.drops.push(energy, longEnergy, bassRatio, t, dt),
      pause: this.hoerePause(db, this.breaks.push(energy, longEnergy, t, dt), t, kontext),
      beatState: this.tracker.state(t),
      schlag,
      eins: this.hoereEins(db, t, schlag, kontext),
      drums,
      applause: applauseSpectrum(db, rate, FFT),
      klang: this.klang,
      dreier: this.takt.push(db, rate, FFT, t),
      dynamik: this.dynamik.push({
        t,
        dt,
        powers,
        energy,
        drums,
        trommeln: this.kit.trommeln,
        lead: leadOf(db, rate, FFT),
        ...kontext,
      }),
    };
  }
}

/**
 * Startet die Mikrofon-Analyse (nur im Browser). Audio wird ausschließlich lokal ausgewertet,
 * nichts wird aufgezeichnet oder übertragen.
 */
export async function startMic(onFrame: (f: MicFrame) => void, kontext?: () => MicKontext): Promise<MicHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    // Browser-Filter würden Musik verfälschen
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = FFT;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser);
  // langes Fenster für die Tonhöhen (Songstruktur)
  const toene = ctx.createAnalyser();
  toene.fftSize = KLANGBILD_FFT;
  toene.smoothingTimeConstant = 0;
  source.connect(toene);
  const tonDb = new Float32Array(toene.frequencyBinCount);
  let naechstesBild = 0;

  const db = new Float32Array(analyser.frequencyBinCount);
  const analyse = new MicAnalyse(ctx.sampleRate);
  let lastT = ctx.currentTime;

  const timer = setInterval(() => {
    if (ctx.state !== "running") return;
    const t = ctx.currentTime;
    const dt = Math.max(t - lastT, 0.001);
    lastT = t;
    analyser.getFloatFrequencyData(db);
    const f = analyse.push(db, t, dt, kontext?.());
    if (t >= naechstesBild) {
      naechstesBild = t + KLANGBILD_MS / 1000;
      toene.getFloatFrequencyData(tonDb);
      f.klangbild = { werte: analyse.toene(tonDb, t), fensterMs: (KLANGBILD_FFT / ctx.sampleRate) * 1000 };
    }
    onFrame(f);
  }, FRAME_MS);

  return {
    context: ctx,
    resume: () => ctx.resume(),
    neuerSong: () => analyse.neuerSong(),
    stop() {
      clearInterval(timer);
      stream.getTracks().forEach((tr) => tr.stop());
      void ctx.close();
    },
  };
}
