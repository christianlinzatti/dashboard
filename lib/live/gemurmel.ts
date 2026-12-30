import { PAUSE_AB_MS } from "@/lib/show/pause";
import { addRoom, crowdAudio, CROWD_PAN, CROWD_VOLUME, sounding } from "./crowd-sound";
import type { Raumklang } from "./raumklang";
import { RAUM_WINDOW_MS } from "./raum-jubel";

/**
 * Gemurmel in der Umbaupause (KONZEPT Stufe 22): steht die Musik, plaudert der Saal leise, bis sie zurückkommt. Die
 * Stimmen sind gerechnet (Silben aus Vokalformanten, keine Aufnahme, keine Wörter) und liegen als kurze nahtlose
 * Schleife bereit. Für den Applaus-Erkenner klingen so viele Stimmen zusammen fast wie Klatschen (Flachheit ≈ 0,32) –
 * darum muss `sounding` sie anmelden. Rechnen und Lautstärke sind rein und testbar, das Abspielen (`starteGemurmel`) dünn darüber.
 */

/** so lange plaudert der Saal höchstens; danach wird es in `AUSKLANG_MS` still (niemand will das die ganze Nacht) */
export const GEMURMEL_MAX_MS = 4 * 60_000;
export const GEMURMEL_AUSKLANG_MS = 60_000;
/** so langsam schwillt es an */
export const GEMURMEL_ANSTIEG_MS = 6000;
/** Lautstärke im Verhältnis zu `volume`; in der Pause gut 8 dB leiser (am Tonausgang gemessen) als der Applaus */
const GEMURMEL_ANTEIL = 0.2;
/** kommt die Musik zurück, verstummt der Saal mit dieser Zeitkonstante (s) */
const VERSTUMMEN_S = 0.2;

/** Lautstärke (0..1) nach `ms` Pause; `abMs`: vorher bleibt es still; `welle`: La-Ola der Menge (0..1), dann wird es lebhafter */
export function gemurmelPegel(ms: number, abMs = PAUSE_AB_MS, welle = 0): number {
  const s = ms - abMs;
  if (s <= 0) return 0;
  const ende = s - GEMURMEL_MAX_MS;
  const aus = ende <= 0 ? 1 : Math.max(0, 1 - ende / GEMURMEL_AUSKLANG_MS);
  return Math.min(1, s / GEMURMEL_ANSTIEG_MS) * aus * (0.8 + 0.2 * Math.min(1, Math.max(0, welle)));
}

/**
 * Ab wann (ms Pause) geplaudert wird: mit der Umbaupause. Nach einem ausgespielten Song hört das Mikrofon erst auf
 * Applaus im Raum (lib/live/raum-jubel.ts) – solange bleibt der Saal still, sonst wäre es taub.
 */
export const gemurmelAb = (o: { micActive: boolean; finished: boolean }) =>
  o.micActive && o.finished ? RAUM_WINDOW_MS : PAUSE_AB_MS;

/** Abtastrate der Schleife: Gemurmel hat kaum Höhen, das spart Rechenzeit und Speicher */
export const GEMURMEL_RATE = 12_000;
const GEMURMEL_DAUER_S = 9;
const STIMMEN = 16;
/** Überblendung am Ende der Schleife (s) */
const NAHT_S = 0.5;
/** Effektivwert der fertigen Schleife */
export const GEMURMEL_RMS = 0.12;

/** Vokale: Formanten F1–F3 (Hz) */
const VOKALE = [
  [320, 800, 2300],
  [500, 900, 2400],
  [700, 1200, 2500],
  [500, 1750, 2450],
  [330, 2050, 2700],
  [500, 1450, 2350],
] as const;

/** Eine Stimme: Sätze aus Silben mit Pausen, am Satzende fällt die Tonhöhe. Schreibt links/rechts dazu. */
function stimme(out: [Float32Array, Float32Array], rate: number, rnd: () => number) {
  const n = out[0].length;
  const f0 = rnd() < 0.5 ? 95 + rnd() * 45 : 170 + rnd() * 60;
  const nah = 0.35 + 0.65 * rnd() ** 2; // wenige stehen nah, die meisten weiter weg
  const pan = ((rnd() * 2 - 1) * CROWD_PAN + 1) / 2;
  const [gl, gr] = [Math.cos((pan * Math.PI) / 2) * nah, Math.sin((pan * Math.PI) / 2) * nah];
  // drei Resonatoren (Formanten), je zwei Werte Gedächtnis
  const y = new Float64Array(6);
  const c = new Float64Array(6);
  const formanten = [...VOKALE[0]] as number[];
  let phase = 0;
  let i = Math.floor(rnd() * 1.5 * rate);
  while (i < n) {
    const silben = 3 + Math.floor(rnd() * 9);
    for (let s = 0; s < silben && i < n; s++) {
      const len = Math.floor((0.12 + 0.12 * rnd() + (s === silben - 1 ? 0.1 : 0)) * rate);
      const ziel = VOKALE[Math.floor(rnd() * VOKALE.length)]!;
      const laut = 0.5 + 0.5 * rnd();
      const ton = f0 * (1.12 - (0.24 * s) / silben + 0.1 * (rnd() - 0.5));
      for (let k = 0; k < len && i < n; k++, i++) {
        if (k % 32 === 0)
          for (let f = 0; f < 3; f++) {
            formanten[f]! += (ziel[f]! - formanten[f]!) * 0.12;
            const r = Math.exp((-Math.PI * (70 + 40 * f)) / rate);
            c[2 * f] = 2 * r * Math.cos((2 * Math.PI * formanten[f]!) / rate);
            c[2 * f + 1] = -r * r;
          }
        phase += ton / rate;
        if (phase >= 1) phase -= 1;
        const huelle = Math.sin((Math.PI * k) / len) * laut;
        // Stimmlippen: Sägezahn mit etwas Hauch
        const x = (phase * 2 - 1 + 0.25 * (rnd() * 2 - 1)) * huelle;
        let v = 0;
        for (let f = 0; f < 3; f++) {
          const a = c[2 * f]! * y[2 * f]! + c[2 * f + 1]! * y[2 * f + 1]! + x * (1 + c[2 * f + 1]!);
          y[2 * f + 1] = y[2 * f]!;
          y[2 * f] = a;
          v += a / (1 + f * 1.4);
        }
        out[0][i]! += v * gl;
        out[1][i]! += v * gr;
      }
    }
    // Pause: der andere redet
    i += Math.floor((0.25 + 1.4 * rnd()) * rate);
  }
}

