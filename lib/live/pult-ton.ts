import { scratchHand, stockSchlaege, zugHand, type PultTon } from "@/lib/stage/uebergabe";
import { crowdAusgang, sounding, type Ausgang } from "./crowd-sound";
import type { Raster } from "./mitruf-ton";
import type { Raumklang } from "./raumklang";

/**
 * Was zwischen zwei Songs vom Pult kommt (Einstellung „DJ-Geräusche“): beim Cut der Scratch, im Deutschrock die Stockschläge, beim Wechsel der Musikrichtung Rauschen, das bis
 * zum Drop ansteigt, der Trommelwirbel oder die Platte, die langsam stehen bleibt. Der Song aus Spotify läuft darunter unverändert weiter – darum ist alles ohne feste Tonhöhe: ein Ton
 * könnte sich mit seiner Tonart reiben. Wann, steht in `pultToene` (lib/stage/uebergabe.ts).
 */

/** Gesamtlautstärke (0..1): leise unter der Musik, am Ende kurz deutlich */
const PULT_VOLUME = 0.2;
/** Rauschen vor dem Drop und Scratch drängen sich mehr auf als der Rest */
const LAUT: Partial<Record<PultTon["art"], number>> = { anstieg: 0.6, scratch: 0.7, zug: 0.7, stoecke: 4 };
/** so weit vorher wird das Geräusch eingeplant und so viel muss noch übrig sein, damit sich das Einsteigen lohnt (ms) */
const VORLAUF_MS = 400;
const REST_MS = 800;
/** der Zug dauert nur einen Schlag: früher einplanen, damit ein Hänger ihn nicht verschluckt */
const CUT_VORLAUF_MS = 1000;
const CUT_REST_MS = 250;
/** Trommelwirbel: Abstand zweier Schläge (s) – zu dicht, um neben dem Takt zu liegen */
const WIRBEL_S = 0.052;
/** Filter des Rauschens: Mitte zu Beginn und am Ende (Hz) */
const ANSTIEG_HZ = [250, 6500] as const;
/** … und der gebremsten Platte */
const BREMSE_HZ = [1500, 70] as const;
/** Scratch: Filter und Tonhöhe bei stehender und bei schnellster Platte (Hz) – der Ton gleitet immer, eine Tonart hat er nicht */
const SCRATCH_HZ = [350, 2900] as const;
const SCRATCH_TON = [50, 480] as const;
/** Anteil der Stimme auf der Platte am Rauschen; so laut ist beim Scratch der Weg zurück; alle so viele Sekunden ein Punkt der Kurven */
const SCRATCH_STIMME = 0.5;
const ZURUECK_LAUT = 0.6;
const KURVE_S = 0.005;

/** Stockschlag: Holz auf Holz – zwei schmale Bänder Rauschen (Hz), kurz (s) */
const STOCK_HZ = [1850, 3300] as const;
const STOCK_S = 0.05;

type Stoecke = Extract<PultTon, { art: "stoecke" }>;
type Schleifer = Extract<PultTon, { art: "scratch" | "zug" }>;
const schleift = (p: PultTon): p is Schleifer => p.art === "scratch" || p.art === "zug";

type Punkt = [zeitS: number, wert: number];

/** Lautstärke (0..1) über die Dauer: Anstieg und Wirbel wachsen bis zum letzten Moment und reißen dann ab, die Platte läuft aus */
export function huelle(art: Exclude<PultTon, Schleifer | Stoecke>["art"], dauerS: number): Punkt[] {
  if (art === "bremse")
    return [
      [0, 0],
      [Math.min(0.25, dauerS / 4), 1],
      [dauerS * 0.6, 0.75],
      [dauerS, 0],
    ];
  return [
    [0, 0],
    [dauerS * 0.5, 0.18],
    [dauerS * 0.85, 0.6],
    [dauerS, 1],
    [dauerS + 0.04, 0],
  ];
}

/** Jetzt abspielen? Auch verspätet: hängt das Bild gerade einen Moment, bliebe es sonst ganz still. */
export function pultDran(p: PultTon, positionMs: number, raster: Raster | null): boolean {
  // neben dem Takt gescratcht oder gezählt wäre schlimmer als gar nicht; der lange Zug braucht keinen
  if ((p.art === "scratch" || p.art === "stoecke") && !raster) return false;
  const [vorlauf, rest] = schleift(p) || p.art === "stoecke" ? [CUT_VORLAUF_MS, CUT_REST_MS] : [VORLAUF_MS, REST_MS];
  return p.startMs - positionMs <= vorlauf && p.endMs - positionMs >= rest;
}

