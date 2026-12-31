import { abgaenge, uebergaben, type Abgang, type ThemeId, type Uebergabe, type Uebergang } from "@/lib/show/auswahl";
import type { EveningEntry, EveningPhase } from "@/lib/show/evening";
import type { State as UpNextState } from "@/lib/show/up-next";
import type { Anschluss, Choreography, Szene } from "@/lib/dance/typen";
import type { SongStatic } from "@/lib/song-context/schema";
import { songtypOf } from "@/lib/song-context/charakter";
import { einsatzFuer, spannungDer, szenenDer } from "@/lib/stage/uebergabe";
import { tonOf, type Ton } from "./ton";

/**
 * Der Abend läuft durch (KONZEPT Stufe 24): Folgt auf Techno, Deutschrap oder Deutschrock ein Song dieser drei Richtungen, endet der laufende nicht mit Verbeugung und Applaus, sondern geht
 * in den nächsten über – im Techno mischt der DJ, im Deutschrap schneidet er hart um, im Deutschrock zählt der Schlagzeuger ein (was dabei auf der
 * Bühne passiert: lib/stage/uebergabe.ts). Bühnenbild und DJ bleiben; nach ein paar Songs wechselt die Bühne, damit ein langer Abend nicht
 * gleich aussieht.
 *
 * Wechselt die Richtung, wechselt auch die Bühne: vom Rap in den Techno dreht der DJ auf, bis der Drop kommt, vom Rock dorthin wirbelt der
 * Schlagzeuger, und aus dem Techno heraus bremst der DJ die Platte bis zum Stillstand.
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

const GLEICH = { techno: "mix", rap: "cut", deutschrock: "anzaehler" } as const satisfies Record<Ton, Uebergabe & Abgang>;
/** in den Techno hinein */
const HOCH: Record<Ton, Abgang> = { techno: "mix", rap: "aufdrehen", deutschrock: "wirbel" };

function wechselVon(von: Ton, nach: Ton): Uebergang {
  if (von === nach) return { raus: GLEICH[von], rein: GLEICH[von] };
  if (nach === "techno") return { raus: HOCH[von], rein: "drop" };
  return { raus: von === "techno" ? "bremse" : GLEICH[von], rein: GLEICH[nach] };
}

/** Beginnt der nächste Song in einer anderen Richtung? */
export const richtungWechselt = (u: Uebergang | undefined) => !!u && u.raus !== u.rein;

type Kante = Pick<SongStatic, "music" | "artists" | "track"> & Partial<Pick<SongStatic, "show">>;
const ruhig = (s: Kante) => (s.show?.mood ?? s.music.mood) === "ruhig" || songtypOf(s) === "ballade";

/** Wie geht der laufende in den nächsten Song über? Gar nicht (null), wenn der Abend hier endet: dann bekommt er sein Finale. */
export function uebergabeFuer(
  jetzt: Kante,
  naechster: Kante,
  lage: { restMs: number; abendEndet: boolean; phase?: EveningPhase; davor: readonly Pick<EveningEntry, "uebergabe">[] },
): Uebergang | null {
  const von = tonOf(jetzt);
  const nach = tonOf(naechster);
  if (!von || !nach || lage.restMs <= VORLAUF_MS || lage.abendEndet) return null;
  if (von === "techno" && nach === "techno") return wechselVon(von, nach);
  if (ruhig(jetzt) || ruhig(naechster) || lage.phase === "hoehepunkt" || lage.phase === "zugabe") return null;
  const voll =
    lage.davor.length >= HOECHSTENS && lage.davor.slice(-HOECHSTENS).every((e) => e.uebergabe && e.uebergabe.raus !== "mix");
  return voll ? null : wechselVon(von, nach);
}

/** Wie dieser Song ohne Abgang in den nächsten geht (sonst undefined) */
export const nahtlosNach = (s: Pick<UpNextState, "forTrack" | "next">, trackKey: string | undefined): Uebergang | undefined =>
  trackKey && s.forTrack === trackKey ? s.next?.uebergabe : undefined;

/** Kommt der neue Song aus einer Übergabe? Nur nach dem Song, für den sie geplant war, und wenn der zu Ende lief (`pauseMs` seitdem). */
export function kommtMit(
  s: Pick<UpNextState, "forTrack" | "next">,
  prev: (EveningEntry & { trackKey: string }) | undefined,
  trackKey: string,
  pauseMs: number,
  maxPauseMs: number,
): Uebergang | undefined {
  if (!prev?.finished || prev.encoreAsked || pauseMs > maxPauseMs || s.next?.trackKey !== trackKey) return undefined;
  return nahtlosNach(s, prev.trackKey);
}

type Davor = Pick<EveningEntry, "uebergabe"> & { theme?: ThemeId; dj?: string };

/** Bühne und DJ für den nächsten Song (`davor`: die Songs vor ihm). Steht die Bühne lange genug oder wechselt die Richtung, bleibt nur der DJ. */
export function setVon(davor: readonly Davor[]): { theme?: ThemeId; dj?: string } {
  const last = davor.at(-1);
  if (!last?.uebergabe) return {};
  if (richtungWechselt(last.uebergabe)) return { dj: last.dj };
  let n = 1;
  while (n < SET_BUEHNE && davor.at(-1 - n)?.uebergabe && davor.at(-1 - n)!.theme === last.theme) n++;
  return { dj: last.dj, ...(n < SET_BUEHNE && { theme: last.theme }) };
}

/** Plan mit Übergabe: `rein` = so schließt der Song an den vorigen an, `raus` = so geht er in den nächsten über */
export function mitUebergabe(c: Choreography, rein: Anschluss | undefined, raus: Abgang | undefined): Choreography {
  const art = uebergaben.find((u) => u === rein);
  if (!art && !raus) return c;
  const neu = szenenDer(c, art, raus);
  const spannung = spannungDer(c, raus);
  const frei = (s: Szene) => neu.reduce((x, n) => (x.startMs < n.startMs ? { ...x, endMs: Math.min(x.endMs, n.startMs) } : x), s);
  const alte = (c.karussell?.szenen ?? [])
    .map(frei)
    .filter((s) => s.endMs > s.startMs && !neu.some((n) => s.startMs >= n.startMs && s.startMs < n.endMs));
  return {
    ...c,
    karussell: { szenen: [...alte, ...neu].sort((a, b) => a.startMs - b.startMs) },
    uebergabe: { ...(art && art !== "mix" && { rein: { art, einsatzMs: einsatzFuer(c) } }), ...(raus && { raus }) },
    ...(raus && { nahtlos: true }),
    ...(spannung && { mitrufe: [...(c.mitrufe ?? []).filter((m) => m.startMs < spannung.startMs), spannung] }),
  };
}

/** Demos: Ende des Songs vorgeben (`?abgang=bremse`); sonst passend zum Anfang (`?anschluss=cut`) */
export function forcedAbgang(): Abgang | undefined {
  if (typeof window === "undefined") return undefined;
  const p = new URLSearchParams(window.location.search);
  const an = p.get("anschluss");
  return abgaenge.find((a) => a === (p.get("abgang") ?? (an === "drop" ? "aufdrehen" : an)));
}
