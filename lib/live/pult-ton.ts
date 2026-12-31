import type { PultTon } from "@/lib/stage/uebergabe";
import { crowdAusgang, sounding, type Ausgang } from "./crowd-sound";
import type { Raumklang } from "./raumklang";

/**
 * Was beim Wechsel der Musikrichtung von der Bühne kommt (Einstellung „DJ-Geräusche“): Rauschen, das bis zum Drop ansteigt, der Trommelwirbel oder die
 * Platte, die langsam stehen bleibt. Der Song aus Spotify läuft darunter unverändert weiter – darum ist alles ohne feste Tonhöhe: ein Ton
 * könnte sich mit seiner Tonart reiben. Wann, steht in `pultTon` (lib/stage/uebergabe.ts).
 */

/** Gesamtlautstärke (0..1): leise unter der Musik, am Ende kurz deutlich */
const PULT_VOLUME = 0.2;
/** das helle Rauschen drängt sich mehr auf als der Rest */
const ANSTIEG_LAUT = 0.6;
/** so weit vorher wird das Geräusch eingeplant (ms) */
const VORLAUF_MS = 400;
/** so viel muss noch übrig sein, damit sich das Einsteigen lohnt (ms) */
const REST_MS = 800;
/** Trommelwirbel: Abstand zweier Schläge (s) – zu dicht, um neben dem Takt zu liegen */
const WIRBEL_S = 0.052;
/** Filter des Rauschens: Mitte zu Beginn und am Ende (Hz) */
const ANSTIEG_HZ = [250, 6500] as const;
/** … und der gebremsten Platte */
const BREMSE_HZ = [1500, 70] as const;

type Punkt = [zeitS: number, wert: number];

/** Lautstärke (0..1) über die Dauer: Anstieg und Wirbel wachsen bis zum letzten Moment und reißen dann ab, die Platte läuft aus */
export function huelle(art: PultTon["art"], dauerS: number): Punkt[] {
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
export function pultDran(p: PultTon, positionMs: number): boolean {
  return p.startMs - positionMs <= VORLAUF_MS && p.endMs - positionMs >= REST_MS;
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

/** Spielt das Geräusch ab jetzt; was davon schon vorbei ist, fällt weg. Abbrechen mit `verstumme` (lib/live/mitruf-ton.ts). */
export function spielePult(p: PultTon, positionMs: number, room?: Raumklang, volume = PULT_VOLUME): Ausgang | undefined {
  const ab = Math.max(0, (p.startMs - positionMs) / 1000);
  const dauer = (p.endMs - positionMs) / 1000 - ab;
  const r = dauer > 0 ? crowdAusgang(volume * (p.art === "anstieg" ? ANSTIEG_LAUT : 1), room) : undefined;
  if (!r) return;
  const { a, master, rauschen } = r;
  const t0 = r.t0 + ab;
  const ende = t0 + dauer;
  sounding(ab + dauer, room);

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

/** Probehören in den Einstellungen (dauert so lange wie bei 130 BPM) */
export function probePult(art: PultTon["art"], room?: Raumklang): Ausgang | undefined {
  return spielePult({ art, startMs: 0, endMs: art === "bremse" ? 3700 : 6900 }, 0, room);
}
