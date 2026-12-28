import { DISCOFOX, foxBogen } from "../../lib/stage/paarfox";
import type { Rolle } from "../../lib/stage/paarfigur";
import type { Pose } from "./figur";
import { aufSchlag } from "./hilfen";
import { MITTE, paarFuesse, tanzhaltung } from "./paarfuesse";

/**
 * Discofox zu zweit: Schritt, Schritt, Tipp, locker in den Knien. Schritte und Weg stehen in lib/stage/paarfox.ts; die Hände legt die
 * Bühne zusammen (components/stage/figur/paar.ts).
 */
const GANG = { spur: 0.095, dauer: 0.62, spitze: 0.12 };

export function paarfox(b: number, abstand: number, rolle: Rolle): Pose {
  const { fuesse, luft, tipp } = paarFuesse(DISCOFOX, b, abstand, rolle, GANG);
  const { Left, Right } = fuesse;
  // Gewicht auf dem Fuß, der trägt (links +1); beim Tipp schwingt die freie Hüfte
  const last = luft.Right - luft.Left + 0.8 * (tipp.Right - tipp.Left);
  const wippe = aufSchlag(b);
  const bogen = foxBogen(b);
  return {
    huefte: {
      x: 0.035 * last + MITTE * (Left.x + Right.x),
      y: 0.885 - 0.018 * wippe,
      z: 0.015 + MITTE * (Left.z + Right.z),
      neigung: [0.02, -0.07 * last, 0.06 * last],
    },
    rumpf: [-0.02, 0.04 * last, -0.05 * last],
    brust: [-0.04, 0.03 * last, -0.03 * last],
    hals: [0, 0, 0],
    // der Führende schaut der Drehung zu, sonst schauen beide sich an
    kopf: [-0.03 + 0.05 * wippe, 0.1 * rolle * (1 - bogen), -0.04 * last],
    fuesse,
    haende: tanzhaltung(rolle, abstand > DISCOFOX.abstand.eng, bogen, wippe),
  };
}
