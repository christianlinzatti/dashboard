import type { Choreography } from "@/lib/dance/typen";
import type { Vote } from "@/lib/show/zugabe-abstimmung";
import type { LaserWriting } from "@/lib/stage/typen";
import { finaleLaserAt, nameAufWand } from "./abendfinale";
import { halbzeitLaeuft, halbzeitLaserAt } from "./halbzeit";
import { eroeffnungsLaserAt } from "./eroeffnung";
import { gastLaserAt } from "./gastauftritt";
import { laserTitleAt } from "./laser-figuren";
import { laserLeadAt } from "./laser-name";
import { voteLaserAt } from "./sieger-laser";

/** Steht der Name des Abends auf der LED-Wand oder läuft die Halbzeit? Dann zeichnen die Laser nichts anderes darüber. */
export const wandBelegt = (c: Pick<Choreography, "staging">, t: number) => nameAufWand(c, t) || halbzeitLaeuft(c, t);

/** Was die Laser gerade auf die Rückwand schreiben: Name des Abends, Songtitel, Gast, Sieger der Abstimmung, zum Schluss den Lead */
export function laserSchriftAt(c: Choreography, t: number, vote: Vote | null | undefined): LaserWriting | null {
  const abend = finaleLaserAt(c, t) ?? halbzeitLaserAt(c, t) ?? eroeffnungsLaserAt(c, t);
  if (abend || wandBelegt(c, t)) return abend;
  return laserTitleAt(c, t) ?? gastLaserAt(c, t) ?? voteLaserAt(vote, c.trackKey, c, t) ?? laserLeadAt(c, t);
}
