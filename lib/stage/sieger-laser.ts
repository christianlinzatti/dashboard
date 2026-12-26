import { EXIT_BARS } from "@/lib/dance/zeit";
import { DEMO_ID, type Vote } from "@/lib/show/zugabe-abstimmung";
import type { LaserWriting } from "@/lib/stage/typen";

/** Titel des Siegers per Laser: so lange (Takte) wird geschrieben, so lange steht er, so lange (Schläge) blendet er aus */
export const VOTE_LASER_DRAW_BARS = 1;
export const VOTE_LASER_HOLD_BARS = 2;
export const VOTE_LASER_FADE_BEATS = 2;

/**
 * Sobald der Sieger feststeht, schreiben die Laser seinen Titel auf die Rückwand (wie den Namen eines Gasts): einen
 * Takt lang von links nach rechts, er steht zwei Takte und blendet über zwei Schläge aus. Nur im Song der Abstimmung
 * und nie in den Namen des Leads zum Schluss hinein – vorher blendet er aus. Die Demo (`?abstimmung=sieger`) lässt ihn
 * stehen.
 */
export function voteLaserAt(
  v: Vote | null | undefined,
  trackKey: string | undefined,
  c: { durationMs?: number; barMs: number; beatMs: number },
  t: number,
): LaserWriting | null {
  if (!v || v.winner === undefined || !v.options[v.winner]) return null;
  const fade = VOTE_LASER_FADE_BEATS * c.beatMs;
  // der Name des Leads zum Schlussakkord geht vor (laserLeadAt)
  const leadAt = c.durationMs ? c.durationMs - EXIT_BARS * c.barMs : Infinity;
  if (t >= leadAt) return null;
  const beforeLead = (leadAt - t) / fade;
  if (v.id === DEMO_ID) return { text: "sieger", draw: 1, level: Math.min(1, beforeLead) };
  if (v.trackKey !== trackKey || v.winnerAtMs === undefined) return null;
  const since = t - v.winnerAtMs;
  const drawMs = VOTE_LASER_DRAW_BARS * c.barMs;
  const holdMs = drawMs + VOTE_LASER_HOLD_BARS * c.barMs;
  if (since < 0 || since >= holdMs + fade) return null;
  return {
    text: "sieger",
    draw: Math.min(1, since / drawMs),
    level: Math.min(1, beforeLead, since < holdMs ? 1 : 1 - (since - holdMs) / fade),
  };
}
