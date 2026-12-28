import { figurOrt, platzIm, standNach, type PaarFigur, type Rolle } from "../../lib/stage/paarfigur";
import { SEITEN, vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { misch, mischHand, stoss, weich } from "./hilfen";

/** Füße der Paarfiguren aus ihrer Schrittliste (lib/stage/paarfigur.ts) */

/** Kick: gestrecktes Bein (m), so hoch schwingt es und so weit zur Seite, am Partner vorbei (Rad) */
const KICK = { bein: 0.8, hoch: 0.92, aussen: 1.02, vor: 0.55, nach: 0.75 } as const;
/** weiter verdreht sich ein stehender Fuß nicht gegen den Körper, dann dreht er auf dem Ballen mit (Rad) */
const BALLEN = 0.6;
/** so weit folgt die Hüfte der Mitte zwischen beiden Füßen (je Fuß) – sonst reichen die Beine nicht, und der Fuß rutscht */
export const MITTE = 0.26;

const vorn = (v: 1 | -1): Hand => ({ raum: "brust", ort: [v * 0.17, 0.04, 0.46], ellbogen: [v * 0.4, -1, 0] });
/** Paare mit Abstand: beide Hände vorn auf Brusthöhe */
export const haendeVorn = { Left: vorn(1), Right: vorn(-1) };

/** Arme in Tanzhaltung (Discofox, Salsa); `bogen` 0..1: der Folgende dreht sich unter dem Arm */
export function tanzhaltung(rolle: Rolle, weit: boolean, bogen: number, wippe: number): Record<Seite, Hand> {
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
  return { Left: hand(1), Right: hand(-1) };
}

/** Ort und Richtung des Fußes nach Schritt `i` (Raum des Tanzes); `spur` ist die halbe Spurbreite mit Vorzeichen */
function landung(figur: PaarFigur, i: number, spur: number, abstand: number, rolle: Rolle) {
  const n = figur.schritte.length;
  const k = figur.schritte[((i % n) + n) % n]!;
  const { ort, blick } = platzIm(figur, standNach(figur, i), 0, abstand, rolle);
  const z = (k.vor ?? 0) + rolle * (k.ausfall ?? 0);
  return {
    x: ort[0] + spur * Math.cos(blick) + z * Math.sin(blick),
    z: ort[1] - spur * Math.sin(blick) + z * Math.cos(blick),
    blick,
    tipp: k.tipp ? 1 : 0,
  };
}

export type Gang = {
  /** halbe Spurbreite (m) */
  spur: number;
  /** so viele Schläge vorher hebt der Fuß ab, im langsamen Schritt früher */
  dauer: number;
  langsam?: number;
  /** wie weit die Spitze im Schritt nach unten zeigt (Rad) */
  spitze: number;
};

/** Füße (im Raum der Figur), wie hoch sie gerade sind, wie sehr sie nur tippen und wie weit sie kicken 0..1 */
export function paarFuesse(figur: PaarFigur, b: number, abstand: number, rolle: Rolle, gang: Gang) {
  const { schritte, schlaege } = figur;
  const n = schritte.length;
  const { ort, blick } = figurOrt(figur, b, 0, abstand, rolle);
  const [cos, sin] = [Math.cos(blick), Math.sin(blick)];
  const wann = (i: number) => schritte[(i + n) % n]!.at + Math.floor(i / n) * schlaege;
  const luft = { Left: 0, Right: 0 };
  const tipp = { Left: 0, Right: 0 };
  const kick = { Left: 0, Right: 0 };
  const fuss = (s: Seite): Fuss => {
    // der Folgende steht spiegelbildlich: sein rechter Fuß geht mit dem linken dessen, der führt
    const eigener = rolle > 0 ? s : s === "Left" ? "Right" : "Left";
    const reihe = Array.from({ length: 3 * n }, (_, j) => j - n).filter((i) => schritte[(i + n) % n]!.fuss === eigener);
    const j = reihe.findIndex((i) => wann(i) >= b - 1e-9);
    const [vorher, nachher] = [reihe[j - 1]!, reihe[j]!];
    const dauer = (schritte[(nachher + n) % n]!.langsam && gang.langsam) || gang.dauer;
    const w = weich(1 + (b - wann(nachher)) / dauer);
    const spur = vorzeichen(s) * gang.spur;
    const [von, zu] = [vorher, nachher].map((i) => landung(figur, i, spur, abstand, rolle)) as [
      ReturnType<typeof landung>,
      ReturnType<typeof landung>,
    ];
    luft[s] = Math.sin(Math.PI * w);
    tipp[s] = misch(von.tipp, zu.tipp, w);
    // einen Schlag vor dem Aufsetzen ist das Bein oben; auch gleich nach dem Aufsetzen gilt noch der Schritt davor
    kick[s] = schritte[(nachher + n) % n]!.kick ? stoss(b - wann(nachher) + 1, KICK.vor, KICK.nach) : 0;
    const schwung = KICK.hoch * kick[s];
    const weite = KICK.bein * Math.sin(schwung);
    const [x, z] = [misch(von.x, zu.x, w) - ort[0], misch(von.z, zu.z, w) - ort[1]];
    // im Kick schwingt das Bein unter der Hüfte hervor, egal wo der Fuß stand
    const unter = 1 - kick[s];
    const dreh = Math.max(-BALLEN, Math.min(BALLEN, misch(von.blick, zu.blick, w) - blick));
    return {
      x: (x * cos - z * sin) * unter + spur * kick[s] + vorzeichen(s) * Math.sin(KICK.aussen) * weite,
      z: (x * sin + z * cos) * unter + Math.cos(KICK.aussen) * weite,
      y: 0.045 * luft[s] + 0.05 * tipp[s] + KICK.bein * (1 - Math.cos(schwung)),
      spitze: gang.spitze * luft[s] + 0.35 * tipp[s] + 0.3 * kick[s],
      aus: vorzeichen(s) * dreh + 0.14 + 0.5 * kick[s],
    };
  };
  const fuesse = { Left: fuss("Left"), Right: fuss("Right") };
  return { fuesse, luft, tipp, kick };
}

/** fürs Prüfen: Füße im Raum des Tanzes, aus der fertigen Pose zurückgerechnet (dort steht ein stehender Fuß still) */
export function imRaum(figur: PaarFigur, pose: Pose, b: number, abstand: number, rolle: Rolle) {
  const { ort, blick } = figurOrt(figur, b, 0, abstand, rolle);
  return SEITEN.map((s) => {
    const f = pose.fuesse[s];
    return {
      x: ort[0] + f.x * Math.cos(blick) + f.z * Math.sin(blick),
      z: ort[1] - f.x * Math.sin(blick) + f.z * Math.cos(blick),
      y: f.y!,
    };
  });
}
