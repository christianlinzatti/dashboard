import { type Fuss, type Hand, type Pose, type Seite } from "./figur";
import {
  abstand,
  aufSchlag,
  gewicht,
  handFolge,
  imBogen,
  landeOrt,
  lastVon,
  mischHand,
  stoss,
  weich,
  type Landung,
} from "./hilfen";

/**
 * Tänze für Musik, die mehr erzählt als antreibt: Weihnachtslieder, Filmmusik, Musical, Marsch und Hula. Gebaut wie die übrigen in
 * taenze.ts.
 */
const N = 8;
/** gestrecktes Bein (m): beim Kick schwingt es im Bogen um die Hüfte */
const BEIN = 0.8;
/** 1 in der zweiten Hälfte des Tanzes, weich hinein und hinaus */
const zweiteHaelfte = (b: number) => weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));

/** Weihnachten: Schritt zur Seite, heran, zurück, heran */
export const WEIHNACHT: readonly Landung[] = [0, 4].flatMap((t): Landung[] => [
  { at: t, fuss: "Left", x: 0.32, z: 0 },
  { at: t + 1, fuss: "Right", x: 0.02, z: 0.02 },
  { at: t + 2, fuss: "Right", x: -0.32, z: 0 },
  { at: t + 3, fuss: "Left", x: -0.02, z: 0.02 },
]);
/** Weihnachten: wiegt von Seite zu Seite und schüttelt in beiden Händen Schlittenglocken, erst vor der Brust, dann über dem Kopf */
export function weihnacht(b: number): Pose {
  const dauer = 0.7;
  const k = gewicht(WEIHNACHT, b, N, dauer, 0.5);
  const wiegt = Math.sin((Math.PI * (b + 0.5)) / 2);
  const oben = zweiteHaelfte(b);
  const feder = aufSchlag(b);
  // die Glocken klingen in Achteln
  const glocke = Math.cos(4 * Math.PI * b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(WEIHNACHT, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.07 * o.luft, spitze: 0.3 * o.luft, aus: 0.18 };
  };
  const arm = (v: number): Hand => {
    const vorn: Hand = { raum: "brust", ort: [v * 0.2, 0.02 + 0.035 * glocke, 0.36], ellbogen: [v * 0.7, -1, -0.2] };
    const hoch: Hand = { raum: "brust", ort: [v * 0.3 - 0.06 * wiegt, 0.46 + 0.035 * glocke, 0.24], ellbogen: [v, -0.4, 0.15] };
    return imBogen(mischHand(vorn, hoch, oben), v, oben, 0.1);
  };
  return {
    huefte: { x: 0.8 * k.x, y: 0.91 - 0.025 * feder, z: 0.8 * k.z, neigung: [0.02, 0.08 * wiegt, -0.05 * wiegt] },
    rumpf: [0.02, 0.06 * wiegt, 0.02 * wiegt],
    brust: [-0.03 * oben, 0.05 * wiegt, -0.05 * wiegt],
    hals: [0, 0, 0],
    kopf: [0.04 * feder - 0.06 * oben, 0, -0.13 * wiegt],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Filmmusik: langsam in den Ausfallschritt und zurück, erst rechts, dann links */
export const DIRIGENT: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.19, z: 0.15 },
  { at: 3, fuss: "Right", x: -0.16, z: -0.03 },
  { at: 4, fuss: "Left", x: 0.19, z: 0.15 },
  { at: 7, fuss: "Left", x: 0.16, z: -0.03 },
];
/** Filmmusik: dirigiert ein großes Orchester – die rechte Hand schlägt den Vierertakt, die linke hebt die Streicher bis ganz nach oben */
export function dirigent(b: number): Pose {
  const dauer = 1;
  const k = gewicht(DIRIGENT, b, N, dauer, 0.6);
  const schwelle = weich((b - 3) / 3.2) * (1 - weich((b - 6.9) / 1.1));
  const schlag = stoss(abstand(b, 0, 4), 0.5, 0.6);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(DIRIGENT, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.055 * o.luft, spitze: 0.25 * o.luft, aus: 0.22 };
  };
  const takt = (x: number, y: number, z = 0.4): Hand => ({ raum: "brust", ort: [x, y, z], ellbogen: [-0.8, -0.8, -0.1] });
  // ab, zur Mitte, nach außen, auf – zwischen den Schlägen federt der Taktstock nach oben
  const rechts = handFolge(b % 4, 4, [
    [0, takt(-0.2, -0.14)],
    [1, takt(-0.03, -0.01)],
    [2, takt(-0.46, 0.02, 0.34)],
    [3, takt(-0.26, 0.42, 0.32)],
  ]);
  const feder = Math.abs(Math.sin(Math.PI * b)) * 0.07;
  const ruht: Hand = { raum: "brust", ort: [0.24, -0.14, 0.33], ellbogen: [0.8, -0.8, -0.2] };
  const hebt: Hand = { raum: "brust", ort: [0.42, 0.54, 0.28], ellbogen: [1, -0.5, 0] };
  return {
    huefte: { x: 0.7 * k.x, y: 0.915 - 0.02 * schlag, z: 0.7 * k.z, neigung: [0.03 + 0.03 * schlag, 0, 0] },
    rumpf: [0.03 + 0.05 * schlag - 0.05 * schwelle, 0.08 * schwelle, 0],
    brust: [0.03 + 0.06 * schlag - 0.1 * schwelle, 0.08 * schwelle, 0],
    hals: [0, 0, 0],
    kopf: [0.02 + 0.1 * schlag - 0.14 * schwelle, 0.12 * schwelle, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: {
      Left: imBogen(mischHand(ruht, hebt, schwelle), 1, schwelle, 0.14),
      Right: { ...rechts, ort: [rechts.ort[0], rechts.ort[1] + feder, rechts.ort[2]] },
    },
  };
}

