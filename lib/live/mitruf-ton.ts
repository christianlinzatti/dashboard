import { CROWD_VOLUME, crowdAusgang, playSurgeCheer, sounding, VOWELS, type Ausgang } from "./crowd-sound";
import type { Raumklang } from "./raumklang";
import { heyZeiten, type Mitruf } from "./mitruf";

/**
 * Klang zu `mitruf.ts`: viele Stimmen, die grölen statt singen. Welche Töne der Song gerade spielt, weiß hier niemand – darum liegen die
 * Stimmen auf krummen Höhen, und die Hälfte des Klangs ist Hauch. So reibt sich kein Akkord mit der Musik, die Silben bleiben zu erkennen.
 */
type Klang = {
  stimmen: number;
  /** Tonhöhen (Hz) von … bis */
  hoehe: readonly [number, number];
  /** Anteil des Rauschens */
  hauch: number;
  laut: number;
  /** Anstieg jeder Silbe (s) */
  ansatz: number;
};
const KLANG: Record<"hey" | "ruf" | "chor", Klang> = {
  hey: { stimmen: 9, hoehe: [150, 330], hauch: 0.9, laut: 1.2, ansatz: 0.025 },
  ruf: { stimmen: 9, hoehe: [130, 300], hauch: 0.7, laut: 1.3, ansatz: 0.03 },
  chor: { stimmen: 10, hoehe: [100, 240], hauch: 0.6, laut: 1.1, ansatz: 0.06 },
};
/** Güte der Vokalfilter */
const GUETE = 4;
/** die rechte Hälfte der Menge ist etwas später dran (s) */
const VERSATZ_S = 0.035;
/** so schnell verstummt sie, wenn die Musik anhält (Zeitkonstante, s) */
const STILL_S = 0.06;
const HEY_S = 0.24;

type Laut = { at: number; dur: number; vowel: keyof typeof VOWELS };

function stimmen(laute: readonly Laut[], art: keyof typeof KLANG, volume: number, room?: Raumklang): Ausgang | undefined {
  const letzter = laute.at(-1);
  if (!letzter) return;
  const k = KLANG[art];
  const r = crowdAusgang(volume * k.laut, room);
  if (!r) return;
  const { a, master, t0, rauschen } = r;
  const ende = letzter.at + letzter.dur;
  sounding(ende, room);

  // links gleich, rechts einen Moment später
  const huelle = a.createGain();
  huelle.gain.value = 0;
  const spaeter = a.createDelay(0.1);
  spaeter.delayTime.value = VERSATZ_S;
  huelle.connect(spaeter);
  for (const [quelle, seite] of [
    [huelle, -0.6],
    [spaeter, 0.6],
  ] as const) {
    if (typeof a.createStereoPanner !== "function") {
      quelle.connect(master);
      continue;
    }
    const p = a.createStereoPanner();
    p.pan.value = seite;
    quelle.connect(p).connect(master);
  }
  const formanten = [0, 1].map((i) => {
    const f = a.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = GUETE;
    f.frequency.value = VOWELS[laute[0]!.vowel][i]!;
    f.connect(huelle);
    return f;
  });
  const [tief, hoch] = k.hoehe;
  const kehlen = Array.from({ length: k.stimmen }, () => {
    const o = a.createOscillator();
    o.type = "sawtooth";
    const f = tief * (hoch / tief) ** Math.random();
    o.frequency.value = f;
    const g = a.createGain();
    g.gain.value = 1 / k.stimmen;
    o.connect(g);
    for (const x of formanten) g.connect(x);
    o.start(t0);
    o.stop(t0 + ende + 0.2);
    return { o, f };
  });
  const hauch = a.createBufferSource();
  hauch.buffer = rauschen;
  hauch.loop = true;
  const hg = a.createGain();
  hg.gain.value = k.hauch;
  hauch.connect(hg);
  for (const x of formanten) hg.connect(x);
  hauch.start(t0);
  hauch.stop(t0 + ende + 0.2);

  let steht = false;
  laute.forEach((l, i) => {
    const at = t0 + l.at;
    const bis = at + l.dur;
    formanten.forEach((x, n) => x.frequency.setTargetAtTime(VOWELS[l.vowel][n]!, at - 0.02, 0.025));
    // gerufen wird mit einem Schwung nach unten
    for (const { o, f } of kehlen) {
      o.frequency.setValueAtTime(f * (1.04 + 0.08 * Math.random()), at);
      o.frequency.linearRampToValueAtTime(f, bis);
    }
    // zwischen zwei Silben derselben Zeile bleibt etwas stehen, sonst klänge es abgehackt
    const naechster = laute[i + 1];
    const rest = naechster && naechster.at - (l.at + l.dur) < 0.08 ? 0.3 : 0;
    if (!steht) huelle.gain.setValueAtTime(0, at);
    steht = rest > 0;
    const ansatz = Math.min(k.ansatz, l.dur / 3);
    huelle.gain.linearRampToValueAtTime(1, at + ansatz);
    huelle.gain.setValueAtTime(1, Math.max(at + ansatz, bis - l.dur * 0.35));
    huelle.gain.linearRampToValueAtTime(rest, bis);
  });
  return r;
}

