import { easeInOut, lerp2, type Vec2 } from "@/lib/dance/formations";
import {
  kurz,
  tanzFenster,
  tanzRand,
  tanzZeit,
  type Gruppentanz,
  type PhraseLike,
  type Window,
  type Zeitmass,
} from "./gruppentanz";
import { istChibi } from "./kopf";
import { CHACHA, chachaBogen } from "./paarchacha";
import { DISCOFOX, foxBogen } from "./paarfox";
import { figurOrt, type PaarFigur } from "./paarfigur";
import { ROCKNROLL, rockBogen } from "./paarrock";
import { BACHATA, bachataBogen, SALSA, salsaBogen } from "./paarsalsa";
import { TANGO, tangoTief } from "./paartango";

/**
 * Paartanz (KONZEPT Stufe 19, „Lücken im Repertoire“): Im Walzer fasst sich die Crew einmal im Song zu Paaren – die eine
 * Hand zur Seite, die andere am Rücken und auf der Schulter – und dreht sich acht Takte lang einmal um den Lead herum.
 * Bei gerader Zahl tanzt er selbst mit.
 *
 * Beide tanzen denselben Clip (`Eigen_Paartanz`), um einen Takt versetzt: Was der eine im ersten Takt vorwärts geht, geht
 * der andere rückwärts. Der Weg (`paarOrt`) und die Schritte (scripts/eigene-taenze) kommen aus derselben Rechnung,
 * damit die Füße nicht rutschen. Eigener Zufall, nur an den Plan angehängt.
 *
 * Im Tango, im Discofox (Schlager), im Rock’n’Roll, in Salsa, Bachata und Cha-Cha-Cha (Latin-Pop) geht es genauso einmal um den Lead herum, mit
 * eigenen Schritten und einem Clip je Rolle (`paarfigur.ts`, `paartango.ts`, `paarfox.ts`, `paarrock.ts`, `paarsalsa.ts`, `paarchacha.ts`).
 */
export type Paartanz = Gruppentanz & {
  /** wer mit wem: der Erste führt; `winkel` (Rad, 0 = vorn beim Publikum): dort fängt das Paar an */
  paare: ReadonlyArray<{ ids: readonly [string, string]; winkel: number }>;
  /** wer ohne Partner in der Mitte bleibt (der Lead) */
  mitte?: string;
  /** große Köpfe oder kurze Arme: weiter auseinander, beide Hände vorn gefasst */
  weit?: true;
  /** statt Walzer */
  art?: PaarArt;
};

export type PaarArt = "tango" | "discofox" | "rocknroll" | "salsa" | "bachata" | "chacha";
type Rollen = readonly [string, string];
/** Schritte und Clips je Rolle, [führt, folgt] */
export const PAAR_ARTEN: Record<
  PaarArt,
  {
    figur: PaarFigur;
    clips: Record<"eng" | "weit", Rollen>;
    /** wie tief der Ausfallschritt ist und wie hoch die gefassten Hände über dem Kopf des Folgenden sind 0..1 */
    tief?: (b: number) => number;
    bogen?: (b: number) => number;
    /** offene Haltung: nur eine Hand gefasst */
    offen?: true;
  }
> = {
  tango: {
    figur: TANGO,
    tief: tangoTief,
    clips: {
      eng: ["Eigen_PaartangoFuehrt", "Eigen_PaartangoFolgt"],
      weit: ["Eigen_PaartangoWeitFuehrt", "Eigen_PaartangoWeitFolgt"],
    },
  },
  discofox: {
    figur: DISCOFOX,
    bogen: foxBogen,
    clips: {
      eng: ["Eigen_PaarfoxFuehrt", "Eigen_PaarfoxFolgt"],
      weit: ["Eigen_PaarfoxWeitFuehrt", "Eigen_PaarfoxWeitFolgt"],
    },
  },
  rocknroll: {
    figur: ROCKNROLL,
    bogen: rockBogen,
    offen: true,
    clips: {
      eng: ["Eigen_PaarrockFuehrt", "Eigen_PaarrockFolgt"],
      weit: ["Eigen_PaarrockWeitFuehrt", "Eigen_PaarrockWeitFolgt"],
    },
  },
  salsa: {
    figur: SALSA,
    bogen: salsaBogen,
    clips: {
      eng: ["Eigen_PaarsalsaFuehrt", "Eigen_PaarsalsaFolgt"],
      weit: ["Eigen_PaarsalsaWeitFuehrt", "Eigen_PaarsalsaWeitFolgt"],
    },
  },
  bachata: {
    figur: BACHATA,
    bogen: bachataBogen,
    clips: {
      eng: ["Eigen_PaarbachataFuehrt", "Eigen_PaarbachataFolgt"],
      weit: ["Eigen_PaarbachataWeitFuehrt", "Eigen_PaarbachataWeitFolgt"],
    },
  },
  chacha: {
    figur: CHACHA,
    bogen: chachaBogen,
    clips: {
      eng: ["Eigen_PaarchachaFuehrt", "Eigen_PaarchachaFolgt"],
      weit: ["Eigen_PaarchachaWeitFuehrt", "Eigen_PaarchachaWeitFolgt"],
    },
  },
};

