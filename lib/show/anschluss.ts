import type { Choreography } from "@/lib/dance/plan";
import type { EveningEntry } from "./evening";
import type { Mood } from "./brief";

/**
 * Übergänge zwischen Songs (KONZEPT Stufe 20): folgt ein Song ohne lange Pause auf einen ausgespielten, setzt die Bühne
 * nicht mehr ganz zurück – Licht, Publikum und Bühnenbild führen den Abend fort. Große Sprünge in Tempo oder Stimmung
 * gestaltet die Regie bewusst:
 *
 * - **fließend** (ähnlicher Song): kein Umbau – die Traverse bleibt unten, das Licht fährt nicht aus dem Dunkel hoch,
 *   die Menge feiert durch das Intro weiter.
 * - **runter** (deutlich ruhiger oder langsamer): das Licht dimmt langsam über (Einlauf über zwei Takte), die Menge
 *   beruhigt sich, wiegt sich und hebt die Handys.
 * - **hoch** (deutlich wilder oder schneller): die Menge wird ungeduldig und klatscht durchs Intro.
 *
 * Nach einer langen Pause, einem übersprungenen Song oder beim ersten Song bleibt es beim Umbau bzw. Vorspann; die
 * Zugabe hat ihre Rufe. Nur aus dem Abend-Gedächtnis, kein Zufall – Demos (erster Song) zeigen den Umbau wie bisher.
 */
export const anschluesse = ["fliessend", "runter", "hoch"] as const;
export type Anschluss = (typeof anschluesse)[number];

/** Längere Pause zwischen den Songs: wieder Umbau (die Bühne darf sich neu aufbauen) */
export const ANSCHLUSS_PAUSE_MS = 20_000;
/** Tempo-Sprung (Verhältnis), ab dem der Übergang bewusst hoch- bzw. runtergeht */
export const TEMPO_JUMP = 1.3;
/** … zusammen mit einer Stufe Stimmung genügt ein kleinerer Sprung */
export const TEMPO_STEP = 1.12;
/** So viele Takte höchstens trägt das Intro den Übergang (danach läuft der Song normal) */
export const ANSCHLUSS_MAX_BARS = 4;

const LEVEL: Record<Mood, number> = { ruhig: 0, mittel: 1, energetisch: 2 };

export type SongKante = { mood?: Mood; bpm?: number };

/**
 * Wie der neue Song an den vorigen anschließt – null: Umbau wie bisher (kein voriger Song, nicht ausgespielt, lange
 * Pause). `pauseMs` = Zeit seit der letzten gehörten Musik des vorigen Songs (unbekannt: kurz).
 */
export function anschlussFor(prev: EveningEntry | undefined, next: SongKante, pauseMs = 0): Anschluss | null {
  if (!prev?.finished || pauseMs > ANSCHLUSS_PAUSE_MS) return null;
  const step = prev.mood && next.mood ? LEVEL[next.mood] - LEVEL[prev.mood] : 0;
  const ratio = prev.bpm && next.bpm ? next.bpm / prev.bpm : 1;
  if (step >= 2 || ratio >= TEMPO_JUMP || (step >= 1 && ratio >= TEMPO_STEP)) return "hoch";
  if (step <= -2 || ratio <= 1 / TEMPO_JUMP || (step <= -1 && ratio <= 1 / TEMPO_STEP)) return "runter";
  return "fliessend";
}

/** Ende des Intros (erste Phrase eines anderen Abschnitts; ohne Intro 0) */
export function introEndOf(c: Pick<Choreography, "phrases">): number {
  return c.phrases.find((p) => p.section !== "intro")?.startMs ?? 0;
}

/**
 * Wie stark das Intro den Übergang trägt (0..1): voll vom Songbeginn bis zum Ende des Intros (höchstens
 * ANSCHLUSS_MAX_BARS Takte), dann über einen Takt aus. Ohne Intro trägt ihn der erste Takt.
 */
export function anschlussWeight(c: Pick<Choreography, "anschluss" | "barMs" | "phrases">, t: number): number {
  if (!c.anschluss || t < 0) return 0;
  const end = Math.min(Math.max(introEndOf(c), c.barMs), ANSCHLUSS_MAX_BARS * c.barMs);
  if (t < end) return 1;
  return t >= end + c.barMs ? 0 : 1 - (t - end) / c.barMs;
}

/** Demos und Screenshots: Übergang vorgeben (?anschluss=fliessend|runter|hoch) */
export function forcedAnschluss(): Anschluss | undefined {
  if (typeof window === "undefined") return undefined;
  const v = new URLSearchParams(window.location.search).get("anschluss");
  return anschluesse.find((a) => a === v);
}