/**
 * Wie schnell die Hand des DJs die Platte bewegt (−1 zurück … 1 vor), alle `KURVE_S` ein Wert von `vonMs` bis zum Ende: aus derselben
 * Bewegung, die auf der Bühne zu sehen ist.
 */
export function plattenTempo(p: Schleifer, vonMs: number, raster: Raster | null): number[] {
  const hand = (t: number) =>
    p.art === "zug"
      ? zugHand((t - p.startMs) / (p.endMs - p.startMs))
      : raster
        ? scratchHand((t - raster.ankerMs) / raster.schlagMs)
        : 0;
  // steilste Stelle der Bewegung: zweimal hin und her je Schlag bzw. einmal ganz zurück
  const max = p.art === "zug" ? Math.PI / (p.endMs - p.startMs) : (4 * Math.PI) / (raster?.schlagMs ?? 1);
  const n = Math.max(2, Math.round((p.endMs - vonMs) / 1000 / KURVE_S) + 1);
  return Array.from({ length: n }, (_, i) => {
    const t = vonMs + ((p.endMs - vonMs) * i) / (n - 1);
    return (hand(t + 1) - hand(t - 1)) / 2 / max;
  });
}

/** Stockschläge zu den Zeiten `at` (s nach `t0`) */
function klicken(a: AudioContext, rauschen: AudioBuffer, ziel: AudioNode, t0: number, at: number[]) {
  for (const s of at) {
    const src = a.createBufferSource();
    src.buffer = rauschen;
    const g = a.createGain();
    g.gain.setValueAtTime(0, t0 + s);
    g.gain.linearRampToValueAtTime(1, t0 + s + 0.001);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + s + STOCK_S);
    for (const hz of STOCK_HZ) {
      const f = a.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = hz;
      f.Q.value = 9;
      src.connect(f).connect(g);
    }
    g.connect(ziel);
    // immer dieselbe Stelle im Rauschen: es sind dieselben Stöcke
    src.start(t0 + s, 0.1, STOCK_S);
  }
}

/** Die Platte unter der Nadel: Rauschen und eine Stimme, beide so hoch und so laut, wie die Hand schnell ist */
function schleifen(
  a: AudioContext,
  rauschen: AudioBuffer,
  ziel: AudioNode,
  t0: number,
  dauerS: number,
  tempo: number[],
  zurueck: number,
) {
  const kurve = (f: (v: number, i: number) => number) => Float32Array.from(tempo, f);
  const gleite = ([von, bis]: readonly [number, number]) => kurve((v) => von + (bis - von) * Math.abs(v));
  const laut = a.createGain();
  laut.gain.value = 0;
  // an den Rändern ein Moment Stille, sonst knackt es
  const rand = (i: number) => Math.min(1, i / 2, (tempo.length - 1 - i) / 2);
  laut.gain.setValueCurveAtTime(
    kurve((v, i) => rand(i) * Math.abs(v) * (v < 0 ? zurueck : 1)),
    t0,
    dauerS,
  );
  laut.connect(ziel);
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 1.1;
  f.frequency.setValueCurveAtTime(gleite(SCRATCH_HZ), t0, dauerS);
  f.connect(laut);
  const src = a.createBufferSource();
  src.buffer = rauschen;
  src.loop = true;
  src.connect(f);
  const stimme = a.createOscillator();
  stimme.type = "sawtooth";
  stimme.frequency.setValueCurveAtTime(gleite(SCRATCH_TON), t0, dauerS);
  const anteil = a.createGain();
  anteil.gain.value = SCRATCH_STIMME;
  stimme.connect(anteil).connect(f);
  for (const q of [src, stimme]) {
    q.start(t0);
    q.stop(t0 + dauerS);
  }
}

