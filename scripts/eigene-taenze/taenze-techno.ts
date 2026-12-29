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
 * Techno: Rave-Stampfen (der Grundschritt der Tanzfläche), Hände in die Luft (Drop), Hakken (Hard Techno, Schranz, Gabber) und
 * Rave-Wiegen für ruhige Stellen und den Breakdown. Gebaut wie die übrigen in taenze.ts.
 */
const N = 8;
/** gestrecktes Bein (m): beim Kick schwingt es im Bogen um die Hüfte */
const BEIN = 0.8;
/** 1 in der zweiten Hälfte des Tanzes, weich hinein und hinaus */
const zweiteHaelfte = (b: number) => weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));

/** Rave-Stampfen: jeder Schlag ein Tritt – vier am Platz, dann nach rechts hinüber und wieder zurück */
export const RAVE: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.18, z: 0.04 },
  { at: 1, fuss: "Left", x: 0.18, z: 0.04 },
  { at: 2, fuss: "Right", x: -0.18, z: -0.04 },
  { at: 3, fuss: "Left", x: 0.18, z: -0.04 },
  { at: 4, fuss: "Right", x: -0.42, z: 0.06 },
  { at: 5, fuss: "Left", x: -0.06, z: 0.02 },
  { at: 6, fuss: "Right", x: -0.4, z: -0.04 },
  { at: 7, fuss: "Left", x: 0.18, z: 0 },
];
/** Rave-Stampfen: Knie hoch, Fuß in den Boden, die Unterarme hacken dagegen; in der zweiten Hälfte steht ein Arm gestreckt in der Luft */
export function rave(b: number): Pose {
  const dauer = 0.78;
  const k = gewicht(RAVE, b, N, dauer, 0.45);
  const last = lastVon(RAVE, b, N, dauer);
  const wucht = stoss(abstand(b, Math.round(b), N), 0.12, 0.5);
  const oben = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(RAVE, s, b, N, dauer);
    return { x: o.x, z: o.z + 0.14 * o.luft, y: 0.32 * o.luft, spitze: 0.4 * o.luft, aus: 0.2 };
  };
  const arm = (v: number): Hand => {
    // die Hand gegenüber dem Tritt schlägt nach unten (last < 0: rechts trägt, also links)
    const runter = klemm(0.5 - 0.62 * v * last);
    const hacken: Hand = {
      raum: "brust",
      ort: [v * misch(0.25, 0.2, runter), misch(0.14, -0.2, runter), misch(0.32, 0.4, runter)],
      ellbogen: [v * 0.8, -0.6, -0.5],
    };
    if (v > 0) return hacken;
    const hoch: Hand = { raum: "brust", ort: [-0.27, 0.78 - 0.12 * wucht, 0.24 + 0.06 * wucht], ellbogen: [-1, -0.3, 0.05] };
    return imBogen(mischHand(hacken, hoch, oben), -1, oben, 0.16);
  };
  return {
    huefte: {
      x: 0.85 * k.x + 0.03 * last,
      y: 0.905 - 0.055 * wucht,
      z: 0.6 * k.z - 0.04,
      neigung: [0.1 + 0.05 * wucht, 0.16 * last, -0.06 * last],
    },
    rumpf: [0.08 + 0.07 * wucht, -0.08 * last, 0.04 * last],
    brust: [0.05 + 0.05 * wucht - 0.08 * oben, -0.2 * last, 0.05 * last],
    hals: [-0.06 + 0.08 * wucht, 0.06 * last, 0],
    kopf: [-0.1 + 0.24 * wucht, 0.08 * last, 0.04 * last],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Hakken, je halben Schlag: so weit schwingt jedes Bein (1 = Kick nach vorn, −1 = Ferse hinten hoch, 0 = es trägt) */
const HAKKEN: Record<Seite, readonly number[]> = {
  Right: [1, 0, 0, -0.6, 1, 0, 0, -0.6, 1, 0, 0, -0.6, 0.8, 0, 0, -0.6],
  Left: [0, -0.6, 1, 0, 0, -0.6, 1, 0, 0, -0.6, 1, 0, 0, -0.6, 0.8, 0],
};
/** Hakken: die Füße kicken und treten im halben Schlag, die Hüfte dreht mit; oben hacken die Fäuste – erst gegenläufig, dann quer vor der Brust */
export function hakken(b: number): Pose {
  const h = 2 * b;
  const h0 = Math.floor(h + 1e-9);
  const phase = klemm(h - h0);
  const schwung = (s: Seite) => misch(HAKKEN[s][h0 % 16]!, HAKKEN[s][(h0 + 1) % 16]!, weich((phase - 0.08) / 0.84));
  const [links, rechts] = [schwung("Left"), schwung("Right")];
  // welches Bein vorn ist (rechts +1), weich über den ganzen Schlag
  const dreh = Math.cos(Math.PI * b);
  const quer = zweiteHaelfte(b);
  const tritt = stoss(abstand(h, Math.round(h), 16), 0.15, 0.6);
  const kick = Math.max(0, links, rechts);
  // unterwegs hebt der Fuß ab, sonst schleifte er über den Boden
  const heben = (s: Seite) =>
    Math.sin(Math.PI * phase) ** 0.7 * Math.min(1, Math.abs(HAKKEN[s][(h0 + 1) % 16]! - HAKKEN[s][h0 % 16]!));
  const fuss = (s: Seite): Fuss => {
    const w = schwung(s);
    const [vor, rueck] = [Math.max(0, w), Math.max(0, -w)];
    const v = vorzeichen(s);
    return {
      // in der zweiten Hälfte kreuzt der Kick vor dem Standbein
      x: v * misch(0.11, misch(0.1, -0.06, quer), vor),
      z: -0.04 + BEIN * Math.sin(0.86 * vor) - 0.34 * rueck,
      y: BEIN * (1 - Math.cos(0.86 * vor)) + 0.24 * rueck + 0.1 * heben(s),
      spitze: -0.12 * vor + 0.9 * rueck,
      aus: 0.16,
    };
  };
  const arm = (v: number): Hand => {
    // Gegenarm zum Kick nach vorn
    const vor = v * dreh;
    const gegen: Hand = {
      raum: "brust",
      ort: [v * (0.27 - 0.07 * vor), -0.06 + 0.17 * vor, 0.27 + 0.13 * vor],
      ellbogen: [v * 0.7, -0.9, -0.25],
    };
    const hacke = Math.cos(2 * Math.PI * b);
    const flach: Hand = {
      raum: "brust",
      ort: [v * (0.12 + 0.09 * hacke), 0.05 + 0.06 * v, 0.36 + 0.04 * hacke],
      ellbogen: [v, -0.4, 0.7],
    };
    return mischHand(gegen, flach, quer);
  };
  return {
    huefte: {
      x: 0.035 * (rechts > links ? 1 : -1) * Math.abs(rechts - links) * 0.6,
      y: 0.885 - 0.03 * tritt + 0.012 * kick,
      z: -0.06,
      neigung: [0.08 - 0.05 * kick, 0.26 * dreh, 0],
    },
    rumpf: [0.12 + 0.04 * tritt, -0.14 * dreh, 0],
    brust: [0.08 + 0.04 * tritt, -0.26 * dreh, 0],
    hals: [-0.1, 0.06 * dreh, 0],
    kopf: [-0.1 + 0.1 * aufSchlag(b), 0.08 * dreh, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Rave-Wiegen: Schritt zur Seite, der andere Fuß tippt heran */
export const RAVEWIEGEN: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Right" as const, x: -0.32, z: 0 },
  { at: v + 1, fuss: "Left" as const, x: -0.12, z: 0.05 },
  { at: v + 2, fuss: "Left" as const, x: 0.32, z: 0 },
  { at: v + 3, fuss: "Right" as const, x: 0.12, z: 0.05 },
]);
/** Rave-Wiegen: der Kopf nickt nach unten, die Hände schweben vor dem Bauch; dann steigen beide Arme weit geöffnet nach oben, das Gesicht zur Decke */
export function raveWiegen(b: number): Pose {
  const dauer = 0.8;
  const k = gewicht(RAVEWIEGEN, b, N, dauer, 0.6);
  // rechts 0–1, links 2–3
  const seite = Math.cos((Math.PI * (b - 0.4)) / 2);
  const nick = aufSchlag(b);
  // steigen über zwei Schläge, stehen, sinken wieder
  const auf = weich((b - 2.6) / 2) * (1 - weich((b - 6) / 1.8));
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(RAVEWIEGEN, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.07 * o.luft, spitze: 0.3 * o.luft, aus: 0.22 };
  };
  const arm = (v: number): Hand => {
    const welle = Math.sin((Math.PI * b) / 2 + (v > 0 ? 0 : Math.PI));
    const unten: Hand = {
      raum: "brust",
      ort: [v * 0.2, -0.17 + 0.05 * welle, 0.32 + 0.03 * nick],
      ellbogen: [v * 0.9, -0.5, -0.4],
    };
    const offen: Hand = {
      raum: "brust",
      ort: [v * (0.42 + 0.03 * nick), 0.5 + 0.03 * nick, 0.2],
      ellbogen: [v, -0.5, -0.1],
    };
    return imBogen(mischHand(unten, offen, auf), v, auf, 0.14);
  };
  return {
    huefte: { x: 0.8 * k.x, y: 0.915 - 0.022 * nick, z: 0.5 * k.z - 0.02, neigung: [0.04, 0.05 * seite, 0.05 * seite] },
    rumpf: [0.05 - 0.05 * auf, -0.05 * seite, -0.05 * seite],
    brust: [0.05 + 0.03 * nick - 0.1 * auf, -0.07 * seite, -0.05 * seite],
    hals: [0.04 - 0.1 * auf, 0, 0],
    kopf: [misch(0.08 + 0.16 * nick, -0.2 + 0.06 * nick, auf), 0.06 * seite, 0.05 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Hände in die Luft: jeder Schlag ein Tritt am Platz, breit genug, dass die Hüfte mitgeht */
export const RAVEHAENDE: readonly Landung[] = [0, 2, 4, 6].flatMap((v) => [
  { at: v, fuss: "Right" as const, x: -0.2, z: v % 4 ? -0.03 : 0.04 },
  { at: v + 1, fuss: "Left" as const, x: 0.2, z: v % 4 ? -0.03 : 0.04 },
]);
/** Hände in die Luft: beide Arme bleiben oben – vier Schläge pumpen sie zur Decke, vier schwingen sie über dem Kopf hin und her */
export function raveHaende(b: number): Pose {
  const dauer = 0.78;
  const k = gewicht(RAVEHAENDE, b, N, dauer, 0.5);
  const last = lastVon(RAVEHAENDE, b, N, dauer);
  const wucht = stoss(abstand(b, Math.round(b), N), 0.12, 0.5);
  const schwingt = zweiteHaelfte(b);
  // hin und her über je zwei Schläge
  const seite = Math.sin((Math.PI * b) / 2) * schwingt;
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(RAVEHAENDE, s, b, N, dauer);
    return { x: o.x, z: o.z + 0.1 * o.luft, y: 0.2 * o.luft, spitze: 0.4 * o.luft, aus: 0.2 };
  };
  const arm = (v: number): Hand => {
    const pumpen: Hand = { raum: "brust", ort: [v * (0.3 - 0.03 * wucht), 0.6 + 0.2 * wucht, 0.2], ellbogen: [v, -0.4, 0.1] };
    const schwung: Hand = {
      raum: "brust",
      ort: [v * 0.27 + 0.17 * seite, 0.72 - 0.05 * v * seite, 0.16],
      ellbogen: [v, -0.4, 0.1],
    };
    return mischHand(pumpen, schwung, schwingt);
  };
  return {
    huefte: { x: 0.7 * k.x, y: 0.91 - 0.05 * wucht, z: 0.5 * k.z - 0.03, neigung: [0.04, 0.08 * last, -0.05 * last] },
    rumpf: [0.02 + 0.04 * wucht, -0.04 * last, 0.03 * last - 0.07 * seite],
    brust: [-0.08 + 0.03 * wucht, -0.06 * last, -0.09 * seite],
    hals: [-0.04, 0, 0.03 * seite],
    kopf: [-0.12 + 0.2 * wucht, 0.05 * last, -0.06 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
