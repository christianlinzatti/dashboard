import type { Vec2 } from "@/lib/dance/formations";
import type { Choreography } from "@/lib/dance/plan";
import { runwayAt, runwayDistance, runwayPoint, type RunwayState } from "./staging";

/**
 * Akustik-Moment (lib/stage/akustik.ts) mit Gitarrist: hat die Band einen, kommt er mit auf die B-Bühne und spielt dort
 * neben dem Sänger. Er geht einen Schlag nach ihm los und auf dem Rückweg einen Schlag vor ihm – so laufen sie auf dem
 * Steg nicht ineinander –, seitlich versetzt; draußen steht er links hinter dem Sänger und dreht sich halb zu ihm.
 */

/** so viele Schläge geht der Gitarrist nach dem Sänger los (zurück: vor ihm) */
export const AKUSTIK_GUITAR_LAG_BEATS = 1;
/** so weit (m) geht er auf dem Steg links neben der Mitte */
export const AKUSTIK_GUITAR_SIDE = 0.4;
/** Platz auf der B-Bühne relativ zu ihrer Mitte (B_STAGE_Z) (x, z in m): links, etwas zur Hauptbühne hin */
export const AKUSTIK_GUITAR_SPOT: Vec2 = [-0.75, -0.2];
/** so weit (rad) dreht er sich draußen zum Sänger */
export const AKUSTIK_GUITAR_TURN = 0.5;

/** Gang des Gitarristen (wie `runwayAt`, um AKUSTIK_GUITAR_LAG_BEATS versetzt), null ohne Akustik-Moment */
export function akustikGuitarAt(c: Pick<Choreography, "staging" | "beatMs">, t: number): RunwayState | null {
  const a = c.staging?.akustik;
  if (!a) return null;
  const lag = AKUSTIK_GUITAR_LAG_BEATS * c.beatMs;
  return runwayAt(
    {
      outStartMs: a.outStartMs + lag,
      outEndMs: a.outEndMs + lag,
      backStartMs: a.backStartMs - lag,
      backEndMs: a.backEndMs - lag,
    },
    t,
  );
}

const smooth = (x: number, a: number, b: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Platz auf dem Weg (u = 0 am eigenen Platz, 1 auf der B-Bühne) */
export function akustikGuitarPoint(from: Vec2, u: number): Vec2 {
  const [x, z] = runwayPoint(from, u);
  // auf dem Steg links neben der Mitte, auf der B-Bühne an seinem Platz
  const side = smooth(u, 0.25, 0.4) * (1 - smooth(u, 0.85, 1));
  const spot = smooth(u, 0.85, 1);
  return [x - AKUSTIK_GUITAR_SIDE * side + AKUSTIK_GUITAR_SPOT[0] * spot, z + AKUSTIK_GUITAR_SPOT[1] * spot];
}

/** Gehen 0..1 (0 am Platz und draußen beim Spielen, 1 unterwegs) */
export const akustikGuitarWalk = (u: number) => smooth(u, 0, 0.08) * (1 - smooth(u, 0.88, 1));

/** Drehung (rotation.y): unterwegs in Gehrichtung, draußen halb zum Sänger, am eigenen Platz zum Publikum */
export function akustikGuitarTurn(from: Vec2, s: RunwayState): number {
  const e = 0.01;
  const a = akustikGuitarPoint(from, Math.max(0, s.u - e));
  const b = akustikGuitarPoint(from, Math.min(1, s.u + e));
  const back = s.phase === "zurueck" ? Math.PI : 0;
  const heading = Math.atan2(b[0] - a[0], b[1] - a[1]) + back;
  const rest = s.u > 0.5 ? AKUSTIK_GUITAR_TURN : 0;
  const w = akustikGuitarWalk(s.u);
  // kürzester Weg zwischen Ruhe- und Gehrichtung
  const d = Math.atan2(Math.sin(heading - rest), Math.cos(heading - rest));
  return rest + d * w;
}

/** Zurückgelegter Weg (m) für die Schrittfolge */
export const akustikGuitarMeters = (from: Vec2, u: number) => runwayDistance(from, u);
