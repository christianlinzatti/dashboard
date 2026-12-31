import type { Choreography } from "@/lib/dance/typen";
import { EXIT_BARS, exitAt } from "@/lib/dance/zeit";
import type { LightFrame, ActiveCue } from "@/lib/stage/typen";
import { ease } from "./head-motion";
import { showTime } from "./vorspann";

/**
 * TransitionDirector: was beim Ein- und Ausgang eines Songs gemeinsam passiert – statt dass jede Ebene es für sich
 * regelt. Rein und deterministisch aus Choreografie und Songzeit.
 *
 * - **Vorspann** (erster Song des Abends, lib/stage/vorspann.ts): bis zum Einsatz bleibt die Bühne dunkel, keine Effekte.
 * - **Einlauf** (erster Takt ab dem Einsatz): das Licht fährt aus dem Dunkel hoch, statt auf voll zu springen – nach einem
 *   fließenden Übergang vom vorigen Song (lib/show/anschluss.ts) schon halb hell, nach einem ruhigeren über zwei Takte.
 * - **Abgang** (letzte zwei Takte: Winken, Verbeugung): kein neuer Effekt mehr; zur Verbeugung fahren die Moving Heads
 *   in der Bühnenmitte zusammen und blenden aus, Laser und Effekte verlöschen, die LED-Wand dimmt.
 * - **Publikum versetzt:** der Applaus beginnt vorne und läuft nach hinten durch (Verzögerung im Publikum-Shader aus
 *   `exitMs`), statt dass alle im selben Bild losklatschen.
 */
export type SongTransition = {
  phase: "vorspann" | "einlauf" | "spiel" | "abgang";
  /** 0..1 Hochfahren im ersten Takt */
  fadeIn: number;
  /** 0..1 Ausblenden in der zweiten Hälfte der Verbeugung */
  fadeOut: number;
  /** ms seit Beginn des Abgangs (sonst null) */
  exitMs: number | null;
  /** Songzeit, ab der kein neuer Effekt mehr startet (null: Länge unbekannt) */
  exitStartMs: number | null;
};

/** Fließender Übergang: so hell steht das Licht schon zu Songbeginn (der vorige Song klingt darin nach) */
export const FLIESSEND_LIGHT = 0.6;
/** Im Mix des DJs bleibt es an */
const MIX_LIGHT = 0.9;
/** Übergang runter: über so viele Takte dimmt das Licht auf */
const RUNTER_FADE_BARS = 2;

/** Anteil des letzten Takts, über den das Licht am Ende ausblendet */
const FADE_OUT_BARS = 0.5;

export function transitionAt(c: Choreography, t: number): SongTransition {
  const end = c.durationMs ?? 0;
  const exitStartMs = end && !c.nahtlos ? end - EXIT_BARS * c.barMs : null;
  const s = showTime(c, t);
  if (s < 0) return { phase: "vorspann", fadeIn: 0, fadeOut: 0, exitMs: null, exitStartMs };
  // Cut und Einzählen machen ihr eigenes Licht (lib/stage/uebergabe.ts)
  // Übergang vom vorigen Song (lib/show/anschluss.ts): fließend steht das Licht schon halb, runter dimmt es langsam über
  const inBars = c.anschluss === "runter" ? RUNTER_FADE_BARS : 1;
  const from = c.anschluss === "mix" ? MIX_LIGHT : c.uebergabe?.rein ? 1 : c.anschluss === "fliessend" ? FLIESSEND_LIGHT : 0;
  if (s < inBars * c.barMs)
    return {
      phase: "einlauf",
      fadeIn: from + (1 - from) * ease(s / (inBars * c.barMs)),
      fadeOut: 0,
      exitMs: null,
      exitStartMs,
    };
  if (exitStartMs !== null && exitAt(c, t)) {
    const outStart = end - FADE_OUT_BARS * c.barMs;
    return {
      phase: "abgang",
      fadeIn: 1,
      fadeOut: ease((t - outStart) / (FADE_OUT_BARS * c.barMs)),
      exitMs: t - exitStartMs,
      exitStartMs,
    };
  }
  return { phase: "spiel", fadeIn: 1, fadeOut: 0, exitMs: null, exitStartMs };
}

/** Lichtbild durch den Übergang: Einlauf hochfahren, Abgang zusammenfahren (Mitte, auf die Bühne) und ausblenden */
export function lightsThrough(lf: LightFrame, tr: SongTransition): LightFrame {
  if (tr.phase === "spiel") return lf;
  const k = tr.fadeIn * (1 - tr.fadeOut);
  const gather = tr.fadeOut;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({
      ...h,
      pan: h.pan * (1 - gather),
      tilt: h.tilt + (0.3 - h.tilt) * gather,
      intensity: h.intensity * k,
    })),
    lasers: { ...lf.lasers, intensity: lf.lasers.intensity * k, on: lf.lasers.on && k > 0.02 },
    blinders: lf.blinders * k,
    strobe: lf.strobe * k,
    // die Wand bleibt als Grundlicht schwach an (Bühne nicht ganz schwarz)
    wall: { ...lf.wall, level: lf.wall.level * (0.15 + 0.85 * k) },
  };
}

/** Effekte im Abgang: keine neuen Einsätze, laufende verlöschen mit dem Licht (Konfetti am Boden bleibt liegen) */
export function effectsThrough(active: ActiveCue[], tr: SongTransition): ActiveCue[] {
  if (tr.phase === "vorspann") return [];
  if (tr.phase !== "abgang" || tr.exitStartMs === null) return active;
  const start = tr.exitStartMs;
  return active
    .filter((q) => q.startMs < start || q.lastBeat)
    .map((q) => (q.kind === "konfetti" || q.kind === "schaum" ? q : { ...q, intensity: q.intensity * (1 - tr.fadeOut) }));
}
