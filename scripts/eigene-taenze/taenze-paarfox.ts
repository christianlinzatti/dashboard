import { DISCOFOX, foxBogen } from "../../lib/stage/paarfox";
import type { Rolle } from "../../lib/stage/paarfigur";
import type { Hand, Pose } from "./figur";
import { aufSchlag, mischHand } from "./hilfen";
import { haendeVorn, MITTE, paarFuesse } from "./paarfuesse";

/**
 * Discofox zu zweit: Schritt, Schritt, Tipp, locker in den Knien. Schritte und Weg stehen in lib/stage/paarfox.ts; die Hände legt die
 * Bühne zusammen (components/stage/figur/paar.ts).
 */
const GANG = { spur: 0.095, dauer: 0.62, spitze: 0.12 };

export function paarfox(b: number, abstand: number, rolle: Rolle): Pose {
  const { fuesse, luft, tipp } = paarFuesse(DISCOFOX, b, abstand, rolle, GANG);
  const { Left, Right } = fuesse;
  const weit = abstand > DISCOFOX.abstand.eng;
  // Gewicht auf dem Fuß, der trägt (links +1); beim Tipp schwingt die freie Hüfte
  const last = luft.Right - luft.Left + 0.8 * (tipp.Right - tipp.Left);
  const wippe = aufSchlag(b);
  const bogen = foxBogen(b);
  const hand = (v: 1 | -1): Hand => {
    // die gefasste Hand: links bei dem, der führt, rechts beim Partner
    const gefasst = v === rolle;
    if (weit) {
      // zu weit für den Bogen: loslassen, der Partner dreht mit den Händen vor der Brust, der andere klatscht den Takt mit
      const frei: Hand =
        rolle > 0
          ? { raum: "brust", ort: [v * (0.05 + 0.1 * (1 - wippe)), 0.02, 0.34], ellbogen: [v, -0.6, -0.1] }
          : { raum: "brust", ort: [v * 0.12, -0.02, 0.26], ellbogen: [v, -0.7, -0.2] };
      return mischHand(haendeVorn[v > 0 ? "Left" : "Right"], frei, bogen);
    }
    const halten: Hand = gefasst
      ? { raum: "brust", ort: [v * 0.46, 0.04, 0.28], ellbogen: [v * 0.4, -1, -0.3] }
      : { raum: "brust", ort: [v * 0.16, rolle > 0 ? -0.06 : 0.08, 0.36], ellbogen: [v, -0.3, 0.1] };
    const drehen: Hand = gefasst
      ? { raum: "brust", ort: [v * 0.2, 0.42, 0.26], ellbogen: [v, 0, 0.2] }
      : { raum: "brust", ort: [v * 0.42, -0.12, 0.22], ellbogen: [v * 0.5, -0.8, -0.5] };
    return mischHand(halten, drehen, bogen);
  };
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
    haende: { Left: hand(1), Right: hand(-1) },
  };
}
