import { easeInOut } from "@/lib/dance/formations";
import type { SectionKind } from "@/lib/song-context/basis";

/**
 * Pits: links vor der Bühne macht die Menge Platz – und dann geht es los.
 *
 * - **Moshkreis** (Rap, Rock): Vor dem Refrain weicht sie zu einem leeren Kreis auseinander, alle am Rand schauen hinein und warten.
 *   Mit dem ersten Schlag springen sie hinein und moshen.
 * - **Wall of Death** (Deutschrock, Punk, Metal; Rap bei jedem zweiten Song): Vor dem letzten Refrain teilt sie sich, zwischen beiden
 *   Hälften steht eine Gasse offen. Mit dem ersten Schlag rennen sie aufeinander zu.
 * - **Circle Pit** (Rock): Im Instrumentalteil rennen alle im Kreis (`circle` in crowd.ts); hier steht nur, wann die Kamera ihn zeigt.
 *
 * Moshkreis und Wall gibt es ab dem zweiten Refrain (im ersten hört die Menge noch zu) und im letzten; kein Zufall, nur an den Plan angehängt.
 */
const ARTEN = ["kreis", "wall", "circle"] as const;
type PitArt = (typeof ARTEN)[number];
export const PIT_NAME: Record<PitArt, string> = { kreis: "Moshkreis", wall: "Wall of Death", circle: "Circle Pit" };
export type Pit = {
  art: PitArt;
  /** ab hier weicht die Menge zurück (Circle Pit: der Teil beginnt) */
  startMs: number;
  /** es geht los: alle springen hinein bzw. rennen aufeinander zu (Circle Pit: die Kamera schaut hin) */
  sprungMs: number;
  /** ab hier steht sie wieder normal (Circle Pit: die Kamera schaut wieder weg) */
  endMs: number;
};

type PhraseLike = { section: SectionKind; energy: number; startMs: number; endMs: number; crowd?: string };
type Window = { startMs: number; endMs: number } | null | undefined | false;

/** So viele Takte vor dem Refrain geht es los; nach zweien steht der Platz offen */
const AUF_BARS = 3;
const OFFEN_BARS = 2;
/** so lange wird danach gemosht */
const MOSH_BARS = 4;
/** höchstens so viele Moshkreise und Walls je Song */
const MAX = 2;
/** Circle Pit: nach zwei Takten rennen alle, dann schaut die Kamera zweieinhalb Takte lang zu */
const CIRCLE_AB = 2;
const CIRCLE_BARS = 2.5;

/** Bei diesen Spielarten gehört die Wall of Death dazu – nicht bei Pop- und Indie-Rock */
const HART = /metal|punk|hardcore|core\b|hard ?rock|deutsch ?rock|grunge|h(ä|ae)rte|onkelz/i;
export const wallPasst = (genres: readonly string[]) => genres.some((g) => HART.test(g));

export function planPits(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    busy = [],
    wall = false,
    circle = false,
    nur,
  }: {
    busy?: readonly Window[];
    /** der letzte Refrain beginnt mit der Wall of Death statt mit dem Moshkreis */
    wall?: boolean;
    /** im Instrumentalteil rennt die Menge im Kreis (Rock) */
    circle?: boolean;
    /** nur diese Art (?pit=…) */
    nur?: PitArt;
  } = {},
): Pit[] {
  const frei = (w: { startMs: number; sprungMs: number }) =>
    // nur bis es losgeht: was mit dem Refrain beginnt (Leuchtanzug, Mitsing-Moment), verträgt sich mit dem Moshen
    w.startMs >= 0 && !busy.some((b) => b && b.startMs < w.sprungMs && b.endMs > w.startMs);
  const einsaetze = phrases.filter(
    (p, i) => p.section === "chorus" && i > 0 && phrases[i - 1]!.section !== "chorus" && p.energy >= 2,
  );
  // der einzige Refrain ist auch der letzte
  const kandidaten = einsaetze.length > 1 ? einsaetze.slice(1) : einsaetze;
  const passend = kandidaten
    .map((p): Pit => {
      const art = nur ?? (wall && p === kandidaten.at(-1) ? "wall" : "kreis");
      return { art, startMs: p.startMs - AUF_BARS * barMs, sprungMs: p.startMs, endMs: p.startMs + MOSH_BARS * barMs };
    })
    .filter((w) => w.art !== "circle" && frei(w));
  const pits = passend.length > MAX ? [passend[0]!, passend.at(-1)!] : passend;
  // eine Regieanweisung für die Menge geht dem Circle Pit vor (crowdProfile)
  const runde = circle && phrases.find((p) => p.section === "instrumental" && p.energy >= 2 && !p.crowd);
  if (!runde || (nur && nur !== "circle")) return pits;
  const sprungMs = runde.startMs + CIRCLE_AB * barMs;
  const blick: Pit = { art: "circle", startMs: runde.startMs, sprungMs, endMs: sprungMs + CIRCLE_BARS * barMs };
  const passt = blick.endMs <= runde.endMs && frei({ startMs: sprungMs, sprungMs: blick.endMs });
  return passt ? [...pits, blick].sort((a, b) => a.startMs - b.startMs) : pits;
}

type MitPits = { pits?: readonly Pit[]; barMs: number; beatMs: number };

/** Moshkreis oder Wall zur Songzeit t: wie weit der Platz offen steht und wie sehr gemosht wird (je 0..1); null außerhalb */
export function pitAt(c: MitPits, t: number): { art: "kreis" | "wall"; offen: number; mosh: number } | null {
  const k = c.pits?.find((x) => x.art !== "circle" && t >= x.startMs && t < x.endMs);
  if (!k || k.art === "circle") return null;
  const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));
  if (t < k.sprungMs) return { art: k.art, offen: weich((t - k.startMs) / (OFFEN_BARS * c.barMs)), mosh: 0 };
  // die Wall hat den weiteren Weg
  const lauf = k.art === "wall" ? 1.25 : 0.75;
  return {
    art: k.art,
    offen: 1 - weich((t - k.sprungMs) / (lauf * c.beatMs)),
    mosh: Math.min(weich((t - k.sprungMs) / ((lauf - 0.25) * c.beatMs)), weich((k.endMs - t) / (2 * c.beatMs))),
  };
}

/** Zeigt die Kamera hier die Menge? Vom halb offenen Platz bis einen Takt danach; beim Circle Pit, sobald alle rennen */
export const pitShotAt = (c: MitPits, t: number): boolean =>
  !!c.pits?.some((k) =>
    k.art === "circle" ? t >= k.sprungMs && t < k.endMs : t >= k.sprungMs - 2 * c.barMs && t < k.sprungMs + c.barMs,
  );

/** So hell geht das Saallicht über der Menge an, solange der Platz offen steht (vor dem Refrain ist die Bühne oft fast dunkel) */
export const PIT_LICHT = 0.9;

/** Demo und Sichtprüfung: ?pit=kreis, ?pit=wall oder ?pit=circle */
export function forcedPit(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): PitArt | undefined {
  const wert = search ? new URLSearchParams(search).get("pit") : null;
  return ARTEN.find((a) => a === wert);
}
