import { easeInOut, type Vec2 } from "./formations";
import type { DuetState } from "./duet";
import { EXIT_BARS, phraseIndexAt } from "@/lib/dance/zeit";
import { FINALE_KINDS, type Choreography, type FinaleKind } from "@/lib/dance/typen";
import { rng } from "./rng";

/**
 * Gesten zwischen Figuren – rein aus Songzeit und Plätzen (gleiche Zeit → gleiche Geste):
 *
 * - **Abklatschen**: am Ende eines Refrains (wenn kein weiterer folgt) laufen die Tänzer zur Mitte zusammen und
 *   klatschen Nachbar mit Nachbar ab – wer in der Mitte steht, mit beiden Händen. Das erste Mal im Song hoch über dem
 *   Kopf, danach wechselnd als Faust-Check auf Brusthöhe oder „Low five“ auf Hüfthöhe (`highFiveKinds`). Die Hände treffen sich genau auf der
 *   Phrasengrenze, danach geht es zurück auf die Plätze. Die Reihe bildet sich von links nach rechts aus den Plätzen im
 *   Moment des Abklatschens; wäre der Weg zu weit, fällt die Geste aus.
 * - **Finale**: am Ende des letzten Refrains kommen die beiden Hauptfiguren (Duett-Paar, sonst Lead und erster Tänzer)
 *   in der Mitte zusammen – bei Energie Rücken an Rücken, die äußere Faust hoch, bei ruhigen Songs eine Umarmung. Die
 *   übrige Crew klatscht im selben Moment ab. Dritte Fassung (`Choreography.finale`, Abend-Gedächtnis): die ganze Crew
 *   in einer Reihe Arm in Arm, die Arme um die Schultern der Nachbarn, sie wiegt sich im Takt; außen reckt die freie
 *   Hand die Faust hoch.
 * - **Verbeugung als Reihe**: zum Abgang stellt sich die ganze Crew in eine Reihe, winkt, fasst sich an den Händen und
 *   verbeugt sich gemeinsam.
 * - **Zeigen** auf den Sänger beim Einsatz des Vorrefrains (siehe `zuwenden` in reactions.ts) – im Avatar gesetzt.
 */
/**
 * Fassungen des Abklatschens (KONZEPT Stufe 19): hoch über dem Kopf, Faust-Check auf Brusthöhe, „Low five“ an der Hüfte
 * oder Hüftstoß – je zwei Nachbarn stoßen die Hüften zusammen, die Paare der Reihe nacheinander im Takt.
 */
export const HIGH_FIVE_KINDS = ["hoch", "faust", "tief", "huefte"] as const;
type HighFiveKind = (typeof HIGH_FIVE_KINDS)[number];

/**
 * `each`: je Nachbar eine eigene Stärke (z. B. die Band schon auf dem Weg an der Hand), sonst gilt `amount`.
 * `kind`: Fassung beim Abklatschen (ohne Angabe hoch); Händefassen in der Reihe hat keine.
 */
export type HighFive = { partners: string[]; amount: number; each?: Record<string, number>; kind?: HighFiveKind };

/** Wie fest eine Hand den Nachbarn `id` hält */
export const holdOf = (h: HighFive, id: string) => h.each?.[id] ?? h.amount;
/** Stärkster Griff einer Figur (für „Hände beschäftigt“) */
export const holdMax = (h: HighFive | undefined) => (h ? Math.max(h.amount, ...Object.values(h.each ?? {})) : 0);

type HighFiveState = {
  /** je Figur: Nachbarn, mit denen sie abklatscht, und wie weit die Arme oben sind (1 = Hände treffen sich) */
  hands: Record<string, HighFive>;
  /** Zielplätze in der Reihe und wie weit die Figuren schon dort sind (0..1) */
  targets: Record<string, Vec2>;
  walk: number;
};

