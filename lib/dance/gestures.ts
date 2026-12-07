import { easeInOut, type Vec2 } from "./formations";
import type { DuetState } from "./duet";
import type { Choreography } from "./plan";

/**
 * Gesten zwischen Figuren – rein aus Songzeit und Plätzen (gleiche Zeit → gleiche Geste):
 *
 * - **Abklatschen**: am Ende eines Refrains (wenn kein weiterer folgt) laufen die Tänzer zur Mitte zusammen und
 *   klatschen Nachbar mit Nachbar ab – wer in der Mitte steht, mit beiden Händen. Die Hände treffen sich genau auf der
 *   Phrasengrenze, danach geht es zurück auf die Plätze. Die Reihe bildet sich von links nach rechts aus den Plätzen im
 *   Moment des Abklatschens; wäre der Weg zu weit, fällt die Geste aus.
 * - **Zeigen** auf den Sänger beim Einsatz des Vorrefrains (siehe `zuwenden` in reactions.ts) – im Avatar gesetzt.
 */
export type HighFive = { partners: string[]; amount: number };

export type HighFiveState = {
  /** je Figur: Nachbarn, mit denen sie abklatscht, und wie weit die Arme oben sind (1 = Hände treffen sich) */
  hands: Record<string, HighFive>;
  /** Zielplätze in der Reihe und wie weit die Figuren schon dort sind (0..1) */
  targets: Record<string, Vec2>;
  walk: number;
};

/** Abstand der Nachbarn in der Reihe (m): Hände treffen sich auf Kopfhöhe dazwischen */
export const HIGH_FIVE_SPACING = 0.95;
/** Weiter als das (m) läuft keiner zum Abklatschen */
export const HIGH_FIVE_MAX_WALK = 2;
/** Zeiten in Schlägen um den Treffer: hinlaufen, Arme hoch, halten, Arme runter, zurücklaufen */
const WALK_FROM = -3.5;
const WALK_AT = -1.25;
const RISE_BEATS = 1.5;
const HOLD_BEATS = 0.25;
const FALL_BEATS = 1;
const WALK_BACK = [1, 3.5] as const;

const EMPTY: HighFiveState = { hands: {}, targets: {}, walk: 0 };

/** Treffer-Zeitpunkte: Ende jedes Refrains, auf den kein weiterer Refrain folgt */
export function highFiveMoments(c: Choreography): number[] {
  return c.phrases
    .filter((p, i) => p.section === "chorus" && c.phrases[i + 1] && c.phrases[i + 1]!.section !== "chorus")
    .map((p) => p.endMs);
}

/**
 * Reihe zum Abklatschen: Figuren nach x sortiert, eng nebeneinander um ihre Mitte (z gemittelt). Null, wenn jemand
 * weiter als HIGH_FIVE_MAX_WALK laufen müsste oder weniger als zwei mitmachen.
 */
export function highFiveLine(
  ids: string[],
  pos: Record<string, Vec2>,
): { order: string[]; targets: Record<string, Vec2> } | null {
  const order = ids.filter((id) => pos[id]).sort((a, b) => pos[a]![0] - pos[b]![0]);
  if (order.length < 2) return null;
  const cx = order.reduce((s, id) => s + pos[id]![0], 0) / order.length;
  const cz = order.reduce((s, id) => s + pos[id]![1], 0) / order.length;
  const targets: Record<string, Vec2> = {};
  for (const [i, id] of order.entries()) {
    const to: Vec2 = [cx + (i - (order.length - 1) / 2) * HIGH_FIVE_SPACING, cz];
    if (Math.hypot(to[0] - pos[id]![0], to[1] - pos[id]![1]) > HIGH_FIVE_MAX_WALK) return null;
    targets[id] = to;
  }
  return { order, targets };
}

/**
 * Abklatschen zur Songzeit t. `ids`: wer mitmacht (ohne Band und Duett-Sänger), `positionsAt`: Plätze vor der
 * Drehbühne – beides nur zum Treffer-Zeitpunkt gefragt, damit die Reihe beim Hinlaufen und Zurückgehen feststeht.
 */
export function highFiveAt(
  c: Choreography,
  t: number,
  ids: (ms: number) => string[],
  positionsAt: (ms: number) => Record<string, Vec2>,
): HighFiveState {
  const hit = highFiveMoments(c).find((m) => t >= m + WALK_FROM * c.beatMs && t < m + WALK_BACK[1] * c.beatMs);
  if (hit === undefined) return EMPTY;
  const line = highFiveLine(ids(hit), positionsAt(hit));
  if (!line) return EMPTY;
  const b = (t - hit) / c.beatMs;
  const walk =
    b < WALK_AT
      ? easeInOut((b - WALK_FROM) / (WALK_AT - WALK_FROM))
      : b < WALK_BACK[0]
        ? 1
        : easeInOut(1 - (b - WALK_BACK[0]) / (WALK_BACK[1] - WALK_BACK[0]));
  const amount =
    b < -RISE_BEATS || b > HOLD_BEATS + FALL_BEATS
      ? 0
      : b < 0
        ? easeInOut(1 + b / RISE_BEATS)
        : b < HOLD_BEATS
          ? 1
          : easeInOut(1 - (b - HOLD_BEATS) / FALL_BEATS);
  const hands: Record<string, HighFive> = {};
  if (amount > 0)
    line.order.forEach((id, i) => {
      const partners = [line.order[i - 1], line.order[i + 1]].filter((x): x is string => !!x);
      hands[id] = { partners, amount };
    });
  return { hands, targets: line.targets, walk };
}

/** Plätze beim Abklatschen: weich vom Platz in die Reihe und zurück */
export function highFivePositions(pos: Record<string, Vec2>, s: HighFiveState): Record<string, Vec2> {
  if (s.walk <= 0) return pos;
  const out = { ...pos };
  for (const [id, to] of Object.entries(s.targets)) {
    const p = pos[id];
    if (p) out[id] = [p[0] + (to[0] - p[0]) * s.walk, p[1] + (to[1] - p[1]) * s.walk];
  }
  return out;
}

/**
 * Wer abklatscht: alle Tänzer außer den beiden Duett-Sängern, solange sie im Dialog oder Unisono stehen (sie bleiben
 * bei ihrem Duett). `avatarOf` ordnet die Sänger (Artist-IDs) ihren Figuren zu.
 */
export function highFiveCast(
  order: string[],
  duet: DuetState,
  avatarOf: (artistId: string | undefined) => string | undefined,
): string[] {
  if (duet.dialog <= 0 && (duet.unison ?? 0) <= 0) return order;
  const busy = [avatarOf(duet.a), avatarOf(duet.b)];
  return order.filter((id) => !busy.includes(id));
}
