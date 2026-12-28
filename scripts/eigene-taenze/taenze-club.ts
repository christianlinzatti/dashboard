import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import {
  abstand,
  aufSchlag,
  gewicht,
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
 * Tänze für Tanzflächen und kleine Clubs, zu denen im Katalog nichts oder nur Unpassendes lag (gezählt, docs/KONZEPT.md, „Lücken im
 * Repertoire“): Rock’n’Roll, Disco, Drum’n’Bass, Jumpstyle und ein ruhiges Wiegen für Blues und Akustik. Gebaut wie die übrigen
 * in taenze.ts.
 */
const N = 8;
/** gestrecktes Bein (m): beim Kick schwingt es im Bogen um die Hüfte */
const BEIN = 0.8;
/** 1 in der zweiten Hälfte des Tanzes, weich hinein und hinaus */
const zweiteHaelfte = (b: number) => weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));

/** Rock’n’Roll: Kick rechts, Schritt, Kick links, Schritt – dann breit hinstellen */
export const ROCKNROLL: readonly Landung[] = [
  { at: 1, fuss: "Right", x: -0.13, z: 0, dauer: 1.7 },
  { at: 3, fuss: "Left", x: 0.13, z: 0, dauer: 1.7 },
  { at: 4, fuss: "Right", x: -0.27, z: 0.06 },
  { at: 5, fuss: "Left", x: 0.25, z: -0.04 },
];
/** Rock’n’Roll: hohe Kicks mit schwingenden Armen, danach wackelt das rechte Knie auf dem Ballen und die Hand kreist hoch in die Luft */
export function rocknroll(b: number): Pose {
  const dauer = 0.72;
  const k = gewicht(ROCKNROLL, b, N, dauer, 0.45);
  const kick = { Right: stoss(abstand(b, 0, N), 0.6, 0.85), Left: stoss(abstand(b, 2, N), 0.6, 0.85) };
  const hoch = Math.max(kick.Left, kick.Right);
  const feder = aufSchlag(b);
  const steht = weich((b - 3.9) / 0.6) * (1 - weich((b - 6.7) / 0.6));
  // erst wenn beide Füße stehen, hebt sich die rechte Ferse
  const ferse = weich((b - 5) / 0.4) * (1 - weich((b - 6.7) / 0.6));
  // das Knie schlackert doppelt so schnell nach innen und außen
  const knie = Math.sin(2 * Math.PI * b) * ferse;
  const schwung = kick.Right - kick.Left;
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(ROCKNROLL, s, b, N, dauer);
    const w = 0.95 * kick[s];
    const ballen = s === "Right" ? ferse : 0;
    return {
      x: o.x,
      z: o.z + BEIN * Math.sin(w),
      y: 0.09 * o.luft * (1 - kick[s]) + BEIN * (1 - Math.cos(w)) + 0.05 * ballen,
      spitze: 0.25 * o.luft * (1 - kick[s]) + 0.15 * kick[s] + 0.4 * ballen,
      aus: 0.22 - 0.42 * ballen * knie,
    };
  };
  const arm = (v: number): Hand => {
    // die Gegenseite des Kicks schwingt nach vorn
    const vor = v * schwung;
    const laufen: Hand = {
      raum: "brust",
      ort: [v * (0.34 - 0.08 * Math.abs(vor)), -0.12 + 0.14 * vor, 0.24 + 0.2 * vor],
      ellbogen: [v * 0.7, -0.6, -0.7],
    };
    const w = Math.PI * (b - 4);
    const posen: Hand =
      v < 0
        ? { raum: "brust", ort: [-0.42 + 0.12 * Math.sin(w), 0.52 + 0.1 * Math.cos(w), 0.2], ellbogen: [-1, -0.3, 0] }
        : { raum: "brust", ort: [0.44, -0.18 - 0.04 * knie, 0.2], ellbogen: [0.8, -0.2, -0.7] };
    return imBogen(mischHand(laufen, posen, steht), v, v < 0 ? steht : 0, 0.16);
  };
  return {
    huefte: {
      x: k.x + 0.05 * steht,
      y: 0.92 - 0.035 * feder * (1 - hoch) - 0.055 * steht,
      z: k.z - 0.02,
      neigung: [0.02 - 0.08 * hoch, 0.1 * schwung + 0.18 * knie, -0.05 * steht],
    },
    rumpf: [0.04 + 0.05 * hoch, -0.08 * schwung - 0.08 * knie, 0.05 * steht],
    brust: [0.02 + 0.04 * hoch, -0.16 * schwung - 0.08 * knie, 0.04 * steht],
    hals: [-0.03, 0.06 * schwung, 0],
    kopf: [-0.04 + 0.08 * feder, 0.08 * schwung - 0.14 * steht, 0.07 * steht],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Disco: breit nach rechts stellen, später nach links */
export const DISCO: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.3, z: 0.05 },
  { at: 3, fuss: "Right", x: -0.13, z: 0 },
  { at: 4, fuss: "Left", x: 0.3, z: 0.05 },
  { at: 5, fuss: "Right", x: -0.02, z: -0.02 },
  { at: 6, fuss: "Right", x: -0.24, z: 0 },
  { at: 7, fuss: "Left", x: 0.13, z: 0 },
];
/** Disco: der Finger zeigt hoch zur Decke und hinunter zur Hüfte, der Hüftschwung geht dagegen; danach rollen die Unterarme umeinander */
export function disco(b: number): Pose {
  const dauer = 0.68;
  const k = gewicht(DISCO, b, N, dauer, 0.5);
  const rollt = zweiteHaelfte(b);
  // 1 = oben (Schlag 0 und 2), 0 = unten (1 und 3); der Finger schnellt hin und steht dann
  const zeigt = weich(0.5 + 0.85 * Math.cos(Math.PI * (b + 0.12)));
  const schwung = Math.cos(Math.PI * (b + 0.1));
  const wippe = aufSchlag(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(DISCO, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.08 * o.luft, spitze: 0.3 * o.luft, aus: 0.24 };
  };
  const arm = (v: number): Hand => {
    const w = 2 * Math.PI * b + (v < 0 ? Math.PI : 0);
    const rolle: Hand = {
      raum: "brust",
      ort: [v * 0.05, 0.02 + 0.1 * Math.cos(w), 0.35 + 0.09 * Math.sin(w)],
      // nach vorn unten: zeigte er nur zur Seite, läge er auf einer Linie mit dem Unterarm, und der schlüge um
      ellbogen: [v, -0.4, 0.7],
    };
    if (v > 0) return mischHand({ raum: "brust", ort: [0.4, -0.17, 0.05], ellbogen: [1, 0, -0.35] }, rolle, rollt);
    const bogen = 4 * zeigt * (1 - zeigt);
    const finger: Hand = {
      raum: "brust",
      ort: [misch(0.1, -0.5, zeigt), misch(-0.2, 0.62, zeigt), misch(0.3, 0.16, zeigt) + 0.14 * bogen],
      ellbogen: [-1, misch(-0.6, -0.35, zeigt), 0],
    };
    return mischHand(finger, rolle, rollt);
  };
  return {
    huefte: {
      x: k.x + 0.06 * schwung,
      y: 0.9 - 0.02 * wippe,
      z: k.z - 0.01,
      neigung: [0.02, 0.08 * schwung, -0.12 * schwung],
    },
    rumpf: [0.01, -0.05 * schwung, 0.09 * schwung],
    brust: [-0.02 - 0.05 * zeigt * (1 - rollt), 0.1 * (0.5 - zeigt) * (1 - rollt), 0.06 * schwung],
    hals: [0, 0, -0.02 * schwung],
    // schaut dem Finger nach
    kopf: [
      misch(misch(0.12, -0.2, zeigt), 0.02 + 0.05 * wippe, rollt),
      misch(misch(0.1, -0.3, zeigt), 0.1 * schwung, rollt),
      -0.04 * schwung,
    ],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Drum’n’Bass: auf jeden halben Schlag ein Schritt – Fersen vor und heran, dann Tipps zur Seite */
export const DNB: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Right", x: -0.1, z: 0.25 },
  { at: v + 0.5, fuss: "Right", x: -0.12, z: -0.02 },
  { at: v + 1, fuss: "Left", x: 0.1, z: 0.25 },
  { at: v + 1.5, fuss: "Left", x: 0.12, z: -0.02 },
  { at: v + 2, fuss: "Right", x: -0.42, z: 0.02 },
  { at: v + 2.5, fuss: "Right", x: -0.12, z: -0.02 },
  { at: v + 3, fuss: "Left", x: 0.42, z: 0.02 },
  { at: v + 3.5, fuss: "Left", x: 0.12, z: -0.02 },
]);
/** Drum’n’Bass: unten fliegen die Füße, oben bleibt er locker nach vorn gebeugt; danach federt eine Hand hoch über der Menge */
export function dnb(b: number): Pose {
  const dauer = 0.42;
  const last = lastVon(DNB, b, N, dauer);
  const feder = aufSchlag(2 * b);
  const oben = zweiteHaelfte(b);
  const nick = aufSchlag(b);
  // Fersenschritt vorn statt Tipp zur Seite
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(DNB, s, b, N, dauer);
    const ferse = stoss(abstand(b, s === "Right" ? 0 : 1, 4), 0.25, 0.25);
    return { x: o.x, z: o.z, y: 0.1 * o.luft, spitze: 0.3 * o.luft - 0.35 * ferse, aus: 0.22 };
  };
  const arm = (v: number): Hand => {
    const locker: Hand = {
      raum: "brust",
      ort: [v * 0.34, -0.12 + 0.05 * feder + 0.06 * v * last, 0.28 - 0.08 * v * last],
      ellbogen: [v * 0.8, -0.6, -0.6],
    };
    if (v > 0) return locker;
    const hoch: Hand = { raum: "brust", ort: [-0.34, 0.5 + 0.13 * nick, 0.3], ellbogen: [-1, -0.45, 0.05] };
    return imBogen(mischHand(locker, hoch, oben), -1, oben, 0.14);
  };
  return {
    huefte: { x: 0.035 * last, y: 0.885 - 0.018 * feder, z: -0.05, neigung: [0.14, 0.1 * last, -0.04 * last] },
    rumpf: [0.1 + 0.03 * nick, -0.06 * last, 0.03 * last],
    brust: [0.05 + 0.03 * nick, -0.1 * last, 0.03 * last],
    hals: [-0.1, 0, 0],
    kopf: [-0.12 + 0.12 * nick, 0.05 * last, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Jumpstyle: auf jedem Schlag gelandet – so weit schwingt jedes Bein (1 = Kick nach vorn, −1 = nach hinten, 0 = es trägt) */
const JUMP: Record<Seite, readonly number[]> = {
  Right: [1, 0, 0, -1, 1, -1, 0, 0],
  Left: [0, -1, 1, 0, 0, 0, 1, -1],
};
/** Jumpstyle: hüpft auf jeden Schlag, das freie Bein schwingt vor und zurück; in der zweiten Hälfte pumpt eine Faust */
export function jumpstyle(b: number): Pose {
  const s0 = Math.floor(b);
  const phase = b - s0;
  // kurz am Boden, dann fliegt er zum nächsten Schlag
  const flug = Math.sin(Math.PI * klemm((phase - 0.18) / 0.82)) ** 1.2;
  const landung = stoss(abstand(b, Math.round(b), N), 0.05, 0.4);
  const schwung = (s: Seite) => misch(JUMP[s][s0 % N]!, JUMP[s][(s0 + 1) % N]!, weich((phase - 0.12) / 0.88));
  const [links, rechts] = [schwung("Left"), schwung("Right")];
  const vorn = links + rechts;
  const pumpt = zweiteHaelfte(b);
  const seite = links - rechts;
  const fuss = (s: Seite): Fuss => {
    const w = schwung(s);
    const [vor, rueck] = [Math.max(0, w), Math.max(0, -w)];
    return {
      x: vorzeichen(s) * misch(0.07, 0.13, Math.abs(w)),
      z: BEIN * Math.sin(0.85 * vor) - 0.42 * rueck,
      y: 0.09 * flug + BEIN * (1 - Math.cos(0.85 * vor)) + 0.3 * rueck,
      spitze: 0.4 * flug * (1 - Math.abs(w)) + 0.1 * vor + 0.95 * rueck,
      aus: 0.15,
    };
  };
  const arm = (v: number): Hand => {
    const locker: Hand = {
      raum: "brust",
      ort: [v * (0.4 + 0.05 * flug), -0.2 + 0.08 * flug, 0.16 - 0.1 * v * seite],
      ellbogen: [v * 0.8, -0.3, -0.7],
    };
    if (v > 0) return locker;
    const faust: Hand = { raum: "brust", ort: [-0.33, 0.48 + 0.17 * (1 - flug), 0.22], ellbogen: [-1, -0.3, 0.1] };
    return imBogen(mischHand(locker, faust, pumpt), -1, pumpt, 0.16);
  };
  return {
    huefte: { x: 0, y: 0.915 - 0.05 * landung + 0.075 * flug, z: -0.02, neigung: [0.04 - 0.09 * vorn, 0.1 * seite, 0] },
    rumpf: [0.05 + 0.05 * landung + 0.03 * vorn, -0.05 * seite, 0],
    brust: [0.03 + 0.03 * landung + 0.03 * vorn, -0.08 * seite, 0],
    hals: [-0.05, 0, 0],
    kopf: [-0.05 + 0.1 * landung, 0, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Wiegen: ein Fuß geht langsam schräg vor und wieder zurück, dann der andere */
export const WIEGEN: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.23, z: 0.15 },
  { at: 3, fuss: "Left", x: 0.14, z: -0.02 },
  { at: 4, fuss: "Right", x: -0.23, z: 0.15 },
  { at: 7, fuss: "Right", x: -0.14, z: -0.02 },
];
/** Wiegen für Blues und Akustik: die Hüfte kreist langsam, eine Hand schnipst auf zwei und vier, die andere ruht am Bauch */
export function wiegen(b: number): Pose {
  const dauer = 1;
  const k = gewicht(WIEGEN, b, N, dauer, 0.6);
  // links vorn und rechts vorn im Wechsel, dazu je zwei Schläge ein Wiegen
  const seite = Math.sin((Math.PI * (b + 0.6)) / 4);
  const wiegt = Math.sin((Math.PI * (b - 0.1)) / 2);
  const schnips = stoss(abstand(b, 1, 2), 0.5, 0.35);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(WIEGEN, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.055 * o.luft, spitze: 0.25 * o.luft, aus: 0.24 };
  };
  const arm = (v: number): Hand => {
    // erst schnipst die rechte Hand, dann die linke
    const dran = weich((1 - 1.7 * v * seite) / 2);
    const bauch: Hand = { raum: "brust", ort: [v * 0.09, -0.24, 0.25], ellbogen: [v, -0.3, -0.3] };
    const schnipst: Hand = {
      raum: "brust",
      ort: [v * (0.42 - 0.03 * schnips), 0.0 + 0.09 * schnips, 0.32],
      ellbogen: [v * 0.6, -1, -0.3],
    };
    return imBogen(mischHand(bauch, schnipst, dran), v, dran, 0.08);
  };
  return {
    huefte: {
      x: 0.6 * k.x + 0.075 * wiegt,
      y: 0.915 - 0.016 * aufSchlag(b / 2),
      z: 0.6 * k.z,
      neigung: [0.02 + 0.02 * Math.cos((Math.PI * b) / 2), 0.05 * seite, -0.09 * wiegt],
    },
    rumpf: [0.02, 0.05 * seite, 0.07 * wiegt],
    brust: [0.02 - 0.03 * schnips, 0.06 * seite, 0.05 * wiegt],
    hals: [0, 0, 0],
    kopf: [0.07 - 0.07 * schnips, 0.1 * seite, 0.08 * wiegt],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
