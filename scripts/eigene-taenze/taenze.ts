import { flamenco, flamencoLlamada, flamencoMarcaje, flamencoPalmas, flamencoVuelta, flamencoZapateado } from "./taenze-flamenco";
import { TANGO_WEG, tango, tangoBoleo, tangoCorte, tangoOcho, tangoPromenade } from "./taenze-tango";
import { WALZER_SCHLAEGE, walzer, walzerDrehung, walzerKlatschen, walzerSchwung, walzerWiegen } from "./taenze-walzer";
import { KREIS_CLIP, mitteweg, RUNDE, SCHRITT, seitweg, zurMitte } from "../../lib/stage/kreistanz";
import { PAAR_ABSTAND, PAAR_CLIP, PAAR_CLIP_WEIT, PAAR_ARTEN, PAAR_SCHLAEGE, type PaarArt } from "../../lib/stage/paartanz";
import type { Rolle } from "../../lib/stage/paarfigur";
import { disco, dnb, jumpstyle, rocknroll, wiegen } from "./taenze-club";
import {
  auftauchen,
  clubschritt,
  lichtfenster,
  propeller,
  raveBoxen,
  raveSprung,
  runningMan,
  tstep,
  weiteGeste,
} from "./taenze-rave";
import {
  alleRunter,
  ansage,
  bboyStand,
  cabbagePatch,
  cruisen,
  cypherRand,
  dab,
  fersenZehen,
  RUNTER_SCHLAEGE,
  shoot,
  toprock,
  trapSprung,
} from "./taenze-rap";
import { rudern } from "./taenze-rudern";
import { dachHoch, harlemShake, rogerRabbit, woah } from "./taenze-rap-refrain";
import { faeusteHoch, gitarrendreher, gitarrensprung, haemmern, kreuzSprung, seitkick } from "./taenze-refrain";
import { doppelkick, ellbogenPumpen, hackenSpitze, tekkStampfen, tekkWippen } from "./taenze-hardtekk";
import { hakken, rave, raveHaende, raveWiegen } from "./taenze-techno";
import { gothic, indie, industrial, schweben } from "./taenze-dunkel";
import { dirigent, hula, marsch, musical, weihnacht } from "./taenze-schau";
import { bhangra, country, polka, seemann, sirtaki } from "./taenze-regionen";
import { paartanz } from "./taenze-paar";
import { paarfox } from "./taenze-paarfox";
import { paarrock } from "./taenze-paarrock";
import { paarbachata, paarchacha, paarsalsa } from "./taenze-paarsalsa";
import { paartango } from "./taenze-paartango";
import { drehung, LINE_CLIP, SEITE, seitwaerts, WAND } from "../../lib/stage/linedance";
import { gang, POLONAISE_CLIP, POLONAISE_SCHLAEGE } from "../../lib/stage/polonaise";
import { vorzeichen, type Fuss, type Hand, type Neigung, type Pose, type Seite } from "./figur";
import { klemm, weich, misch, mischHand, aufSchlag, abstand, stoss, spiegel, landeOrt, type Landung } from "./hilfen";
import { afro, gospel, irisch, reggae, ska } from "./taenze-welt";
import {
  basslauf,
  guertel,
  klatschen,
  kniefall,
  luftschlagzeug,
  mikrostaender,
  moshen,
  schal,
  windmuehle,
} from "./taenze-deutschrock";
import { boxfuss, hymne, millyRock, pogo, rapGeste, twoStep } from "./taenze-rap-rock";

/**
 * Selbst gebaute Tänze für Musikrichtungen, zu denen es keine freien Aufnahmen gibt (KONZEPT Stufe 19, „Lücken im
 * Repertoire“). Zeit in Schlägen; jede Bewegung wiederholt sich nach `schlaege` ohne Naht.
 */

/**
 * Headbangen: breiter Stand, der Kopf schlägt auf jeden Schlag nach unten. Vier Schläge stützen sich beide Hände auf die
 * Oberschenkel, vier Schläge reckt sich eine Faust nach oben.
 */
function headbangen(b: number): Pose {
  const n = 8;
  const tief = aufSchlag(b, 1.3);
  // Faust oben von Schlag 4 bis 8, weich gewechselt
  const faust = weich((b - 3.4) / 0.8) * (1 - weich((b - 7.3) / 0.7));
  const seite = Math.sin((2 * Math.PI * b) / n);
  const beuge = misch(1, 0.72, faust);
  const schenkel: Hand = { raum: "welt", ort: [0.29, 0.77 - 0.03 * tief, 0.2], ellbogen: [0.8, 0.25, -0.5] };
  // die Faust geht zwischen den Schlägen hoch und stößt auf den Schlag nach vorn oben
  const oben: Hand = { raum: "welt", ort: [-0.36, 1.86 - 0.12 * tief, 0.3 + 0.12 * tief], ellbogen: [-0.8, -0.3, 0.1] };
  return {
    huefte: { x: 0.02 * seite, y: 0.87 - 0.05 * tief, z: -0.1 - 0.05 * tief, neigung: [0.14 + 0.1 * tief, 0.05 * seite, 0] },
    rumpf: [(0.16 + 0.16 * tief) * beuge, 0, 0],
    brust: [(0.14 + 0.16 * tief) * beuge, 0.12 * faust, 0],
    hals: [-0.22 + 0.62 * tief, 0, 0.06 * seite],
    kopf: [-0.2 + 0.6 * tief, 0, 0.06 * seite],
    fuesse: { Left: { x: 0.3, z: 0.1, aus: 0.3 }, Right: { x: -0.3, z: -0.06, aus: 0.35 } },
    haende: { Left: schenkel, Right: mischHand(spiegel(schenkel), oben, faust) },
  };
}

