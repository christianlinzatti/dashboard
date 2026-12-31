import type { Choreography } from "@/lib/dance/typen";
import type { Vote } from "@/lib/show/zugabe-abstimmung";
import type { LaserWriting } from "@/lib/stage/typen";
import { eroeffnungsLaserAt } from "./eroeffnung";
import { gastLaserAt } from "./gastauftritt";
import { laserTitleAt } from "./laser-figuren";
import { laserLeadAt } from "./laser-name";
import { voteLaserAt } from "./sieger-laser";

/** Was die Laser gerade auf die Rückwand schreiben: Name des Abends, Songtitel, Gast, Sieger der Abstimmung, zum Schluss den Lead */
export const laserSchriftAt = (c: Choreography, t: number, vote: Vote | null | undefined): LaserWriting | null =>
  eroeffnungsLaserAt(c, t) ?? laserTitleAt(c, t) ?? gastLaserAt(c, t) ?? voteLaserAt(vote, c.trackKey, c, t) ?? laserLeadAt(c, t);
