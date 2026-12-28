import type { Rolle } from "../../lib/stage/paarfigur";
import { TANGO, tangoTief } from "../../lib/stage/paartango";
import type { Pose } from "./figur";
import { klemm, weich } from "./hilfen";
import { haendeVorn, MITTE, paarFuesse } from "./paarfuesse";

/**
 * Tango zu zweit: tief und eben wie der Tango allein, die Füße schleichen. Schritte und Weg stehen in lib/stage/paartango.ts; die Hände
 * legt die Bühne zusammen (components/stage/figur/paar.ts).
 */
const TIEF = 0.86;
const GANG = { spur: 0.09, dauer: 0.7, langsam: 1.15, spitze: 0.28 };

const ruck = (b: number, at: number, dauer = 0.45) => weich((b - at + dauer) / dauer);
const zwischen = (b: number, von: number, bis: number) => ruck(b, von) * (1 - ruck(b, bis));

export function paartango(b: number, abstand: number, rolle: Rolle): Pose {
  const { fuesse, luft } = paarFuesse(TANGO, b, abstand, rolle, GANG);
  const { Left, Right } = fuesse;
  const last = luft.Right - luft.Left;
  const tief = tangoTief(b);
  // kurze Arme (Chibis) hielten den Partner sonst nicht mehr
  const lehne = abstand > TANGO.abstand.eng ? 0.3 * tief : tief;
  // Promenade: beide schauen zur gefassten Hand; tief im Ausfallschritt reißt der Kopf herum, danach wieder zurück
  const offen = klemm(ruck(b, 14.6) + (1 - ruck(b, 6.5)));
  const zurSeite = rolle > 0 ? 1 - 2 * zwischen(b, 4, 6.5) : 2 * klemm(1 - offen + zwischen(b, 4, 6.5)) - 1;
  return {
    huefte: {
      x: 0.03 * last + MITTE * (Left.x + Right.x),
      y: TIEF - 0.12 * tief,
      z: 0.02 + 0.1 * rolle * lehne + MITTE * (Left.z + Right.z),
      neigung: [0.02, 0.22 * rolle * offen * (1 - tief), 0],
    },
    // wer folgt, legt sich im Ausfallschritt weit zurück, wer führt, beugt sich darüber
    rumpf: [-0.03 + (rolle > 0 ? 0.08 : -0.28) * lehne, 0, 0],
    brust: [-0.06 + (rolle > 0 ? 0.08 : -0.3) * lehne, -0.05 * rolle * offen, 0],
    hals: [-0.02, 0.2 * zurSeite, 0],
    kopf: [-0.05 - (rolle > 0 ? -0.1 : 0.25) * lehne, 0.48 * zurSeite, -0.03 * zurSeite],
    fuesse,
    haende:
      abstand > TANGO.abstand.eng
        ? haendeVorn
        : rolle > 0
          ? {
              Left: { raum: "brust", ort: [0.5, 0.06, 0.28], ellbogen: [0.4, -1, -0.3] },
              Right: { raum: "brust", ort: [-0.12, -0.06, 0.38], ellbogen: [-1, -0.25, 0.1] },
            }
          : {
              Left: { raum: "brust", ort: [0.16, 0.08, 0.36], ellbogen: [1, -0.4, 0.1] },
              Right: { raum: "brust", ort: [-0.5, 0.06, 0.28], ellbogen: [-0.4, -1, -0.3] },
            },
  };
}
