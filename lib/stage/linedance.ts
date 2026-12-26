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

/**
 * Line Dance (KONZEPT Stufe 19, „Lücken im Repertoire“): In Countrysongen steht die Crew einmal im Song acht Takte lang in
 * einer Reihe und tanzt dieselben Schritte – zur Seite, dahinter kreuzen, zur Seite, Tipp und Klatschen, zurück mit einer
 * Vierteldrehung nach links. Nach vier „Wänden“ schauen alle wieder zum Publikum und stehen, wo sie angefangen haben.
 *
 * Der Weg (`seitwaerts`, `drehung`) und die Schritte des Clips `Eigen_LineDance` (scripts/eigene-taenze) kommen aus
 * derselben Rechnung, damit die Füße nicht rutschen. Eigener Zufall, nur an den Plan angehängt.
 */
export type LineDance = Gruppentanz & {
  /** die Reihe von links nach rechts im Bild */
  reihe: readonly string[];
};

export const LINE_CLIP = "Eigen_LineDance";
const STIL = /country|honky|bluegrass|americana|western|line ?dance|nashville|cowboy/i;
/** Anteil der passenden Songs, je Song fest */
const CHANCE = 0.75;
const BARS = 8;
/** eine Wand: nach rechts, zurück, Vierteldrehung (Schläge) – der Clip ist genau so lang */
export const WAND = 8;
const WAENDE = 4;
/** so weit geht es zur Seite (m) */
export const SEITE = 0.8;
/** höchster Abstand der Nachbarn und ganze Breite der Reihe (m) */
const ABSTAND = 1.2;
const BREITE = 3.4;
/** etwas vor der Mitte: auf den Seitenwänden geht der Weg nach vorn und nach hinten */
const REIHE_Z = 0.2;

const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));

/** Weg (m) nach rechts, b Schläge nach dem Beginn einer Wand: er beginnt kurz vor dem ersten Schritt und ist am Ende wieder 0 */
export const seitwaerts = (b: number) => SEITE * (weich((b + 0.6) / 3) - weich((b - 3.4) / 3));
/** Drehung nach links (Rad), b Schläge nach dem Beginn einer Wand */
export const drehung = (b: number) => (Math.PI / 2) * weich((b - 5.8) / 1.4);

/** Line Dance im Song; `roll` 0..1 ist der Zufall des Songs, `force` (Demo) übergeht Musikrichtung und Zufall */
export function planLineDance(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    ids,
    genres,
    ruhig,
    roll,
    force,
    busy = [],
  }: {
    ids: readonly string[];
    genres: readonly string[];
    /** Ballade oder Durchatmen */
    ruhig?: boolean;
    roll: number;
    force?: boolean;
    busy?: readonly Window[];
  },
): LineDance | null {
  if (ids.length < 3 || (!force && (ruhig || roll >= CHANCE || !genres.some((g) => STIL.test(g))))) return null;
  const w = tanzFenster(phrases, barMs, BARS, busy);
  // wer links steht, bleibt links
  const x = (id: string) => w!.davor.positions[id]?.[0] ?? 0;
  return w && { startMs: w.startMs, endMs: w.endMs, reihe: [...ids].sort((a, b) => x(a) - x(b)) };
}

type MitLineDance = Zeitmass & { linedance?: LineDance };

type LineState = {
  /** wie weit alle in der Reihe stehen 0..1 (einen Takt hinein, einen hinaus) */
  platz: number;
  /** wie weit die Schritte laufen 0..1 (einen Schlag) */
  tanz: number;
  /** Zeit im Clip (s) */
  zeit: number;
  /** Blickrichtung aller (rotation.y) */
  blick: number;
  /** Platz je Figur */
  plaetze: Record<string, Vec2>;
};

/** Line Dance zur Songzeit t; null außerhalb */
export function lineDanceAt(c: MitLineDance, songMs: number): LineState | null {
  const k = c.linedance;
  const t = tanzZeit(k, c, songMs);
  if (!k || t === null) return null;
  const b = Math.max(0, Math.min(WAENDE * WAND, (t - k.startMs) / c.beatMs));
  const wand = Math.floor(b / WAND);
  // der erste Schritt einer Wand beginnt schon am Ende der letzten: beide Wege zählen zusammen
  let [dx, dz] = [0, 0];
  for (const w of [wand, wand + 1]) {
    const weg = seitwaerts(b - w * WAND);
    const blick = (w * Math.PI) / 2;
    dx -= weg * Math.cos(blick);
    dz += weg * Math.sin(blick);
  }
  const n = k.reihe.length;
  const abstand = Math.min(ABSTAND, BREITE / (n - 1));
  return {
    platz: easeInOut(tanzRand(k, t, c.barMs)),
    tanz: easeInOut(tanzRand(k, t, c.beatMs)),
    zeit: (b % WAND) / 2,
    blick: (wand * Math.PI) / 2 + drehung(b - wand * WAND),
    plaetze: Object.fromEntries(k.reihe.map((id, i) => [id, [(i - (n - 1) / 2) * abstand + dx, REIHE_Z + dz] as Vec2])),
  };
}

/** Plätze (Bühnenraum) in der Reihe – ersetzt alle anderen Aufstellungen, solange sie tanzt */
export function lineDancePlaetze(c: MitLineDance, t: number, base: Record<string, Vec2>): Record<string, Vec2> {
  const s = lineDanceAt(c, t);
  if (!s) return base;
  const out = { ...base };
  for (const [id, ort] of Object.entries(s.plaetze)) if (base[id]) out[id] = lerp2(base[id], ort, s.platz);
  return out;
}

/** Blickrichtung (rotation.y) zur Wand, die dran ist; `sonst` ist die Drehung ohne den Line Dance */
export function lineDanceBlick(c: MitLineDance, id: string, t: number, sonst: number): number {
  const s = lineDanceAt(c, t);
  return s?.plaetze[id] ? sonst + kurz(s.blick - sonst) * s.platz : sonst;
}

/** Kamera: von vorn, wenn sie zum Publikum schauen, sonst von schräg vorn und von oben – dort sieht man die Reihe sich drehen */
export function lineDanceShotAt(c: MitLineDance, t: number): "vogel" | "totale" | "halbnah" | "seite" | null {
  const k = c.linedance;
  if (!k || t < k.startMs - c.barMs || t >= k.endMs) return null;
  const bars = (t - k.startMs) / c.barMs;
  return bars < 0 ? "totale" : bars < 2 ? "halbnah" : bars < 4 ? "seite" : bars < 6 ? "vogel" : "totale";
}

/** Demo und Sichtprüfung: ?linedance=1 */
export function forcedLineDance(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("linedance") === "1";
}
