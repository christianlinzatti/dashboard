import { ENERGY_CLIPS, IDLE_CLIP, type Energy } from "./clips";
import { mixamoById, mixamoForEnergy, mixamoOffStyle } from "./mixamo";
import type { Choreography, Move } from "./plan";

/**
 * Kennzahlen der Abwechslung (KONZEPT Stufe 19, „Abwechslung messen“): wie oft sich Tänze in einem Song und über
 * einen Abend wiederholen. Reine Funktionen über fertige Choreografien – `tests/unit/variety.test.ts` hält Grenzwerte
 * fest, damit neue Bausteine ihre Wirkung zeigen und nichts unbemerkt zurückfällt.
 */

/** Teile einer Bewegung in ihrer Phrase: Clip und Dauer (mit Variation, `Move.then`, zwei) */
function parts(m: Move, startMs: number, endMs: number): { clip: string; ms: number }[] {
  return m.then
    ? [
        { clip: m.clip, ms: m.then.atMs - startMs },
        { clip: m.then.clip, ms: endMs - m.then.atMs },
      ]
    : [{ clip: m.clip, ms: endMs - startMs }];
}

/** Tanzzeit je Clip in ms, über alle Tänzer summiert (Ruhepose zählt nicht als Tanz) */
export function clipTimes(c: Choreography): Map<string, number> {
  const times = new Map<string, number>();
  for (const p of c.phrases) {
    for (const m of Object.values(p.moves)) {
      for (const { clip, ms } of parts(m, p.startMs, p.endMs)) {
        if (clip === IDLE_CLIP) continue;
        times.set(clip, (times.get(clip) ?? 0) + ms);
      }
    }
  }
  return times;
}

/** Anteil des häufigsten Clips an der Tanzzeit des Songs (0..1) */
export function topClipShare(c: Choreography): { clip: string; share: number } {
  const times = [...clipTimes(c)];
  const total = times.reduce((s, [, ms]) => s + ms, 0);
  const [clip, ms] = times.reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0]);
  return { clip, share: total ? ms / total : 0 };
}

/**
 * Längste Folge derselben Schleife: wie oft ein Tänzer dieselbe Bewegung am Stück wiederholt (Dauer der Folge geteilt
 * durch die Länge des Clips). Gezählt werden die Mixamo-Clips mit bekannter Länge; die eingebauten `Dance_*`-Clips
 * haben keine gemessene Länge.
 */
export function longestLoop(c: Choreography): { clip: string; repeats: number } {
  let best = { clip: "", repeats: 0 };
  for (const id of c.order) {
    let clip = "";
    let ms = 0;
    for (const p of c.phrases) {
      const move = p.moves[id];
      if (!move) continue;
      for (const part of parts(move, p.startMs, p.endMs)) {
        ms = part.clip === clip ? ms + part.ms : part.ms;
        clip = part.clip;
        const beats = mixamoById.get(clip)?.beats;
        if (!beats) continue;
        const repeats = ms / (beats * c.beatMs);
        if (repeats > best.repeats) best = { clip, repeats };
      }
    }
  }
  return best;
}

/** Über einen Abend: verschiedene Clips und Anteil der zehn häufigsten an der gesamten Tanzzeit */
export function eveningVariety(evening: readonly Choreography[]): { distinct: number; top10Share: number } {
  const times = new Map<string, number>();
  for (const c of evening) for (const [clip, ms] of clipTimes(c)) times.set(clip, (times.get(clip) ?? 0) + ms);
  const sorted = [...times.values()].sort((a, b) => b - a);
  const total = sorted.reduce((s, ms) => s + ms, 0);
  const top10 = sorted.slice(0, 10).reduce((s, ms) => s + ms, 0);
  return { distinct: times.size, top10Share: total ? top10 / total : 0 };
}

/** Clips, die der Planer für ein Genre auf dieser Energie nehmen kann (ohne stilfremde) */
export function repertoire(genres: string[], energy: Energy): string[] {
  const offStyle = mixamoOffStyle(genres);
  return [...ENERGY_CLIPS[energy], ...mixamoForEnergy(energy)].filter((c) => !offStyle.has(c));
}
