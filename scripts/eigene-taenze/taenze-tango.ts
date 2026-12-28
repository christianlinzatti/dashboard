import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { abstand, gewicht, imBogen, klemm, landeOrt, misch, mischHand, stoss, weich, type Landung } from "./hilfen";

/**
 * Tango (lib/song-context/tanzstil.ts): tief und eben, nichts federt. Schritte schleichen spät los und sitzen dann, dazwischen steht alles
 * still, und der Kopf wechselt ruckartig die Seite.
 */
const DAUER = 0.6;
const TIEF = 0.875;

/** ruckartig von 0 auf 1, fertig bei `at` */
const ruck = (b: number, at: number, dauer = 0.45) => weich((b - at + dauer) / dauer);
/** 1 zwischen `von` und `bis`, mit harten Wechseln */
const zwischen = (b: number, von: number, bis: number, dauer = 0.45) => ruck(b, von, dauer) * (1 - ruck(b, bis, dauer));
/** schleicht flach über den Boden */
const schleich = (o: { x: number; z: number; luft: number }, aus = 0.2): Fuss => ({
  x: o.x,
  z: o.z,
  y: 0.045 * o.luft,
  spitze: 0.28 * o.luft,
  aus,
});

export const TANGO_WEG = 16;
const WEG = TANGO_WEG;
/** langsam, langsam, schnell-schnell, langsam: acht Schläge vor, acht zurück */
export const TANGO: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.1, z: -0.04, dauer: 1 },
  { at: 2, fuss: "Right", x: -0.1, z: 0.2, dauer: 1.1 },
  { at: 4, fuss: "Left", x: 0.1, z: 0.32 },
  { at: 5, fuss: "Right", x: -0.32, z: 0.32 },
  { at: 7, fuss: "Left", x: -0.12, z: 0.32, dauer: 1.4 },
  { at: 8, fuss: "Left", x: 0.02, z: 0.06 },
  { at: 10, fuss: "Right", x: -0.18, z: -0.16, dauer: 1.1 },
  { at: 12, fuss: "Left", x: 0.3, z: -0.28 },
  { at: 13, fuss: "Right", x: -0.1, z: -0.28 },
  { at: 15, fuss: "Left", x: 0.1, z: -0.28, dauer: 1.4 },
];
/** Tango-Grundschritt in enger Tanzhaltung; am Ende jeder Hälfte schließt der Fuß langsam, und der Kopf wechselt die Seite */
export function tango(b: number): Pose {
  const k = gewicht(TANGO, b, WEG, DAUER, 0.45);
  // Blick: über die linke Hand, ab dem Schluss der ersten Hälfte über die rechte Schulter
  const blick = 1 - 2 * zwischen(b, 6.5, 14.5);
  const fuss = (s: Seite) => schleich(landeOrt(TANGO, s, b, WEG, DAUER));
  return {
    huefte: { x: k.x, y: TIEF, z: k.z - 0.02, neigung: [0.03, 0.12 * blick, 0] },
    rumpf: [-0.02, 0.06 * blick, 0.02],
    brust: [-0.06, 0.1 * blick, 0.03],
    hals: [0, 0.22 * blick, 0],
    kopf: [-0.05, 0.5 * blick, -0.03 * blick],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: {
      Left: { raum: "brust", ort: [0.5, 0.06, 0.28], ellbogen: [0.4, -1, -0.3] },
      Right: { raum: "brust", ort: [-0.1, -0.06, 0.36], ellbogen: [-1, -0.25, 0.1] },
    },
  };
}

