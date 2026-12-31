import { uebergaben, type ThemeId, type Uebergabe } from "@/lib/show/auswahl";
import type { EveningEntry, EveningPhase } from "@/lib/show/evening";
import type { State as UpNextState } from "@/lib/show/up-next";
import type { Anschluss, Choreography, Szene } from "@/lib/dance/typen";
import type { SongStatic } from "@/lib/song-context/schema";
import { songtypOf } from "@/lib/song-context/charakter";
import { einsatzFuer, szenenDer } from "@/lib/stage/uebergabe";
import { tonOf, type Ton } from "./ton";

/**
 * Der Abend läuft durch (KONZEPT Stufe 24): Folgt ein Song derselben Richtung, endet der laufende nicht mit Verbeugung und Applaus, sondern geht
 * in den nächsten über – im Techno mischt der DJ, im Deutschrap schneidet er hart um, im Deutschrock zählt der Schlagzeuger ein (was dabei auf der
 * Bühne passiert: lib/stage/uebergabe.ts). Bühnenbild und DJ bleiben; nach ein paar Songs wechselt die Bühne, damit ein langer Abend nicht
 * gleich aussieht.
 *
 * Ein DJ-Set im Techno hört nicht auf. Rap- und Rockkonzerte leben auch vom Applaus: nach zwei Übergaben in Folge kommt ein richtiger Schluss,
 * ebenso nach dem Höhepunkt und der Zugabe, und ruhige Songs bekommen immer ihren eigenen.
 *
 * Entschieden wird einmal beim Vorladen des nächsten Songs (components/show/useUpNext.ts, `UpNext.uebergabe`). Das Ende des laufenden und der
 * Anfang des nächsten Songs lesen dieselbe Antwort.
 */

/** so viele Songs hintereinander auf derselben Bühne */
export const SET_BUEHNE = 3;
/** so viele Übergaben in Folge, dann ein richtiger Schluss (Deutschrap, Deutschrock) */
const HOECHSTENS = 2;
/** so kurz vor Schluss stellt sich nichts mehr um */
const VORLAUF_MS = 12_000;

const ART: Record<Ton, Uebergabe> = { techno: "mix", rap: "cut", deutschrock: "anzaehler" };

type Kante = Pick<SongStatic, "music" | "artists" | "track"> & Partial<Pick<SongStatic, "show">>;
const ruhig = (s: Kante) => (s.show?.mood ?? s.music.mood) === "ruhig" || songtypOf(s) === "ballade";

/** Wie geht der laufende in den nächsten Song über? Gar nicht (null), wenn der Abend hier endet: dann bekommt er sein Finale. */
export function uebergabeFuer(
  jetzt: Kante,
  naechster: Kante,
  lage: { restMs: number; abendEndet: boolean; phase?: EveningPhase; davor: readonly Pick<EveningEntry, "uebergabe">[] },
): Uebergabe | null {
  const ton = tonOf(jetzt);
  if (!ton || tonOf(naechster) !== ton || lage.restMs <= VORLAUF_MS || lage.abendEndet) return null;
  if (ton === "techno") return ART.techno;
  if (ruhig(jetzt) || ruhig(naechster) || lage.phase === "hoehepunkt" || lage.phase === "zugabe") return null;
  const voll = lage.davor.length >= HOECHSTENS && lage.davor.slice(-HOECHSTENS).every((e) => e.uebergabe);
  return voll ? null : ART[ton];
}

/** Wie dieser Song ohne Abgang in den nächsten geht (sonst undefined) */
export const nahtlosNach = (s: Pick<UpNextState, "forTrack" | "next">, trackKey: string | undefined): Uebergabe | undefined =>
  trackKey && s.forTrack === trackKey ? s.next?.uebergabe : undefined;

/** Kommt der neue Song aus einer Übergabe? Nur nach dem Song, für den sie geplant war, und wenn der zu Ende lief (`pauseMs` seitdem). */
export function kommtMit(
  s: Pick<UpNextState, "forTrack" | "next">,
  prev: (EveningEntry & { trackKey: string }) | undefined,
  trackKey: string,
  pauseMs: number,
  maxPauseMs: number,
): Uebergabe | undefined {
  if (!prev?.finished || prev.encoreAsked || pauseMs > maxPauseMs || s.next?.trackKey !== trackKey) return undefined;
  return nahtlosNach(s, prev.trackKey);
}

type Davor = Pick<EveningEntry, "uebergabe"> & { theme?: ThemeId; dj?: string };

/** Bühne und DJ für den nächsten Song (`davor`: die Songs vor ihm). Steht die Bühne lange genug, bleibt nur der DJ. */
export function setVon(davor: readonly Davor[]): { theme?: ThemeId; dj?: string } {
  const last = davor.at(-1);
  if (!last?.uebergabe) return {};
  let n = 1;
  while (n < SET_BUEHNE && davor.at(-1 - n)?.uebergabe && davor.at(-1 - n)!.theme === last.theme) n++;
  return { dj: last.dj, ...(n < SET_BUEHNE && { theme: last.theme }) };
}

/** Plan mit Übergabe: `rein` = so schließt der Song an den vorigen an, `raus` = so geht er in den nächsten über */
export function mitUebergabe(c: Choreography, rein: Anschluss | undefined, raus: Uebergabe | undefined): Choreography {
  const art = uebergaben.find((u) => u === rein);
  if (!art && !raus) return c;
  const neu = szenenDer(c, art, raus);
  const frei = (s: Szene) => neu.reduce((x, n) => (x.startMs < n.startMs ? { ...x, endMs: Math.min(x.endMs, n.startMs) } : x), s);
  const alte = (c.karussell?.szenen ?? [])
    .map(frei)
    .filter((s) => s.endMs > s.startMs && !neu.some((n) => s.startMs >= n.startMs && s.startMs < n.endMs));
  return {
    ...c,
    karussell: { szenen: [...alte, ...neu].sort((a, b) => a.startMs - b.startMs) },
    uebergabe: { ...(art && art !== "mix" && { rein: { art, einsatzMs: einsatzFuer(c) } }), ...(raus && { raus }) },
    ...(raus && { nahtlos: true }),
  };
}