export const PAAR_CLIP = "Eigen_Paartanz";
export const PAAR_CLIP_WEIT = "Eigen_PaartanzWeit";
export const PAAR_CLIPS: readonly string[] = [
  PAAR_CLIP,
  PAAR_CLIP_WEIT,
  ...Object.values(PAAR_ARTEN).flatMap(({ clips }) => [...clips.eng, ...clips.weit]),
];
/** Clips dieses Tanzes, [führt, folgt] */
export const paarClips = (k: Paartanz): Rollen => {
  if (k.art) return PAAR_ARTEN[k.art].clips[k.weit ? "weit" : "eng"];
  const clip = k.weit ? PAAR_CLIP_WEIT : PAAR_CLIP;
  return [clip, clip];
};
/** Anteil der passenden Songs, je Song fest */
const CHANCE = 0.8;
const TAKT = 3;
const BARS = 8;
/** in zwei Takten dreht sich ein Paar einmal um sich selbst – so lang ist der Clip */
export const PAAR_SCHLAEGE = 2 * TAKT;
/** Weg des Paars um die Mitte (m) */
const RADIUS = 1.2;
const MITTE: Vec2 = [0, 0.25];
/** Abstand der beiden zueinander (m), eng und mit großen Köpfen */
export const PAAR_ABSTAND = { eng: 0.62, weit: 0.84 } as const;
/** Chibi-Köpfe stießen eng zusammen, die Arme des Dinos reichen nicht um den Partner */
const brauchtPlatz = (id: string) => istChibi(id) || id === "dino-rex";
/** je Takt so weit herum (Rad) */
const JE_TAKT = (2 * Math.PI) / BARS;
/** auf Eins und Zwei geht es weit, auf Drei schließen die Füße: so stark schwankt das Tempo von Weg und Drehung (0..1) */
const SCHWUNG = 0.35;
/** das erste Paar fängt rechts vorn an und geht hinten herum – sonst verdeckte es den Lead gerade, wenn sein Refrain beginnt */
const START = Math.PI / 4;

/** Schläge, im Takt ungleich verteilt; ganze Takte bleiben, wo sie sind */
const schwung = (b: number) => {
  const w = (2 * Math.PI) / TAKT;
  return b + (SCHWUNG / w) * (Math.sin(w * (b - 0.6)) + Math.sin(w * 0.6));
};

/**
 * Ort und Blickrichtung (rotation.y) dessen, der führt, nach b Schlägen – um die Mitte (0, 0), das Paar fängt bei `winkel` an. Von
 * oben gesehen geht es gegen den Uhrzeigersinn herum, das Paar dreht sich im Uhrzeigersinn. Der Partner ist einen Takt voraus.
 */
export function paarOrt(b: number, winkel: number, abstand: number): { ort: Vec2; blick: number } {
  const u = schwung(b) / TAKT;
  const a = winkel + JE_TAKT * u;
  const blick = a + Math.PI / 2 - Math.PI * u;
  const halb = abstand / 2;
  return { ort: [RADIUS * Math.sin(a) - halb * Math.sin(blick), RADIUS * Math.cos(a) - halb * Math.cos(blick)], blick };
}

