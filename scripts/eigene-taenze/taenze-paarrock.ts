import { ROCKNROLL, rockBogen, rockWeg } from "../../lib/stage/paarrock";
import type { Rolle } from "../../lib/stage/paarfigur";
import type { Hand, Pose } from "./figur";
import { aufSchlag, mischHand } from "./hilfen";
import { MITTE, paarFuesse } from "./paarfuesse";

/**
 * Rock’n’Roll zu zweit: tief in den Knien, federnd, oben locker. Schritte und Weg stehen in lib/stage/paarrock.ts; die gefasste Hand
 * legt die Bühne zusammen (components/stage/figur/paar.ts), die andere schwingt frei.
 */
const GANG = { spur: 0.1, dauer: 0.45, spitze: 0.2 };

export function paarrock(b: number, abstand: number, rolle: Rolle): Pose {
  const { fuesse, luft, kick } = paarFuesse(ROCKNROLL, b, abstand, rolle, GANG);
  const { Left, Right } = fuesse;
  const weit = abstand > ROCKNROLL.abstand.eng;
  // Gewicht auf dem Fuß, der trägt (links +1)
  const last = luft.Right - luft.Left;
  const hoch = Math.max(kick.Left, kick.Right);
  // Kick auf der Seite der gefassten Hand +1, auf der anderen −1
  const seite = rolle * (kick.Left - kick.Right);
  const wippe = aufSchlag(b);
  const bogen = rockBogen(b);
  const weg = rockWeg(b);
  // schwingt gegen den Kick
  const schwingt = (v: 1 | -1): Hand => ({
    raum: "brust",
    ort: [v * (0.36 - 0.06 * hoch), -0.2 + 0.14 * hoch - 0.03 * wippe, 0.22 - v * rolle * 0.16 * seite],
    ellbogen: [v * 0.8, -0.6, -0.7],
  });
  const hand = (v: 1 | -1): Hand => {
    if (v === rolle) {
      const halten: Hand = weit ? schwingt(v) : { raum: "brust", ort: [v * 0.12, -0.2, 0.42], ellbogen: [v * 0.6, -1, -0.3] };
      // ohne Handfassung dreht der Partner mit der Hand vor der Brust, der andere schnippt dazu
      const drehen: Hand = !weit
        ? { raum: "brust", ort: [v * 0.2, 0.42, 0.26], ellbogen: [v, 0, 0.2] }
        : rolle > 0
          ? { raum: "brust", ort: [v * 0.34, 0.06 - 0.1 * wippe, 0.3], ellbogen: [v * 0.8, -0.8, -0.3] }
          : { raum: "brust", ort: [v * 0.14, -0.04, 0.27], ellbogen: [v, -0.7, -0.2] };
      return mischHand(halten, drehen, bogen);
    }
    // die freie Hand fliegt im Schritt zurück hinaus und hält in der Drehung das Gleichgewicht
    const hinaus: Hand = { raum: "brust", ort: [v * 0.54, 0.08, 0.14], ellbogen: [v * 0.4, -0.8, -0.5] };
    const balance: Hand = { raum: "brust", ort: [v * 0.46, -0.12, 0.2], ellbogen: [v * 0.5, -0.8, -0.5] };
    return mischHand(mischHand(schwingt(v), hinaus, weg), balance, bogen);
  };
  return {
    huefte: {
      x: 0.03 * last + MITTE * (Left.x + Right.x) * (1 - hoch),
      y: 0.88 - 0.025 * wippe * (1 - hoch) + 0.02 * hoch - 0.02 * weg,
      z: 0.01 + MITTE * (Left.z + Right.z) * (1 - hoch),
      neigung: [0.03 - 0.08 * hoch, -0.08 * last, 0.05 * last],
    },
    rumpf: [0.05 + 0.02 * hoch - 0.12 * weg, 0.05 * last + 0.06 * rolle * seite, -0.05 * last],
    brust: [0.03 + 0.04 * hoch - 0.1 * weg, 0.05 * last + 0.08 * rolle * seite, -0.03 * last],
    hals: [-0.02 + 0.06 * weg, 0, 0],
    kopf: [-0.04 + 0.08 * wippe + 0.06 * weg, 0.06 * rolle * (1 - bogen), -0.05 * last],
    fuesse,
    haende: { Left: hand(1), Right: hand(-1) },
  };
}