/** Stampfen und Klatschen: rechts, klatsch, links, klatsch, rechts-links-rechts, klatsch über dem Kopf */
const STAMPFER: ReadonlyArray<readonly [number, Seite]> = [
  [0, "Right"],
  [2, "Left"],
  [4, "Right"],
  [5, "Left"],
  [6, "Right"],
];
const KLATSCHER: ReadonlyArray<readonly [number, "vorn" | "oben"]> = [
  [1, "vorn"],
  [3, "vorn"],
  [7, "oben"],
];
function stampfen(b: number): Pose {
  const n = 8;
  // Knie hoch vor dem Schlag, der Fuß landet genau darauf
  const hoch = { Left: 0, Right: 0 };
  let wucht = 0;
  for (const [at, s] of STAMPFER) {
    const d = abstand(b, at, n);
    if (d > -0.85 && d <= 0) hoch[s] = Math.max(hoch[s], Math.sin(Math.PI * klemm((d + 0.85) / 0.85) ** 1.5));
    if (d > -0.06) wucht = Math.max(wucht, stoss(d, 0.06, 0.55));
  }
  let klatsch = 0;
  let ueber = 0;
  for (const [at, wo] of KLATSCHER) {
    const d = abstand(b, at, n);
    klatsch = Math.max(klatsch, stoss(d, 0.45, 0.5));
    if (wo === "oben") ueber = Math.max(ueber, stoss(d, 0.8, 0.8));
  }
  // Gewicht auf dem Standbein, solange das andere in der Luft ist
  const last = hoch.Right - hoch.Left;
  const fuss = (s: Seite): Fuss => ({
    x: (s === "Left" ? 1 : -1) * 0.17,
    z: 0.02 + 0.15 * hoch[s],
    y: 0.24 * hoch[s],
    spitze: 0.35 * hoch[s],
    aus: 0.22,
  });
  const vorn: Hand = {
    raum: "brust",
    ort: [misch(0.36, 0.05, klatsch), misch(-0.16, 0.02, klatsch), misch(0.26, 0.4, klatsch)],
    ellbogen: [0.7, -0.7, -0.3],
  };
  const oben: Hand = {
    raum: "brust",
    ort: [misch(0.42, 0.05, klatsch), misch(0.42, 0.68, klatsch), 0.2],
    ellbogen: [1, 0, -0.1],
  };
  const hand = mischHand(vorn, oben, ueber);
  return {
    huefte: {
      x: 0.075 * last,
      y: 0.925 - 0.05 * wucht + 0.01 * klatsch,
      z: -0.02 * wucht,
      neigung: [0.04 + 0.06 * wucht, 0, -0.05 * last],
    },
    rumpf: [0.04 + 0.08 * wucht - 0.06 * ueber, 0.08 * last, 0.03 * last],
    brust: [0.03 + 0.05 * wucht - 0.06 * ueber, 0.08 * last, 0.03 * last],
    hals: [0.08 * wucht - 0.08 * ueber, -0.06 * last, 0],
    kopf: [0.1 * wucht - 0.1 * ueber, -0.06 * last, 0.04 * last],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: hand, Right: spiegel(hand) },
  };
}

/**
 * Luftgitarre: breiter Stand, die linke Hand greift am gedachten Hals, die rechte schlägt auf jeden Schlag nach unten durch.
 * Vier Schläge Riff tief in den Knien (der Kopf geht mit), dann vier Schläge Solo: zurückgelehnt, der Hals steigt, die
 * Greifhand rutscht höher, die Schlaghand läuft doppelt so schnell.
 */
function luftgitarre(b: number): Pose {
  const schlag = aufSchlag(b);
  const solo = weich((b - 3.5) / 0.9) * (1 - weich((b - 7.1) / 0.9));
  const riff = 1 - solo;
  // Gewicht pendelt im Riff alle zwei Schläge zur anderen Seite, im Solo ruht es
  const seite = Math.sin((Math.PI * b) / 2) * riff;
  // Durchschlag: unten kurz nach dem Schlag; im Solo kleine Achtel-Schläge
  const durch = Math.cos(2 * Math.PI * (b - 0.12)) * riff;
  const flink = Math.cos(4 * Math.PI * b) * solo;
  // Griffwechsel: die linke Hand rutscht am Hals auf und ab
  const griff = misch(0.5 + 0.5 * Math.sin((Math.PI * b) / 2 - 0.6), 0.15 + 0.5 * weich((b - 5) / 1), solo);
  const links: Hand = {
    raum: "brust",
    ort: [misch(0.58, 0.4, griff), misch(misch(0.14, 0.06, griff), misch(0.24, 0.1, griff), solo), 0.34],
    ellbogen: [0.75, -0.8, -0.1],
  };
  const rechts: Hand = {
    raum: "brust",
    ort: [-0.13 + 0.03 * durch, -0.27 - 0.1 * durch - 0.025 * flink + 0.05 * solo, 0.3],
    ellbogen: [-1, 0.05, -0.35],
  };
  const tief = schlag * riff;
  return {
    huefte: {
      x: 0.05 * seite,
      y: 0.87 - 0.035 * tief - 0.02 * solo,
      z: -0.04 * riff + 0.08 * solo,
      neigung: [0.1 * riff - 0.12 * solo, 0.1 * solo, -0.03 * seite],
    },
    rumpf: [(0.1 + 0.08 * tief) * riff - 0.14 * solo, 0, 0.04 * seite],
    brust: [(0.08 + 0.08 * tief) * riff - 0.14 * solo, -0.1 * riff + 0.06 * solo, 0.04 * seite],
    hals: [(-0.08 + 0.3 * tief) * riff - 0.1 * solo, 0.08 * riff, 0.05 * seite],
    kopf: [(-0.08 + 0.3 * tief) * riff - 0.14 * solo + 0.05 * schlag * solo, 0.1 * riff, 0.05 * seite],
    fuesse: { Left: { x: 0.31, z: 0.12, aus: 0.35 }, Right: { x: -0.31, z: -0.08, aus: 0.4 } },
    haende: { Left: links, Right: rechts },
  };
}

