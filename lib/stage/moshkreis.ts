import { easeInOut } from "@/lib/dance/formations";
import type { SectionKind } from "@/lib/song-context/basis";

/**
 * Moshkreis (Rap): Vor dem Refrain weicht die Menge links vor der Bühne auseinander, bis ein leerer Kreis offen steht – alle am Rand
 * schauen hinein und warten. Mit dem ersten Schlag des Refrains springen sie hinein und moshen.
 *
 * Ab dem zweiten Refrain (im ersten hört die Menge noch zu) und im letzten; kein Zufall, nur an den Plan angehängt.
 */
export type Moshkreis = {
  /** ab hier weicht die Menge zurück */
  startMs: number;
  /** alle springen hinein */
  sprungMs: number;
  /** ab hier steht sie wieder normal */
  endMs: number;
};

type PhraseLike = { section: SectionKind; energy: number; startMs: number; endMs: number };
type Window = { startMs: number; endMs: number } | null | undefined | false;

/** So viele Takte vor dem Refrain geht es los; nach zweien steht der Kreis offen */
const AUF_BARS = 3;
const OFFEN_BARS = 2;
/** so lange wird danach gemosht */
const MOSH_BARS = 4;
/** höchstens so viele je Song */
const MAX = 2;

export function planMoshkreis(
  phrases: readonly PhraseLike[],
  barMs: number,
  { busy = [] }: { busy?: readonly Window[] } = {},
): Moshkreis[] {
  const einsaetze = phrases.filter(
    (p, i) => p.section === "chorus" && i > 0 && phrases[i - 1]!.section !== "chorus" && p.energy >= 2,
  );
  // der einzige Refrain ist auch der letzte
  const kandidaten = einsaetze.length > 1 ? einsaetze.slice(1) : einsaetze;
  const passend = kandidaten
    .map((p) => ({ startMs: p.startMs - AUF_BARS * barMs, sprungMs: p.startMs, endMs: p.startMs + MOSH_BARS * barMs }))
    // nur bis zum Sprung: was mit dem Refrain beginnt (Leuchtanzug, Mitsing-Moment), verträgt sich mit dem Moshen
    .filter((w) => w.startMs >= 0 && !busy.some((b) => b && b.startMs < w.sprungMs && b.endMs > w.startMs));
  return passend.length > MAX ? [passend[0]!, passend.at(-1)!] : passend;
}

type MitKreis = { moshkreis?: readonly Moshkreis[]; barMs: number; beatMs: number };

/** Moshkreis zur Songzeit t: wie weit er offen steht und wie sehr gemosht wird (je 0..1); null außerhalb */
export function moshkreisAt(c: MitKreis, t: number): { offen: number; mosh: number } | null {
  const k = c.moshkreis?.find((x) => t >= x.startMs && t < x.endMs);
  if (!k) return null;
  const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));
  if (t < k.sprungMs) return { offen: weich((t - k.startMs) / (OFFEN_BARS * c.barMs)), mosh: 0 };
  return {
    offen: 1 - weich((t - k.sprungMs) / (0.75 * c.beatMs)),
    mosh: Math.min(weich((t - k.sprungMs) / (0.5 * c.beatMs)), weich((k.endMs - t) / (2 * c.beatMs))),
  };
}

/** Zeigt die Kamera hier die Menge? Vom halb offenen Kreis bis einen Takt nach dem Sprung */
export const moshkreisShotAt = (c: MitKreis, t: number): boolean =>
  !!c.moshkreis?.some((k) => t >= k.sprungMs - 2 * c.barMs && t < k.sprungMs + c.barMs);

/** Demo und Sichtprüfung: ?moshkreis=1 */
export function forcedMoshkreis(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("moshkreis") === "1";
}