export type Lage = {
  /** Songzeit jetzt (ms) */
  positionMs: number;
  /** Verschiebung der Lyrics (ms) */
  offsetMs: number;
  /** gehörtes Schlag-Raster; ohne sicheres Tempo null – dann ruft niemand „Hey!“, daneben wäre schlimmer als nichts */
  raster: { schlagMs: number; ankerMs: number } | null;
  volume?: number;
  room?: Raumklang;
};

/** Beginn eines Einsatzes in Songzeit */
export const beginntMs = (m: Mitruf, offsetMs: number) => m.startMs + (m.art === "ruf" || m.art === "chor" ? offsetMs : 0);

/** Spielt einen Einsatz ab jetzt; was schon vorbei ist, fällt weg. Der Rückgabewert lässt sich mit `verstumme` abbrechen. */
export function spieleMitruf(m: Mitruf, l: Lage): Ausgang | undefined {
  const { volume = CROWD_VOLUME, room } = l;
  const inS = (ms: number) => (ms - l.positionMs) / 1000;
  if (m.art === "jubel") return playSurgeCheer({ volume, room, offsetS: Math.max(0, inS(m.startMs)) });
  if (m.art === "hey") {
    if (!l.raster) return;
    const laute = heyZeiten(m, l.raster.schlagMs, l.raster.ankerMs).map((ms) => ({
      at: inS(ms),
      dur: Math.min(HEY_S, l.raster!.schlagMs / 1600),
      vowel: "e" as const,
    }));
    return stimmen(
      laute.filter((x) => x.at >= 0),
      "hey",
      volume,
      room,
    );
  }
  const laute = m.silben.map((s) => ({ at: inS(s.startMs + l.offsetMs), dur: Math.max(0.09, s.durMs / 1000), vowel: s.vowel }));
  return stimmen(
    laute.filter((x) => x.at >= 0),
    m.art,
    volume,
    room,
  );
}

/** Die Musik hält an oder springt: die Menge bricht sofort ab */
export function verstumme(r: Ausgang) {
  r.master.gain.setTargetAtTime(0, r.a.currentTime, STILL_S);
}

/** Probehören in den Einstellungen: vier „Hey!“, dann eine gegrölte Zeile */
export function probeMitruf(room?: Raumklang): Ausgang | undefined {
  const heys = [0, 600, 1200, 1800].map((ms) => ({ at: ms / 1000, dur: HEY_S, vowel: "e" as const }));
  stimmen(heys, "hey", CROWD_VOLUME, room);
  const zeile = ["o", "o", "o", "a", "e", "o", "o"] as const;
  return stimmen(
    zeile.map((vowel, i) => ({ at: 2.4 + i * 0.3, dur: i === zeile.length - 1 ? 0.9 : 0.28, vowel })),
    "chor",
    CROWD_VOLUME,
    room,
  );
}
