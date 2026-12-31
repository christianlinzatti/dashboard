import type { ThemeId } from "@/lib/show/auswahl";
import type { EveningEntry } from "@/lib/show/evening";
import type { Songtyp } from "@/lib/song-context/basis";
import type { State as UpNextState } from "@/lib/show/up-next";
import type { Choreography, Karussell, Szene } from "@/lib/dance/typen";

/**
 * DJ-Set (KONZEPT Stufe 24): Folgt Techno auf Techno, endet der Song nicht – der DJ mischt den nächsten hinein. Keine Verbeugung, kein
 * Applaus, das Licht bleibt an und die Menge tanzt durch. In den letzten und ersten Takten steht die Kamera beim DJ, die Crew macht ihm die
 * Mitte frei. Bühnenbild und DJ bleiben; nach ein paar Songs wechselt die Bühne, damit ein langer Abend nicht gleich aussieht.
 *
 * Ob gemischt wird, entscheidet sich einmal beim Vorladen des nächsten Songs (components/show/useUpNext.ts, `UpNext.mix`). Das Ende des
 * laufenden und der Anfang des nächsten Songs lesen dieselbe Antwort.
 */

/** so viele Songs hintereinander auf derselben Bühne */
export const SET_BUEHNE = 3;
/** so viele Takte vor und nach dem Übergang am Pult */
const PULT_BARS = 4;
/** so kurz vor Schluss stellt sich nichts mehr um */
const MIX_VORLAUF_MS = 12_000;

/** Mischt der DJ vom laufenden in den nächsten Song? Nicht, wenn der Abend hier endet: dann bekommt er sein Finale (lib/stage/abendfinale.ts). */
export const mischtDurch = (jetzt: Songtyp | undefined, naechster: Songtyp | undefined, restMs: number, abendEndet: boolean) =>
  jetzt === "techno" && naechster === "techno" && restMs > MIX_VORLAUF_MS && !abendEndet;

/** Läuft dieser Song ohne Abgang in den nächsten? */
export const nahtlosNach = (s: Pick<UpNextState, "forTrack" | "next">, trackKey: string | undefined) =>
  !!trackKey && s.forTrack === trackKey && !!s.next?.mix;

/** Kommt der neue Song im Mix? Nur nach dem Song, für den es geplant war, und wenn der zu Ende lief (`pauseMs` seitdem). */
export function imMix(
  s: Pick<UpNextState, "forTrack" | "next">,
  prev: (EveningEntry & { trackKey: string }) | undefined,
  trackKey: string,
  pauseMs: number,
  maxPauseMs: number,
): boolean {
  return (
    !!prev?.finished &&
    !prev.encoreAsked &&
    pauseMs <= maxPauseMs &&
    nahtlosNach(s, prev.trackKey) &&
    s.next!.trackKey === trackKey
  );
}

type Davor = Pick<EveningEntry, "mix"> & { theme?: ThemeId; dj?: string };

/** Bühne und DJ des Sets für den nächsten Song (`davor`: die Songs vor ihm). Steht die Bühne lange genug, bleibt nur der DJ. */
export function setVon(davor: readonly Davor[]): { theme?: ThemeId; dj?: string } {
  const last = davor.at(-1);
  if (!last?.mix) return {};
  let n = 1;
  while (n < SET_BUEHNE && davor.at(-1 - n)?.mix && davor.at(-1 - n)!.theme === last.theme) n++;
  return { dj: last.dj, ...(n < SET_BUEHNE && { theme: last.theme }) };
}

/** Plan mit Übergabe: `rein` = der Song kommt aus dem Mix, `raus` = er geht in den nächsten über */
export function mitUebergabe(c: Choreography, rein: boolean, raus: boolean): Choreography {
  if (!rein && !raus) return c;
  const len = PULT_BARS * c.barMs;
  // über das Ende hinaus: im letzten Takt einer Szene ginge die Crew sonst zurück vor das Pult
  const neu: Szene[] = [
    ...(rein ? [{ art: "pult" as const, startMs: 0, endMs: len, laut: true }] : []),
    ...(raus && c.durationMs > 3 * len
      ? [{ art: "pult" as const, startMs: c.durationMs - len, endMs: c.durationMs + c.barMs, laut: true }]
      : []),
  ];
  const frei = (s: Szene) => neu.reduce((x, n) => (x.startMs < n.startMs ? { ...x, endMs: Math.min(x.endMs, n.startMs) } : x), s);
  const alte = (c.karussell?.szenen ?? [])
    .map(frei)
    .filter((s) => s.endMs > s.startMs && !neu.some((n) => s.startMs >= n.startMs && s.startMs < n.endMs));
  const karussell: Karussell = { szenen: [...alte, ...neu].sort((a, b) => a.startMs - b.startMs) };
  return { ...c, karussell, ...(raus && { nahtlos: true }) };
}