/** Musical: Kick rechts, Schritt, Kick links, Schritt, dann breit hinstellen */
export const MUSICAL: readonly Landung[] = [
  { at: 1, fuss: "Right", x: -0.12, z: 0, dauer: 1.7 },
  { at: 3, fuss: "Left", x: 0.12, z: 0, dauer: 1.7 },
  { at: 4, fuss: "Right", x: -0.27, z: 0 },
  { at: 5, fuss: "Left", x: 0.27, z: 0 },
];
/** Musical: Revue – zwei hohe Kicks mit weit offenen Armen, dann breit stehen und die Arme mit zitternden Händen nach oben auffächern */
export function musical(b: number): Pose {
  const dauer = 0.72;
  const k = gewicht(MUSICAL, b, N, dauer, 0.45);
  const kick = { Right: stoss(abstand(b, 0, N), 0.65, 0.85), Left: stoss(abstand(b, 2, N), 0.65, 0.85) };
  const hoch = Math.max(kick.Left, kick.Right);
  const seite = kick.Right - kick.Left;
  const faecher = weich((b - 4.6) / 1.5) * (1 - weich((b - 7) / 0.9));
  const sammeln = stoss(abstand(b, 4.4, N), 0.8, 1);
  const zittern = Math.sin(6 * Math.PI * b) * faecher;
  const feder = aufSchlag(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(MUSICAL, s, b, N, dauer);
    const w = 1.12 * kick[s];
    return {
      x: o.x,
      z: o.z + BEIN * Math.sin(w),
      y: 0.05 * o.luft * (1 - kick[s]) + BEIN * (1 - Math.cos(w)),
      spitze: 0.2 * o.luft + 0.4 * kick[s],
      aus: 0.14,
    };
  };
  const arm = (v: number): Hand => {
    const offen: Hand = { raum: "brust", ort: [v * 0.64, 0.14 + 0.06 * hoch, 0.14], ellbogen: [v * 0.4, -1, -0.4] };
    const zu: Hand = { raum: "brust", ort: [v * 0.1, -0.12, 0.33], ellbogen: [v, -0.6, -0.1] };
    const oben: Hand = {
      raum: "brust",
      ort: [v * (0.48 + 0.02 * zittern), 0.54 + 0.02 * zittern, 0.18],
      ellbogen: [v, -0.5, 0.1],
    };
    return imBogen(mischHand(mischHand(offen, zu, sammeln), oben, faecher), v, faecher, 0.1);
  };
  return {
    huefte: { x: 0.9 * k.x, y: 0.915 - 0.02 * feder - 0.03 * sammeln, z: 0.8 * k.z - 0.03 * hoch, neigung: [-0.08 * hoch, 0, 0] },
    rumpf: [0.02 + 0.03 * hoch + 0.08 * sammeln - 0.04 * faecher, 0.05 * seite, 0],
    brust: [0.02 + 0.08 * sammeln - 0.08 * faecher, 0.05 * seite, 0],
    hals: [0, 0, 0],
    kopf: [0.1 * sammeln - 0.12 * faecher, 0.08 * seite, 0.06 * Math.sin(Math.PI * b) * faecher],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Marsch: jeder Schlag ein Schritt auf der Stelle */
export const MARSCH: readonly Landung[] = Array.from({ length: N }, (_, at) => ({
  at,
  fuss: at % 2 ? "Right" : "Left",
  x: at % 2 ? -0.09 : 0.09,
  z: 0,
}));
/** Marsch: Knie hoch, Rücken gerade, die Arme schwingen gegen die Beine; dann stößt die rechte Hand den Tambourstab in die Höhe */
export function marsch(b: number): Pose {
  const dauer = 0.95;
  const last = lastVon(MARSCH, b, N, dauer);
  const stab = zweiteHaelfte(b);
  const feder = aufSchlag(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(MARSCH, s, b, N, dauer);
    return { x: o.x, z: o.z + 0.2 * o.luft, y: 0.27 * o.luft, spitze: 0.5 * o.luft, aus: 0.08 };
  };
  const arm = (v: number): Hand => {
    // schwingt vor, wenn das andere Bein oben ist
    const vor = 0.5 + 0.5 * Math.max(-1, Math.min(1, 1.3 * v * last));
    const hinten: Hand = { raum: "brust", ort: [v * 0.3, -0.42, -0.06], ellbogen: [v * 0.5, -0.2, -1] };
    const vorn: Hand = { raum: "brust", ort: [v * 0.2, -0.04, 0.36], ellbogen: [v, -0.8, -0.2] };
    const schwingt = mischHand(hinten, vorn, vor);
    if (v > 0) return schwingt;
    const stoesst: Hand = { raum: "brust", ort: [-0.3, 0.3 + 0.2 * feder, 0.3], ellbogen: [-1, -0.6, 0.1] };
    return imBogen(mischHand(schwingt, stoesst, stab), -1, stab, 0.12);
  };
  return {
    huefte: { x: 0.035 * last, y: 0.93 - 0.02 * feder, z: 0, neigung: [0, 0.05 * last, 0] },
    rumpf: [-0.02, -0.04 * last, 0],
    brust: [-0.05, -0.05 * last, 0],
    hals: [0, 0, 0],
    kopf: [-0.05 * stab, 0, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Hula: vier kleine Schritte nach links, vier zurück (Kāholo) */
export const HULA: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.32, z: 0 },
  { at: 1, fuss: "Right", x: 0.06, z: 0 },
  { at: 2, fuss: "Left", x: 0.44, z: 0 },
  { at: 3, fuss: "Right", x: 0.2, z: 0 },
  { at: 4, fuss: "Right", x: -0.08, z: 0 },
  { at: 5, fuss: "Left", x: 0.18, z: 0 },
  { at: 6, fuss: "Right", x: -0.2, z: 0 },
  { at: 7, fuss: "Left", x: 0.04, z: 0 },
];
/** Hula: die Hüfte kreist über weichen Knien, die Arme zeigen Wellen in die Richtung, in die es geht */
export function hula(b: number): Pose {
  const dauer = 0.6;
  const k = gewicht(HULA, b, N, dauer, 0.6);
  const last = lastVon(HULA, b, N, dauer);
  // 1 = nach links, −1 = nach rechts
  const links = 2 * (weich((b + 0.6) / 1.2) - weich((b - 3.4) / 1.2) + weich((b - 7.4) / 1.2)) - 1;
  const kreis = 2 * Math.PI * (b / 2);
  const welle = (phase: number) => Math.sin(Math.PI * b + phase);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(HULA, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.045 * o.luft, spitze: 0.2 * o.luft, aus: 0.2 };
  };
  const arm = (v: number): Hand => {
    const w = (1 + v * links) / 2;
    const vorn: Hand = { raum: "brust", ort: [v * 0.06, 0.06 + 0.03 * welle(1.2), 0.34], ellbogen: [v, -0.35, 0.1] };
    const weit: Hand = { raum: "brust", ort: [v * 0.66, 0.12 + 0.07 * welle(0), 0.14], ellbogen: [v * 0.4, -1, -0.3] };
    return imBogen(mischHand(vorn, weit, w), v, w, 0.06);
  };
  return {
    huefte: {
      x: k.x + 0.05 * last,
      y: 0.87 - 0.01 * aufSchlag(b),
      z: k.z + 0.03 * Math.cos(kreis),
      neigung: [0.02 + 0.05 * Math.cos(kreis), 0.06 * last, 0.13 * last],
    },
    rumpf: [-0.01 - 0.03 * Math.cos(kreis), 0.06 * links, -0.09 * last],
    brust: [-0.02, 0.06 * links, -0.05 * last],
    hals: [0, 0.05 * links, 0],
    // der Blick folgt der Hand
    kopf: [0, 0.22 * links, -0.05 * links],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