/** welche Musik zu welchem Paartanz passt, und in welchem Tempo (Tanzschläge je Minute) – die erste passende Zeile gilt */
const JE_GENRE: ReadonlyArray<{ art: PaarArt; genre: RegExp; nicht?: RegExp; bpm: readonly [number, number] }> = [
  {
    art: "rocknroll",
    genre: /rock[ -]?(&|and|['’]?n['’]?)[ -]?roll|rockabilly|boogie[ -]woogie|\bjive\b|lindy|doo[ -]?wop|(?<!jack )\bswing\b/i,
    // „Rock ’n’ Roll“ heißt bei den Quellen auch, was dafür zu hart ist
    nicht: /metal|hard ?rock|hardcore|punk|grunge/i,
    bpm: [100, 192],
  },
  { art: "bachata", genre: /\bbachata\b/i, bpm: [100, 160] },
  // die Quellen nennen Salsa mal im vollen, mal im halben Tempo
  { art: "salsa", genre: /\b(salsa|mambo|timba|son cubano|guaracha|pachanga)\b/i, bpm: [88, 192] },
  {
    art: "chacha",
    genre: /\bcha[ -]?cha\b|\blatin[ -]pop\b|\bpop latino\b|\bboogaloo\b/i,
    // hat eigene Tänze oder ist dafür zu schwer
    nicht: /reggaeton|\btrap\b|cumbia|merengue|samba/i,
    bpm: [104, 134],
  },
  { art: "discofox", genre: /schlager|disco[ -]?fox/i, bpm: [96, 150] },
];
/** Discofox im Schlager, Rock’n’Roll in Rock’n’Roll und Swing, Salsa, Bachata und Cha-Cha-Cha in ihrer Musik: nur im passenden Tempo, nicht in ruhigen Songs */
export const paarArtOf = (genres: readonly string[], barMs: number, ruhig: boolean): PaarArt | undefined => {
  const bpm = 240_000 / barMs;
  const passt = (re?: RegExp) => genres.some((g) => re?.test(g));
  return ruhig ? undefined : JE_GENRE.find((x) => bpm >= x.bpm[0] && bpm <= x.bpm[1] && passt(x.genre) && !passt(x.nicht))?.art;
};

/** Paartanz im Song; `roll` 0..1 ist der Zufall des Songs, `force` (Demo) übergeht ihn */
export function planPaartanz(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    ids,
    roll,
    force,
    art,
    busy = [],
  }: {
    ids: readonly string[];
    roll: number;
    force?: boolean;
    art?: PaarArt;
    busy?: readonly Window[];
  },
): Paartanz | null {
  if (ids.length < 2 || (!force && roll >= CHANCE)) return null;
  const w = tanzFenster(phrases, barMs, BARS, busy);
  if (!w) return null;
  const mitte = ids.length % 2 ? ids[0] : undefined;
  // wer nebeneinander steht, findet sich
  const x = (id: string) => w.davor.positions[id]?.[0] ?? 0;
  const reihe = ids.slice(mitte ? 1 : 0).sort((a, b) => x(a) - x(b));
  const n = reihe.length / 2;
  return {
    startMs: w.startMs,
    endMs: w.endMs,
    paare: Array.from({ length: n }, (_, i) => ({
      ids: [reihe[2 * i]!, reihe[2 * i + 1]!] as const,
      winkel: START + (2 * Math.PI * i) / n,
    })),
    ...(mitte && { mitte }),
    ...(reihe.some(brauchtPlatz) && { weit: true as const }),
    ...(art && { art }),
  };
}

type MitPaaren = Zeitmass & { paartanz?: Paartanz };

type PaarState = {
  /** wie weit alle auf ihrem Weg sind 0..1 (einen Takt hinein, einen hinaus) */
  platz: number;
  /** wie weit die Schritte laufen 0..1 (einen Schlag) – und sich die Paare halten */
  tanz: number;
  /** Tango: wie tief der Ausfallschritt ist 0..1 – die gefassten Hände gehen dann weiter hinaus */
  tief: number;
  /** Drehung unter dem Arm: wie hoch die gefassten Hände über dem Kopf des Folgenden sind 0..1, solange er sich dreht */
  bogen: number;
  /** Rock’n’Roll: nur eine Hand gefasst */
  offen?: true;
  /** je Figur: Platz, Blickrichtung, Clip und Zeit darin (s) */
  figuren: Record<string, { ort: Vec2; blick: number; clip: string; zeit: number }>;
};