/** Rock-Stampfer: Stampf, Stampf, Klatsch über dem Kopf, Pause mit Faust – zweimal, beim zweiten Mal mit dem anderen Bein */
const ROCK_STAMPFER: ReadonlyArray<readonly [number, Seite]> = [
  [0, "Right"],
  [1, "Right"],
  [4, "Left"],
  [5, "Left"],
];
function rockstampfer(b: number): Pose {
  const n = 8;
  const hoch = { Left: 0, Right: 0 };
  let wucht = 0;
  for (const [at, s] of ROCK_STAMPFER) {
    const d = abstand(b, at, n);
    if (d > -0.75 && d <= 0) hoch[s] = Math.max(hoch[s], Math.sin(Math.PI * klemm((d + 0.75) / 0.75) ** 1.5));
    if (d > -0.06) wucht = Math.max(wucht, stoss(d, 0.06, 0.6));
  }
  // Gewicht auf dem Standbein: schon vor dem ersten Stampfer, bis nach dem zweiten
  const last =
    stoss(Math.max(0, Math.abs(abstand(b, 0.3, n)) - 0.7), 1, 1) - stoss(Math.max(0, Math.abs(abstand(b, 4.3, n)) - 0.7), 1, 1);
  const dKlatsch = Math.min(...[2, 6].map((at) => Math.abs(abstand(b, at, n))));
  const klatsch = weich(1 - dKlatsch / 0.5);
  const oben = weich(1.25 - dKlatsch / 0.85);
  // Faust nach dem Klatschen: rechts, beim zweiten Mal links
  const faust = { Right: stoss(abstand(b, 3, n), 0.7, 0.85), Left: stoss(abstand(b, 7, n), 0.7, 0.85) };
  const fuss = (s: Seite): Fuss => ({
    x: vorzeichen(s) * 0.24,
    z: 0.03 + 0.14 * hoch[s],
    y: 0.22 * hoch[s],
    spitze: 0.3 * hoch[s],
    aus: 0.3,
  });
  const hand = (s: Seite): Hand => {
    const v = vorzeichen(s);
    // der Arm mit der Faust bleibt vom Klatschen an oben
    const hochBleiben = Math.max(oben, stoss(abstand(b, s === "Right" ? 2.6 : 6.6, n), 0.7, 1.4));
    // Fäuste neben der Hüfte, beim Stampfen nach unten gestoßen
    const unten: Hand = {
      raum: "brust",
      ort: [v * 0.36, -0.22 - 0.07 * wucht, 0.2],
      ellbogen: [v * 0.8, -0.2, -0.7],
    };
    const ueber: Hand = {
      raum: "brust",
      ort: [v * misch(0.34, 0.05, klatsch), misch(0.5, 0.66, klatsch), 0.24],
      ellbogen: [v, -0.1, 0.1],
    };
    const reck: Hand = { raum: "brust", ort: [v * 0.24, 0.74, 0.22], ellbogen: [v, -0.2, 0.1] };
    const h = mischHand(mischHand(unten, ueber, hochBleiben), reck, faust[s]);
    // im Bogen vorn außen herum: dicht an der Schulter vorbei schlüge der Unterarm um
    const bogen = Math.sin(Math.PI * hochBleiben);
    return { ...h, ort: [h.ort[0] + v * 0.2 * bogen, h.ort[1], h.ort[2] + 0.3 * bogen] };
  };
  return {
    huefte: {
      x: 0.09 * last,
      y: 0.9 - 0.05 * wucht + 0.01 * oben,
      z: -0.03 * wucht,
      neigung: [0.05 + 0.07 * wucht, 0, -0.05 * last],
    },
    rumpf: [0.05 + 0.1 * wucht - 0.07 * oben, 0.05 * last, 0.03 * last],
    brust: [0.04 + 0.07 * wucht - 0.06 * oben, 0.12 * (faust.Right - faust.Left), 0.03 * last],
    hals: [0.12 * wucht - 0.08 * oben, 0, 0],
    kopf: [0.16 * wucht - 0.1 * oben, 0, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: hand("Left"), Right: hand("Right") },
  };
}

/**
 * Samba: drei schnelle Schritte je zwei Schläge – ein Fuß tritt nach hinten, der andere und wieder der erste auf der
 * Stelle, dann seitenverkehrt. Die Hüfte schwingt gegen die Schultern; vier Schläge gehen die Arme tief, vier hoch.
 */
export const SAMBA: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Right", x: -0.1, z: -0.2 },
  { at: v + 0.5, fuss: "Left", x: 0.12, z: 0.08 },
  { at: v + 1, fuss: "Right", x: -0.12, z: 0 },
  { at: v + 2, fuss: "Left", x: 0.1, z: -0.2 },
  { at: v + 2.5, fuss: "Right", x: -0.12, z: 0.08 },
  { at: v + 3, fuss: "Left", x: 0.12, z: 0 },
]);
function samba(b: number): Pose {
  const n = 8;
  const [links, rechts] = [landeOrt(SAMBA, "Left", b, n, 0.45), landeOrt(SAMBA, "Right", b, n, 0.45)];
  // eine große Hüftbewegung je zwei Schläge, darüber das schnelle Zittern der drei Schritte
  const seite = Math.cos((Math.PI * b) / 2);
  const flink = Math.sin(2 * Math.PI * b);
  const wippe = aufSchlag(b);
  const hoch = weich((b - 3.4) / 1.2) * (1 - weich((b - 7) / 1));
  const fuss = (o: typeof links): Fuss => ({ x: o.x, z: o.z, y: 0.02 + 0.06 * o.luft, spitze: 0.18 + 0.3 * o.luft, aus: 0.28 });
  const arm = (v: 1 | -1): Hand => {
    const tief: Hand = {
      raum: "brust",
      ort: [v * 0.42, -0.1 + 0.06 * v * seite, 0.26 - 0.12 * v * seite],
      ellbogen: [v * 0.9, -0.3, -0.6],
    };
    const oben: Hand = {
      raum: "brust",
      ort: [v * (0.4 + 0.05 * flink), 0.56 + 0.08 * v * seite, 0.24],
      ellbogen: [v, -0.5, 0],
    };
    const h = mischHand(tief, oben, hoch);
    // im Bogen vorn außen hoch und herunter
    const bogen = Math.sin(Math.PI * hoch);
    return { ...h, ort: [h.ort[0] + v * 0.16 * bogen, h.ort[1], h.ort[2] + 0.22 * bogen] };
  };
  return {
    huefte: {
      x: 0.045 * seite,
      y: 0.9 - 0.018 * wippe,
      z: -0.03,
      neigung: [0.06, 0.24 * seite, -0.13 * seite - 0.04 * flink],
    },
    rumpf: [0.02, -0.16 * seite, 0.08 * seite + 0.02 * flink],
    brust: [-0.02 - 0.05 * hoch, -0.16 * seite, 0.07 * seite],
    hals: [0, 0.04 * seite, 0],
    kopf: [-0.03 + 0.04 * wippe - 0.04 * hoch, 0.06 * seite, -0.05 * seite],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Reggaeton: Schritt zur Seite und heran, zweimal nach links, zweimal nach rechts */
export const REGGAETON: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.1, z: 0.03 },
  { at: 1, fuss: "Right", x: -0.16, z: 0 },
  { at: 2, fuss: "Left", x: 0.42, z: 0.03 },
  { at: 3, fuss: "Right", x: 0.16, z: 0 },
  { at: 4, fuss: "Right", x: -0.1, z: 0.03 },
  { at: 5, fuss: "Left", x: 0.16, z: 0 },
  { at: 6, fuss: "Right", x: -0.42, z: 0.03 },
  { at: 7, fuss: "Left", x: -0.16, z: 0 },
];
/** Betonungen des Dembow je zwei Schläge: „bumm – tscha – bumm tscha“ */
const DEMBOW = [0, 0.75, 1, 1.5];
/**
 * Reggaeton: tief in den Knien, die Schultern federn im Dembow. Beim Weg zur Seite zeigt die Hand dieser Seite locker nach
 * oben und winkt mit, die andere schwingt unten.
 */
