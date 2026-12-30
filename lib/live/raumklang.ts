import type { ThemeId } from "@/lib/show/auswahl";

/**
 * Raumklang je Bühne (KONZEPT Stufe 24): wie Applaus, Rufe und Gemurmel der Menge auf jeder Bühne nachklingen. Zwei Bausteine:
 *
 * - **Echos**: der Schall kommt von einer Wand zurück (Häuser im Hinterhof, Hallen der Zeche, Tribünen im Stadion)
 * - **Nachhall**: das Rauschen danach, in dem die Höhen je nach Raum schneller verklingen
 *
 * Betrifft nur unsere eigenen Geräusche, nie die Musik aus Spotify. Rein und testbar; angeschlossen wird er in crowd-sound.ts (`addRoom`).
 */
type Echo = {
  /** so spät kommt es zurück (s) – 0,1 s sind 17 m bis zur Wand */
  nach: number;
  /** Lautstärke gegenüber den anderen Echos */
  laut: number;
  /** woher: −1 links, 0 Mitte, 1 rechts */
  seite: -1 | 0 | 1;
};
export type Raumklang = {
  /** Nachhallzeit (bis −60 dB, s) */
  decayS: number;
  /** Lautstärke von Echos und Nachhall zusammen gegenüber dem trockenen Klang */
  wet: number;
  /** wie dumpf der Nachhall wird: 0 = hell bis zum Schluss, 1 = nur noch Tiefen */
  dumpf: number;
  /** Anteil der Echos am Raumklang (0..1), der Rest ist Nachhall */
  echoAnteil: number;
  echos: readonly Echo[];
};

const echo = (nach: number, laut: number, seite: Echo["seite"]): Echo => ({ nach, laut, seite });
const STUMPF: Pick<Raumklang, "echoAnteil" | "echos"> = { echoAnteil: 0, echos: [] };

/** `decayS` gilt für ein volles Haus */
const RAUM: Record<ThemeId, Raumklang & { klingt: string }> = {
  club: { klingt: "enger Raum", decayS: 1.1, wet: 0.22, dumpf: 0.6, ...STUMPF },
  jazz: { klingt: "kleiner Keller, warm und trocken", decayS: 0.7, wet: 0.14, dumpf: 0.8, ...STUMPF },
  // zwischen kahlen Wänden flattert es
  lagerhalle: {
    klingt: "große kahle Halle",
    decayS: 2.4,
    wet: 0.34,
    dumpf: 0.25,
    echoAnteil: 0.3,
    echos: [echo(0.09, 1, -1), echo(0.18, 0.75, 1), echo(0.27, 0.55, -1), echo(0.36, 0.4, 1)],
  },
  kathedrale: { klingt: "langer Nachhall unter der Kuppel", decayS: 4.2, wet: 0.45, dumpf: 0.6, ...STUMPF },
  weltraum: {
    klingt: "weit und dunkel",
    decayS: 3.2,
    wet: 0.36,
    dumpf: 0.85,
    echoAnteil: 0.25,
    echos: [echo(0.36, 1, -1), echo(0.72, 0.6, 1), echo(1.08, 0.35, -1)],
  },
  festival: {
    klingt: "freies Feld",
    decayS: 0.7,
    wet: 0.14,
    dumpf: 0.5,
    echoAnteil: 0.5,
    echos: [echo(0.24, 1, 0)],
  },
  synthwave: {
    klingt: "offen, mit weichem Echo",
    decayS: 1.2,
    wet: 0.24,
    dumpf: 0.4,
    echoAnteil: 0.4,
    echos: [echo(0.2, 1, 1), echo(0.4, 0.5, -1)],
  },
  // die Tribünen werfen es zurück, die Gegengerade am spätesten
  stadion: {
    klingt: "Echo von den Tribünen",
    decayS: 2,
    wet: 0.32,
    dumpf: 0.5,
    echoAnteil: 0.55,
    echos: [echo(0.3, 0.8, -1), echo(0.34, 0.8, 1), echo(0.58, 1, 0), echo(0.9, 0.45, 0)],
  },
  strand: { klingt: "offen, fast ohne Hall", decayS: 0.4, wet: 0.05, dumpf: 0.7, ...STUMPF },
  // zwischen den Plattenbauten springt es hin und her und ist gleich wieder weg
  hinterhof: {
    klingt: "kurzes Echo zwischen den Häusern",
    decayS: 0.75,
    wet: 0.42,
    dumpf: 0.35,
    echoAnteil: 0.75,
    echos: [echo(0.11, 1, -1), echo(0.17, 0.85, 1), echo(0.27, 0.5, -1), echo(0.35, 0.35, 1)],
  },
  // erst die Hallenwände, dann rollt es lange zwischen Türmen und Schloten aus
  zeche: {
    klingt: "langer Nachhall zwischen den Hallen",
    decayS: 3.4,
    wet: 0.4,
    dumpf: 0.7,
    echoAnteil: 0.3,
    echos: [echo(0.14, 1, 1), echo(0.2, 0.9, -1), echo(0.46, 0.6, 0)],
  },
};
/** ohne Bühne: mittlerer Raum */
const MITTEL: Raumklang = { decayS: 1.6, wet: 0.24, dumpf: 0.5, ...STUMPF };

