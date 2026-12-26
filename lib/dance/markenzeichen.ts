import { climaxAt } from "@/lib/stage/climax";
import type { Choreography, Phrase } from "@/lib/dance/typen";
import { rng } from "./rng";

/**
 * Markenzeichen je Figur: das Gegengewicht zur Abwechslung. Jede Figur hat ein, zwei feste Bewegungen (aus ihrer ID,
 * also über alle Songs des Abends dieselben), von denen je Song genau eine einmal als Akzent kommt – im freien Tanz
 * (nicht im Gleichtakt, nicht in Intro, Bridge oder Outro), auf der Eins eines Takts. Man erkennt die Person wieder,
 * ohne dass es sich wiederholt.
 *
 * - **drehung:** einmal um sich selbst, dann der Fingerzeig ins Publikum
 * - **salut:** Hand an die Stirn, dann zackig nach außen
 * - **wisch:** mit der Hand durch die Haare, von der Stirn nach hinten
 * - **kusshand:** Hand an den Mund, dann nach vorn geworfen
 *
 * Eigener Zufallsstrom (je Song), der Planer bleibt unberührt; nie zwei Figuren im selben Takt.
 */
export const markenzeichen = ["drehung", "salut", "wisch", "kusshand"] as const;
export type Markenzeichen = (typeof markenzeichen)[number];

/** so viele Schläge dauert ein Markenzeichen */
export const MARK_BEATS = 2;

/** die Markenzeichen einer Figur: eins, bei etwa der Hälfte der Figuren zwei */
export function markenzeichenOf(avatarId: string): Markenzeichen[] {
  const r = rng(`markenzeichen:${avatarId}`);
  const first = r.pick(markenzeichen);
  if (r.next() < 0.5) return [first];
  return [first, r.pick(markenzeichen.filter((m) => m !== first))];
}

type MarkSlot = { motif: Markenzeichen; atMs: number };

/** freier Tanz mit Energie (kein Gleichtakt, kein Show-Moment, keine ruhigen Teile) – dort fällt ein eigener Akzent auf */
const fits = (p: Phrase) =>
  p.section !== "intro" && p.section !== "bridge" && p.section !== "outro" && p.energy >= 1 && !p.sync && p.moment === "frei";

/** Je Figur der Einsatz ihres Markenzeichens in diesem Song (Figuren ohne passenden Takt fehlen) */
export function planMarkenzeichen(c: Choreography): Map<string, MarkSlot> {
  const len = MARK_BEATS * c.beatMs;
  const slots: number[] = [];
  for (const p of c.phrases) {
    if (!fits(p)) continue;
    // gerade Takte ab dem zweiten (die Akzente der Grammatik sitzen in den ungeraden, der erste gehört dem Einsatz)
    for (let at = p.startMs + 2 * c.barMs; at + len <= p.endMs; at += 2 * c.barMs)
      if (climaxAt(c.climaxes ?? [], at, c.barMs)?.phase !== "blackout") slots.push(at);
  }
  const r = rng(`${c.trackKey}:markenzeichen`);
  // mischen (Fisher-Yates), dann bekommt jede Figur ihren eigenen Takt
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [slots[i], slots[j]] = [slots[j]!, slots[i]!];
  }
  const out = new Map<string, MarkSlot>();
  c.order.forEach((id, i) => {
    const atMs = slots[i];
    if (atMs === undefined) return;
    out.set(id, { motif: r.pick(markenzeichenOf(id)), atMs });
  });
  return out;
}

/** Laufendes Markenzeichen: `u` = Fortschritt 0..1 über MARK_BEATS, `amount` = Hüllkurve (rein, halten, raus) */
export function markAt(
  slot: MarkSlot | undefined,
  t: number,
  beatMs: number,
): { motif: Markenzeichen; u: number; amount: number } | null {
  if (!slot) return null;
  const u = (t - slot.atMs) / (MARK_BEATS * beatMs);
  if (u < 0 || u >= 1) return null;
  const amount = u < 0.12 ? u / 0.12 : u > 0.8 ? (1 - u) / 0.2 : 1;
  return { motif: slot.motif, u, amount };
}

/** Drehung: einmal um sich selbst im ersten Schlag (weich), danach steht die Figur wieder zum Publikum */
export function markSpin(u: number): number {
  const s = Math.min(1, Math.max(0, u / 0.5));
  return 2 * Math.PI * s * s * (3 - 2 * s);
}
