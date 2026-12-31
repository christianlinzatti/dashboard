import { ENERGY_CLIPS, ENTRANCE_CLIPS, IDLE_CLIP, type Energy } from "./clips";
import { finaleMoment, highFiveMoments } from "./gestures";
import { mixamoById, mixamoForEnergy, mixamoOffStyle } from "./mixamo";
import { moveParts } from "@/lib/dance/bewegung";
import type { Choreography, Move, Phrase } from "@/lib/dance/typen";

/**
 * Kennzahlen der Abwechslung (KONZEPT Stufe 19, „Abwechslung messen“): wie oft sich Tänze in einem Song und über
 * einen Abend wiederholen. Reine Funktionen über fertige Choreografien – `tests/unit/variety.test.ts` hält Grenzwerte
 * fest, damit neue Bausteine ihre Wirkung zeigen und nichts unbemerkt zurückfällt.
 */

/** Teile einer Bewegung in ihrer Phrase: Clip und Dauer (mit Wechseln, `Move.then`, mehrere) */
function parts(m: Move, startMs: number, endMs: number): { clip: string; ms: number; mirror: boolean; half: boolean }[] {
  return moveParts(m, startMs, endMs).map(({ part, from, to }) => ({
    clip: part.clip,
    ms: to - from,
    mirror: !!part.mirror,
    half: !!part.half,
  }));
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
 * haben keine gemessene Länge. Seitenverkehrt ist eine andere Folge (Wiederholung auf der anderen Seite, A-A-Ā-A).
 */
export function longestLoop(c: Choreography): { clip: string; repeats: number } {
  let best = { clip: "", repeats: 0 };
  for (const id of c.order) {
    let clip = "";
    let side = false;
    let ms = 0;
    for (const p of c.phrases) {
      const move = p.moves[id];
      if (!move) continue;
      for (const part of parts(move, p.startMs, p.endMs)) {
        // im halben Tempo läuft in derselben Zeit nur halb so viel der Schleife ab
        const lief = part.half ? part.ms / 2 : part.ms;
        ms = part.clip === clip && part.mirror === side ? ms + lief : lief;
        [clip, side] = [part.clip, part.mirror];
        const beats = mixamoById.get(clip)?.beats;
        if (!beats) continue;
        const repeats = ms / (beats * c.beatMs);
        if (repeats > best.repeats) best = { clip, repeats };
      }
    }
  }
  return best;
}

/** Läuft zur Zeit t die ganze Crew dieselbe Bewegung auf denselben Schlag (Gleichtakt)? */
export function unisonAt(p: Phrase, order: string[], t: number): boolean {
  const parts = order.map((id) => moveParts(p.moves[id]!, p.startMs, p.endMs).findLast((x) => x.from <= t)!.part);
  return parts.every(
    (x) => x.clip === parts[0]!.clip && x.offsetBeats === parts[0]!.offsetBeats && !!x.mirror === !!parts[0]!.mirror,
  );
}

/** Längster Gleichtakt am Stück innerhalb eines Abschnitts (Takte, im Taktraster abgetastet; UNISON_MAX_BARS) */
export function longestUnison(c: Choreography): number {
  let best = 0;
  let run = 0;
  let section = "";
  for (const p of c.phrases) {
    if (p.section !== section) run = 0;
    section = p.section;
    for (let t = p.startMs; t < p.endMs - 1; t += c.barMs) {
      const bar = Math.min(c.barMs, p.endMs - t) / c.barMs;
      run = p.sync && unisonAt(p, c.order, t + 1) ? run + bar : 0;
      best = Math.max(best, run);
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
  return [...ENERGY_CLIPS[energy], ...mixamoForEnergy(energy, genres)].filter((c) => !offStyle.has(c));
}

/** Show-Momente eines Songs: wie oft jedes Ritual vorkommt (heute reine Funktionen der Songstruktur) */
type ShowMomentCounts = {
  /** Auftritt des Leads im Intro (Winken oder eine andere Fassung, ENTRANCE_CLIPS) */
  auftritt: number;
  /** Countdown mit Blackout vor einem Höhepunkt */
  countdown: number;
  /** Höhepunkte (Refrain-Einsätze, energiegeladene Instrumentalteile) – Jubeln, Einschlag */
  hoehepunkt: number;
  /** Abklatschen am Ende jedes Refrain-Blocks */
  abklatschen: number;
  /** Finale (Rücken an Rücken oder Umarmung) nach dem letzten Refrain */
  finale: number;
  /** Mitsing-Moment im letzten Refrain */
  mitsingen: number;
  /** Abgang: Winken und Verbeugung in den letzten Takten */
  abgang: number;
};

export function showMoments(c: Choreography): ShowMomentCounts {
  const first = c.phrases[0];
  return {
    auftritt: first && Object.values(first.moves).some((m) => (ENTRANCE_CLIPS as readonly string[]).includes(m.clip)) ? 1 : 0,
    countdown: c.climaxes.filter((k) => k.countdown).length,
    hoehepunkt: c.climaxes.length,
    abklatschen: highFiveMoments(c).length,
    finale: finaleMoment(c) === null ? 0 : 1,
    mitsingen: c.singAlong ? 1 : 0,
    abgang: c.durationMs > 0 ? 1 : 0,
  };
}

/** Über einen Abend: Anzahl je Show-Moment und in wie vielen Songs er vorkommt */
export function eveningMoments(
  evening: readonly Choreography[],
): Record<keyof ShowMomentCounts, { count: number; songs: number }> {
  const out = {} as Record<keyof ShowMomentCounts, { count: number; songs: number }>;
  for (const c of evening)
    for (const [k, n] of Object.entries(showMoments(c)) as [keyof ShowMomentCounts, number][]) {
      const e = (out[k] ??= { count: 0, songs: 0 });
      e.count += n;
      if (n) e.songs++;
    }
  return out;
}
