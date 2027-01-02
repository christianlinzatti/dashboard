import type { Choreography } from "@/lib/dance/typen";
import { SELTENE, type LogEntry, type SeltenerMoment, type MomentArt } from "@/lib/show/protokoll";

/**
 * Showmomente des Abends (KONZEPT Stufe 20, „Highlight-Zeitlinie“): seltene Momente der Bühne und von Hand markierte.
 * Der Kiosk schreibt sie ins Protokoll (`recapStore.moment`), der Rückblick zeigt sie als Zeitlinie – und ein seltener
 * Moment, der heute schon lief, kommt an diesem Abend nicht noch einmal (`gelaufeneMomente`).
 */

export const MOMENT_LABEL: Record<MomentArt, string> = {
  stromausfall: "Stromausfall",
  kostuem: "Kostümwechsel",
  gast: "Gastauftritt",
  publikumsbad: "Publikumsbad",
  leuchtanzug: "Leuchtanzüge",
  duell: "Duell der Band",
  fan: "Fan auf der Bühne",
  akustik: "Akustik-Moment",
  kreistanz: "Kreistanz",
  polonaise: "Polonaise",
  linedance: "Line Dance",
  paartanz: "Paartanz",
  arminarm: "Arm in Arm",
  cypher: "Cypher",
  rudern: "Rudern",
  markiert: "Euer Moment",
};

/** Moment, der in diesem Song noch kommt */
export type PlanMoment = { art: MomentArt; ms: number };

/** Besondere Momente der Choreografie, nach Songzeit */
export function planMomente(c: Choreography): PlanMoment[] {
  const starts: Array<[MomentArt, number | undefined]> = [
    ["stromausfall", c.stromausfall?.startMs],
    ["kostuem", c.kostuem?.startMs],
    ["gast", c.gast?.inMs],
    ["publikumsbad", c.publikumsbad?.startMs],
    ["leuchtanzug", c.leuchtanzug?.startMs],
    ["duell", c.duell?.startMs],
    ["fan", c.fan?.buehne?.inMs],
    ["akustik", c.staging?.akustik?.outStartMs],
    ["kreistanz", c.kreistanz?.startMs],
    ["polonaise", c.polonaise?.startMs],
    ["linedance", c.linedance?.startMs],
    ["paartanz", c.paartanz?.startMs],
    ["arminarm", c.arminarm?.startMs],
    ["cypher", c.cypher?.startMs],
    ["rudern", c.rudern?.startMs],
  ];
  return starts.flatMap(([art, ms]) => (ms === undefined ? [] : [{ art, ms }])).sort((a, b) => a.ms - b.ms);
}

/** nur wer wirklich zusah: so kurz nach dem Beginn muss die Songzeit vorbeikommen (nicht beim Springen darüber hinweg) */
const MOMENT_FENSTER_MS = 5000;

/** Momente, die zur Songzeit t gerade begonnen haben */
export const momenteBei = (plan: readonly PlanMoment[], t: number) =>
  plan.filter((m) => t >= m.ms && t < m.ms + MOMENT_FENSTER_MS);

/** Seltene Momente, die heute schon in anderen Songs liefen (`evening`: Protokoll nur dieses Abends) */
export function gelaufeneMomente(evening: readonly LogEntry[], trackKey: string): SeltenerMoment[] {
  const arten = new Set(evening.flatMap((e) => (e.trackKey === trackKey ? [] : (e.momente ?? []).map((m) => m.art))));
  return SELTENE.filter((a) => arten.has(a));
}

export type Highlight = { at: number; art: MomentArt | "hoehepunkt" | "zugabe"; label: string; title: string };

/** So viele Einträge zeigt die Zeitlinie höchstens */
const MAX_HIGHLIGHTS = 6;

/** Wichtigkeit, wenn nicht alles Platz hat: selbst markierte zuerst, dann seltene, dann Zugabe und Höhepunkt */
const rang = (h: Highlight) => (h.art === "markiert" ? 0 : h.art === "zugabe" ? 2 : h.art === "hoehepunkt" ? 3 : 1);

/** Highlight-Zeitlinie eines Abends in zeitlicher Reihenfolge */
export function highlightsOf(evening: readonly LogEntry[], max = MAX_HIGHLIGHTS): Highlight[] {
  const all = evening.flatMap((e): Highlight[] => [
    ...(e.phase === "hoehepunkt" ? [{ at: e.at, art: "hoehepunkt" as const, label: "Höhepunkt", title: e.title }] : []),
    ...(e.phase === "zugabe" ? [{ at: e.at, art: "zugabe" as const, label: "Zugabe", title: e.title }] : []),
    ...(e.momente ?? []).map((m) => ({ at: m.at, art: m.art, label: MOMENT_LABEL[m.art] ?? "Moment", title: e.title })),
  ]);
  return all
    .sort((a, b) => rang(a) - rang(b) || b.at - a.at)
    .slice(0, max)
    .sort((a, b) => a.at - b.at);
}