/** Paartanz zur Songzeit t; null außerhalb */
export function paarAt(c: MitPaaren, songMs: number): PaarState | null {
  const k = c.paartanz;
  const t = tanzZeit(k, c, songMs);
  if (!k || t === null) return null;
  const b = Math.max(0, Math.min((k.endMs - k.startMs) / c.beatMs, (t - k.startMs) / c.beatMs));
  const weite = k.weit ? "weit" : "eng";
  const clips = paarClips(k);
  const { figur, tief, bogen, offen } = k.art ? PAAR_ARTEN[k.art] : {};
  const figuren: PaarState["figuren"] = {};
  for (const { ids, winkel } of k.paare)
    ids.forEach((id, i) => {
      const { ort, blick } = figur
        ? figurOrt(figur, b, winkel, figur.abstand[weite], i ? -1 : 1)
        : paarOrt(b + i * TAKT, winkel - i * JE_TAKT, PAAR_ABSTAND[weite]);
      const zeit = (figur ? b % figur.schlaege : (b + i * TAKT) % PAAR_SCHLAEGE) / 2;
      figuren[id] = { ort: [MITTE[0] + ort[0], MITTE[1] + ort[1]], blick, clip: clips[i]!, zeit };
    });
  return {
    platz: easeInOut(tanzRand(k, t, c.barMs)),
    tanz: easeInOut(tanzRand(k, t, c.beatMs)),
    tief: tief?.(b) ?? 0,
    bogen: bogen?.(b) ?? 0,
    ...(offen && { offen }),
    figuren,
  };
}

/** Plätze (Bühnenraum) der Paare und des Leads in ihrer Mitte – ersetzt alle anderen Aufstellungen, solange sie tanzen */
export function paarPlaetze(c: MitPaaren, t: number, base: Record<string, Vec2>): Record<string, Vec2> {
  const s = paarAt(c, t);
  if (!s) return base;
  const out = { ...base };
  for (const [id, { ort }] of Object.entries(s.figuren)) if (base[id]) out[id] = lerp2(base[id], ort, s.platz);
  const { mitte } = c.paartanz!;
  if (mitte && base[mitte]) out[mitte] = lerp2(base[mitte], MITTE, s.platz);
  return out;
}

/** Blickrichtung (rotation.y) zum Partner; `sonst` ist die Drehung ohne den Tanz */
export function paarBlick(c: MitPaaren, id: string, t: number, sonst: number): number {
  const s = paarAt(c, t);
  const figur = s?.figuren[id];
  return figur ? sonst + kurz(figur.blick - sonst) * s!.platz : sonst;
}

/** Partner je Figur, und ob sie führt */
export const paarPartner = ({ paare }: Paartanz): Record<string, { mit: string; fuehrt: boolean }> =>
  Object.fromEntries(
    paare.flatMap(({ ids: [a, b] }) => [
      [a, { mit: b, fuehrt: true }],
      [b, { mit: a, fuehrt: false }],
    ]),
  );

/** Kamera: nah, solange das Paar neben dem Lead tanzt, von oben, wenn es hinter ihm oder zum Schluss vor ihm vorbeizieht */
export function paarShotAt(c: MitPaaren, t: number): "vogel" | "totale" | "halbnah" | "seite" | null {
  const k = c.paartanz;
  if (!k || t < k.startMs - c.barMs || t >= k.endMs) return null;
  const bars = (t - k.startMs) / c.barMs;
  // im Tango-Bühnenbild hängt die Spiegelkugel zwischen Kamera und Paar
  if (k.art === "tango") return bars < 0 ? "totale" : bars < 2 ? "halbnah" : bars < 4 ? "totale" : bars < 6 ? "halbnah" : "seite";
  // vorn verschwände das Paar von oben gesehen im Dunkeln hinter dem Text
  if (k.art && k.art !== "discofox" && bars >= 6) return bars < 7 ? "totale" : "seite";
  return bars < 0 ? "totale" : bars < 2 ? "halbnah" : bars < 4 ? "vogel" : bars < 6 ? "halbnah" : "vogel";
}

/** Demo und Sichtprüfung: ?takt=3&paartanz=1, ?tanzstil=tango&paartanz=1, ?typ=schlager&paartanz=1 oder ?paartanz=rocknroll, salsa, bachata, chacha, discofox */
export function forcedPaartanz(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean | PaarArt {
  const wert = new URLSearchParams(search ?? "").get("paartanz");
  return wert === "1" || (JE_GENRE.find((x) => x.art === wert)?.art ?? false);
}