/** Abstand der Nachbarn in der Reihe (m): Hände treffen sich auf Kopfhöhe dazwischen */
export const HIGH_FIVE_SPACING = 0.95;
/** Hüftstoß: Abstand der Nachbarn (m) – enger, damit sich die Hüften dazwischen treffen */
export const HIP_BUMP_SPACING = 0.7;
/** … so weit (m) schiebt jede Figur beim Stoß die Hüfte zum Partner */
export const HIP_BUMP_SHIFT = 0.1;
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
 * Fassung je Abklatsch-Moment des Songs (in der Reihenfolge von `highFiveMoments`): der erste hoch über dem Kopf, jeder
 * weitere anders als der davor – fest aus dem Song (gleicher Song, gleiche Folge).
 */
export function highFiveKinds(c: Choreography): HighFiveKind[] {
  const r = rng(`${c.trackKey}:abklatschen`);
  const out: HighFiveKind[] = [];
  for (let i = 0; i < highFiveMoments(c).length; i++) {
    const prev = out.at(-1);
    out.push(prev ? r.pick(HIGH_FIVE_KINDS.filter((k) => k !== prev)) : "hoch");
  }
  return out;
}

/**
 * Reihe zum Abklatschen: Figuren nach x sortiert, eng nebeneinander um ihre Mitte (z gemittelt). Null, wenn jemand
 * weiter als HIGH_FIVE_MAX_WALK laufen müsste oder weniger als zwei mitmachen.
 */
