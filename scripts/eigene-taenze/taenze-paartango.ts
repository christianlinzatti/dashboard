import {
  TANGO_ABSTAND,
  TANGO_SCHLAEGE,
  TANGO_SCHRITTE,
  tangoNach,
  tangoOrt,
  tangoPlatz,
  tangoTief,
} from "../../lib/stage/paartango";
import { SEITEN, vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { klemm, misch, weich } from "./hilfen";
import { MITTE } from "./taenze-paar";

/**
 * Tango zu zweit: tief und eben wie der Tango allein, die Füße schleichen. Schritte und Weg stehen in lib/stage/paartango.ts; die Hände
 * legt die Bühne zusammen (components/stage/figur/paar.ts).
 */
type Rolle = 1 | -1;
/** halbe Spurbreite (m) */
const SPUR = 0.09;
const TIEF = 0.86;
/** weiter verdreht sich ein stehender Fuß nicht gegen den Körper, dann dreht er auf dem Ballen mit (Rad) */
const BALLEN = 0.6;

const ruck = (b: number, at: number, dauer = 0.45) => weich((b - at + dauer) / dauer);
const zwischen = (b: number, von: number, bis: number) => ruck(b, von) * (1 - ruck(b, bis));

/** Ort und Richtung des Fußes nach Schritt `i` (Raum des Tanzes) */
function landung(i: number, seite: number, abstand: number, rolle: Rolle) {
  const n = TANGO_SCHRITTE.length;
  const k = TANGO_SCHRITTE[((i % n) + n) % n]!;
  const { ort, blick } = tangoPlatz(tangoNach(i), 0, abstand, rolle);
  const [x, z] = [seite * SPUR, (k.vor ?? 0) + rolle * (k.ausfall ?? 0)];
  return {
    x: ort[0] + x * Math.cos(blick) + z * Math.sin(blick),
    z: ort[1] - x * Math.sin(blick) + z * Math.cos(blick),
    blick,
  };
}

/** wo der Fuß gerade ist (Raum des Tanzes) */
function fussImRaum(b: number, s: Seite, abstand: number, rolle: Rolle) {
  const n = TANGO_SCHRITTE.length;
  // der Folgende steht spiegelbildlich: sein rechter Fuß geht mit dem linken dessen, der führt
  const eigene = rolle > 0 ? s : s === "Left" ? "Right" : "Left";
  const reihe = Array.from({ length: 3 * n }, (_, j) => j - n).filter((i) => TANGO_SCHRITTE[(i + n) % n]!.fuss === eigene);
  const wann = (i: number) => TANGO_SCHRITTE[(i + n) % n]!.at + Math.floor(i / n) * TANGO_SCHLAEGE;
  const j = reihe.findIndex((i) => wann(i) >= b - 1e-9);
  const [vorher, nachher] = [reihe[j - 1]!, reihe[j]!];
  const dauer = TANGO_SCHRITTE[(nachher + n) % n]!.langsam ? 1.15 : 0.7;
  const w = weich(1 + (b - wann(nachher)) / dauer);
  const v = vorzeichen(s);
  const [von, zu] = [landung(vorher, v, abstand, rolle), landung(nachher, v, abstand, rolle)];
  return {
    x: misch(von.x, zu.x, w),
    z: misch(von.z, zu.z, w),
    blick: misch(von.blick, zu.blick, w),
    luft: Math.sin(Math.PI * w),
  };
}

/** mit Abstand: beide Hände vorn auf Brusthöhe */
const vorn = (v: 1 | -1): Hand => ({ raum: "brust", ort: [v * 0.17, 0.04, 0.46], ellbogen: [v * 0.4, -1, 0] });

export function paartango(b: number, abstand: number, rolle: Rolle): Pose {
  const { ort, blick } = tangoOrt(b, 0, abstand, rolle);
  const [cos, sin] = [Math.cos(blick), Math.sin(blick)];
  const luft = { Left: 0, Right: 0 };
  const fuss = (s: Seite): Fuss => {
    const f = fussImRaum(b, s, abstand, rolle);
    const [x, z] = [f.x - ort[0], f.z - ort[1]];
    luft[s] = f.luft;
    const dreh = Math.max(-BALLEN, Math.min(BALLEN, f.blick - blick));
    return {
      x: x * cos - z * sin,
      z: x * sin + z * cos,
      y: 0.045 * f.luft,
      spitze: 0.28 * f.luft,
      aus: vorzeichen(s) * dreh + 0.14,
    };
  };
  const [Left, Right] = [fuss("Left"), fuss("Right")];
  const last = luft.Right - luft.Left;
  const tief = tangoTief(b);
  // kurze Arme (Chibis) hielten den Partner sonst nicht mehr
  const lehne = abstand > TANGO_ABSTAND.eng ? 0.3 * tief : tief;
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
    fuesse: { Left, Right },
    haende:
      abstand > TANGO_ABSTAND.eng
        ? { Left: vorn(1), Right: vorn(-1) }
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

/** fürs Prüfen: Füße im Raum des Tanzes, aus der fertigen Pose zurückgerechnet */
export function tangoFuesseImRaum(b: number, abstand: number, rolle: Rolle) {
  const { ort, blick } = tangoOrt(b, 0, abstand, rolle);
  const pose = paartango(b, abstand, rolle);
  return SEITEN.map((s) => {
    const f = pose.fuesse[s];
    return {
      x: ort[0] + f.x * Math.cos(blick) + f.z * Math.sin(blick),
      z: ort[1] - f.x * Math.sin(blick) + f.z * Math.cos(blick),
      y: f.y!,
    };
  });
}