/** Schlägt den Wirbel: ein Becken voll Rauschen, das jeder Schlag neu anstößt */
function wirbeln(a: AudioContext, quelle: AudioNode, ziel: AudioNode, t0: number, dauerS: number) {
  const g = a.createGain();
  g.gain.value = 0;
  for (let i = 0; i * WIRBEL_S < dauerS; i++) {
    const at = t0 + i * WIRBEL_S;
    // die Hände schlagen nie genau gleich fest
    g.gain.setValueAtTime(i % 2 ? 0.8 : 1, at);
    g.gain.exponentialRampToValueAtTime(0.12, at + WIRBEL_S * 0.9);
  }
  g.gain.setValueAtTime(0, t0 + dauerS);
  quelle.connect(g).connect(ziel);
}

type PultLage = { /** Songzeit jetzt */ positionMs: number; raster: Raster | null; room?: Raumklang; volume?: number };

/** Spielt das Geräusch ab jetzt; was davon schon vorbei ist, fällt weg. Abbrechen mit `verstumme` (lib/live/mitruf-ton.ts). */
export function spielePult(p: PultTon, { positionMs, raster, room, volume = PULT_VOLUME }: PultLage): Ausgang | undefined {
  const ab = Math.max(0, (p.startMs - positionMs) / 1000);
  const dauer = (p.endMs - positionMs) / 1000 - ab;
  const r = dauer > 0 ? crowdAusgang(volume * (LAUT[p.art] ?? 1), room) : undefined;
  if (!r) return;
  const { a, master, rauschen } = r;
  const t0 = r.t0 + ab;
  const ende = t0 + dauer;
  sounding(ab + dauer, room);
  if (p.art === "stoecke") {
    if (!raster) return;
    const zahl = Math.round((p.endMs - p.startMs) / raster.schlagMs);
    const at = stockSchlaege(p.endMs, zahl, raster.schlagMs, raster.ankerMs).map((ms) => (ms - positionMs) / 1000);
    const offen = at.filter((s) => s >= 0);
    klicken(a, rauschen, master, r.t0, offen);
    return r;
  }
  if (schleift(p)) {
    schleifen(
      a,
      rauschen,
      master,
      t0,
      dauer,
      plattenTempo(p, Math.max(p.startMs, positionMs), raster),
      p.art === "zug" ? 1 : ZURUECK_LAUT,
    );
    return r;
  }

  const laut = a.createGain();
  for (const [i, [s, v]] of huelle(p.art, dauer).entries()) {
    if (i === 0) laut.gain.setValueAtTime(v, t0);
    else laut.gain.linearRampToValueAtTime(v, t0 + s);
  }
  laut.connect(master);

  const src = a.createBufferSource();
  src.buffer = rauschen;
  src.loop = true;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  src.connect(f);
  if (p.art === "wirbel") {
    // Snare: der Teppich zischelt in den Höhen
    f.frequency.value = 2400;
    f.Q.value = 0.5;
    wirbeln(a, f, laut, t0, dauer);
  } else {
    const [von, bis] = p.art === "anstieg" ? ANSTIEG_HZ : BREMSE_HZ;
    f.Q.value = p.art === "anstieg" ? 1.4 : 0.9;
    f.frequency.setValueAtTime(von, t0);
    f.frequency.exponentialRampToValueAtTime(bis, ende);
    f.connect(laut);
    // die Platte dreht sich wirklich langsamer
    if (p.art === "bremse") {
      src.playbackRate.setValueAtTime(1, t0);
      src.playbackRate.linearRampToValueAtTime(0.02, ende);
    }
  }
  src.start(t0);
  src.stop(ende + 0.1);
  return r;
}

/** Probehören in den Einstellungen: dauert so lange wie bei 130 BPM, der Cut (Scratch und langer Zug) und die Stockschläge wie bei 90 */
export function probePult(art: Exclude<PultTon["art"], "zug">, room?: Raumklang): Ausgang[] {
  const schlagMs = 60_000 / 90;
  const toene: PultTon[] =
    art === "scratch"
      ? [
          { art, startMs: 0, endMs: 4 * schlagMs },
          { art: "zug", startMs: 4 * schlagMs, endMs: 5 * schlagMs },
        ]
      : [{ art, startMs: 0, endMs: art === "stoecke" ? 4 * schlagMs : art === "bremse" ? 3700 : 6900 }];
  return toene.flatMap((p) => spielePult(p, { positionMs: 0, raster: { schlagMs, ankerMs: 0 }, room }) ?? []);
}
