import { taktVon } from "@/lib/dance/zeit";
import { isHalftime } from "@/lib/dance/bewegung";
import { grid } from "@/lib/stage/musiker/raster";
import { showArcAt } from "./show-arc";
import type { StyleParams } from "@/lib/dance/style";
import type { Choreography, Phrase } from "@/lib/dance/typen";

/**
 * Groove über dem Tanz: kleine Bewegungen, die jede Figur zusätzlich zu ihrem Clip im Songtakt macht – zustandslos aus
 * Songzeit und Choreografie (gleiche Zeit → gleiche Pose).
 *
 * - squash: federt auf jedem Schlag kurz ein (Höhe −, Breite +, Volumen bleibt), Comic-Prinzip „Squash & Stretch“
 * - nod: Kopf nickt im Takt nach vorn (Rad)
 * - sway: Oberkörper wiegt über zwei Schläge von Seite zu Seite (Rad, Vorzeichen = Richtung)
 *
 * Stärke nach der Energie der Phrase (ruhige Strophe sanft, Refrain kräftig). Chibis (großer Kopf, kurzer Körper)
 * bewegen sich deutlich stärker – das trägt den Stil.
 */
export type Groove = { squash: number; nod: number; sway: number };

export const NO_GROOVE: Groove = { squash: 0, nod: 0, sway: 0 };

/** Ausschlag je Figurenart (bei voller Energie) */
export const GROOVE_AMOUNT = {
  normal: { squash: 0.025, nod: 0.12, sway: 0.06 },
  chibi: { squash: 0.07, nod: 0.22, sway: 0.1 },
} as const;

/** Energie 0..3 → Anteil des vollen Ausschlags */
const LEVEL = [0.25, 0.55, 0.8, 1] as const;

/** Anteil des vollen Ausschlags 0..1 zur Songzeit, aus Energie und Abschnitt der Phrase */
export function grooveStaerke(c: Choreography, t: number, phrase: Phrase): number {
  // Spannungsbogen über den Song (lib/stage/show-arc.ts): anfangs klein, im Refrain größer, Bridge ruhig, Finale maximal
  const arc = 0.6 + 0.5 * showArcAt(c, t).level;
  return Math.min(1, (LEVEL[phrase.energy] ?? 1) * (phrase.section === "chorus" ? 1.15 : 1) * arc);
}

export function grooveAt(
  c: Choreography,
  t: number,
  opts: { anchorMs?: number | null; chibi?: boolean; mirror?: boolean; style?: StyleParams; id?: string } = {},
): Groove {
  const st = opts.style;
  // Stil: lässig etwas hinter dem Schlag, energiegeladen leicht davor
  const { since: rawSince, phrase, beats: rawBeats, beatInBar } = grid(c, t - (st?.lag ?? 0) * c.beatMs, opts.anchorMs ?? null);
  if (!phrase) return NO_GROOVE;
  const level = grooveStaerke(c, t, phrase);
  const a = GROOVE_AMOUNT[opts.chibi ? "chibi" : "normal"];
  // Halftime (Bridge, die Clips laufen halb so schnell): federn, nicken und wiegen nur auf jedem zweiten Schlag – im
  // Kontrast nur die Crew (die Figur `id`), der Lead groovt im vollen Tempo
  const own = opts.id !== undefined ? phrase.moves[opts.id] : undefined;
  const period = (own ? !!own.half : isHalftime(phrase)) ? 2 : 1;
  const beats = rawBeats / period;
  const since = period === 2 ? (((rawBeats % 2) + 2) % 2) * c.beatMs : rawSince;
  const u = Math.min(Math.max(since / (period * c.beatMs), 0), 1);
  // Walzer: schwer auf der Eins, leicht auf Zwei und Drei; gewiegt wird je Takt zu einer Seite
  const walzer = taktVon(c) === 3;
  const schwer = walzer && beatInBar > 0 ? 0.4 : 1;
  return {
    // scharf auf dem Schlag, federt bis zum nächsten zurück
    squash: schwer * (1 - u) ** 2 * level * a.squash * (st?.squash ?? 1),
    nod: schwer * Math.sin(Math.PI * u) * level * a.nod * (st?.nod ?? 1),
    // eine volle Wiege-Bewegung dauert zwei Schläge; Nachbarn wiegen gespiegelt
    sway: Math.sin(walzer ? (Math.PI * beats) / 3 : Math.PI * beats) * level * a.sway * (opts.mirror ? -1 : 1) * (st?.sway ?? 1),
  };
}
