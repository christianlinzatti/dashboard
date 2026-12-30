import { easeInOut, lerp2, type Vec2 } from "@/lib/dance/formations";
import {
  kurz,
  tanzFenster,
  tanzRand,
  tanzZeit,
  type Gruppentanz,
  type PhraseLike,
  type Window,
  type Zeitmass,
} from "./gruppentanz";

/**
 * Arm in Arm (KONZEPT Stufe 24, „Deutschrock-Momente“): In einem Refrain vor dem letzten stellt sich die Crew acht Takte lang in eine enge
 * Reihe, legt sich die Arme um die Schultern und schunkelt – und die Menge mit ihr. Wer singt, behält sein Mikrofon am Mund.
 *
 * Eigener Zufall, nur an den Plan angehängt.
 */
export type ArmInArm = Gruppentanz & {
  /** die Reihe von links nach rechts im Bild */
  reihe: readonly string[];
};

/** breitbeinig von einem Bein aufs andere, hin und her in vier Schlägen – wie die Menge (`wiege` in crowd/shared.ts) */
export const ARM_CLIP = "Eigen_Hymne";
const CLIP_BEATS = 8;
const CHANCE = 0.65;
const BARS = 8;
/** Schulter an Schulter (m), wie die Reihe im Finale */
const ABSTAND = 0.5;
const REIHE_Z = 0.45;

export function planArmInArm(
  phrases: readonly PhraseLike[],
  barMs: number,
  { ids, roll, force, busy = [] }: { ids: readonly string[]; roll: number; force?: boolean; busy?: readonly Window[] },
): ArmInArm | null {
  if (ids.length < 2 || (!force && roll >= CHANCE)) return null;
  const w = tanzFenster(phrases, barMs, BARS, busy, { wo: "nur-refrain" });
  // wer links steht, bleibt links
  const x = (id: string) => w!.davor.positions[id]?.[0] ?? 0;
  return w && { startMs: w.startMs, endMs: w.endMs, reihe: [...ids].sort((a, b) => x(a) - x(b)) };
}

type MitArmInArm = Zeitmass & { arminarm?: ArmInArm };

/** zur Songzeit t: wie weit alle in der Reihe stehen, wie weit die Arme liegen (je 0..1), Zeit im Clip (s) und Plätze; null außerhalb */
export function armInArmAt(
  c: MitArmInArm,
  songMs: number,
): { platz: number; tanz: number; zeit: number; plaetze: Record<string, Vec2> } | null {
  const k = c.arminarm;
  const t = tanzZeit(k, c, songMs);
  if (!k || t === null) return null;
  const n = k.reihe.length;
  return {
    platz: easeInOut(tanzRand(k, t, c.barMs)),
    tanz: easeInOut(tanzRand(k, t, c.beatMs)),
    zeit: (Math.max(0, (t - k.startMs) / c.beatMs) % CLIP_BEATS) / 2,
    plaetze: Object.fromEntries(k.reihe.map((id, i) => [id, [(i - (n - 1) / 2) * ABSTAND, REIHE_Z] as Vec2])),
  };
}

export function armInArmPlaetze(c: MitArmInArm, t: number, base: Record<string, Vec2>): Record<string, Vec2> {
  const s = armInArmAt(c, t);
  if (!s) return base;
  const out = { ...base };
  for (const [id, ort] of Object.entries(s.plaetze)) if (base[id]) out[id] = lerp2(base[id], ort, s.platz);
  return out;
}

/** alle schauen zum Publikum */
export function armInArmBlick(c: MitArmInArm, id: string, t: number, sonst: number): number {
  const s = armInArmAt(c, t);
  return s?.plaetze[id] ? sonst + kurz(-sonst) * s.platz : sonst;
}

/** Kamera: über die Köpfe der schunkelnden Menge, nah auf die Reihe, von der Bühne in die Menge, zuletzt alle zusammen */
export function armInArmShotAt(c: MitArmInArm, t: number): "ueberkopf" | "halbnah" | "publikum" | null {
  const k = c.arminarm;
  if (!k || t < k.startMs || t >= k.endMs) return null;
  const bars = (t - k.startMs) / c.barMs;
  return bars < 2 ? "ueberkopf" : bars < 4 ? "halbnah" : bars < 6 ? "publikum" : "ueberkopf";
}