const N = 8;
/** Promenade: zur Seite, kreuzen, zur Seite, schließen – und zurück */
export const PROMENADE: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.02, z: 0 },
  { at: 1, fuss: "Right", x: 0.13, z: 0.16 },
  { at: 2, fuss: "Left", x: 0.44, z: 0 },
  { at: 3, fuss: "Right", x: 0.24, z: 0 },
  { at: 4, fuss: "Right", x: -0.02, z: 0 },
  { at: 5, fuss: "Left", x: -0.13, z: 0.16 },
  { at: 6, fuss: "Right", x: -0.44, z: 0 },
  { at: 7, fuss: "Left", x: -0.24, z: 0 },
];
/** Promenade: der gestreckte Arm zeigt den Weg, der andere liegt vor der Brust; vor der Wende reißt der Kopf herum */
export function tangoPromenade(b: number): Pose {
  const k = gewicht(PROMENADE, b, N, DAUER, 0.4);
  const richtung = (spaeter: number) => 2 * zwischen((b - spaeter + 1) % N, 1, 5, 0.6) - 1;
  const [koerper, kopf] = [richtung(0), richtung(-0.35)];
  const fuss = (s: Seite) => schleich(landeOrt(PROMENADE, s, b, N, DAUER), 0.25 + 0.25 * vorzeichen(s) * koerper);
  const arm = (v: number): Hand => {
    const w = (1 + v * koerper) / 2;
    const weg: Hand = { raum: "brust", ort: [v * 0.7, 0.2, 0.24], ellbogen: [v * 0.2, -1, -0.4] };
    const brust: Hand = { raum: "brust", ort: [v * 0.04, 0.02, 0.33], ellbogen: [v, -0.25, 0] };
    return imBogen(mischHand(brust, weg, w), v, w, 0.06);
  };
  return {
    huefte: { x: k.x, y: TIEF - 0.01, z: k.z * 0.5 - 0.02, neigung: [0.03, 0.3 * koerper, 0.02 * koerper] },
    rumpf: [0, 0.08 * koerper, 0],
    brust: [-0.06, 0.1 * koerper, 0.03 * koerper],
    hals: [0, 0.18 * kopf, 0],
    kopf: [-0.04, 0.42 * kopf, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Ocho: vorn kreuzen, heranziehen – der Körper dreht dabei auf dem Standbein hin und her */
export const OCHO: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Left", x: -0.07, z: 0.2, dauer: 0.85 },
  { at: v + 1, fuss: "Right", x: -0.2, z: 0.03, dauer: 0.85 },
  { at: v + 2, fuss: "Right", x: 0.07, z: 0.2, dauer: 0.85 },
  { at: v + 3, fuss: "Left", x: 0.2, z: 0.03, dauer: 0.85 },
]);
/** Achter: die Hüfte dreht unter dem ruhigen Oberkörper, der den Blick nach vorn hält; die Arme bleiben rund */
export function tangoOcho(b: number): Pose {
  const k = gewicht(OCHO, b, N, DAUER, 0.5);
  // rechts herum beim Kreuzen mit links (Schlag 0), links herum auf Schlag 2
  const dreh = -Math.cos((Math.PI * b) / 2);
  const fuss = (s: Seite) => schleich(landeOrt(OCHO, s, b, N, DAUER), 0.2 + 0.4 * vorzeichen(s) * dreh);
  const hoch = zwischen(b, 4, 7.6, 1.2);
  // in der zweiten Hälfte streicht die rechte Hand am Kopf vorbei nach oben
  const oben: Hand = { raum: "brust", ort: [-0.2, 0.66, 0.16], ellbogen: [-1, -0.1, 0.1] };
  const rechts: Hand = { raum: "brust", ort: [-0.34, 0.02, 0.34], ellbogen: [-0.9, -0.6, -0.1] };
  return {
    huefte: { x: 0.8 * k.x, y: TIEF + 0.012 * Math.cos(Math.PI * b), z: k.z - 0.02, neigung: [0.02, 0.5 * dreh, 0.05 * dreh] },
    rumpf: [0, -0.18 * dreh, -0.03 * dreh],
    brust: [-0.05, -0.22 * dreh, -0.02 * dreh],
    hals: [0, -0.04 * dreh, 0],
    kopf: [-0.03 + 0.06 * hoch, 0.12 * dreh, 0.08 * hoch],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: {
      Left: { raum: "brust", ort: [0.44, 0.08, 0.3], ellbogen: [0.6, -0.8, -0.2] },
      Right: imBogen(mischHand(rechts, oben, hoch), -1, hoch, 0.16),
    },
  };
}

/** Corte: tiefer Ausfallschritt und Pose, zurück – dann zur anderen Seite, dazwischen zwei schnelle Schritte */
export const CORTE: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.5, z: 0.16, dauer: 0.7 },
  { at: 3, fuss: "Left", x: 0.1, z: 0, dauer: 0.9 },
  { at: 4, fuss: "Right", x: -0.5, z: 0.16, dauer: 0.7 },
  { at: 7, fuss: "Right", x: -0.1, z: 0, dauer: 0.9 },
];
/** Corte: ein Arm schießt schräg nach oben, der andere nach hinten unten; erst sitzt die Pose, dann reißt der Kopf herum */
export function tangoCorte(b: number): Pose {
  // Ausfallschritt nach links (Schläge 0–2) und nach rechts (4–6)
  const links = b < 6 ? zwischen(b, 0, 2.95, 0.7) : ruck(b, 8, 0.7);
  const rechts = zwischen(b, 4, 6.95, 0.7);
  const [seite, tief] = [links - rechts, links + rechts];
  const blick = (b < 6 ? ruck(b, 1.2) * (1 - ruck(b, 3)) : 0) - zwischen(b, 5.2, 7);
  const fuss = (s: Seite) => schleich(landeOrt(CORTE, s, b, N, DAUER), 0.3);
  const arm = (v: number): Hand => {
    const vorn = v > 0 ? links : rechts;
    const hinten = v > 0 ? rechts : links;
    const ruhe: Hand = { raum: "brust", ort: [v * 0.3, -0.08, 0.34], ellbogen: [v * 0.9, -0.6, -0.1] };
    const oben: Hand = { raum: "brust", ort: [v * 0.57, 0.62, 0.14], ellbogen: [v, -0.6, -0.1] };
    const unten: Hand = { raum: "brust", ort: [v * 0.6, -0.26, 0.02], ellbogen: [v * 0.4, -0.3, -1] };
    return imBogen(mischHand(mischHand(ruhe, unten, hinten), oben, vorn), v, vorn, 0.1);
  };
  return {
    huefte: { x: 0.35 * seite, y: TIEF - 0.11 * tief, z: 0.1 * tief - 0.02, neigung: [0.02, 0.18 * seite, 0.02 * seite] },
    rumpf: [-0.04 * tief, 0.05 * seite, 0.06 * seite],
    brust: [-0.08 * tief, 0.1 * seite, 0.07 * seite],
    hals: [0, 0.2 * blick, 0],
    kopf: [-0.06 * tief, 0.5 * blick, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Boleo: auf der Stelle, das freie Bein peitscht auf 2 und 6 hinten hoch */
const BOLEO: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.1, z: 0.12 },
  { at: 3.4, fuss: "Right", x: -0.13, z: -0.06, dauer: 0.5 },
  { at: 4, fuss: "Right", x: -0.1, z: 0.12, dauer: 0.5 },
  { at: 7.4, fuss: "Left", x: 0.13, z: -0.06, dauer: 0.5 },
];
/** Boleo: das Bein peitscht hinten hoch, die Hüfte dreht dagegen; ein Arm rund über dem Kopf, der andere weit zur Seite */
export function tangoBoleo(b: number): Pose {
  const k = gewicht(BOLEO, b, N, DAUER, 0.4);
  const kick = { Right: stoss(abstand(b, 2, N), 0.9, 0.85), Left: stoss(abstand(b, 6, N), 0.9, 0.85) };
  const dreh = kick.Right - kick.Left;
  // im ersten Teil ist der linke Arm oben, im zweiten der rechte
  const teil = zwischen((b + 1) % N, 1, 5, 0.9);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(BOLEO, s, b, N, DAUER);
    const h = kick[s];
    return {
      x: misch(o.x, vorzeichen(s) * 0.06, h),
      z: o.z - 0.42 * h,
      y: 0.045 * o.luft + 0.3 * h,
      spitze: 0.28 * o.luft + 1.1 * h,
      aus: 0.2,
    };
  };
  const arm = (v: number): Hand => {
    const w = klemm(v > 0 ? teil : 1 - teil);
    const oben: Hand = { raum: "brust", ort: [v * 0.16, 0.66, 0.18], ellbogen: [v, -0.1, 0.1] };
    const weit: Hand = { raum: "brust", ort: [v * 0.68, 0.12, 0.2], ellbogen: [v * 0.3, -1, -0.4] };
    return imBogen(mischHand(weit, oben, w), v, w, 0.14);
  };
  return {
    huefte: {
      x: 0.9 * k.x + 0.05 * dreh,
      y: TIEF + 0.02 * Math.abs(dreh),
      z: k.z * 0.8,
      neigung: [0.08 * Math.abs(dreh), 0.3 * dreh, 0],
    },
    rumpf: [-0.04 * Math.abs(dreh), -0.12 * dreh, 0],
    brust: [-0.08, -0.14 * dreh, 0],
    hals: [0, 0.12 * (2 * teil - 1), 0],
    kopf: [-0.05, 0.36 * (2 * teil - 1), 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
