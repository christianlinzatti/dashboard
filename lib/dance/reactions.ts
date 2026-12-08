import { phraseIndexAt } from "./evaluate";
import { easeInOut } from "./formations";
import { postureOf } from "./life";
import type { Choreography } from "./plan";

/**
 * Kurze Reaktionen der Crew (nicht des Leads, nicht der Band) – rein aus Songzeit und Figur:
 *
 * - **Jubeln** zum Einsatz jedes Refrains und bei Höhepunkten: beide Arme hoch, gut einen Takt. Wer überschwänglich
 *   ist (Temperament, lib/dance/life.ts), jubelt immer und länger; Zurückhaltende nur bei Höhepunkten. Jede Figur leicht
 *   versetzt (bis ein Schlag) – nie alle im selben Bild.
 * - **Zuwenden**: zum Einsatz des Vorrefrains (der Sänger streckt die Hand zum Publikum) drehen sich die Tänzer zu ihm.
 */
export type Reaction = { jubeln: number; zuwenden: number };

const NONE: Reaction = { jubeln: 0, zuwenden: 0 };

/** Hüllkurve: `rise` Schläge hinein, bis `hold` halten, bis `end` heraus (0..1) */
function envelope(b: number, rise: number, hold: number, end: number) {
  if (b < 0 || b > end) return 0;
  if (b < rise) return easeInOut(b / rise);
  if (b < hold) return 1;
  return easeInOut(1 - (b - hold) / (end - hold));
}

export function reactionAt(c: Choreography, avatarId: string, t: number, seed: number): Reaction {
  if (avatarId === c.order[0]) return NONE;
  const { temperament } = postureOf(seed);
  const delay = seed * 1; // Schläge Versatz je Figur
  const i = phraseIndexAt(c, t);
  const p = c.phrases[i];
  if (!p) return NONE;
  const prev = c.phrases[i - 1];
  const beats = (t - p.startMs) / c.beatMs - delay;
  // Höhepunkt (geplanter Einsatz): alle jubeln, kurz nach dem Schlag
  const climax = (c.climaxes ?? []).find((k) => t >= k.atMs && t < k.atMs + 3 * c.barMs);
  if (climax) {
    const b = (t - climax.atMs) / c.beatMs - delay;
    return { jubeln: envelope(b, 0.6, 3 + temperament * 3, 5 + temperament * 3), zuwenden: 0 };
  }
  // erster Refrain-Takt nach einem anderen Abschnitt: wer Temperament hat, jubelt
  if (p.section === "chorus" && prev?.section !== "chorus" && temperament > 0.35)
    return { jubeln: envelope(beats, 0.6, 2 + temperament * 2, 4 + temperament * 2), zuwenden: 0 };
  // Vorrefrain-Einsatz: zum Sänger drehen (er streckt die Hand ins Publikum)
  if (p.section === "prechorus" && prev?.section !== "prechorus") return { jubeln: 0, zuwenden: envelope(beats, 1, 4, 6) };
  return NONE;
}

/**
 * Publikum als Partner: im letzten Vorrefrain (sonst im ersten Refrain) fordert der Lead zum Klatschen auf – zwei
 * Takte Klatschen über dem Kopf. Das Publikum steigt zwei Schläge später ein (lib/stage/crowd.ts). 0..1.
 */
export function clapInviteAt(c: Choreography, t: number): number {
  const pre = c.phrases.filter((p, i) => p.section === "prechorus" && c.phrases[i - 1]?.section !== "prechorus").at(-1);
  const at = pre ?? c.phrases.find((p) => p.section === "chorus");
  if (!at) return 0;
  const b = (t - at.startMs) / c.beatMs;
  return envelope(b, 1, 7, 8);
}

/**
 * Hintergrundstimme im Refrain: die Crew klatscht beim Mitsingen auf 2 und 4 (null außerhalb des Refrains). Liefert,
 * wie weit die Hände auseinander sind – 0 im Moment des Klatschers, 1 dazwischen (`anchorMs`: gehörter Taktbeginn).
 */
/**
 * Wie sehr die Crew gerade zur Hintergrundstimme klatscht (0..1, `lag`: so viel früher gemessen – das Publikum steigt
 * einen Schlag später ein): nur im Refrain, Maximum über alle, die nicht selbst singen (`crew`).
 */
export function crewClapAt(
  c: Choreography,
  t: number,
  crew: Iterable<string>,
  backingOf: (id: string, t: number) => number,
  lag = c.beatMs,
): number {
  const at = t - lag;
  if (c.phrases[phraseIndexAt(c, at)]?.section !== "chorus") return 0;
  let best = 0;
  for (const id of crew) best = Math.max(best, backingOf(id, at));
  return best;
}

export function backingClapAt(c: Choreography, t: number, anchorMs: number | null = null): number | null {
  const p = c.phrases[phraseIndexAt(c, t)];
  if (p?.section !== "chorus") return null;
  const beats = (t - (anchorMs ?? 0)) / c.beatMs;
  // Abstand zum nächsten Schlag 2 oder 4 (ungerade Schläge ab 0 gezählt)
  const d = Math.abs(beats - (2 * Math.round((beats - 1) / 2) + 1));
  return Math.sin((Math.PI / 2) * Math.min(1, d * 1.5));
}
