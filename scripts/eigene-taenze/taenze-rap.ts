import { type Fuss, type Hand, type Pose, type Seite } from "./figur";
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
 * Noch mehr Rap und Hip-Hop: Toprock, Shoot, Dab und Trap-Sprung für den Refrain, Cabbage Patch, Fersen-Zehen und Ansage für die
 * Strophen, Cruisen und B-Boy-Stand für ruhige Beats. Rap-Geste, Two-Step und Milly Rock stehen in taenze-rap-rock.ts.
 */
const N = 8;
/** 1 in der zweiten Hälfte des Tanzes, weich hinein und hinaus */
const zweiteHaelfte = (b: number) => weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));
/** Beide Füße fest am Boden: breiter Stand, die Knie federn */
const STAND: Record<Seite, Fuss> = {
  Left: { x: 0.25, z: 0.06, y: 0, aus: 0.4 },
  Right: { x: -0.25, z: -0.04, y: 0, aus: 0.4 },
};

/** Toprock: ein Fuß kreuzt vor den anderen und geht zurück, dann der andere */
export const TOPROCK: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Right" as const, x: 0.08, z: 0.26 },
  { at: v + 1, fuss: "Right" as const, x: -0.24, z: -0.04 },
  { at: v + 2, fuss: "Left" as const, x: -0.08, z: 0.26 },
  { at: v + 3, fuss: "Left" as const, x: 0.24, z: -0.04 },
]);
/** Toprock: der Auftakt der B-Boys – beim Kreuzen klappen die Arme vor der Brust zusammen, beim Zurückgehen fliegen sie auf */
export function toprock(b: number): Pose {
  const dauer = 0.62;
  const k = gewicht(TOPROCK, b, N, dauer, 0.5);
  const kreuz = (1 + Math.cos(Math.PI * b)) / 2;
  // welcher Fuß kreuzt: rechts −1, links +1 (die Hüfte dreht mit hinein)
  const seite = -Math.cos((Math.PI * (b - 0.2)) / 2);
  const wippe = aufSchlag(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(TOPROCK, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.15 * o.luft, spitze: 0.35 * o.luft, aus: 0.25 };
  };
  const arm = (v: number): Hand => {
    const zu: Hand = { raum: "brust", ort: [v * 0.02, 0.04 + 0.07 * v * seite, 0.35], ellbogen: [v, -0.5, 0.4] };
    const auf: Hand = { raum: "brust", ort: [v * 0.52, 0.06, 0.22], ellbogen: [v * 0.6, -0.8, -0.1] };
    return imBogen(mischHand(auf, zu, kreuz), v, kreuz, 0.06);
  };
  return {
    huefte: { x: 0.6 * k.x, y: 0.885 - 0.035 * wippe, z: 0.6 * k.z - 0.05, neigung: [0.1, -0.2 * seite * kreuz, 0.05 * seite] },
    rumpf: [0.08 + 0.05 * kreuz, 0.04 * seite, 0],
    brust: [0.02 + 0.08 * kreuz, 0.12 * seite * kreuz, 0.04 * seite],
    hals: [-0.04, 0, 0],
    kopf: [-0.08 + 0.14 * wippe, 0.06 * seite, 0.05 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Shoot: hüpft auf einem Bein, das andere schießt auf jeden Schlag nach vorn – drei Kicks rechts, landen, drei Kicks links, landen */
export function shoot(b: number): Pose {
  const dran = (s: Seite) => 1 - weich((Math.abs(abstand(b, s === "Right" ? 2 : 6, N)) - 1.4) / 0.6);
  const [links, rechts] = [dran("Left"), dran("Right")];
  const kick = aufSchlag(b);
  const phase = b % 1;
  const huepf = Math.sin(Math.PI * phase);
  const fuss = (s: Seite): Fuss => {
    const v = s === "Left" ? 1 : -1;
    const w = s === "Left" ? links : rechts;
    return {
      x: v * misch(0.1, 0.18, w),
      z: misch(-0.02, misch(-0.2, 0.5, kick), w),
      y: misch(0.07 * huepf, misch(0.24, 0.2, kick), w),
      spitze: misch(0.25 * huepf, misch(0.7, -0.1, kick), w),
      aus: 0.18,
    };
  };
  const seite = links - rechts;
  const arm = (v: number): Hand => {
    // der Arm auf der Seite des Standbeins schwingt mit nach vorn, der andere nach hinten unten
    const vor = -v * seite * (2 * kick - 1);
    return {
      raum: "brust",
      ort: [v * (0.33 - 0.07 * vor), -0.02 + 0.16 * vor, 0.24 + 0.12 * vor],
      ellbogen: [v * 0.8, -0.8, -0.4],
    };
  };
  return {
    huefte: {
      x: -0.05 * seite,
      y: 0.89 + 0.05 * huepf - 0.02 * kick,
      z: -0.05,
      neigung: [0.02 - 0.08 * kick, 0.12 * seite * kick, 0],
    },
    rumpf: [0.06 + 0.06 * kick, -0.06 * seite * kick, 0.05 * seite],
    brust: [0.04 + 0.05 * kick, -0.14 * seite * kick, 0.04 * seite],
    hals: [-0.02, 0, 0],
    kopf: [-0.04 + 0.1 * kick, 0.05 * seite, -0.06 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Dab: zwei Schritte zur Seite, heran, dann steht die Pose */
export const DAB: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.3, z: 0 },
  { at: 1, fuss: "Right", x: 0, z: 0.03 },
  { at: 2, fuss: "Left", x: 0.38, z: 0.06 },
  { at: 4, fuss: "Right", x: -0.3, z: 0 },
  { at: 5, fuss: "Left", x: 0, z: 0.03 },
  { at: 6, fuss: "Right", x: -0.38, z: 0.06 },
];
/** Dab: drei Schläge Anlauf mit lockeren Armen, auf dem vierten taucht das Gesicht in den Ellbogen – erst nach links, dann nach rechts */
export function dab(b: number): Pose {
  const dauer = 0.6;
  const k = gewicht(DAB, b, N, dauer, 0.6);
  const da = (at: number) => stoss(abstand(b, at, N), 0.6, 1.1);
  const [nachLinks, nachRechts] = [da(3), da(7)];
  const pose = Math.max(nachLinks, nachRechts);
  const seite = nachLinks - nachRechts;
  const wippe = aufSchlag(b) * (1 - pose);
  const last = lastVon(DAB, b, N, dauer);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(DAB, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.09 * o.luft, spitze: 0.3 * o.luft, aus: 0.3 };
  };
  const arm = (v: number): Hand => {
    const locker: Hand = {
      raum: "brust",
      ort: [v * 0.29, -0.12 - 0.08 * v * last, 0.28 - 0.06 * v * last],
      ellbogen: [v * 0.9, -0.5, -0.4],
    };
    // gestreckt zur eigenen Seite bzw. angewinkelt vor dem Gesicht
    const lang: Hand = { raum: "brust", ort: [v * 0.54, 0.46, 0.16], ellbogen: [v * 0.4, -1, 0] };
    const gesicht: Hand = { raum: "brust", ort: [-v * 0.16, 0.42, 0.34], ellbogen: [v, -0.1, 0.6] };
    const [eigene, andere] = v > 0 ? [nachLinks, nachRechts] : [nachRechts, nachLinks];
    return mischHand(mischHand(locker, lang, eigene), gesicht, andere);
  };
  return {
    huefte: {
      x: 0.8 * k.x,
      y: 0.89 - 0.035 * wippe - 0.05 * pose,
      z: 0.5 * k.z - 0.05,
      neigung: [0.08, 0.1 * seite, -0.05 * seite],
    },
    rumpf: [0.08 + 0.06 * pose, 0.05 * seite, -0.08 * seite],
    brust: [0.04 + 0.08 * pose, 0.08 * seite, -0.08 * seite],
    hals: [0.02 + 0.16 * pose, -0.06 * seite, 0.06 * seite],
    kopf: [-0.06 + 0.14 * wippe + 0.34 * pose, -0.18 * seite, 0.12 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Trap-Sprung: vornübergebeugt, beide Füße landen auf jedem Schlag, der Oberkörper wirft sich von Seite zu Seite; dann peitschen die Arme von oben */
export function trapSprung(b: number): Pose {
  const phase = b % 1;
  const luft = Math.sin(Math.PI * klemm((phase - 0.16) / 0.84));
  const wucht = stoss(abstand(b, Math.round(b), N), 0.16, 0.36);
  const peitsche = zweiteHaelfte(b);
  const seite = Math.cos(Math.PI * b) * (1 - 0.7 * peitsche);
  const fuss = (s: Seite): Fuss => ({
    x: s === "Left" ? 0.2 : -0.2,
    z: 0.03 * (s === "Left" ? 1 : -1) - 0.06 * luft,
    y: 0.2 * luft,
    spitze: 0.55 * luft,
    aus: 0.3,
  });
  const arm = (v: number): Hand => {
    const wurf: Hand = {
      raum: "brust",
      ort: [v * 0.31, -0.04 + 0.13 * v * seite, 0.29 + 0.08 * v * seite],
      ellbogen: [v * 0.9, -0.6, -0.4],
    };
    const oben: Hand = { raum: "brust", ort: [v * 0.32, 0.7 - 0.13 * wucht, 0.24 + 0.08 * wucht], ellbogen: [v, -0.4, 0.1] };
    return imBogen(mischHand(wurf, oben, peitsche), v, peitsche, 0.16);
  };
  return {
    huefte: { x: 0, y: 0.87 - 0.07 * wucht + 0.13 * luft, z: -0.09, neigung: [0.18, 0.12 * seite, 0] },
    rumpf: [0.16 + 0.1 * wucht - 0.08 * peitsche, 0.06 * seite, 0.04 * seite],
    brust: [0.08 + 0.08 * wucht - 0.06 * peitsche, 0.18 * seite, 0.05 * seite],
    hals: [-0.1, 0, 0],
    kopf: [-0.16 + 0.26 * wucht, -0.08 * seite, 0.06 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Cabbage Patch: kleine Schritte am Platz, jeder über zwei Schläge */
export const CABBAGE: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.27, z: 0.04 },
  { at: 2, fuss: "Right", x: -0.24, z: 0 },
  { at: 4, fuss: "Left", x: 0.22, z: 0 },
  { at: 6, fuss: "Right", x: -0.27, z: 0.04 },
];
/** Cabbage Patch: beide Fäuste rühren zusammen im Kreis vor der Brust, die Hüfte kreist dagegen; nach vier Schlägen anders herum */
export function cabbagePatch(b: number): Pose {
  const dauer = 0.6;
  const k = gewicht(CABBAGE, b, N, dauer, 0.7);
  // ein Kreis über zwei Schläge; die Richtung kehrt um, wo der Kreis vorn in der Mitte steht
  const w = b < 4 ? Math.PI * b : -Math.PI * b;
  const [sx, sz] = [Math.sin(w), Math.cos(w)];
  const wippe = aufSchlag(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(CABBAGE, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.08 * o.luft, spitze: 0.3 * o.luft, aus: 0.35 };
  };
  const arm = (v: number): Hand => ({
    raum: "brust",
    ort: [v * 0.1 + 0.17 * sx, 0.02 + 0.03 * wippe, 0.37 + 0.09 * sz],
    ellbogen: [v, -0.45, 0.25],
  });
  return {
    huefte: {
      x: 0.7 * k.x - 0.07 * sx,
      y: 0.875 - 0.03 * wippe,
      z: 0.5 * k.z - 0.06 - 0.04 * sz,
      neigung: [0.1, -0.06 * sx, 0.06 * sx],
    },
    rumpf: [0.08 + 0.05 * sz, 0.04 * sx, -0.05 * sx],
    brust: [0.04 + 0.05 * sz, 0.12 * sx, -0.05 * sx],
    hals: [-0.04, 0, 0],
    kopf: [-0.04 + 0.12 * wippe, 0.06 * sx, -0.06 * sx],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Fersen-Zehen: ein Fuß tippt mit der Ferse vorn auf, der andere dreht sich auf dem Ballen nach innen; auf jeden Schlag im Wechsel */
export function fersenZehen(b: number): Pose {
  const tipp = (s: Seite) => stoss(abstand((b + (s === "Left" ? 1 : 0)) % 2, 0, 2), 0.5, 0.5);
  const [links, rechts] = [tipp("Left"), tipp("Right")];
  const wippe = aufSchlag(b);
  const wechsel = Math.sin(Math.PI * (b % 1));
  const last = rechts - links;
  const lehnt = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const v = s === "Left" ? 1 : -1;
    const [eigen, andere] = s === "Left" ? [links, rechts] : [rechts, links];
    return {
      x: v * (0.14 + 0.05 * eigen),
      z: -0.04 + 0.26 * eigen,
      // beide lösen sich beim Wechsel nur wenig
      y: 0.05 * wechsel + 0.02 * eigen,
      spitze: -0.5 * eigen + 0.2 * wechsel,
      aus: 0.25 + 0.3 * eigen - 0.45 * andere,
    };
  };
  const arm = (v: number): Hand => ({
    raum: "brust",
    ort: [v * (0.3 + 0.04 * lehnt), -0.2 + 0.1 * v * last + 0.1 * lehnt, 0.26 + 0.06 * v * last],
    ellbogen: [v, -0.4, -0.5],
  });
  return {
    huefte: { x: 0.05 * last, y: 0.885 - 0.025 * wippe, z: -0.05, neigung: [0.05 - 0.07 * lehnt, -0.14 * last, 0.05 * last] },
    rumpf: [0.06 - 0.1 * lehnt, 0.08 * last, -0.04 * last],
    brust: [0.04 - 0.05 * lehnt, 0.16 * last, -0.06 * last],
    hals: [0.02 + 0.05 * lehnt, 0, 0],
    kopf: [0.02 + 0.12 * wippe, -0.04 * last, 0.05 * last],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Ansage: ein Schritt nach vorn an die Kante, zwei Schläge später zieht der andere Fuß nach, dann zurück */
export const ANSAGE: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.24, z: 0.26 },
  { at: 2, fuss: "Left", x: 0.26, z: 0.18 },
  { at: 4, fuss: "Right", x: -0.26, z: -0.02 },
  { at: 6, fuss: "Left", x: 0.24, z: -0.08 },
];
/** Ansage: beide Hände holen die Menge von unten nach oben – „lauter!“ –, dann drücken sie sie flach herunter, bis alle in den Knien sind */
export function ansage(b: number): Pose {
  const dauer = 0.75;
  const k = gewicht(ANSAGE, b, N, dauer, 0.7);
  const runter = zweiteHaelfte(b);
  const nick = aufSchlag(b);
  const seite = Math.sin((Math.PI * b) / 2);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(ANSAGE, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.1 * o.luft, spitze: 0.3 * o.luft, aus: 0.35 };
  };
  const arm = (v: number): Hand => {
    const holen: Hand = {
      raum: "brust",
      ort: [v * 0.44, 0.12 + 0.28 * nick, 0.3 - 0.04 * nick],
      ellbogen: [v * 0.8, -0.9, -0.1],
    };
    const druecken: Hand = { raum: "brust", ort: [v * 0.33, -0.02 - 0.14 * nick, 0.4], ellbogen: [v, -0.4, -0.2] };
    return mischHand(holen, druecken, runter);
  };
  return {
    huefte: {
      x: 0.7 * k.x + 0.03 * seite,
      y: 0.9 - 0.03 * nick - 0.1 * runter,
      z: 0.85 * k.z - 0.05 - 0.05 * runter,
      neigung: [0.08 + 0.06 * runter, 0.05 * seite, -0.03 * seite],
    },
    rumpf: [0.06 + 0.1 * runter, 0.03 * seite, 0.04 * seite],
    brust: [-0.04 * nick * (1 - runter) + 0.08 * runter, 0.05 * seite, 0.04 * seite],
    hals: [-0.06, 0, 0],
    kopf: [-0.08 - 0.06 * runter + 0.12 * nick, 0.1 * seite, 0.05 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Cruisen: weit zurückgelehnt, eine Hand liegt oben am Lenkrad und lenkt langsam hin und her, der Kopf nickt tief mit */
export function cruisen(b: number): Pose {
  const nick = aufSchlag(b - 0.05);
  const lenk = Math.sin((Math.PI * b) / 4);
  const wiege = Math.sin((Math.PI * b) / 2);
  return {
    huefte: { x: 0.06 * wiege, y: 0.85 - 0.03 * nick, z: 0.02, neigung: [-0.08, 0.05 * lenk, -0.05 * wiege] },
    rumpf: [-0.1 + 0.03 * nick, 0.06 * lenk, 0.07 * wiege],
    brust: [-0.04 + 0.04 * nick, 0.08 * lenk, 0.06 * wiege],
    hals: [0.06 + 0.1 * nick, 0, 0],
    kopf: [0.02 + 0.2 * nick, 0.1 * lenk, 0.08 * wiege],
    fuesse: STAND,
    haende: {
      // die andere Hand hängt lässig am Fenster
      Left: { raum: "brust", ort: [0.42, -0.1 + 0.02 * nick, 0.16], ellbogen: [0.9, -0.4, -0.6] },
      Right: {
        raum: "brust",
        ort: [-0.1 + 0.15 * lenk, 0.17 - 0.05 * lenk ** 2 - 0.02 * nick, 0.45],
        ellbogen: [-1, -0.6, -0.1],
      },
    },
  };
}

/** B-Boy-Stand: Arme verschränkt, der Kopf nickt, die Schultern gehen mit; zum Schluss löst sich eine Hand und zeigt in die Menge */
export function bboyStand(b: number): Pose {
  const nick = aufSchlag(b - 0.05);
  const wiege = Math.sin((Math.PI * b) / 2);
  const zeigt = stoss(abstand(b, 6, N), 0.9, 1.4);
  const verschraenkt = (v: number): Hand => ({
    raum: "brust",
    ort: [-v * 0.12, v > 0 ? 0.03 : 0.1, v > 0 ? 0.31 : 0.27],
    ellbogen: [v, -0.6, 0.3],
  });
  const vorn: Hand = { raum: "brust", ort: [-0.2, 0.24, 0.55], ellbogen: [-1, -0.6, 0.3] };
  return {
    huefte: { x: 0.05 * wiege, y: 0.9 - 0.03 * nick, z: -0.03, neigung: [0.02, 0.04 * wiege, -0.05 * wiege] },
    rumpf: [0.02 + 0.03 * nick, 0, 0.05 * wiege],
    brust: [-0.02 + 0.05 * nick, 0.14 * zeigt, 0.05 * wiege],
    hals: [0.02 + 0.1 * nick, 0, 0],
    kopf: [-0.02 + 0.2 * nick, 0.12 * wiege * (1 - zeigt) - 0.1 * zeigt, 0.05 * wiege],
    fuesse: STAND,
    haende: { Left: verschraenkt(1), Right: mischHand(verschraenkt(-1), vorn, zeigt) },
  };
}

/** Am Rand des Cyphers: tief in den Knien federn, auf Zwei und Vier klatschen, dazwischen die Hände offen vor dem Bauch */
export function cypherRand(b: number): Pose {
  const nick = aufSchlag(b);
  const wiege = Math.sin((Math.PI * b) / 2);
  const klatsch = [1, 3, 5, 7].reduce((s, at) => s + stoss(abstand(b, at, N), 0.55, 0.6), 0);
  const arm = (v: number): Hand => ({
    raum: "brust",
    ort: [v * (0.26 - 0.225 * klatsch), -0.06 + 0.16 * klatsch, 0.33 + 0.03 * klatsch],
    ellbogen: [v, -0.6, 0],
  });
  return {
    huefte: { x: 0.07 * wiege, y: 0.87 - 0.045 * nick, z: -0.06, neigung: [0.12, 0, -0.06 * wiege] },
    rumpf: [0.08 + 0.04 * nick, 0, 0.05 * wiege],
    brust: [0.04 + 0.05 * nick, 0.08 * wiege, 0.05 * wiege],
    hals: [0, 0, 0],
    kopf: [-0.06 + 0.16 * nick, 0, 0.06 * wiege],
    fuesse: { Left: { x: 0.24, z: 0.05, y: 0, aus: 0.35 }, Right: { x: -0.24, z: -0.03, y: 0, aus: 0.35 } },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** so viele Schläge gehört „Alle runter!“ insgesamt; auf `RUNTER_SPRUNG` springen alle hoch (lib/stage/pits.ts) */
export const RUNTER_SCHLAEGE = 16;
const RUNTER_SPRUNG = 12;
/** Alle runter: die flachen Hände drücken die Menge auf jeden Schlag tiefer, dann tief in der Hocke warten – und auf die Eins hoch */
export function alleRunter(b: number): Pose {
  const tief = weich((b - 0.5) / 7) * (1 - weich((b - 11.55) / 0.5));
  // Ausholen auf dem letzten Schlag, Sprung auf die Eins, danach auf jeden Schlag noch einer
  const seit = b - RUNTER_SPRUNG;
  const hoch = weich((b - 11.6) / 0.6) * (1 - weich((b - 15) / 0.9));
  const luft = seit < 0 || b > 15 ? 0 : Math.sin(Math.PI * (seit % 1)) * (seit < 1 ? 1 : 0.6);
  const druck = aufSchlag(b) * weich(b / 0.6) * (1 - weich((b - 8.2) / 0.8));
  const wippe = aufSchlag(b) * tief;
  const fuss = (v: number): Fuss => ({
    x: v * (0.2 + 0.1 * tief),
    z: 0.04 * v,
    y: 0.26 * luft,
    spitze: 0.5 * klemm(2 * luft),
    aus: 0.35 + 0.2 * tief,
    hocke: tief,
  });
  const arm = (v: number): Hand => {
    const steht: Hand = { raum: "brust", ort: [v * 0.36, -0.22, 0.3], ellbogen: [v, -0.4, -0.3] };
    const druecken: Hand = { raum: "brust", ort: [v * 0.38, 0.12 - 0.2 * druck, 0.42], ellbogen: [v, -0.3, -0.1] };
    const oben: Hand = { raum: "brust", ort: [v * 0.34, 0.6 + 0.08 * luft, 0.2], ellbogen: [v, -0.4, 0.1] };
    const ansage = weich(b / 0.9) * (1 - weich((b - 10.8) / 0.8));
    return imBogen(mischHand(mischHand(steht, druecken, ansage), oben, hoch), v, hoch, 0.16);
  };
  return {
    huefte: {
      x: 0,
      y: 0.9 - 0.36 * tief - 0.02 * wippe - 0.03 * druck + 0.2 * luft,
      z: -0.04 - 0.16 * tief,
      neigung: [0.05 + 0.25 * tief, 0, 0],
    },
    rumpf: [0.05 + 0.2 * tief + 0.05 * druck, 0, 0],
    brust: [0.04 + 0.1 * tief - 0.08 * hoch, 0, 0],
    hals: [-0.1 * tief, 0, 0],
    kopf: [-0.04 - 0.32 * tief - 0.08 * hoch + 0.1 * druck, 0, 0],
    fuesse: { Left: fuss(1), Right: fuss(-1) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