export function highFiveLine(
  ids: string[],
  pos: Record<string, Vec2>,
  spacing = HIGH_FIVE_SPACING,
): { order: string[]; targets: Record<string, Vec2> } | null {
  const order = ids.filter((id) => pos[id]).sort((a, b) => pos[a]![0] - pos[b]![0]);
  if (order.length < 2) return null;
  const cx = order.reduce((s, id) => s + pos[id]![0], 0) / order.length;
  const cz = order.reduce((s, id) => s + pos[id]![1], 0) / order.length;
  const targets: Record<string, Vec2> = {};
  for (const [i, id] of order.entries()) {
    const to: Vec2 = [cx + (i - (order.length - 1) / 2) * spacing, cz];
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
  const moments = highFiveMoments(c);
  const kinds = highFiveKinds(c);
  // beim Hüftstoß stoßen die Paare nacheinander: der zweite Stoß einen Schlag später, alles danach eins später
  const lateOf = (i: number) => (kinds[i] === "huefte" ? 1 : 0);
  const at = moments.findIndex((m, i) => t >= m + WALK_FROM * c.beatMs && t < m + (WALK_BACK[1] + lateOf(i)) * c.beatMs);
  if (at < 0) return EMPTY;
  const hit = moments[at]!;
  const kind = kinds[at]!;
  const late = lateOf(at);
  const line = highFiveLine(ids(hit), positionsAt(hit), kind === "huefte" ? HIP_BUMP_SPACING : HIGH_FIVE_SPACING);
  if (!line) return EMPTY;
  const b = (t - hit) / c.beatMs;
  const walk =
    b < WALK_AT
      ? easeInOut((b - WALK_FROM) / (WALK_AT - WALK_FROM))
      : b < WALK_BACK[0] + late
        ? 1
        : easeInOut(1 - (b - WALK_BACK[0] - late) / (WALK_BACK[1] - WALK_BACK[0]));
  const hands: Record<string, HighFive> = {};
  if (kind === "huefte") {
    // Paare (0,1), (2,3) … stoßen auf der Phrasengrenze, (1,2), (3,4) … einen Schlag später
    for (let i = 0; i + 1 < line.order.length; i++) {
      const amount = bumpAmount(b - (i % 2));
      if (amount <= 0) continue;
      for (const [id, mate] of [
        [line.order[i]!, line.order[i + 1]!],
        [line.order[i + 1]!, line.order[i]!],
      ] as const)
        if (amount > (hands[id]?.amount ?? 0)) hands[id] = { partners: [mate], amount, kind };
    }
    return { hands, targets: line.targets, walk };
  }
  const amount =
    b < -RISE_BEATS || b > HOLD_BEATS + FALL_BEATS
      ? 0
      : b < 0
        ? easeInOut(1 + b / RISE_BEATS)
        : b < HOLD_BEATS
          ? 1
          : easeInOut(1 - (b - HOLD_BEATS) / FALL_BEATS);
  if (amount > 0)
    line.order.forEach((id, i) => {
      const partners = [line.order[i - 1], line.order[i + 1]].filter((x): x is string => !!x);
      hands[id] = { partners, amount, kind };
    });
  return { hands, targets: line.targets, walk };
}

/** Ein Hüftstoß um b = 0 (Schläge): einen Schlag ausholen, kurz zusammen, einen halben Schlag zurück */
function bumpAmount(b: number): number {
  if (b < -1 || b > 0.65) return 0;
  if (b < 0) return easeInOut(1 + b);
  if (b < 0.15) return 1;
  return easeInOut(1 - (b - 0.15) / 0.5);
}

/** Seitliche Verschiebung der Hüfte beim Hüftstoß (m, entlang x): zum Partner, so weit wie der Stoß steht */
function hipBumpShift(s: HighFiveState, id: string): number {
  const h = s.hands[id];
  const me = s.targets[id];
  const mate = h?.kind === "huefte" && h.partners[0] ? s.targets[h.partners[0]] : undefined;
  if (!h || !me || !mate) return 0;
  return Math.sign(mate[0] - me[0]) * HIP_BUMP_SHIFT * h.amount;
}

/** Plätze beim Abklatschen: weich vom Platz in die Reihe und zurück */
export function highFivePositions(pos: Record<string, Vec2>, s: HighFiveState): Record<string, Vec2> {
  if (s.walk <= 0) return pos;
  const out = { ...pos };
  for (const [id, to] of Object.entries(s.targets)) {
    const p = pos[id];
    if (p) out[id] = [p[0] + (to[0] - p[0]) * s.walk + hipBumpShift(s, id), p[1] + (to[1] - p[1]) * s.walk];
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

export { FINALE_KINDS, type FinaleKind };

type FinaleState = {
  kind: FinaleKind;
  /** die beiden Figuren, links und rechts (nach x im Moment des Finales); in der Reihe alle von links nach rechts */
  ids: string[];
  /** Zielplätze in der Mitte; `walk` wie beim Abklatschen */
  targets: Record<string, Vec2>;
  walk: number;
  /** wie weit die Pose steht (0..1): Drehung und Arme */
  pose: number;
  /** Blickrichtung in der Pose (Rad, 0 = zum Publikum, + = nach +x) */
  headings: Record<string, number>;
};

/** halber Abstand der beiden Körpermitten (m): Rücken an Rücken knapp berührend, in der Umarmung etwas weiter */
export const FINALE_HALF_GAP: Record<Exclude<FinaleKind, "reihe">, number> = { ruecken: 0.17, umarmen: 0.2 };
/** Rücken an Rücken schauen beide schräg nach vorn hinaus (Rad), in der Umarmung einander an */
const FINALE_TURN: Record<Exclude<FinaleKind, "reihe">, number> = { ruecken: 1.1, umarmen: Math.PI / 2 };
/** Reihe Arm in Arm: Abstand der Körpermitten (m) – Schulter an Schulter, enger als die Reihe beim Abgang */
export const FINALE_ROW_SPACING = 0.5;
/** … so weit (m) wiegt sich die Reihe im Takt zur Seite (ein Hin und Her über zwei Schläge) */
export const FINALE_ROW_SWAY = 0.07;
/** Weiter als das (m) läuft keiner zum Finale */
const FINALE_MAX_WALK = 3;
/** Zeiten in Schlägen um das Refrainende: hinlaufen, Pose einnehmen, halten, lösen, zurücklaufen */
const FIN_WALK = [-4, -1.5] as const;
const FIN_POSE = [-2, -0.5] as const;
const FIN_HOLD_UNTIL = 3;
const FIN_RELEASE = 1;
const FIN_BACK = [4, 6.5] as const;

/** Zeitpunkt des Finales: Ende des letzten Refrains, auf den etwas anderes folgt; null ohne Refrain */
export function finaleMoment(c: Choreography): number | null {
  return highFiveMoments(c).at(-1) ?? null;
}

/**
 * Fassung des Paars: Rücken an Rücken bei Energie, Umarmung bei ruhigen Songs (Energie des letzten Refrains). Die vom
 * Planer gewählte Fassung (`c.finale`) geht in `finaleAt` vor.
 */
export function finaleKind(c: Choreography, hit: number): Exclude<FinaleKind, "reihe"> {
  const chorus = c.phrases.findLast((p) => p.endMs === hit);
  return (chorus?.energy ?? 2) <= 1 ? "umarmen" : "ruecken";
}

const ramp = (b: number, [from, to]: readonly [number, number]) => easeInOut(Math.min(1, Math.max(0, (b - from) / (to - from))));

/**
 * Finale zur Songzeit t. `pair`: die beiden Hauptfiguren (Duett-Paar oder Lead und erster Tänzer), `positionsAt`: ihre
 * Plätze vor der Drehbühne – nur zum Zeitpunkt des Finales gefragt. `row`: wer in der Reihe Arm in Arm steht (Fassung
 * „reihe“, ohne Angabe das Paar). Null außerhalb, ohne Paar oder bei zu weitem Weg; ist der Weg in die Reihe zu weit,
 * kommt das Paar zusammen.
 */
export function finaleAt(
  c: Choreography,
  t: number,
  pair: readonly [string, string] | null,
  positionsAt: (ms: number) => Record<string, Vec2>,
  row?: readonly string[],
): FinaleState | null {
  const hit = finaleMoment(c);
  if (hit === null || !pair) return null;
  const b = (t - hit) / c.beatMs;
  if (b < FIN_WALK[0] || b >= FIN_BACK[1]) return null;
  // erst nach dem Zurücklaufen kommt der Abgang (Winken, Verbeugung)
  if (c.durationMs && hit + FIN_BACK[1] * c.beatMs > c.durationMs - EXIT_BARS * c.barMs) return null;
  const pos = positionsAt(hit);
  const walk = b < FIN_BACK[0] ? ramp(b, FIN_WALK) : 1 - ramp(b, FIN_BACK);
  const pose = b < FIN_HOLD_UNTIL ? ramp(b, FIN_POSE) : 1 - ramp(b, [FIN_HOLD_UNTIL, FIN_HOLD_UNTIL + FIN_RELEASE]);
  if (c.finale === "reihe") {
    const line = rowFinale(pos, row ?? pair, b, pose);
    if (line) return { kind: "reihe", ...line, walk, pose };
  }
  const pa = pos[pair[0]];
  const pb = pos[pair[1]];
  if (!pa || !pb) return null;
  const [l, r] = pa[0] <= pb[0] ? [pair[0], pair[1]] : [pair[1], pair[0]];
  const kind = c.finale && c.finale !== "reihe" ? c.finale : finaleKind(c, hit);
  const cx = (pa[0] + pb[0]) / 2;
  const cz = (pa[1] + pb[1]) / 2;
  const half = FINALE_HALF_GAP[kind];
  const targets: Record<string, Vec2> = { [l]: [cx - half, cz], [r]: [cx + half, cz] };
  for (const id of [l, r]) {
    const from = pos[id]!;
    const to = targets[id]!;
    if (Math.hypot(to[0] - from[0], to[1] - from[1]) > FINALE_MAX_WALK) return null;
  }
  // links: Rücken an Rücken nach links hinaus (−), Umarmung nach rechts zum Partner (+); rechts gespiegelt
  const turn = FINALE_TURN[kind] * (kind === "ruecken" ? -1 : 1);
  return { kind, ids: [l, r], targets, walk, pose, headings: { [l]: turn, [r]: -turn } };
}

/**
 * Reihe Arm in Arm: alle nach x sortiert, Schulter an Schulter um ihre gemeinsame Mitte, zum Publikum; in der Pose
 * wiegt sich die Reihe im Takt zur Seite. Null bei weniger als zwei Figuren mit Platz oder zu weitem Weg.
 */
function rowFinale(pos: Record<string, Vec2>, row: readonly string[], b: number, pose: number) {
  const ids = row.filter((id) => pos[id]).sort((a, z) => pos[a]![0] - pos[z]![0]);
  if (ids.length < 2) return null;
  const cx = ids.reduce((s, id) => s + pos[id]![0], 0) / ids.length;
  const cz = ids.reduce((s, id) => s + pos[id]![1], 0) / ids.length;
  const sway = FINALE_ROW_SWAY * Math.sin(Math.PI * b) * pose;
  const targets: Record<string, Vec2> = {};
  for (const [i, id] of ids.entries()) {
    const x = cx + (i - (ids.length - 1) / 2) * FINALE_ROW_SPACING;
    const from = pos[id]!;
    if (Math.hypot(x - from[0], cz - from[1]) > FINALE_MAX_WALK) return null;
    targets[id] = [x + sway, cz];
  }
  return { ids, targets, headings: Object.fromEntries(ids.map((id) => [id, 0])) };
}

/** Nachbarn in der Reihe Arm in Arm: links (−1) und rechts (+1), undefined am Rand oder ohne Reihe */
export function rowNeighbours(s: Pick<FinaleState, "kind" | "ids"> | null, id: string): { left?: string; right?: string } {
  if (s?.kind !== "reihe") return {};
  const i = s.ids.indexOf(id);
  if (i < 0) return {};
  return { left: s.ids[i - 1], right: s.ids[i + 1] };
}

/** Plätze im Finale: weich vom Platz in die Mitte und zurück */
export function finalePositions(pos: Record<string, Vec2>, s: FinaleState | null): Record<string, Vec2> {
  return s ? highFivePositions(pos, { hands: {}, targets: s.targets, walk: s.walk }) : pos;
}

/** Blickrichtung im Finale: von der eigenen Richtung weich in die Pose */
export function finaleHeading(id: string, base: number, s: FinaleState | null): number {
  const to = s?.headings[id];
  if (to === undefined || !s) return base;
  return base + (to - base) * s.pose;
}

/** Wer im Finale zusammenkommt: das Duett-Paar (beide mit Figur), sonst Lead und erster Tänzer */
export function finalePair(
  order: string[],
  duetPair: readonly [string | undefined, string | undefined] | undefined,
  avatarOf: (artistId: string | undefined) => string | undefined,
): [string, string] | null {
  const a = avatarOf(duetPair?.[0]);
  const b = avatarOf(duetPair?.[1]);
  if (a && b && a !== b && order.includes(a) && order.includes(b)) return [a, b];
  return order.length >= 2 ? [order[0]!, order[1]!] : null;
}

/** Abstand in der Reihe beim Abgang (m): Hände gefasst auf Hüfthöhe */
export const CURTAIN_SPACING = 0.8;
/** Weiter als das (m) läuft keiner in die Reihe */
const CURTAIN_MAX_WALK = 3.5;
/** Die Band kommt vom Podest dazu – sie darf weiter laufen und bricht früher auf (Takte vor dem Abgang) */
const CURTAIN_BAND_WALK = 5;
export const CURTAIN_BAND_BARS = 1.5;

type CurtainState = HighFiveState & {
  /** wie weit die Band schon in der Reihe ist (0..1; die ersten Prozent: Instrument ablegen) */
  bandWalk: number;
  /** Reihenfolge der Reihe (links nach rechts), leer ohne Reihe */
  order: string[];
};

/** Anteil des Band-Wegs, in dem sie das Instrument ablegt (steht noch am Platz) */
export const BAND_PUT_DOWN = 0.25;
/** Wie weit die Band auf ihrem Weg in die Reihe ist (0 = am Instrument, 1 = in der Reihe) */
export const bandMove = (bandWalk: number) => Math.min(1, Math.max(0, (bandWalk - BAND_PUT_DOWN) / (1 - BAND_PUT_DOWN)));

/** Zugabe: so viele Takte vom Songbeginn braucht die Band zurück an die Instrumente; im letzten Teil nimmt sie sie auf */
export const ENCORE_BAND_BARS = 2;
export const BAND_PICK_UP = 0.25;

/**
 * Zugabe (`staging.encore`): wie weit die Band zur Songzeit t zurück ist – 0 = noch hinter der Bühne, 1 = spielt.
 * Ohne Zugabe null (die Band steht dann von Anfang an an den Instrumenten).
 */
export function bandReturnAt(c: Choreography, t: number): number | null {
  if (!c.staging?.encore) return null;
  return Math.min(1, Math.max(0, t / (ENCORE_BAND_BARS * c.barMs)));
}

/** Rückweg der Zugabe: wie weit gegangen (0..1) und wie weit das Instrument schon aufgenommen ist (0..1) */
export function bandReturnSteps(u: number): { move: number; pick: number } {
  const walk = 1 - BAND_PICK_UP;
  return { move: Math.min(1, u / walk), pick: Math.min(1, Math.max(0, (u - walk) / BAND_PICK_UP)) };
}

const NO_CURTAIN: CurtainState = { ...EMPTY, bandWalk: 0, order: [] };

/**
 * Verbeugung als Reihe zur Songzeit t: einen Takt vor dem Abgang laufen alle (`ids`) in eine Reihe nach x um ihre
 * Mitte, winken dort, fassen im letzten Schlag vor der Verbeugung die Hände der Nachbarn und verbeugen sich
 * gemeinsam. `hands[id].amount` = wie fest die Hände gefasst sind. Plätze werden zum Beginn des Abgangs bestimmt.
 * Die Band (`band`: feste Plätze auf dem Podest, im selben Raum wie die Crew) legt etwas früher die Instrumente ab
 * und stellt sich an die Enden der Reihe – wer links von der Mitte spielt, nach links. Ist ihr Weg zu weit, bleibt
 * die Band am Platz.
 */
export function curtainCallAt(
  c: Choreography,
  t: number,
  ids: string[],
  positionsAt: (ms: number) => Record<string, Vec2>,
  band: Record<string, Vec2> = {},
): CurtainState {
  const end = c.durationMs;
  if (!end || c.nahtlos) return NO_CURTAIN;
  const exit = end - EXIT_BARS * c.barMs;
  const bow = end - c.barMs;
  if (t < exit - CURTAIN_BAND_BARS * c.barMs || t >= end) return NO_CURTAIN;
  const pos = positionsAt(exit);
  const crew = ids.filter((id) => pos[id]).sort((a, b) => pos[a]![0] - pos[b]![0]);
  if (crew.length < 2) return NO_CURTAIN;
  const cx = crew.reduce((s, id) => s + pos[id]![0], 0) / crew.length;
  const cz = crew.reduce((s, id) => s + pos[id]![1], 0) / crew.length;
  const row = (order: string[]) => {
    const targets: Record<string, Vec2> = {};
    for (const [i, id] of order.entries()) {
      const from = band[id] ?? pos[id]!;
      const to: Vec2 = [cx + (i - (order.length - 1) / 2) * CURTAIN_SPACING, cz];
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) > (band[id] ? CURTAIN_BAND_WALK : CURTAIN_MAX_WALK)) return null;
      targets[id] = to;
    }
    return targets;
  };
  const players = Object.keys(band).sort((a, b) => band[a]![0] - band[b]![0]);
  const left = players.filter((id) => band[id]![0] < cx);
  const right = players.filter((id) => band[id]![0] >= cx);
  const full = players.length ? [...left, ...crew, ...right] : crew;
  const withBand = players.length ? row(full) : null;
  const order = withBand ? full : crew;
  const targets = withBand ?? row(crew);
  if (!targets) return NO_CURTAIN;
  if (t < exit - c.barMs && !withBand) return NO_CURTAIN;
  const walk = ramp(t, [exit - c.barMs, exit]);
  const bandWalk = withBand ? ramp(t, [exit - CURTAIN_BAND_BARS * c.barMs, exit]) : 0;
  const amount = ramp(t, [bow - c.beatMs, bow]);
  const hands: Record<string, HighFive> = {};
  if (amount > 0)
    order.forEach((id, i) => {
      hands[id] = { partners: [order[i - 1], order[i + 1]].filter((x): x is string => !!x), amount };
    });
  return { hands, targets, walk, bandWalk, order };
}

/** Abholen: so nah (m) gefasst, ab so weit noch nicht – die Reihe hält 0,8 m Abstand */
const PICKUP_NEAR = 0.9;
const PICKUP_FAR = 1.8;

/**
 * Die Crew holt die Band ab: wer in der Reihe neben einem Musiker steht, fasst ihn schon auf dem Weg an der Hand – sobald
 * er sein Instrument abgelegt hat und die beiden sich nahe kommen (`positions`: aktuelle Plätze). Fester wird der Griff
 * mit der Nähe; zur Verbeugung fassen dann alle.
 */
export function pickUpHands(
  s: CurtainState,
  band: ReadonlySet<string>,
  positions: Record<string, Vec2>,
): Record<string, HighFive> {
  if (s.bandWalk <= BAND_PUT_DOWN || !band.size) return s.hands;
  let out: Record<string, HighFive> | null = null;
  for (let i = 0; i + 1 < s.order.length; i++) {
    const a = s.order[i]!;
    const b = s.order[i + 1]!;
    if (band.has(a) === band.has(b)) continue;
    const pa = positions[a];
    const pb = positions[b];
    if (!pa || !pb) continue;
    const u = Math.min(1, Math.max(0, (PICKUP_FAR - Math.hypot(pa[0] - pb[0], pa[1] - pb[1])) / (PICKUP_FAR - PICKUP_NEAR)));
    const amt = u * u * (3 - 2 * u);
    if (amt <= 0) continue;
    out ??= { ...s.hands };
    for (const [me, mate] of [
      [a, b],
      [b, a],
    ] as const) {
      const h = out[me] ?? { partners: [], amount: 0 };
      out[me] = {
        partners: h.partners.includes(mate) ? h.partners : [...h.partners, mate],
        amount: h.amount,
        each: { ...h.each, [mate]: Math.max(holdOf(h, mate), amt) },
      };
    }
  }
  return out ?? s.hands;
}

/** Zeitfenster (ms) des Abschiedsgrußes der Band: vor dem Gang in die Reihe (`joins`) oder im Winken des Abgangs */
export function bandSaluteWindow(c: Choreography, joins: boolean): [number, number] | null {
  const end = c.durationMs;
  if (!end || c.nahtlos) return null;
  const exit = end - EXIT_BARS * c.barMs;
  return joins ? [exit - (CURTAIN_BAND_BARS + 1) * c.barMs, exit - CURTAIN_BAND_BARS * c.barMs] : [exit, exit + c.barMs];
}

/**
 * Abschiedsgruß der Band mit den Instrumenten (0..1): Gitarre und Bass hoch in die Luft, der Schlagzeuger kreuzt die
 * Stöcke über dem Kopf – im Takt, bevor sie die Instrumente ablegen und in die Reihe gehen (`joins`). Bleibt die Band am
 * Platz, grüßt sie so im Winken des Abgangs. Je einen Schlag hinein und hinaus.
 */
export function bandSaluteAt(c: Choreography, t: number, joins: boolean): number {
  const win = bandSaluteWindow(c, joins);
  if (!win) return 0;
  const [from, to] = win;
  if (t <= from || t >= to) return 0;
  const u = Math.min(1, (t - from) / c.beatMs, (to - t) / c.beatMs);
  return u * u * (3 - 2 * u);
}

/**
 * Letzter Schlag (0..1): nach der Verbeugung reißt die Reihe die gefassten Hände hoch – zwischen ¾ und ¼ Schlag vor
 * Songende hinauf, dann bis zum Ende oben. Die Band am Platz hebt dazu ihre Instrumente (wie beim Abschiedsgruß).
 */
export function curtainRaiseAt(c: Choreography, t: number): number {
  const end = c.durationMs;
  if (!end || t >= end) return 0;
  const u = Math.min(1, Math.max(0, (t - (end - 0.75 * c.beatMs)) / (0.5 * c.beatMs)));
  return u * u * (3 - 2 * u);
}

/**
 * Geste des Sängers zum Publikum (freie Hand, die andere hält das Mikrofon): zum Einsatz jedes Vorrefrains und Refrains
 * streckt er die Hand nach vorn – anderthalb Schläge hinein, gut zwei halten, zwei wieder heraus. 0..1, aus der Songzeit.
 */
export function crowdGestureAt(c: Choreography, t: number): number {
  const p = c.phrases[phraseIndexAt(c, t)];
  if (!p || (p.section !== "chorus" && p.section !== "prechorus") || p.moment === "solo") return 0;
  const b = (t - p.startMs) / c.beatMs;
  if (b < 0 || b > 6) return 0;
  const k = b < 1.5 ? b / 1.5 : b < 4 ? 1 : 1 - (b - 4) / 2;
  return easeInOut(Math.max(0, Math.min(1, k)));
}