/** Raumklang einer Bühne; je größer das Publikum (`crowd` 0..1), desto länger der Nachhall */
export function raumklang(theme: ThemeId | undefined, crowd = 0.6): Raumklang {
  const { decayS, wet, dumpf, echoAnteil, echos } = theme ? RAUM[theme] : MITTEL;
  const c = Math.min(1, Math.max(0, crowd));
  return { decayS: decayS * (0.6 + 0.4 * c), wet, dumpf, echoAnteil, echos };
}

/** Wie die Bühne klingt, in Worten (Einstellungen, Debug-Panel) */
export const raumText = (theme: ThemeId): string => RAUM[theme].klingt;

/** So lange ist nach dem letzten Ton noch etwas zu hören (s) */
export const nachklangS = (r: Raumklang) => Math.max(r.decayS, ...r.echos.map((e) => e.nach + ECHO_S));

/** Dauer eines Echos (s): keine Wand ist glatt, es kommt leicht verwischt zurück */
const ECHO_S = 0.012;
/** Anteil des Echos auf dem Ohr der anderen Seite */
const DRUEBEN = 0.3;

/**
 * Impulsantwort des Raums für einen Kanal (0 = links, 1 = rechts); `rnd` liefert Zufall in 0..1. Beide Kanäle zusammen haben die Energie 2 –
 * `wet` ist damit das Verhältnis zum trockenen Klang, egal wie lang der Raum klingt.
 */
export function raumImpuls(
  sampleRate: number,
  r: Raumklang,
  kanal: 0 | 1,
  rnd: () => number = Math.random,
): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.max(1, Math.ceil(sampleRate * nachklangS(r))));
  const hall = Math.min(out.length, Math.ceil(sampleRate * r.decayS));
  let energie = 0;
  let tief = 0;
  for (let i = 0; i < hall; i++) {
    // ln(1000) ≈ 6.91: nach decayS ist die Hüllkurve bei 1/1000 (−60 dB); der Tiefpass macht im Verlauf zu
    const u = i / hall;
    const offen = 1 - r.dumpf * (0.3 + 0.69 * Math.min(1, 2.5 * u));
    tief += offen * (rnd() * 2 - 1 - tief);
    out[i] = tief * Math.exp(-6.91 * u);
    energie += out[i]! ** 2;
  }
  const anteil = r.echos.length ? r.echoAnteil : 0;
  const skala = Math.sqrt((1 - anteil) / Math.max(energie, 1e-9));
  for (let i = 0; i < hall; i++) out[i]! *= skala;
  if (!anteil) return out;

  const ohr = (seite: Echo["seite"]) => (seite === 0 ? 1 : seite > 0 === (kanal === 1) ? 1 : DRUEBEN);
  // beide Ohren zusammen gemessen, sonst wäre ein Echo von der Seite in der Mitte
  const summe = r.echos.reduce((s, e) => s + (e.laut ** 2 * (e.seite === 0 ? 2 : 1 + DRUEBEN ** 2)) / 2, 0);
  const n = Math.max(1, Math.round(sampleRate * ECHO_S));
  // gleich für alle Echos: Verwischung mit Energie 1
  const stoss = Array.from({ length: n }, (_, i) => (i === 0 ? 1 : (rnd() * 2 - 1) * 0.5) * Math.exp((-5 * i) / n));
  const norm = Math.sqrt(anteil / summe / stoss.reduce((s, v) => s + v * v, 0));
  for (const e of r.echos) {
    const ab = Math.round(e.nach * sampleRate);
    for (let i = 0; i < n && ab + i < out.length; i++) out[ab + i]! += stoss[i]! * norm * e.laut * ohr(e.seite);
  }
  return out;
}