/**
 * Schleife (links, rechts) berechnen, nahtlos und auf `GEMURMEL_RMS` gebracht; gleicher `seed` → gleicher Klang.
 * Als Generator, Stimme für Stimme: dazwischen kann die Bühne ihre Bilder zeichnen.
 */
export function* gemurmelRechnen(
  seed = 11,
  rate = GEMURMEL_RATE,
  dauerS = GEMURMEL_DAUER_S,
): Generator<void, [Float32Array, Float32Array]> {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const n = Math.round(dauerS * rate);
  const naht = Math.round(NAHT_S * rate);
  const roh: [Float32Array, Float32Array] = [new Float32Array(n + naht), new Float32Array(n + naht)];
  for (let v = 0; v < STIMMEN; v++) {
    stimme(roh, rate, rnd);
    yield;
  }
  let summe = 0;
  const out = roh.map((ch) => {
    const o = ch.slice(0, n);
    // was hinter dem Ende weiterläuft, blendet in den Anfang über
    for (let i = 0; i < naht; i++) {
      const u = ((i / naht) * Math.PI) / 2;
      o[i] = ch[i]! * Math.sin(u) + ch[n + i]! * Math.cos(u);
    }
    for (const x of o) summe += x * x;
    return o;
  }) as [Float32Array, Float32Array];
  const g = GEMURMEL_RMS / Math.sqrt(summe / (2 * n) || 1);
  for (const ch of out) for (let i = 0; i < n; i++) ch[i]! *= g;
  return out;
}

let schleife: Promise<AudioBuffer> | null = null;
/** Schleife einmal je Seite berechnen, in kleinen Schritten */
async function ladeSchleife(a: AudioContext): Promise<AudioBuffer> {
  const rechnen = gemurmelRechnen();
  for (;;) {
    const r = rechnen.next();
    if (r.done) {
      const buf = a.createBuffer(2, r.value[0].length, GEMURMEL_RATE);
      r.value.forEach((ch, i) => buf.getChannelData(i).set(ch));
      return buf;
    }
    await new Promise((ok) => setTimeout(ok, 0));
  }
}

export type Gemurmel = {
  /** neue Lautstärke (0..1); regelmäßig aufrufen, solange es klingt – meldet es auch dem Mikrofon an */
  pegel: (p: number) => void;
  /** verstummen und aufräumen */
  stopp: () => void;
};

/**
 * Gemurmel starten (still, bis `pegel` kommt). Dieselbe Schleife läuft zweimal, die zweite etwas langsamer und
 * versetzt: so wiederholt sich nichts hörbar, und es klingt nach doppelt so vielen Leuten.
 */
export function starteGemurmel({ volume = CROWD_VOLUME, room }: { volume?: number; room?: Raumklang } = {}): Gemurmel | null {
  const a = crowdAudio();
  if (!a) return null;
  const master = a.createGain();
  master.gain.value = 0;
  const lp = a.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1900;
  lp.connect(master).connect(a.destination);
  if (room) addRoom(a, master, room);
  let quellen: AudioBufferSourceNode[] = [];
  let aus = false;
  void (schleife ??= ladeSchleife(a)).then((buf) => {
    if (aus) return;
    quellen = [1, 0.89].map((tempo, i) => {
      const src = a.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = tempo;
      src.connect(lp);
      src.start(0, i * 0.45 * GEMURMEL_DAUER_S);
      return src;
    });
  });
  const auf = (p: number, zeitS: number) => master.gain.setTargetAtTime(volume * GEMURMEL_ANTEIL * p, a.currentTime, zeitS);
  return {
    pegel: (p) => {
      if (aus) return;
      auf(p, 0.4);
      if (p > 0) sounding(1.5, room);
    },
    stopp: () => {
      if (aus) return;
      aus = true;
      auf(0, VERSTUMMEN_S);
      const ende = a.currentTime + 8 * VERSTUMMEN_S;
      if (quellen[0]) quellen[0].onended = () => setTimeout(() => master.disconnect(), 5000); // erst den Hall ausklingen lassen
      for (const q of quellen) q.stop(ende);
      if (!quellen.length) master.disconnect();
    },
  };
}
