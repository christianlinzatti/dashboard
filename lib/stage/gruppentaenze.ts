import type { Vec2 } from "@/lib/dance/formations";
import { ARM_CLIP, armInArmAt, armInArmBlick, armInArmPlaetze, armInArmShotAt, type ArmInArm } from "./arminarm";
import { cypherBlick, cypherClips, cypherPlaetze, cypherSchritte, cypherShotAt, type Cypher } from "./cypher";
import { tanzText, type Zeitmass } from "./gruppentanz";
import { paarAt, paarBlick, paarClips, paarPlaetze, paarShotAt, type Paartanz } from "./paartanz";
import { KREIS_CLIP, kreisAt, kreisBlick, kreisPlaetze, kreisShotAt, type Kreistanz } from "./kreistanz";
import { LINE_CLIP, lineDanceAt, lineDanceBlick, lineDancePlaetze, lineDanceShotAt, type LineDance } from "./linedance";
import { RUDER_CLIPS, rudernBlick, rudernPlaetze, rudernSchritte, rudernShotAt, type Rudern } from "./rudern";
import { POLONAISE_CLIP, polonaiseAt, polonaiseBlick, polonaisePlaetze, polonaiseShotAt, type Polonaise } from "./polonaise";

/** Die Tänze der ganzen Crew an einer Stelle: Kreistanz, Polonaise, Line Dance, Paartanz, Arm in Arm, Cypher, Rudern – je Song höchstens einer. */
type MitTanz = Zeitmass & {
  kreistanz?: Kreistanz;
  polonaise?: Polonaise;
  linedance?: LineDance;
  paartanz?: Paartanz;
  arminarm?: ArmInArm;
  cypher?: Cypher;
  rudern?: Rudern;
};

export const gruppentanzOf = (c: Omit<MitTanz, keyof Zeitmass>) =>
  c.kreistanz ?? c.polonaise ?? c.linedance ?? c.paartanz ?? c.arminarm ?? c.cypher ?? c.rudern;

/** Clips des Tanzes, den dieser Song hat (zum Vorladen) */
export const gruppentanzClips = (c: Omit<MitTanz, keyof Zeitmass>): readonly string[] =>
  c.kreistanz
    ? [KREIS_CLIP]
    : c.polonaise
      ? [POLONAISE_CLIP]
      : c.linedance
        ? [LINE_CLIP]
        : c.paartanz
          ? paarClips(c.paartanz)
          : c.arminarm
            ? [ARM_CLIP]
            : c.cypher
              ? cypherClips(c.cypher)
              : c.rudern
                ? RUDER_CLIPS
                : [];

type Schritt = { clip: string; time: number; weight: number; mirror?: true };

/** Schritte einer Figur (nach dem Weg, nicht nach dem Plan der Phrase); null, wenn sie gerade nicht mittanzt */
export function gruppentanzSchritte(c: MitTanz, id: string, t: number): Schritt[] | null {
  // im Cypher blenden Rand und Mitte ineinander, beim Rudern Zug und Sprung, sonst tanzt jeder eine Schrittfolge
  const einer = schrittOf(c, id, t);
  return einer ? [einer] : (cypherSchritte(c, id, t) ?? rudernSchritte(c, id, t));
}

function schrittOf(c: MitTanz, id: string, t: number): Schritt | null {
  const kreis = kreisAt(c, t);
  if (kreis?.tanz && c.kreistanz!.plaetze.some((p) => p.id === id))
    return { clip: KREIS_CLIP, time: kreis.zeit, weight: kreis.tanz, ...(kreis.nachRechts && { mirror: true as const }) };
  const zug = polonaiseAt(c, t);
  if (zug?.tanz && zug.schlange[id]) return { clip: POLONAISE_CLIP, time: zug.zeit, weight: zug.tanz };
  const line = lineDanceAt(c, t);
  if (line?.tanz && line.plaetze[id]) return { clip: LINE_CLIP, time: line.zeit, weight: line.tanz };
  const paar = paarAt(c, t);
  const figur = paar?.tanz && paar.figuren[id];
  if (figur) return { clip: figur.clip, time: figur.zeit, weight: paar.tanz };
  const arm = armInArmAt(c, t);
  if (arm?.tanz && arm.plaetze[id]) return { clip: ARM_CLIP, time: arm.zeit, weight: arm.tanz };
  return null;
}

export const gruppentanzPlaetze = (c: MitTanz, t: number, base: Record<string, Vec2>) =>
  rudernPlaetze(
    c,
    t,
    cypherPlaetze(
      c,
      t,
      armInArmPlaetze(c, t, paarPlaetze(c, t, lineDancePlaetze(c, t, polonaisePlaetze(c, t, kreisPlaetze(c, t, base))))),
    ),
  );

export const gruppentanzBlick = (c: MitTanz, id: string, t: number, sonst: number) =>
  rudernBlick(
    c,
    id,
    t,
    cypherBlick(
      c,
      id,
      t,
      armInArmBlick(
        c,
        id,
        t,
        paarBlick(c, id, t, lineDanceBlick(c, id, t, polonaiseBlick(c, id, t, kreisBlick(c, id, t, sonst)))),
      ),
    ),
  );

export const gruppentanzShotAt = (c: MitTanz, t: number) =>
  kreisShotAt(c, t) ??
  polonaiseShotAt(c, t) ??
  lineDanceShotAt(c, t) ??
  paarShotAt(c, t) ??
  armInArmShotAt(c, t) ??
  cypherShotAt(c, t) ??
  rudernShotAt(c, t);

/** Zeilen fürs Debug-Panel */
export const gruppentanzZeilen = (c: MitTanz, t: number): Array<[string, string]> => [
  ["Kreistanz", tanzText(c.kreistanz, c, t)],
  ["Polonaise", tanzText(c.polonaise, c, t)],
  ["Line Dance", tanzText(c.linedance, c, t)],
  ["Paartanz", tanzText(c.paartanz, c, t)],
  ["Arm in Arm", tanzText(c.arminarm, c, t)],
  ["Cypher", tanzText(c.cypher, c, t)],
  ["Rudern", tanzText(c.rudern, c, t)],
];