function reggaeton(b: number): Pose {
  const n = 8;
  const [links, rechts] = [landeOrt(REGGAETON, "Left", b, n, 0.7), landeOrt(REGGAETON, "Right", b, n, 0.7)];
  const mitte = (t: number) => {
    const m = (t + n) % n;
    return (landeOrt(REGGAETON, "Left", m, n, 0.7).x + landeOrt(REGGAETON, "Right", m, n, 0.7).x) / 2;
  };
  // über einen Schlag gemittelt, damit die Hüfte gleitet
  const x = [-0.5, -0.33, -0.17, 0, 0.17, 0.33, 0.5].reduce((s, d) => s + mitte(b + d), 0) / 7;
  const feder = Math.max(...DEMBOW.map((at) => stoss(abstand(b, at, 2), 0.22, 0.4)));
  // Seite, zu der es gerade geht: links +1, rechts −1
  const zu = [-n, 0, n].reduce((s, v) => s + 2 * weich((b - v + 0.6) / 1.1) - 2 * weich((b - v - 3.4) / 1.1), -1);
  const wiege = Math.cos(Math.PI * b);
  const fuss = (o: typeof links): Fuss => ({ x: o.x, z: o.z, y: 0.07 * o.luft, spitze: 0.22 * o.luft, aus: 0.3 });
  const arm = (v: 1 | -1): Hand => {
    const hoch = klemm((1 + v * zu) / 2);
    const unten: Hand = {
      raum: "brust",
      ort: [v * 0.4, -0.24 + 0.05 * feder, 0.22 + 0.06 * wiege],
      ellbogen: [v * 0.9, -0.1, -0.6],
    };
    const oben: Hand = {
      raum: "brust",
      ort: [v * (0.42 + 0.06 * wiege), 0.6 - 0.07 * feder, 0.3],
      ellbogen: [v, -0.4, 0],
    };
    const h = mischHand(unten, oben, hoch);
    const bogen = Math.sin(Math.PI * hoch);
    return { ...h, ort: [h.ort[0] + v * 0.18 * bogen, h.ort[1], h.ort[2] + 0.25 * bogen] };
  };
  return {
    huefte: { x, y: 0.855 - 0.03 * feder, z: -0.05, neigung: [0.1, 0.08 * zu, -0.07 * wiege] },
    rumpf: [0.08 + 0.05 * feder, 0, 0.05 * wiege],
    brust: [0.04 + 0.08 * feder, 0.1 * zu, 0.05 * wiege],
    hals: [-0.06 + 0.05 * feder, -0.05 * zu, 0],
    kopf: [-0.06 + 0.1 * feder, 0.08 * zu, -0.05 * wiege],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Schunkeln: Arme wie um die Schultern der Nachbarn gelegt, zwei Schläge nach links, zwei nach rechts */
function schunkeln(b: number): Pose {
  // an den Enden etwas verweilen: das Wiegen bekommt Gewicht
  const roh = Math.sin((Math.PI * b) / 2);
  const wiege = Math.sign(roh) * Math.abs(roh) ** 0.75;
  const wippe = aufSchlag(b);
  const fuss = (v: 1 | -1): Fuss => {
    // wer das Gewicht abgibt, hebt die Ferse
    const frei = weich((-v * wiege - 0.25) / 0.75);
    return { x: v * 0.17, z: 0, y: 0.06 * frei, spitze: 0.4 * frei, aus: 0.2 };
  };
  const arm = (v: 1 | -1): Hand => ({ raum: "brust", ort: [v * 0.8, 0.12, 0.16], ellbogen: [0, -0.8, -0.5] });
  const neige = (w: number): Neigung => [0, 0, -w * wiege];
  return {
    huefte: { x: 0.1 * wiege, y: 0.925 + 0.012 * wippe - 0.015 * wiege * wiege, z: 0, neigung: [0.02, 0, -0.04 * wiege] },
    rumpf: neige(0.12),
    brust: neige(0.12),
    hals: [0.02, 0, -0.03 * wiege],
    kopf: [-0.04 + 0.04 * wippe, 0.08 * wiege, -0.1 * wiege],
    fuesse: { Left: fuss(1), Right: fuss(-1) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Schritte des Discofox: Schritt, Schritt, Tipp – vor, zurück, zur Seite, zurück. Der Fuß landet auf dem Schlag. */
type Schritt = { at: number; fuss: Seite; x: number; z: number; tipp?: true };
export const DISCOFOX: readonly Schritt[] = [
  { at: 0, fuss: "Left", x: 0.13, z: 0.2 },
  { at: 1, fuss: "Right", x: -0.13, z: 0.24 },
  { at: 2, fuss: "Left", x: 0.15, z: 0.27, tipp: true },
  { at: 3, fuss: "Left", x: 0.13, z: 0.02 },
  { at: 4, fuss: "Right", x: -0.13, z: -0.02 },
  { at: 5, fuss: "Left", x: 0.13, z: 0.03, tipp: true },
  { at: 6, fuss: "Left", x: 0.42, z: 0 },
  { at: 7, fuss: "Right", x: 0.15, z: 0 },
  { at: 8, fuss: "Left", x: 0.38, z: 0.05, tipp: true },
  { at: 9, fuss: "Left", x: 0.32, z: 0 },
  { at: 10, fuss: "Right", x: -0.13, z: 0 },
  { at: 11, fuss: "Left", x: 0.13, z: 0.03, tipp: true },
];
const DAUER = 0.6;
function discofox(b: number): Pose {
  const n = 12;
  const ort = (s: Seite, t: number) => {
    const eigene = DISCOFOX.filter((k) => k.fuss === s);
    const i = eigene.findIndex((k) => abstand(t, k.at, n) > -DAUER && abstand(t, k.at, n) <= 0);
    if (i >= 0) {
      const [von, nach] = [eigene.at(i - 1)!, eigene[i]!];
      const w = weich(1 + abstand(t, nach.at, n) / DAUER);
      return {
        x: misch(von.x, nach.x, w),
        z: misch(von.z, nach.z, w),
        luft: Math.sin(Math.PI * w),
        tipp: misch(von.tipp ? 1 : 0, nach.tipp ? 1 : 0, w),
      };
    }
    const steht = eigene.reduce((a, k) => ((t - k.at + n) % n < (t - a.at + n) % n ? k : a));
    return { x: steht.x, z: steht.z, luft: 0, tipp: steht.tipp ? 1 : 0 };
  };
  const [links, rechts] = [ort("Left", b), ort("Right", b)];
  // Gewicht: auf dem Fuß, der steht – beim Tipp ganz auf dem anderen
  const lastBei = (t: number) => {
    const [l, r] = [ort("Left", t), ort("Right", t)];
    const gl = (1 - 0.85 * l.luft) * (1 - 0.8 * l.tipp);
    const gr = (1 - 0.85 * r.luft) * (1 - 0.8 * r.tipp);
    return { x: (l.x * gl + r.x * gr) / (gl + gr), z: (l.z * gl + r.z * gr) / (gl + gr), w: (gl - gr) / (gl + gr) };
  };
  // über gut einen halben Schlag gemittelt, damit die Hüfte gleitet
  const proben = [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45].map((d) => lastBei((b + d + n) % n));
  const mittel = (k: "x" | "z" | "w") => proben.reduce((s, p) => s + p[k], 0) / proben.length;
  const w = mittel("w");
  const wippe = aufSchlag(b);
  const fuss = (o: ReturnType<typeof ort>): Fuss => ({
    x: o.x,
    z: o.z,
    y: 0.05 * o.luft + 0.05 * o.tipp,
    spitze: 0.35 * o.tipp + 0.1 * o.luft,
    aus: 0.18,
  });
  // Unterarme angewinkelt, schwingen gegen die Schritte
  const arm = (v: 1 | -1): Hand => ({
    raum: "brust",
    ort: [v * (0.3 - 0.03 * wippe), -0.13 + 0.03 * wippe + 0.05 * v * w, 0.3 - 0.1 * v * w],
    ellbogen: [v * 0.5, -0.7, -0.6],
  });
  return {
    huefte: { x: mittel("x"), y: 0.915 - 0.018 * wippe, z: mittel("z") - 0.01, neigung: [0.03, -0.12 * w, 0.07 * w] },
    rumpf: [0.03, 0.12 * w, -0.05 * w],
    brust: [0.02, 0.14 * w, -0.05 * w],
    hals: [0, -0.07 * w, 0],
    kopf: [0.05 * wippe - 0.02, -0.07 * w, -0.04 * w],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/**
 * Kreistanz: vier Schritte mit Nachstellen nach links, dann vier kleine Schritte zur Mitte (Hände hoch) und vier zurück.
 * Der Weg des Körpers fehlt im Clip – ihn geht die Figur auf der Bühne (lib/stage/kreistanz.ts), darum wandert ein
 * stehender Fuß hier genau so weit zurück.
 */
function kreistanz(b: number): Pose {
  const halb = RUNDE / 2;
  const seit = b < halb;
  const m = b - halb;
  const wippe = aufSchlag(b);
  /** Fuß in der Luft 0..1 und wie weit der Schritt (Landung auf `at`) ist */
  const schwung = (at: number) => {
    const w = klemm((b - at) / DAUER_KREIS + 1);
    return { w: weich(w), luft: Math.sin(Math.PI * w) };
  };
  const fuss = (s: Seite): Fuss & { luft: number } => {
    const v = s === "Left" ? 1 : -1;
    const stand = { x: v * 0.13, z: 0 };
    if (seit) {
      // links tritt auf 1, 3, 5, 7; rechts stellt auf 2, 4, 6, 8 nach und hebt dabei das Knie
      let x = 0;
      let luft = 0;
      for (let k = 0; k < 4; k++) {
        const n = schwung(2 * k + (s === "Left" ? 1 : 2));
        x += SCHRITT * n.w;
        luft = Math.max(luft, n.luft);
      }
      const hoch = s === "Left" ? 0.06 : 0.17;
      return {
        x: stand.x + x - seitweg(b),
        z: (s === "Left" ? 0 : 0.1) * luft,
        y: hoch * luft,
        spitze: 0.3 * luft,
        aus: 0.18,
        luft,
      };
    }
    // zur Mitte: rechts landet auf 1, 3, 5, 7, links auf 2, 4, 6, 8 – dort, wo der Körper bis zum nächsten Schritt ist
    let z = 0;
    let luft = 0;
    for (let k = s === "Left" ? 2 : 1; k <= halb; k += 2) {
      const n = schwung(halb + k);
      const ziel = k >= halb - 1 ? 0 : mitteweg(k + 0.7);
      z = misch(z, ziel, n.w);
      luft = Math.max(luft, n.luft);
    }
    return { x: stand.x, z: z - mitteweg(m) + 0.08 * luft, y: 0.16 * luft, spitze: 0.35 * luft, aus: 0.18, luft };
  };
  const [links, rechts] = [fuss("Left"), fuss("Right")];
  // Gewicht auf dem Bein, das steht
  const last = rechts.luft - links.luft;
  const hoch = zurMitte(m);
  const arm = (v: 1 | -1): Hand => ({
    raum: "brust",
    ort: [v * misch(0.6, 0.5, hoch), misch(-0.3, 0.6, hoch), misch(0.18, 0.25, hoch)],
    ellbogen: [v * 0.4, -0.8, -0.4],
  });
  const lehne = misch(-0.03, 0.05, hoch);
  return {
    huefte: { x: 0.035 * last, y: 0.925 - 0.02 * wippe, z: 0, neigung: [0.03, 0, -0.03 * last] },
    rumpf: [lehne, 0, 0.03 * last],
    brust: [lehne - 0.05 * hoch, 0, 0.02 * last],
    hals: [-0.05 * hoch, seit ? 0.12 * Math.sin((Math.PI * b) / halb) : 0, 0],
    kopf: [0.04 * wippe - 0.06 * hoch, seit ? 0.2 * Math.sin((Math.PI * b) / halb) : 0, -0.04 * last],
    fuesse: { Left: links, Right: rechts },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
/** so lange (Schläge) ist der Fuß bei einem Schritt des Kreistanzes in der Luft */
const DAUER_KREIS = 0.75;

/**
 * Polonaise: Schritt, Schritt, Schritt, Kick zur Seite – dann dasselbe mit dem anderen Fuß. Wie beim Kreistanz geht die
 * Figur selbst auf der Bühne (lib/stage/polonaise.ts), ein stehender Fuß wandert hier genau so weit zurück.
 */
function polonaise(b: number): Pose {
  const n = POLONAISE_SCHLAEGE;
  const wippe = aufSchlag(b);
  /** Landungen je Fuß; vor der ersten nach einem Kick holt er weit aus */
  const landet = { Left: [0, 2, 5], Right: [1, 4, 6] } as const;
  const kickAuf = { Left: 7, Right: 3 } as const;
  const kick = (s: Seite) => stoss(abstand(b, kickAuf[s], n), 0.55, 0.55);
  const fuss = (s: Seite): Fuss & { luft: number } => {
    const v = vorzeichen(s);
    const alle = [-n, 0, n].flatMap((r) => landet[s].map((at) => at + r));
    const i = alle.findIndex((at) => at > b);
    const [von, nach] = [alle[i - 1]!, alle[i]!];
    /** wohin er tritt: unter den Körper zur Mitte seines Stands */
    const ort = (at: number, bis: number) => (gang(at) + gang(bis - SCHRITT_POLONAISE)) / 2;
    const w = klemm((b - nach) / (nach - von === 3 ? 1.6 : SCHRITT_POLONAISE) + 1);
    const luft = Math.sin(Math.PI * w);
    const k = kick(s);
    const z = misch(ort(von, nach), ort(nach, alle[i + 1]!), weich(w)) - gang(b);
    return {
      x: v * (0.12 + 0.36 * k),
      z: z + 0.05 * k,
      y: misch(0.13 * luft, 0.3, k),
      spitze: misch(0.35 * luft, 0.25, k),
      aus: 0.12 + 0.25 * k,
      luft: Math.max(luft, k),
    };
  };
  const [links, rechts] = [fuss("Left"), fuss("Right")];
  // Gewicht auf dem Bein, das steht; beim Kick lehnt sich der Körper zur anderen Seite
  const last = rechts.luft - links.luft;
  const [kl, kr] = [kick("Left"), kick("Right")];
  const lehne = kr - kl;
  // der Anführer winkt mit beiden Armen über dem Kopf mit (die anderen haben die Hände auf den Schultern)
  const winke = Math.sin((Math.PI * b) / 2);
  const arm = (v: 1 | -1): Hand => ({
    raum: "brust",
    ort: [v * 0.34 + 0.14 * winke, 0.6 + 0.05 * wippe, 0.16],
    ellbogen: [v, -0.3, 0.1],
  });
  return {
    huefte: { x: 0.05 * last, y: 0.915 - 0.02 * wippe, z: 0, neigung: [0.03, 0, -0.03 * last] },
    rumpf: [0.03, 0, -0.07 * lehne],
    brust: [0.02, 0, -0.05 * lehne],
    hals: [0, 0, 0.02 * lehne],
    kopf: [0.04 * wippe - 0.03, 0.12 * winke, 0.06 * lehne],
    fuesse: { Left: links, Right: rechts },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
/** so lange (Schläge) ist der Fuß bei einem Schritt der Polonaise in der Luft */
const SCHRITT_POLONAISE = 0.8;

/** Boden einer Wand: [nach rechts, nach vorn] (m) von dort, wo sie beginnt */
type Boden = readonly [number, number];
/** Landungen je Fuß in einer Wand; `luft`: so lange (Schläge) schwingt er dorthin */
const LINE_SCHRITTE: Record<Seite, ReadonlyArray<{ at: number; ort: Boden; luft?: number }>> = {
  // zur Seite, zur Seite, zurück dahinter kreuzen
  Right: [
    { at: 0, ort: [0.42, 0], luft: 1.7 },
    { at: 2, ort: [SEITE + 0.12, 0] },
    { at: 5, ort: [0.2, -0.17] },
  ],
  // dahinter kreuzen, Tipp daneben, zurück zur Seite, dann schon mit der Vierteldrehung
  Left: [
    { at: 1, ort: [0.58, -0.17] },
    { at: 3, ort: [SEITE - 0.08, 0.02] },
    { at: 4, ort: [SEITE - 0.46, 0] },
    { at: 6, ort: [0, -0.12] },
  ],
};
/** Ort der nächsten (w = 1) oder letzten Wand (−1), gesehen von dieser */
const andereWand = ([r, v]: Boden, w: number): Boden => (w > 0 ? [-v, r] : w < 0 ? [v, -r] : [r, v]);

/**
 * Line Dance: Schritt nach rechts, dahinter kreuzen, Schritt, Tipp mit Klatschen – zurück nach links mit einer
 * Vierteldrehung, der rechte Fuß streift über den Boden, dazu noch ein Klatschen. Die Daumen stecken im Gürtel, auf dem Rückweg greift
 * die rechte Hand an die Hutkrempe. Den Weg geht die Figur auf der Bühne (lib/stage/linedance.ts).
 */
function lineDance(b: number): Pose {
  const wippe = aufSchlag(b);
  const dreh = drehung(b);
  /** wo der Körper steht: der Weg dieser und schon der nächsten Wand */
  const koerper: Boden = [seitwaerts(b), seitwaerts(b - WAND)];
  const fuss = (s: Seite): Fuss & { luft: number } => {
    const v = vorzeichen(s);
    const alle = [-1, 0, 1].flatMap((w) =>
      LINE_SCHRITTE[s].map((x) => ({ at: x.at + w * WAND, ort: andereWand(x.ort, w), luft: x.luft ?? 0.75 })),
    );
    const i = alle.findIndex((x) => x.at > b);
    const [von, nach] = [alle[i - 1]!, alle[i]!];
    const w = klemm((b - nach.at) / nach.luft + 1);
    const luft = Math.sin(Math.PI * w);
    // der rechte Fuß streift auf Schlag 7 vor dem Körper über den Boden, bevor er zur Seite tritt
    const streift = s === "Right" ? stoss(b - 7, 0.6, 0.7) : 0;
    const r = misch(von.ort[0], nach.ort[0], weich(w)) - koerper[0];
    const vorn = misch(von.ort[1], nach.ort[1], weich(w)) - koerper[1];
    // in den Raum der Figur: sie hat sich schon nach links gedreht
    return {
      x: -(r * Math.cos(dreh) + vorn * Math.sin(dreh)) + 0.03 * v * streift,
      z: vorn * Math.cos(dreh) - r * Math.sin(dreh) + 0.2 * streift,
      y: 0.09 * luft * (1 - 0.4 * streift),
      spitze: 0.3 * luft * (1 - streift) - 0.35 * streift,
      aus: 0.14,
      luft,
    };
  };
  const [links, rechts] = [fuss("Left"), fuss("Right")];
  const klatsch = stoss(b - 3, 0.7, 0.6) + stoss(b - 7, 0.7, 0.6);
  // Hand an der Hutkrempe auf dem Rückweg
  const hut = weich((b - 3.8) / 0.8) * (1 - weich((b - 5.8) / 0.7));
  const guertel = (v: 1 | -1): Hand => ({
    raum: "brust",
    ort: [v * 0.17, -0.3 + 0.01 * wippe, 0.17],
    ellbogen: [v, -0.1, -0.35],
  });
  const klatschen = (v: 1 | -1): Hand => ({ raum: "brust", ort: [v * 0.035, 0.08, 0.36], ellbogen: [v, -0.6, 0] });
  // … im Bogen nach vorn außen: dicht an der Schulter vorbei schlüge der Unterarm um
  const bogen = Math.sin(Math.PI * hut);
  const krempe: Hand = { raum: "brust", ort: [-0.13 - 0.12 * bogen, 0.47, 0.2 + 0.3 * bogen], ellbogen: [-1, -0.35, 0] };
  const last = rechts.luft - links.luft;
  return {
    huefte: { x: 0.03 * last, y: 0.905 - 0.022 * wippe, z: 0, neigung: [0.03, 0, -0.04 * last] },
    rumpf: [0.02, 0, 0.03 * last],
    brust: [0.02 + 0.04 * klatsch, 0, 0.02 * last],
    hals: [0.02, 0, 0],
    kopf: [0.05 * wippe + 0.12 * hut, 0.1 * hut, 0],
    fuesse: { Left: links, Right: rechts },
    haende: {
      Left: mischHand(guertel(1), klatschen(1), klatsch),
      Right: mischHand(mischHand(guertel(-1), krempe, hut), klatschen(-1), klatsch),
    },
  };
}

/** Clips einer Paarfigur: führt und folgt, eng und mit Abstand */
const paarfigur = (art: PaarArt, name: string, pose: (b: number, abstand: number, rolle: Rolle) => Pose) =>
  (["eng", "weit"] as const).flatMap((weite) =>
    ([1, -1] as const).map((rolle, i) => ({
      id: PAAR_ARTEN[art].clips[weite][i]!,
      name: `${name} zu zweit, ${i ? "folgt" : "führt"}${weite === "weit" ? ", mit Abstand" : ""}`,
      schlaege: PAAR_ARTEN[art].figur.schlaege,
      pose: (b: number) => pose(b, PAAR_ARTEN[art].figur.abstand[weite], rolle),
    })),
  );

export type EigenerTanz = { id: string; name: string; schlaege: number; pose: (schlag: number) => Pose };
export const EIGENE_TAENZE: readonly EigenerTanz[] = [
  { id: "Eigen_Headbangen", name: "Headbangen", schlaege: 8, pose: headbangen },
  { id: "Eigen_Luftgitarre", name: "Luftgitarre", schlaege: 8, pose: luftgitarre },
  { id: "Eigen_Rockstampfer", name: "Rock-Stampfer", schlaege: 8, pose: rockstampfer },
  { id: "Eigen_Stampfen", name: "Stampfen und Klatschen", schlaege: 8, pose: stampfen },
  { id: "Eigen_Schunkeln", name: "Schunkeln", schlaege: 8, pose: schunkeln },
  { id: "Eigen_Discofox", name: "Discofox", schlaege: 12, pose: discofox },
  { id: "Eigen_Samba", name: "Samba", schlaege: 8, pose: samba },
  { id: "Eigen_Reggaeton", name: "Reggaeton", schlaege: 8, pose: reggaeton },
  { id: "Eigen_Reggae", name: "Reggae", schlaege: 8, pose: reggae },
  { id: "Eigen_Ska", name: "Skanking", schlaege: 8, pose: ska },
  { id: "Eigen_Irisch", name: "Irischer Stepptanz", schlaege: 8, pose: irisch },
  { id: "Eigen_Afro", name: "Afrobeats", schlaege: 8, pose: afro },
  { id: "Eigen_Gospel", name: "Gospel", schlaege: 8, pose: gospel },
  { id: "Eigen_Rap", name: "Rap-Geste", schlaege: 8, pose: rapGeste },
  { id: "Eigen_TwoStep", name: "Two-Step", schlaege: 8, pose: twoStep },
  { id: "Eigen_MillyRock", name: "Milly Rock", schlaege: 8, pose: millyRock },
  { id: "Eigen_Toprock", name: "Toprock", schlaege: 8, pose: toprock },
  { id: "Eigen_Shoot", name: "Shoot", schlaege: 8, pose: shoot },
  { id: "Eigen_Dab", name: "Dab", schlaege: 8, pose: dab },
  { id: "Eigen_TrapSprung", name: "Trap-Sprung", schlaege: 8, pose: trapSprung },
  { id: "Eigen_RogerRabbit", name: "Roger Rabbit", schlaege: 8, pose: rogerRabbit },
  { id: "Eigen_DachHoch", name: "Raise the Roof", schlaege: 8, pose: dachHoch },
  { id: "Eigen_Woah", name: "Woah", schlaege: 8, pose: woah },
  { id: "Eigen_HarlemShake", name: "Harlem Shake", schlaege: 8, pose: harlemShake },
  { id: "Eigen_CabbagePatch", name: "Cabbage Patch", schlaege: 8, pose: cabbagePatch },
  { id: "Eigen_FersenZehen", name: "Fersen-Zehen", schlaege: 8, pose: fersenZehen },
  { id: "Eigen_Ansage", name: "Ansage", schlaege: 8, pose: ansage },
  { id: "Eigen_Cruisen", name: "Cruisen", schlaege: 8, pose: cruisen },
  { id: "Eigen_BBoyStand", name: "B-Boy-Stand", schlaege: 8, pose: bboyStand },
  { id: "Eigen_CypherRand", name: "Am Rand des Cyphers", schlaege: 8, pose: cypherRand },
  { id: "Eigen_AlleRunter", name: "Alle runter", schlaege: RUNTER_SCHLAEGE, pose: alleRunter },
  { id: "Eigen_Rudern", name: "Rudern", schlaege: 4, pose: rudern },
  { id: "Eigen_Boxfuss", name: "Fuß auf der Box", schlaege: 8, pose: boxfuss },
  { id: "Eigen_Pogo", name: "Pogo", schlaege: 8, pose: pogo },
  { id: "Eigen_Hymne", name: "Hymne", schlaege: 8, pose: hymne },
  { id: "Eigen_Luftschlagzeug", name: "Luftschlagzeug", schlaege: 8, pose: luftschlagzeug },
  { id: "Eigen_Windmuehle", name: "Windmühle", schlaege: 8, pose: windmuehle },
  { id: "Eigen_Kniefall", name: "Kniefall", schlaege: 8, pose: kniefall },
  { id: "Eigen_Moshen", name: "Moshen", schlaege: 8, pose: moshen },
  { id: "Eigen_FaeusteHoch", name: "Fäuste hoch", schlaege: 8, pose: faeusteHoch },
  { id: "Eigen_Gitarrensprung", name: "Gitarrensprung", schlaege: 8, pose: gitarrensprung },
  { id: "Eigen_Gitarrendreher", name: "Gitarrendreher", schlaege: 8, pose: gitarrendreher },
  { id: "Eigen_Klatschen", name: "Klatschen über dem Kopf", schlaege: 8, pose: klatschen },
  { id: "Eigen_Mikrostaender", name: "Mikroständer", schlaege: 8, pose: mikrostaender },
  { id: "Eigen_Basslauf", name: "Basslauf", schlaege: 8, pose: basslauf },
  { id: "Eigen_Schal", name: "Schal", schlaege: 8, pose: schal },
  { id: "Eigen_Guertel", name: "Hände am Gürtel", schlaege: 8, pose: guertel },
  { id: "Eigen_Polka", name: "Polka", schlaege: 8, pose: polka },
  { id: "Eigen_Sirtaki", name: "Sirtaki", schlaege: 8, pose: sirtaki },
  { id: "Eigen_Seemann", name: "Seemannstanz", schlaege: 8, pose: seemann },
  { id: "Eigen_Bhangra", name: "Bhangra", schlaege: 8, pose: bhangra },
  { id: "Eigen_Country", name: "Country", schlaege: 8, pose: country },
  { id: "Eigen_RockNRoll", name: "Rock’n’Roll", schlaege: 8, pose: rocknroll },
  { id: "Eigen_Disco", name: "Disco", schlaege: 8, pose: disco },
  { id: "Eigen_DrumAndBass", name: "Drum’n’Bass", schlaege: 8, pose: dnb },
  { id: "Eigen_Jumpstyle", name: "Jumpstyle", schlaege: 8, pose: jumpstyle },
  { id: "Eigen_Rave", name: "Rave-Stampfen", schlaege: 8, pose: rave },
  { id: "Eigen_Hakken", name: "Hakken", schlaege: 8, pose: hakken },
  { id: "Eigen_TekkStampfen", name: "Tekk-Stampfen", schlaege: 8, pose: tekkStampfen },
  { id: "Eigen_HackenSpitze", name: "Hacken-Spitze", schlaege: 8, pose: hackenSpitze },
  { id: "Eigen_Doppelkick", name: "Doppelkick", schlaege: 8, pose: doppelkick },
  { id: "Eigen_EllbogenPumpen", name: "Ellbogen-Pumpen", schlaege: 8, pose: ellbogenPumpen },
  { id: "Eigen_TekkWippen", name: "Tekk-Wippen", schlaege: 8, pose: tekkWippen },
  { id: "Eigen_RaveHaende", name: "Hände in die Luft", schlaege: 8, pose: raveHaende },
  { id: "Eigen_RaveWiegen", name: "Rave-Wiegen", schlaege: 8, pose: raveWiegen },
  { id: "Eigen_RunningMan", name: "Running Man", schlaege: 8, pose: runningMan },
  { id: "Eigen_TStep", name: "T-Step", schlaege: 8, pose: tstep },
  { id: "Eigen_RaveBoxen", name: "Boxen", schlaege: 8, pose: raveBoxen },
  { id: "Eigen_Clubschritt", name: "Clubschritt", schlaege: 8, pose: clubschritt },
  { id: "Eigen_Lichtfenster", name: "Lichtfenster", schlaege: 8, pose: lichtfenster },
  { id: "Eigen_WeiteGeste", name: "Weit über die Menge", schlaege: 8, pose: weiteGeste },
  { id: "Eigen_RaveSprung", name: "Drop-Sprung", schlaege: 8, pose: raveSprung },
  { id: "Eigen_Propeller", name: "Propeller", schlaege: 8, pose: propeller },
  { id: "Eigen_KreuzSprung", name: "Kreuzsprung", schlaege: 8, pose: kreuzSprung },
  { id: "Eigen_Seitkick", name: "Seitkick", schlaege: 8, pose: seitkick },
  { id: "Eigen_Haemmern", name: "Hämmern", schlaege: 8, pose: haemmern },
  { id: "Eigen_Auftauchen", name: "Auftauchen", schlaege: 8, pose: auftauchen },
  { id: "Eigen_Wiegen", name: "Wiegen und Schnipsen", schlaege: 8, pose: wiegen },
  { id: "Eigen_Weihnacht", name: "Weihnachtsglocken", schlaege: 8, pose: weihnacht },
  { id: "Eigen_Dirigent", name: "Dirigent", schlaege: 8, pose: dirigent },
  { id: "Eigen_Musical", name: "Revue", schlaege: 8, pose: musical },
  { id: "Eigen_Marsch", name: "Marsch", schlaege: 8, pose: marsch },
  { id: "Eigen_Hula", name: "Hula", schlaege: 8, pose: hula },
  { id: "Eigen_Gothic", name: "Gothic", schlaege: 8, pose: gothic },
  { id: "Eigen_Industrial", name: "Industrial", schlaege: 8, pose: industrial },
  { id: "Eigen_Schweben", name: "Schweben", schlaege: 8, pose: schweben },
  { id: "Eigen_Indie", name: "Indie", schlaege: 8, pose: indie },
  { id: "Eigen_Walzer", name: "Walzer", schlaege: WALZER_SCHLAEGE, pose: walzer },
  { id: "Eigen_WalzerWiegen", name: "Walzer, Wiegeschritt", schlaege: WALZER_SCHLAEGE, pose: walzerWiegen },
  { id: "Eigen_WalzerDrehung", name: "Walzer, Drehung", schlaege: WALZER_SCHLAEGE, pose: walzerDrehung },
  { id: "Eigen_WalzerKlatschen", name: "Walzer, Hm-klatsch-klatsch", schlaege: WALZER_SCHLAEGE, pose: walzerKlatschen },
  { id: "Eigen_WalzerSchwung", name: "Walzer, Schwung", schlaege: WALZER_SCHLAEGE, pose: walzerSchwung },
  { id: "Eigen_Tango", name: "Tango", schlaege: TANGO_WEG, pose: tango },
  { id: "Eigen_TangoOcho", name: "Tango, Achter", schlaege: 8, pose: tangoOcho },
  { id: "Eigen_TangoPromenade", name: "Tango, Promenade", schlaege: 8, pose: tangoPromenade },
  { id: "Eigen_TangoCorte", name: "Tango, Ausfallschritt", schlaege: 8, pose: tangoCorte },
  { id: "Eigen_TangoBoleo", name: "Tango, Beinschwung", schlaege: 8, pose: tangoBoleo },
  { id: "Eigen_Flamenco", name: "Flamenco", schlaege: 8, pose: flamenco },
  { id: "Eigen_FlamencoPalmas", name: "Flamenco, Palmas", schlaege: 8, pose: flamencoPalmas },
  { id: "Eigen_FlamencoMarcaje", name: "Flamenco, Seitschritt", schlaege: 8, pose: flamencoMarcaje },
  { id: "Eigen_FlamencoZapateado", name: "Flamenco, Fußwerk", schlaege: 8, pose: flamencoZapateado },
  { id: "Eigen_FlamencoLlamada", name: "Flamenco, Ruf und Pose", schlaege: 8, pose: flamencoLlamada },
  { id: "Eigen_FlamencoVuelta", name: "Flamenco, Drehung", schlaege: 8, pose: flamencoVuelta },
  { id: KREIS_CLIP, name: "Kreistanz", schlaege: RUNDE, pose: kreistanz },
  { id: POLONAISE_CLIP, name: "Polonaise", schlaege: POLONAISE_SCHLAEGE, pose: polonaise },
  { id: PAAR_CLIP, name: "Walzer zu zweit", schlaege: PAAR_SCHLAEGE, pose: (b) => paartanz(b, PAAR_ABSTAND.eng) },
  {
    id: PAAR_CLIP_WEIT,
    name: "Walzer zu zweit, mit Abstand",
    schlaege: PAAR_SCHLAEGE,
    pose: (b) => paartanz(b, PAAR_ABSTAND.weit),
  },
  ...paarfigur("tango", "Tango", paartango),
  ...paarfigur("discofox", "Discofox", paarfox),
  ...paarfigur("rocknroll", "Rock’n’Roll", paarrock),
  ...paarfigur("salsa", "Salsa", paarsalsa),
  ...paarfigur("bachata", "Bachata", paarbachata),
  ...paarfigur("chacha", "Cha-Cha-Cha", paarchacha),
  { id: LINE_CLIP, name: "Line Dance", schlaege: WAND, pose: lineDance },
];
