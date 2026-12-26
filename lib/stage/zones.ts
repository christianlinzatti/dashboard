import type { Choreography } from "@/lib/dance/typen";
import { ENTRANCE_BARS } from "@/lib/dance/evaluate";
import { duellAt } from "./duell";
import { soloAt } from "@/lib/stage/musiker/schlagzeug";
import { blockIndexAt, blocksOf, finaleBlock, showArcAt, type StageZone } from "./show-arc";
import { signatureAt } from "./signature";
import { runwayAt, runwayPlanAt } from "./staging";
import { showTime, vorspannAt } from "./vorspann";

export type { StageZone };

/**
 * Aktiver Bühnenbereich zur Songzeit t (siehe StageZone): bestimmt, wo das Bild hinschaut und wer nach vorn kommt.
 * Reihenfolge: Laufsteg (der Lead ist draußen) > Publikum (Mitsingen, Lichtwelle) > Bandpodest (Solo) > ganze Bühne
 * (Finale) > Publikum im Vorspann > Rückwand (Auftritt) > Vorderbühne.
 */
export function zoneAt(c: Choreography, t: number): StageZone {
  if (runwayAt(runwayPlanAt(c.staging, t), t)) return "laufsteg";
  if (c.singAlong && t >= c.singAlong.startMs && t < c.singAlong.endMs) return "publikum";
  if (signatureAt(c.staging?.signatures, t, c.barMs)?.kind === "lichtwelle") return "publikum";
  if (soloAt(c, t) || duellAt(c, t)) return "bandpodest";
  if (showArcAt(c, t).step === "finale") return "alle";
  // Vorspann: die Show ist das wartende Publikum; danach der Auftritt an der Rückwand
  if (vorspannAt(c, t)) return "publikum";
  if (showTime(c, t) < ENTRANCE_BARS * c.barMs) return "rueckwand";
  return "vorderbuehne";
}

/** Rollen, die im Finale nach vorn kommen (Schlagzeug, Keyboard und DJ-Pult bleiben an ihren Instrumenten) */
const MOBILE_ROLES = new Set(["gitarre", "bass"]);

/**
 * Finale: die ganze Band kommt nach vorn – Gitarre und Bass treten an die Podestkante (0..1, je einen Takt hinein und
 * hinaus), die übrigen spielen mit vollem Einsatz an ihrem Platz.
 */
export function bandForwardAt(c: Choreography, t: number, role: string): number {
  const b = finaleBlock(c);
  if (!b || !MOBILE_ROLES.has(role)) return 0;
  const blocks = blocksOf(c);
  if (blocks[blockIndexAt(blocks, t)] !== b) return 0;
  return Math.max(0, Math.min(1, (t - b.startMs) / c.barMs, (b.endMs - t) / c.barMs));
}
