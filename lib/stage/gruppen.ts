import type { SectionKind } from "@/lib/song-context/basis";
import type { CrowdStyle } from "./band";

/**
 * Zuschauergruppen (KONZEPT Stufe 20): acht Takte lang spielen sich die beiden Hälften der Menge das Klatschen zu – erst
 * links, dann rechts, dann schneller im Wechsel, zum Schluss alle zusammen. Wer dran ist, klatscht über dem Kopf und
 * federt, seine Armbänder leuchten; die andere Hälfte wartet. Der Lead wendet sich der Seite zu, die dran ist.
 *
 * Einmal je Song, in der zweiten Strophe (ohne Liedstruktur im ersten Teil mit Schwung nach dem Auftakt), nicht bei
 * Balladen und nie neben einem anderen Moment. Eigener Zufall, nur an den Plan angehängt.
 */
export type Gruppen = { startMs: number; endMs: number };

/** Anteil der passenden Songs, je Song fest */
const GRUPPEN_CHANCE = 0.6;
/** Ablauf: so viele Takte ist jeweils eine Seite dran (−1 links im Bild, 1 rechts, 0 alle) */
const GRUPPEN_FOLGE: ReadonlyArray<{ seite: -1 | 0 | 1; bars: number }> = [
  { seite: -1, bars: 2 },
  { seite: 1, bars: 2 },
  { seite: -1, bars: 1 },
  { seite: 1, bars: 1 },
  { seite: 0, bars: 2 },
];
export const GRUPPEN_BARS = GRUPPEN_FOLGE.reduce((n, f) => n + f.bars, 0);
/** so viele Takte zeigt die Kamera zu Beginn die ganze Menge von hinten, dazu den gemeinsamen Schluss */
export const GRUPPEN_SHOT_BARS = 4;
export const GRUPPEN_ENDE_BARS = 2;
/** so weit (Rad) wendet sich der Lead der Seite zu, die dran ist */
const GRUPPEN_TURN = 0.55;

type PhraseLike = { section: SectionKind; energy: number; startMs: number; endMs: number };
type Window = { startMs: number; endMs: number } | null | undefined | false;

/** Fenster im Song; `roll` 0..1 ist der Zufall des Songs, `force` (Demo) übergeht ihn. Null, wenn es nicht passt. */
export function planGruppen(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    style,
    ohneStruktur,
    roll,
    force,
    busy = [],
  }: { style: CrowdStyle; ohneStruktur?: boolean; roll: number; force?: boolean; busy?: readonly Window[] },
): Gruppen | null {
  // Balladen und Techno klatschen nicht mit
  if (style === "ballade" || style === "techno" || (!force && roll >= GRUPPEN_CHANCE)) return null;
  const len = GRUPPEN_BARS * barMs;
  // zweite Strophe: die erste Phrase einer Strophe, vor der schon etwas anderes als Intro und Strophe kam
  const nachher = phrases.findIndex((p) => p.section !== "intro" && p.section !== "verse");
  for (const [i, p] of phrases.entries()) {
    const passt = ohneStruktur ? p.section !== "intro" && p.section !== "outro" && p.energy >= 2 : p.section === "verse";
    if (!passt || p.energy < 1 || nachher < 0 || i < nachher || p.endMs - p.startMs < len - 1) continue;
    // Ende der Phrase: die Steigerung führt in den nächsten Teil
    const w = { startMs: p.endMs - len, endMs: p.endMs };
    if (busy.some((b) => b && b.startMs < w.endMs && b.endMs > w.startMs)) continue;
    return w;
  }
  return null;
}

type GruppenState = {
  /** wie weit der Moment läuft 0..1 (einen Schlag hinein, einen hinaus) */
  amount: number;
  /** wie sehr die linke bzw. rechte Hälfte (im Bild) dran ist 0..1 */
  links: number;
  rechts: number;
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Seite, die im Takt `bar` (ab 0) dran ist */
const seiteIm = (bar: number) => {
  let bis = 0;
  for (const f of GRUPPEN_FOLGE) if (bar < (bis += f.bars)) return f.seite;
  return 0;
};

/** Zuschauergruppen zur Songzeit t; null außerhalb */
export function gruppenAt(c: { gruppen?: Gruppen; barMs: number; beatMs: number }, t: number): GruppenState | null {
  const g = c.gruppen;
  if (!g || t < g.startMs || t >= g.endMs) return null;
  const bars = (t - g.startMs) / c.barMs;
  const bar = Math.floor(bars);
  const dran = (seite: -1 | 1, b: number): number => {
    const s = b < 0 ? null : seiteIm(b);
    return s === 0 || s === seite ? 1 : 0;
  };
  // im letzten halben Schlag eines Takts wechselt die Seite – zur Eins klatscht schon die neue
  const w = clamp01((bars - bar) * 8 - 7);
  const next = Math.min(bar + 1, GRUPPEN_BARS - 1);
  const mix = (seite: -1 | 1) => dran(seite, bar) * (1 - w) + dran(seite, next) * w;
  return {
    amount: clamp01(Math.min((t - g.startMs) / c.beatMs, (g.endMs - t) / c.beatMs)),
    links: mix(-1),
    rechts: mix(1),
  };
}

/** Drehung des Leads (rotation.y, + = im Bild nach rechts) zu der Hälfte, die dran ist */
export function gruppenTurn(c: { gruppen?: Gruppen; barMs: number; beatMs: number }, t: number): number {
  const g = gruppenAt(c, t);
  return g ? GRUPPEN_TURN * g.amount * (g.rechts - g.links) : 0;
}

/** Demo und Sichtprüfung: ?gruppen=1 */
export function forcedGruppen(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("gruppen") === "1";
}
