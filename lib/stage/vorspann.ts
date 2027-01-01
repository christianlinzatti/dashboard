import type { LightFrame } from "@/lib/stage/typen";
import type { Choreography, Vorspann } from "@/lib/dance/typen";

/**
 * Vorspann beim ersten Song des Abends (Phase „auftakt“): die Musik läuft schon, die Show beginnt aber erst mitten im
 * Intro. Rein aus Plan und Songzeit:
 *
 * - **Warten:** Saallicht an, Bühne dunkel, die Band noch hinter der Bühne bzw. im Hubpodest. Die Menge wird ungeduldig:
 *   erst klatschen wenige, dann immer mehr, im letzten Takt doppelt so schnell.
 * - **Dunkel** (ein Takt): Saallicht aus, Kreischen – Hände hoch, Handys (bei Balladen Feuerzeuge) leuchten auf.
 * - **Einsatz:** ab `einsatzMs` läuft alles, was sonst mit dem Songstart beginnt (Licht hochfahren, Auftritt der Crew,
 *   Hubpodest), wie gewohnt – nur später.
 *
 * Volle Fassung ab VORSPANN_FULL_MS Intro; kürzere Intros bekommen nur den dunklen Takt (Kurzfassung). Für den Auftritt
 * bleiben immer AUFTRITT_BARS Takte des Intros.
 */

/**
 * so viele Takte dauert der Auftritt der Crew (= ENTRANCE_BARS in lib/dance/evaluate.ts; nicht importiert, weil der
 * Planer dieses Modul nutzt und evaluate.ts den Planer – ein Test prüft die Gleichheit)
 */
export const AUFTRITT_BARS = 3;
/** ab so langem Intro gibt es die volle Fassung mit Saallicht und Warten */
const VORSPANN_FULL_MS = 8000;
/** so viele Takte bleiben dunkel vor dem Einsatz */
export const DUNKEL_BARS = 1;
/** höchstens so viele Takte Warten (lange Intros: der Auftritt bekommt den Rest) */
const WARTEN_MAX_BARS = 4;

/**
 * Vorspann aus dem Ende des Intros (Songzeit) – null, wenn kein Platz ist. `auf` rückt den Einsatz der Band auf die gehörte Eins
 * (lib/song-memory/einsen.ts)
 */
export function planVorspann(introEndMs: number, barMs: number, auf?: ((t: number) => number) | null): Vorspann | null {
  const free = Math.floor(introEndMs / barMs + 1e-6) - AUFTRITT_BARS;
  if (free < DUNKEL_BARS) return null;
  const warten = introEndMs >= VORSPANN_FULL_MS ? Math.min(free - DUNKEL_BARS, WARTEN_MAX_BARS) : 0;
  const einsatz = (warten + DUNKEL_BARS) * barMs;
  const weg = auf ? auf(einsatz) - einsatz : 0;
  return { dunkelMs: warten ? warten * barMs + weg : 0, einsatzMs: einsatz + weg };
}

export type VorspannState = {
  phase: "warten" | "dunkel";
  /** Saallicht 0..1 (geht über einen halben Schlag aus) */
  house: number;
  /** Ungeduld 0..1 über das Warten (Anteil der Klatscher) */
  ungeduld: number;
  /** im letzten Takt des Wartens: doppelt so schnell klatschen */
  hurry: boolean;
  /** Kreischen 0..1: Hände und Handys gehen zu Beginn des dunklen Takts hoch */
  kreischen: number;
};

/** Zustand des Vorspanns zur Songzeit; null ohne Vorspann oder ab dem Einsatz */
export function vorspannAt(c: Choreography, t: number): VorspannState | null {
  const v = c.vorspann;
  if (!v || t >= v.einsatzMs) return null;
  if (t < v.dunkelMs) {
    const u = Math.max(0, t) / v.dunkelMs;
    return { phase: "warten", house: 1, ungeduld: 0.25 + 0.75 * u, hurry: t >= v.dunkelMs - c.barMs, kreischen: 0 };
  }
  const into = t - v.dunkelMs;
  return {
    phase: "dunkel",
    house: v.dunkelMs > 0 ? Math.max(0, 1 - into / (c.beatMs / 2)) : 0,
    ungeduld: 0,
    hurry: false,
    kreischen: Math.min(1, into / c.beatMs),
  };
}

/** Zeit seit dem Einsatz: alles, was sonst mit dem Songstart beginnt (Auftritt, Hubpodest, Licht), zählt ab hier */
export const showTime = (c: Pick<Choreography, "vorspann">, t: number) => t - (c.vorspann?.einsatzMs ?? 0);

/** Farbe des Saallichts (auch für die Lampen im Raum, z. B. Govee) */
export const HOUSE_COLOR = "#ffc58a";
/** so hell scheint das Saallicht auf die Menge (Anteil der Blinder-Beleuchtung im Publikums-Shader) */
export const HOUSE_ON_CROWD = 1;
/** so dunkel wird das Bild im dunklen Takt (HTML-Schleier wie im Blackout vor einem Höhepunkt) */
const DUNKEL_VEIL = 0.7;

/**
 * Licht im Vorspann (nach `lightsThrough`, das die Bühne bis zum Einsatz schon dunkel hält): Saallicht an, im dunklen
 * Takt Schleier über dem Bild – nur die Handys leuchten. Ohne Vorspann unverändert.
 */
export function vorspannLights(lf: LightFrame, v: VorspannState | null): LightFrame {
  if (!v) return lf;
  return {
    ...lf,
    house: v.house,
    heads: lf.heads.map((h) => ({ ...h, intensity: 0 })),
    lasers: { ...lf.lasers, on: false, intensity: 0, figure: null, title: null },
    strobe: 0,
    blinders: 0,
    countdown: null,
    blackout: Math.max(lf.blackout, DUNKEL_VEIL * (v.phase === "dunkel" ? 1 - v.house : 0)),
    wall: { ...lf.wall, level: lf.wall.level * 0.5 },
    // Saallicht: kaum Bühnennebel im Licht
    fog: lf.fog * (1 - 0.6 * v.house),
    signal: { base: HOUSE_COLOR, accent: HOUSE_COLOR, brightness: 0.05 + 0.4 * v.house, pulse: 0, chase: -1 },
  };
}
