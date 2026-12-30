import type { Vec2 } from "@/lib/dance/formations";
import type { SectionKind } from "@/lib/song-context/basis";

/** Gemeinsames von Kreistanz und Polonaise: Fenster im Song, Zuhören mit dem Mikrofon, Ein- und Ausstieg. */

/** mit Mikrofon: so viel später (ms) als geplant kommt der gehörte Schlag (`hoereTanz`, zur Laufzeit angehängt) */
export type Gruppentanz = { startMs: number; endMs: number; ohr?: { versatz: number; lastMs: number } };

export type Zeitmass = { barMs: number; beatMs: number };
export type PhraseLike = {
  section: SectionKind;
  energy: number;
  startMs: number;
  endMs: number;
  positions: Record<string, Vec2>;
};
export type Window = { startMs: number; endMs: number } | null | undefined | false;

/**
 * Freies Fenster von `bars` Takten: am liebsten im ersten Instrumentalteil (niemand singt), sonst in einem Refrain vor dem
 * letzten (`nur-refrain`: nur dort; `strophe`: statt im Refrain in einer Strophe ab der zweiten). `davor` ist die Phrase davor (von
 * dort kommen alle). Null, wenn nichts passt.
 */
export function tanzFenster(
  phrases: readonly PhraseLike[],
  barMs: number,
  bars: number,
  busy: readonly Window[],
  { wo }: { wo?: "nur-refrain" | "strophe" } = {},
): { startMs: number; endMs: number; davor: PhraseLike } | null {
  // aufeinanderfolgende Phrasen desselben Abschnitts zusammenfassen
  const teile: Array<{ section: SectionKind; energy: number; startMs: number; endMs: number; davor: PhraseLike }> = [];
  phrases.forEach((p, i) => {
    const letzter = teile.at(-1);
    if (letzter?.section === p.section) letzter.endMs = p.endMs;
    else teile.push({ ...p, davor: phrases[i - 1] ?? p });
  });
  const len = bars * barMs;
  const refrains = teile.filter((x) => x.section === "chorus");
  const passend = [
    ...(wo === "nur-refrain" ? [] : teile.filter((x) => x.section === "instrumental")),
    ...(wo === "strophe"
      ? teile.filter((x) => x.section === "verse").slice(1)
      : [...refrains.slice(1, -1), ...refrains.slice(0, 1)]),
  ];
  for (const x of passend) {
    // der letzte Refrain hat sein Finale
    if (x.energy < 1 || x.startMs < 4 * barMs || (x.section === "chorus" && x === refrains.at(-1))) continue;
    const w = { startMs: x.startMs, endMs: x.startMs + len };
    if (x.endMs < w.endMs - 1) continue;
    // mit dem Takt davor (Aufstellen) und danach (Auflösen)
    if (busy.some((b) => b && b.startMs < w.endMs + barMs && b.endMs > w.startMs - barMs)) continue;
    return { ...w, davor: x.davor };
  }
  return null;
}

/** Zeit im Tanz (mit dem gehörten Versatz); null außerhalb – einen Takt davor stellen sich alle auf, einen danach gehen sie auseinander */
export function tanzZeit(k: Gruppentanz | null | undefined, c: Zeitmass, songMs: number): number | null {
  const t = songMs - (k?.ohr?.versatz ?? 0);
  return !k || t <= k.startMs - c.barMs || t >= k.endMs + c.barMs ? null : t;
}

/** 0..1: steigt über `ms` vor dem Beginn an und fällt über `ms` nach dem Ende ab */
export const tanzRand = (k: Gruppentanz, t: number, ms: number) =>
  Math.max(0, Math.min(1, (t - k.startMs) / ms + 1, (k.endMs - t) / ms + 1));

/** höchstens so schnell (Anteil der Zeit) rücken die laufenden Schritte zum gehörten Schlag – sonst ruckte die ganze Gruppe */
const NACHZIEHEN = 0.08;

/**
 * Mit Mikrofon zuhören (je Bild, Songzeit t): die Schritte rücken auf das gehörte Schlag-Raster (`anchorMs`, nur bei
 * eingerastetem Tempo – ein unsicheres Raster wandert, und die Gruppe liefe hinterher), immer zum
 * nächsten Schlag, also höchstens um einen halben. Vor dem Tanz gilt es sofort, darin wird langsam nachgezogen; ist
 * dort kein Schlag zu hören, bleibt es beim letzten.
 */
export function hoereTanz(
  k: Gruppentanz | null | undefined,
  c: Zeitmass & { bpm: number },
  t: number,
  anchorMs: number | null,
): void {
  if (!k) return;
  const laeuft = !!k.ohr && Math.abs(t - k.ohr.lastMs) < 1000 && tanzZeit(k, c, t) !== null;
  if (anchorMs === null) {
    if (laeuft) k.ohr!.lastMs = t;
    else k.ohr = undefined;
    return;
  }
  // Schläge des Songs: getanzt wird bei schnellen Songs nur auf jeden zweiten
  const schlag = Math.min(c.beatMs, 60_000 / c.bpm);
  const jetzt = laeuft ? k.ohr!.versatz : 0;
  const daneben = anchorMs - (k.startMs + jetzt);
  const fehlt = daneben - Math.round(daneben / schlag) * schlag;
  const weit = laeuft ? NACHZIEHEN * Math.max(0, t - k.ohr!.lastMs) : Infinity;
  k.ohr = { versatz: jetzt + Math.max(-weit, Math.min(weit, fehlt)), lastMs: t };
}

/** Fürs Debug-Panel: läuft er, und wie weit liegt der gehörte Schlag neben dem Plan */
export function tanzText(k: Gruppentanz | null | undefined, c: Zeitmass, t: number): string {
  if (tanzZeit(k, c, t) === null) return "";
  const v = k!.ohr?.versatz;
  return v === undefined ? "nach Plan" : `gehörter Schlag ${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))} ms`;
}

/** kürzester Weg von einer Blickrichtung zur anderen (Rad) */
export const kurz = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
