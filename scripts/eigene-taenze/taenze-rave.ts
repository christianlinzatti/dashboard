import { type Fuss, type Hand, type Pose, type Seite } from "./figur";
import {
  abstand,
  aufSchlag,
  gewicht,
  handFolge,
  imBogen,
  klemm,
  landeOrt,
  lastVon,
  misch,
  mischHand,
  stoss,
  weich,
  type Landung,
} from "./hilfen";

/**
 * Noch mehr Techno: Running Man und T-Step (die beiden Grundschritte des Shuffle), Boxen, Clubschritt und Lichtfenster für
 * die mittleren Teile, Sprung und Propeller für den Drop, Auftauchen und eine weite Geste für den Breakdown. Die ersten vier Tänze
 * stehen in taenze-techno.ts.
 */
const N = 8;
/** 1 in der zweiten Hälfte des Tanzes, weich hinein und hinaus */
const zweiteHaelfte = (b: number) => weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));
/** +1 in der ersten Hälfte, −1 in der zweiten, dazwischen ein guter Schlag Übergang */
const hinUndHer = (b: number) => 2 * weich(0.5 + 0.8 * Math.sin((Math.PI * b) / 4)) - 1;

/** Running Man: vorn aufsetzen, nach hinten gleiten, Knie hoch – die Beine laufen, die Figur bleibt am Platz */
export function runningMan(b: number): Pose {
  const fuss = (s: Seite): Fuss => {
    // jedes Bein braucht zwei Schläge: einen gleitet es am Boden zurück, einen ist es in der Luft
    const t = (b + (s === "Right" ? 0 : 1)) % 2;
    const x = s === "Left" ? 0.1 : -0.1;
    if (t < 1) return { x, z: 0.24 - 0.48 * t, y: 0, aus: 0.08 };
    const luft = Math.sin(Math.PI * (t - 1));
    return { x, z: -0.24 + 0.48 * weich(t - 1) + 0.1 * luft, y: 0.34 * luft, spitze: 0.6 * luft * (2 - t), aus: 0.08 };
  };
  const wucht = stoss(abstand(b, Math.round(b), N), 0.15, 0.55);
  // welches Bein vorn aufsetzt (rechts +1)
  const lauf = Math.cos(Math.PI * b);
  const oben = zweiteHaelfte(b);
  const arm = (v: number): Hand => {
    const vor = v * lauf;
    const laufen: Hand = {
      raum: "brust",
      ort: [v * (0.26 - 0.05 * vor), -0.04 + 0.14 * vor, 0.27 + 0.12 * vor],
      ellbogen: [v * 0.7, -0.9, -0.3],
    };
    // Fäuste vor dem Gesicht, die im Wechsel nach oben stoßen
    const stossen: Hand = {
      raum: "brust",
      ort: [v * 0.27, 0.42 + 0.2 * vor, 0.26],
      ellbogen: [v, -0.6, 0.1],
    };
    return imBogen(mischHand(laufen, stossen, oben), v, oben, 0.12);
  };
  return {
    huefte: { x: 0, y: 0.895 - 0.035 * wucht, z: -0.02, neigung: [0.12, 0.12 * lauf, 0] },
    rumpf: [0.1 + 0.05 * wucht, -0.08 * lauf, 0],
    brust: [0.04 + 0.04 * wucht - 0.06 * oben, -0.16 * lauf, 0],
    hals: [-0.1, 0.04 * lauf, 0],
    kopf: [-0.1 + 0.16 * wucht, 0.06 * lauf, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** so weit wandert der T-Step zur Seite (m) */
const TSTEP_WEG = 0.6;
/** T-Step: ein Fuß dreht sich auf Ferse und Ballen zur Seite, der andere tippt daneben auf; vier Schläge nach rechts, vier zurück */
export function tstep(b: number): Pose {
  const rechts = b < 4;
  const [traegt, v]: [Seite, number] = rechts ? ["Right", -1] : ["Left", 1];
  const u = (b % 4) / 4;
  const weg = TSTEP_WEG * misch(u, weich(u), 0.6);
  // das Standbein wandert, das freie bleibt eine Fußlänge daneben
  const stand = v * (weg - TSTEP_WEG / 2 + 0.15);
  const auf = Math.sin(Math.PI * (b % 1)) ** 1.2;
  // am Wechsel stehen beide Füße gerade
  const mitte = Math.min(1, 4 * u, 4 * (1 - u));
  const dreh = 0.42 * Math.cos(2 * Math.PI * b) * mitte;
  const fuss = (s: Seite): Fuss =>
    s === traegt
      ? { x: stand, z: 0, y: 0, aus: 0.15 + dreh }
      : { x: stand - v * (0.3 - 0.1 * auf), z: 0.06 * auf, y: 0.3 * auf, spitze: 0.5 * auf, aus: 0.15 - dreh };
  const seite = hinUndHer(b);
  const nick = aufSchlag(b);
  const arm = (w: number): Hand => {
    // vorn = der Arm in Laufrichtung (erst rechts), der andere liegt angewinkelt vor der Brust
    const vorn = (1 - w * seite) / 2;
    const zeigt: Hand = { raum: "brust", ort: [w * 0.52, 0.2 + 0.08 * auf, 0.14], ellbogen: [w * 0.5, -1, -0.2] };
    const quer: Hand = { raum: "brust", ort: [w * 0.13, 0.02 + 0.08 * auf, 0.33], ellbogen: [w, -0.8, 0.1] };
    return imBogen(mischHand(quer, zeigt, vorn), w, vorn, 0.1);
  };
  return {
    huefte: {
      x: stand - v * (0.15 - 0.07 * mitte),
      y: 0.9 - 0.03 * nick,
      z: -0.03,
      neigung: [0.06, 0.12 * seite * (1 - auf), 0.05 * seite],
    },
    rumpf: [0.08 + 0.03 * nick, -0.06 * seite, 0.04 * seite],
    brust: [0.02 + 0.04 * nick, -0.1 * seite, 0.05 * seite],
    hals: [-0.06, -0.08 * seite, 0],
    kopf: [-0.06 + 0.12 * nick, -0.16 * seite, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Boxen: breiter Stand, auf jeden Schlag ein kleiner Tritt */
export const RAVEBOXEN: readonly Landung[] = [0, 2, 4, 6].flatMap((v) => [
  { at: v, fuss: "Left" as const, x: 0.25, z: v % 4 ? 0.02 : 0.08 },
  { at: v + 1, fuss: "Right" as const, x: -0.25, z: v % 4 ? 0.02 : 0.08 },
]);
/** Boxen: jeder Schlag eine Faust nach vorn, der ganze Oberkörper dreht hinein; in der zweiten Hälfte gehen die Schläge zur Decke */
export function raveBoxen(b: number): Pose {
  const dauer = 0.62;
  const k = gewicht(RAVEBOXEN, b, N, dauer, 0.5);
  // rechte Faust auf den geraden Schlägen: schnell hin, langsamer zurück
  const schlag = (v: number) => stoss(abstand((b + (v > 0 ? 1 : 0)) % 2, 0, 2), 0.36, 0.8);
  const [links, rechts] = [schlag(1), schlag(-1)];
  const dreh = rechts - links;
  const wucht = Math.max(links, rechts);
  const oben = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(RAVEBOXEN, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.12 * o.luft, spitze: 0.35 * o.luft, aus: 0.3 };
  };
  const arm = (v: number): Hand => {
    const w = v > 0 ? links : rechts;
    // Deckung am Kinn, von dort geradeaus; nach oben beginnt der Schlag weiter außen, sonst klappt der Unterarm um
    const kinn: Hand = { raum: "brust", ort: [v * 0.17, 0.2, 0.27], ellbogen: [v, -0.4, 0.7] };
    const vorn: Hand = { raum: "brust", ort: [v * 0.12, 0.2, 0.56], ellbogen: [v, -0.4, 0.4] };
    const schulter: Hand = { raum: "brust", ort: [v * 0.3, 0.4, 0.34], ellbogen: [v, -0.5, 0] };
    const hoch: Hand = { raum: "brust", ort: [v * 0.26, 0.76, 0.26], ellbogen: [v, -0.5, 0] };
    return mischHand(mischHand(kinn, schulter, oben), mischHand(vorn, hoch, oben), w);
  };
  return {
    huefte: { x: 0.5 * k.x, y: 0.875 - 0.035 * wucht, z: 0.5 * k.z - 0.03, neigung: [0.08, 0.16 * dreh, 0] },
    rumpf: [0.1 - 0.04 * oben, 0.12 * dreh, 0],
    brust: [0.08 - 0.12 * oben, 0.26 * dreh, 0],
    hals: [-0.08, -0.16 * dreh, 0],
    kopf: [-0.08 + 0.1 * wucht - 0.08 * oben, -0.2 * dreh, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Clubschritt: drei Schritte vor, tippen, drei zurück, tippen */
export const CLUBSCHRITT: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.12, z: 0.06 },
  { at: 1, fuss: "Left", x: 0.12, z: 0.24 },
  { at: 2, fuss: "Right", x: -0.12, z: 0.34 },
  { at: 3, fuss: "Left", x: 0.16, z: 0.3 },
  { at: 4, fuss: "Left", x: 0.12, z: 0.1 },
  { at: 5, fuss: "Right", x: -0.12, z: -0.06 },
  { at: 6, fuss: "Left", x: 0.12, z: -0.16 },
  { at: 7, fuss: "Right", x: -0.16, z: -0.12 },
];
/** Clubschritt: lässig vor und zurück, die Schultern drehen gegen die Schritte, die Unterarme schwingen locker mit, der Kopf nickt */
export function clubschritt(b: number): Pose {
  const dauer = 0.7;
  const k = gewicht(CLUBSCHRITT, b, N, dauer, 0.55);
  const last = lastVon(CLUBSCHRITT, b, N, dauer);
  const nick = aufSchlag(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(CLUBSCHRITT, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.09 * o.luft, spitze: 0.3 * o.luft, aus: 0.18 };
  };
  const arm = (v: number): Hand => {
    const vor = -v * last;
    return {
      raum: "brust",
      ort: [v * (0.27 - 0.05 * vor), -0.12 + 0.15 * vor + 0.03 * nick, 0.25 + 0.14 * vor],
      ellbogen: [v * 0.8, -0.7, -0.5],
    };
  };
  return {
    huefte: {
      x: 0.8 * k.x + 0.02 * last,
      y: 0.905 - 0.03 * nick,
      z: 0.9 * k.z - 0.03,
      neigung: [0.05, 0.14 * last, -0.06 * last],
    },
    rumpf: [0.06 + 0.03 * nick, -0.1 * last, 0.04 * last],
    brust: [0.04 + 0.05 * nick, -0.24 * last, 0.05 * last],
    hals: [-0.02 + 0.04 * nick, 0.1 * last, 0],
    kopf: [0.02 + 0.16 * nick, 0.12 * last, 0.04 * last],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Lichtfenster: kleine Schritte am Platz, jeder über zwei Schläge */
export const LICHTFENSTER: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.24, z: 0 },
  { at: 2, fuss: "Left", x: 0.24, z: 0.03 },
  { at: 4, fuss: "Right", x: -0.2, z: 0.05 },
  { at: 6, fuss: "Left", x: 0.2, z: 0 },
];
/** Lichtfenster: die Hände zeichnen kantige Rahmen in die Luft – eine oben, eine unten, dann beide zur Seite; auf jedem Schlag rasten sie ein */
export function lichtfenster(b: number): Pose {
  const dauer = 0.7;
  const k = gewicht(LICHTFENSTER, b, N, dauer, 0.7);
  const nick = aufSchlag(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(LICHTFENSTER, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.08 * o.luft, spitze: 0.3 * o.luft, aus: 0.2 };
  };
  const hand = (v: number, x: number, y: number, z = 0.36): Hand => ({
    raum: "brust",
    ort: [v * x, y, z],
    ellbogen: [v, -0.8, 0.3],
  });
  const arm = (v: number): Hand => {
    // die Hände wechseln die Höhe, dann öffnet und schließt sich der Rahmen
    const [hoch, tief] = [hand(v, 0.12, 0.42), hand(v, 0.12, -0.02)];
    const [eng, weit] = [hand(v, 0.12, 0.2, 0.4), hand(v, 0.42, 0.24, 0.28)];
    return handFolge(
      b,
      N,
      [
        [0, v > 0 ? hoch : tief],
        [1, v > 0 ? tief : hoch],
        [2, v > 0 ? hoch : tief],
        [3, eng],
        [4, weit],
        [5, hand(v, 0.36, 0.52, 0.26)],
        [6, hand(v, 0.22, 0.5, 0.3)],
        [7, eng],
      ],
      0.55,
    );
  };
  const seite = klemm((k.x + 0.12) / 0.24) * 2 - 1;
  return {
    huefte: { x: 0.8 * k.x, y: 0.91 - 0.03 * nick, z: 0.5 * k.z - 0.03, neigung: [0.04, 0.05 * seite, -0.05 * seite] },
    rumpf: [0.05 + 0.03 * nick, -0.04 * seite, 0.05 * seite],
    brust: [0.02 + 0.03 * nick, -0.05 * seite, 0.03 * seite],
    hals: [0, 0, 0],
    kopf: [0.02 + 0.12 * nick, 0.06 * seite, 0.05 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Weite Geste: ein Arm wandert ausgestreckt langsam über die Menge, dann der andere; die Füße bleiben stehen, der Kopf folgt der Hand */
export function weiteGeste(b: number): Pose {
  const nick = aufSchlag(b);
  // wohin die Geste zeigt: −1 links, +1 rechts; erst führt der rechte Arm hinüber, dann der linke zurück
  const ziel = -Math.cos((Math.PI * b) / 4);
  const arm = (v: number): Hand => {
    const w = 1 - weich((Math.abs(abstand(b, v > 0 ? 6 : 2, N)) - 1.5) / 1.4);
    // wie weit außen die Hand ist: sie beginnt vor der Brust und endet auf der eigenen Seite
    const aussen = (1 - v * ziel) / 2;
    const unten: Hand = { raum: "brust", ort: [v * 0.22, -0.2 + 0.02 * nick, 0.26], ellbogen: [v * 0.9, -0.5, -0.5] };
    const weit: Hand = {
      raum: "brust",
      ort: [v * misch(0.06, 0.6, aussen), 0.4 + 0.03 * nick, misch(0.56, 0.3, aussen)],
      ellbogen: [v, -0.7, 0.1],
    };
    return imBogen(mischHand(unten, weit, w), v, w, 0.1);
  };
  const wiege = Math.sin((Math.PI * b) / 2);
  return {
    huefte: { x: 0.05 * wiege, y: 0.92 - 0.016 * nick, z: -0.02, neigung: [0.03, -0.05 * ziel, -0.05 * wiege] },
    rumpf: [0.03, -0.05 * ziel, 0.05 * wiege],
    brust: [-0.04 + 0.03 * nick, -0.1 * ziel, 0.03 * wiege],
    hals: [-0.04, -0.08 * ziel, 0],
    kopf: [-0.1 + 0.1 * nick, -0.18 * ziel, 0.03 * wiege],
    fuesse: { Left: { x: 0.17, z: 0.03, y: 0, aus: 0.25 }, Right: { x: -0.17, z: -0.03, y: 0, aus: 0.25 } },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Drop-Sprung: beide Füße landen auf jedem Schlag; erst flach mit Fäusten nach unten, dann hoch mit beiden Armen in der Luft */
export function raveSprung(b: number): Pose {
  const phase = b % 1;
  const hoch = zweiteHaelfte(b);
  const luft = Math.sin(Math.PI * klemm((phase - 0.18) / 0.82));
  const wucht = stoss(abstand(b, Math.round(b), N), 0.14, 0.3);
  const wiege = Math.sin((Math.PI * b) / 2) * (1 - hoch);
  const fuss = (s: Seite): Fuss => ({
    x: s === "Left" ? 0.16 : -0.16,
    z: -0.05 * luft,
    y: misch(0.13, 0.27, hoch) * luft,
    spitze: 0.6 * luft,
    aus: 0.18,
  });
  const arm = (v: number): Hand => {
    const unten: Hand = {
      raum: "brust",
      ort: [v * 0.26, 0.06 - 0.14 * wucht, 0.32],
      ellbogen: [v * 0.8, -0.7, -0.4],
    };
    const oben: Hand = { raum: "brust", ort: [v * 0.3, 0.6 + 0.16 * luft, 0.2], ellbogen: [v, -0.4, 0.1] };
    return imBogen(mischHand(unten, oben, hoch), v, hoch, 0.16);
  };
  return {
    huefte: { x: 0, y: 0.9 - 0.07 * wucht + misch(0.09, 0.17, hoch) * luft, z: -0.03, neigung: [0.08, 0.1 * wiege, 0] },
    rumpf: [0.08 + 0.08 * wucht - 0.06 * hoch, 0, 0],
    brust: [0.04 + 0.05 * wucht - 0.1 * hoch, 0.1 * wiege, 0],
    hals: [-0.06, 0, 0],
    kopf: [-0.08 + 0.2 * wucht - 0.06 * hoch, -0.08 * wiege, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Propeller: jeder Schlag ein Tritt am Platz, etwas breiter auf der Seite, auf der die Faust kreist */
export const PROPELLER: readonly Landung[] = [0, 2, 4, 6].flatMap((v) => [
  { at: v, fuss: "Right" as const, x: v < 4 ? -0.24 : -0.17, z: 0.02 },
  { at: v + 1, fuss: "Left" as const, x: v < 4 ? 0.17 : 0.24, z: 0.02 },
]);
/** Propeller: eine Faust kreist über dem Kopf, als schwänge sie ein Shirt, erst rechts, dann links; der andere Arm pumpt unten mit */
export function propeller(b: number): Pose {
  const dauer = 0.72;
  const k = gewicht(PROPELLER, b, N, dauer, 0.5);
  const last = lastVon(PROPELLER, b, N, dauer);
  const wucht = stoss(abstand(b, Math.round(b), N), 0.12, 0.5);
  const links = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(PROPELLER, s, b, N, dauer);
    return { x: o.x, z: o.z + 0.06 * o.luft, y: 0.18 * o.luft, spitze: 0.4 * o.luft, aus: 0.22 };
  };
  const arm = (v: number): Hand => {
    const oben = v > 0 ? links : 1 - links;
    const kreis = Math.PI * b;
    const dreht: Hand = {
      raum: "brust",
      ort: [v * (0.2 + 0.15 * Math.cos(kreis)), 0.72, 0.14 + 0.15 * Math.sin(kreis)],
      ellbogen: [v, -0.3, 0.1],
    };
    const pumpt: Hand = { raum: "brust", ort: [v * 0.27, -0.06 - 0.1 * wucht, 0.3], ellbogen: [v * 0.8, -0.7, -0.4] };
    return imBogen(mischHand(pumpt, dreht, oben), v, oben, 0.18);
  };
  const seite = 1 - 2 * links;
  return {
    huefte: { x: 0.7 * k.x, y: 0.9 - 0.045 * wucht, z: -0.03, neigung: [0.05, 0.08 * last, -0.05 * last] },
    rumpf: [0.05 + 0.04 * wucht, -0.05 * last, -0.05 * seite],
    brust: [0.03 * wucht - 0.03, 0.12 * seite, -0.05 * seite],
    hals: [-0.04, 0, 0],
    kopf: [-0.06 + 0.18 * wucht, -0.1 * seite, 0.04 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Auftauchen: tief in den Knien, dann wächst die Figur sechs Schläge lang nach oben, die Hände ziehen auf; der Blick folgt */
export function auftauchen(b: number): Pose {
  const auf = weich(b / 5.8) * (1 - weich((b - 6) / 2));
  const nick = aufSchlag(b);
  const wiege = Math.sin((Math.PI * b) / 2);
  const arm = (v: number): Hand => {
    const unten: Hand = { raum: "brust", ort: [v * 0.2, -0.14 + 0.03 * nick, 0.34], ellbogen: [v * 0.9, -0.6, -0.2] };
    const oben: Hand = { raum: "brust", ort: [v * (0.36 + 0.02 * nick), 0.62, 0.22], ellbogen: [v, -0.5, 0] };
    return imBogen(mischHand(unten, oben, auf), v, auf, 0.1);
  };
  return {
    huefte: {
      x: 0.05 * wiege,
      y: misch(0.76, 0.905, auf) - 0.02 * nick,
      z: misch(-0.12, -0.02, auf),
      neigung: [0.16 * (1 - auf), 0, -0.04 * wiege],
    },
    rumpf: [misch(0.24, 0, auf), 0, 0.04 * wiege],
    brust: [misch(0.16, -0.1, auf) + 0.03 * nick, 0, 0.03 * wiege],
    hals: [misch(-0.04, -0.08, auf), 0, 0],
    kopf: [misch(0.12, -0.2, auf) + 0.1 * nick, 0, 0.03 * wiege],
    fuesse: { Left: { x: 0.21, z: 0.02, y: 0, aus: 0.35 }, Right: { x: -0.21, z: -0.02, y: 0, aus: 0.35 } },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
