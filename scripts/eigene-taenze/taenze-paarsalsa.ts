import type { PaarFigur, Rolle } from "../../lib/stage/paarfigur";
import { BACHATA, bachataBogen, SALSA, salsaBogen } from "../../lib/stage/paarsalsa";
import type { Pose } from "./figur";
import { abstand as bis, aufSchlag, misch, weich } from "./hilfen";
import { MITTE, paarFuesse, tanzhaltung } from "./paarfuesse";

/**
 * Salsa und Bachata zu zweit: kleine Schritte, unten rollt die Hüfte über das tragende Bein, oben bleibt es ruhig. Schritte und Weg
 * stehen in lib/stage/paarsalsa.ts; die Hände legt die Bühne zusammen (components/stage/figur/paar.ts).
 */
const GANG = { spur: 0.09, dauer: 0.6, spitze: 0.18 };

/** auf welchem Bein das Gewicht ist (−1..1, links +1 bei dem, der führt); im Halten bleibt es dort */
function gewicht({ schritte, schlaege }: PaarFigur, b: number) {
  const reihe = schritte.filter((s) => !s.tipp);
  const seit = (at: number) => (((b - at + 0.35) % schlaege) + schlaege) % schlaege;
  const i = reihe.reduce((a, s, j) => (seit(s.at) < seit(reihe[a]!.at) ? j : a), 0);
  const wert = (j: number) => (reihe.at(j)!.fuss === "Left" ? 1 : -1);
  return misch(wert(i - 1), wert(i), weich(seit(reihe[i]!.at) / 0.85));
}

const latin =
  (figur: PaarFigur, bogenBei: (b: number) => number, schwung: number) =>
  (b: number, abstand: number, rolle: Rolle): Pose => {
    const { fuesse, tipp } = paarFuesse(figur, b, abstand, rolle, GANG);
    const { Left, Right } = fuesse;
    const last = rolle * gewicht(figur, b);
    // Hüfte im Tipp: schnellt auf der freien Seite hoch
    const pop = (tipp.Left - tipp.Right) * Math.max(0, 1 - Math.abs(bis(b, Math.round(b), figur.schlaege)) * 2);
    const huefte = schwung * last;
    const bogen = bogenBei(b);
    const wippe = aufSchlag(b);
    const weit = abstand > figur.abstand.eng;
    return {
      // mit Abstand sind die Schritte größer: tiefer in den Knien
      huefte: {
        x: 0.05 * huefte + MITTE * (Left.x + Right.x),
        y: (weit ? 0.85 : 0.88) - 0.012 * wippe,
        z: 0.015 + MITTE * (Left.z + Right.z),
        neigung: [0.03, -0.13 * huefte, 0.13 * huefte + 0.1 * pop],
      },
      // Schultern bleiben ruhig: der Rumpf gleicht die Hüfte aus
      rumpf: [-0.02, 0.09 * huefte, -0.11 * huefte - 0.08 * pop],
      brust: [-0.04, 0.05 * huefte, -0.04 * huefte],
      hals: [0, 0, 0],
      kopf: [-0.03 + 0.03 * wippe, 0.08 * rolle * (1 - bogen), 0.02 * huefte],
      fuesse,
      haende: tanzhaltung(rolle, weit, bogen, wippe),
    };
  };

export const paarsalsa = latin(SALSA, salsaBogen, 1);
export const paarbachata = latin(BACHATA, bachataBogen, 1.15);
