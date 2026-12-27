import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { abstand, aufSchlag, imBogen, klemm, landeOrt, misch, mischHand, stoss, weich, type Landung } from "./hilfen";

/**
 * Tänze für Rap und Hip-Hop (Rap-Geste, Two-Step, Milly Rock) und für Deutschrock (Fuß auf der Box, Pogo, Hymne). Im
 * Katalog lagen dazu fast nur Breakdance und Studio-Choreografien bzw. Twist-Sprünge (docs/KONZEPT.md, „Lücken im
 * Repertoire“).
 */

/** Rap-Geste: breiter Stand, der Kopf nickt, die Hand unterstreicht jeden Schlag – vier Schläge vorn, vier hoch über der Menge */
export function rapGeste(b: number): Pose {
  // Der Nick sitzt auf dem Schlag und federt langsam zurück
  const nick = aufSchlag(b - 0.04);
  const seite = Math.sin((Math.PI * (b - 0.2)) / 2);
  const hoch = weich((b - 3.3) / 1.1) * (1 - weich((b - 6.9) / 1.1));
  const vorn: Hand = {
    raum: "brust",
    ort: [-0.2 + 0.07 * seite, 0.12 - 0.13 * nick, 0.42 + 0.05 * nick],
    ellbogen: [-0.9, -0.5, -0.2],
  };
  // flache Hand wippt über den Köpfen
  const oben: Hand = { raum: "brust", ort: [-0.24, 0.6 - 0.14 * nick, 0.3 + 0.08 * nick], ellbogen: [-1, -0.2, 0] };
  return {
    huefte: { x: 0.07 * seite, y: 0.885 - 0.04 * nick, z: -0.05, neigung: [0.08, 0.08 * seite, -0.05 * seite] },
    rumpf: [0.08 + 0.05 * nick, 0.04 * seite, 0.05 * seite],
    // rechte Schulter vor: er spricht mit der Hand
    brust: [0.04 + 0.05 * nick, 0.12 + 0.06 * seite, 0.05 * seite],
    hals: [-0.08 + 0.18 * nick, -0.08, 0],
    kopf: [-0.12 + 0.24 * nick, -0.08, 0.06 * seite],
    fuesse: { Left: { x: 0.27, z: 0.08, aus: 0.4 }, Right: { x: -0.27, z: -0.05, aus: 0.45 } },
    haende: {
      // die andere Hand am Hosenbund
      Left: { raum: "brust", ort: [0.24, -0.36 - 0.02 * nick, 0.17], ellbogen: [1, 0, -0.5] },
      Right: imBogen(mischHand(vorn, oben, hoch), -1, hoch, 0.1),
    },
  };
}

/** Two-Step: Schritt zur Seite, der andere Fuß tippt heran */
export const TWOSTEP: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Left", x: 0.3, z: 0 },
  { at: v + 1, fuss: "Right", x: 0.02, z: 0.06 },
  { at: v + 2, fuss: "Right", x: -0.3, z: 0 },
  { at: v + 3, fuss: "Left", x: -0.02, z: 0.06 },
]);
/** Two-Step mit Schulterwippe: die Arme schwingen locker mit; auf Schlag 5 bis 8 lehnt er sich zurück und wischt sich die Schulter ab */
export function twoStep(b: number): Pose {
  const n = 8;
  const dauer = 0.6;
  const [links, rechts] = [landeOrt(TWOSTEP, "Left", b, n, dauer), landeOrt(TWOSTEP, "Right", b, n, dauer)];
  const seite = Math.sin((Math.PI * (b - 0.15)) / 2);
  const wippe = aufSchlag(b);
  // Schultern doppelt so schnell gegeneinander
  const schulter = Math.sin(2 * Math.PI * b);
  const zurueck = weich((b - 3.6) / 0.9) * (1 - weich((b - 7) / 0.9));
  const fuss = (o: typeof links): Fuss => ({ x: o.x, z: o.z, y: 0.08 * o.luft, spitze: 0.35 * o.luft, aus: 0.3 });
  const schwung = (v: number): Hand => ({
    raum: "brust",
    ort: [v * 0.33 + 0.1 * seite, -0.12 + 0.12 * v * seite, 0.28 + 0.1 * v * seite],
    ellbogen: [v * 0.9, -0.4, -0.6],
  });
  // rechte Hand wischt zweimal über die linke Schulter nach außen
  const wisch = (1 - Math.cos(2 * Math.PI * b)) / 2;
  const schulterHand: Hand = {
    raum: "brust",
    ort: [misch(0.08, 0.27, wisch), 0.2 + 0.03 * wisch, 0.25],
    ellbogen: [-0.6, -1, 0.3],
  };
  return {
    huefte: {
      x: 0.12 * seite,
      y: 0.89 - 0.035 * wippe,
      z: -0.04 + 0.05 * zurueck,
      neigung: [0.08 - 0.1 * zurueck, 0.1 * seite, -0.06 * seite],
    },
    rumpf: [0.08 - 0.16 * zurueck, 0.05 * seite, 0.05 * seite],
    brust: [0.04 - 0.12 * zurueck + 0.03 * wippe, 0.07 * schulter + 0.08 * zurueck, 0.06 * seite + 0.05 * schulter],
    hals: [0.02 + 0.06 * zurueck, 0, -0.03 * seite],
    kopf: [-0.06 + 0.14 * wippe + 0.06 * zurueck, 0.18 * zurueck, -0.06 * seite],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: schwung(1), Right: mischHand(schwung(-1), schulterHand, zurueck) },
  };
}

/** Milly Rock: Tritt auf jedem zweiten Schlag, die Füße bleiben breit */
export const MILLY: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.3, z: 0.1 },
  { at: 1, fuss: "Right", x: -0.22, z: -0.02 },
  { at: 2, fuss: "Right", x: -0.3, z: 0.1 },
  { at: 3, fuss: "Left", x: 0.22, z: -0.02 },
  { at: 4, fuss: "Left", x: 0.3, z: 0.1 },
  { at: 5, fuss: "Right", x: -0.22, z: -0.02 },
  { at: 6, fuss: "Right", x: -0.3, z: 0.02 },
  { at: 7, fuss: "Left", x: 0.22, z: -0.02 },
];
/** Milly Rock und Woah: die Arme wischen abwechselnd weit im Kreis vor der Brust, auf der Sieben rasten beide Fäuste ein */
export function millyRock(b: number): Pose {
  const n = 8;
  const dauer = 0.5;
  const [links, rechts] = [landeOrt(MILLY, "Left", b, n, dauer), landeOrt(MILLY, "Right", b, n, dauer)];
  const last = Math.cos((Math.PI * (b - 0.25)) / 2);
  // der Woah: Anlauf ab der Fünf, sitzt auf der Sechs (gezählt ab null) und bleibt kurz stehen
  const woah = weich((b - 5) / 1) * (1 - weich((b - 7) / 0.95));
  const einrasten = stoss(abstand(b, 6, n), 0.35, 0.7);
  const wippe = aufSchlag(b) * (1 - woah);
  const fuss = (o: typeof links): Fuss => ({ x: o.x, z: o.z, y: 0.08 * o.luft, spitze: 0.3 * o.luft, aus: 0.35 });
  const arm = (v: number): Hand => {
    // Kreis über zwei Schläge, die Arme um einen halben versetzt: außen ausholen, vor der Brust nach innen wischen
    const w = Math.PI * b + (v > 0 ? 0 : Math.PI);
    const kreis: Hand = {
      raum: "brust",
      ort: [v * (0.35 + 0.24 * Math.cos(w)), 0.03 + 0.2 * Math.sin(w) + 0.05 * v, 0.37 - 0.05 * Math.cos(w)],
      ellbogen: [v, -0.35, -0.3],
    };
    const fest: Hand = {
      raum: "brust",
      ort: [v * 0.27 - 0.1, (v > 0 ? 0.04 : 0.2) - 0.06 * einrasten, 0.36 + 0.04 * einrasten],
      ellbogen: [v, -0.4, -0.2],
    };
    return mischHand(kreis, fest, woah);
  };
  return {
    huefte: {
      x: 0.07 * last,
      y: 0.875 - 0.035 * wippe - 0.05 * einrasten,
      z: -0.07,
      neigung: [0.12, 0.14 * last * (1 - woah), -0.05 * last],
    },
    rumpf: [0.1 + 0.05 * einrasten, -0.05 * last, 0.04 * last + 0.07 * woah],
    brust: [0.04 + 0.05 * einrasten, -0.14 * last * (1 - woah) - 0.12 * woah, 0.05 * last + 0.06 * woah],
    hals: [-0.08, 0.06 * last, 0],
    kopf: [-0.1 + 0.12 * wippe + 0.16 * einrasten, 0.08 * last, 0.1 * woah],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Fuß auf der Box: vier Schläge steht der linke Fuß vorn, dann der rechte */
export const BOXFUSS: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.2, z: 0.3 },
  { at: 3, fuss: "Left", x: 0.22, z: -0.08 },
  { at: 4, fuss: "Right", x: -0.2, z: 0.3 },
  { at: 7, fuss: "Right", x: -0.22, z: -0.08 },
];
/** Deutschrock: Ausfallschritt an die Bühnenkante, die Faust der anderen Seite reckt sich auf jeden Schlag über die Menge */
export function boxfuss(b: number): Pose {
  const n = 8;
  const dauer = 0.75;
  const [links, rechts] = [landeOrt(BOXFUSS, "Left", b, n, dauer), landeOrt(BOXFUSS, "Right", b, n, dauer)];
  const schlag = aufSchlag(b, 1.3);
  // 1 = linker Fuß vorn, −1 = rechter
  const vorn = Math.max(-1, Math.min(1, 1.6 * Math.cos((Math.PI * (b - 1.4)) / 4)));
  const tiefe = Math.abs(vorn);
  const fuss = (o: typeof links): Fuss => ({ x: o.x, z: o.z, y: 0.12 * o.luft, spitze: 0.15 * o.luft, aus: 0.28 });
  const arm = (v: number): Hand => {
    // Faust oben, solange der andere Fuß vorn steht
    const oben = weich((1 - v * vorn) / 2);
    const faust: Hand = {
      raum: "brust",
      ort: [v * 0.36, 0.5 + 0.2 * schlag, 0.24 + 0.05 * schlag],
      ellbogen: [v, -0.3, 0.1],
    };
    // die andere stützt sich auf das vordere Knie
    const knie: Hand = { raum: "brust", ort: [v * 0.3, -0.26, 0.33], ellbogen: [v, 0, -0.4] };
    return imBogen(mischHand(knie, faust, oben), v, oben, 0.17);
  };
  return {
    huefte: {
      x: 0.05 * vorn,
      y: 0.875 - 0.03 * schlag,
      z: 0.02 + 0.07 * tiefe,
      neigung: [0.1, -0.1 * vorn, 0],
    },
    rumpf: [0.1 + 0.05 * schlag, 0.04 * vorn, 0.03 * vorn],
    brust: [0.04 + 0.04 * schlag, 0.12 * vorn, 0.04 * vorn],
    hals: [-0.1 + 0.08 * schlag, -0.03 * vorn, 0],
    kopf: [-0.16 + 0.14 * schlag, -0.04 * vorn, 0],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Pogo: auf jedem Schlag landen beide Füße, dazwischen springt er; die Schultern rempeln abwechselnd, zuletzt beide Fäuste hoch */
export function pogo(b: number): Pose {
  const phase = b - Math.floor(b);
  // ein Drittel des Schlags am Boden, dann fliegt er
  const flug = Math.sin(Math.PI * klemm((phase - 0.22) / 0.78)) ** 1.2;
  const landung = stoss(abstand(b, Math.round(b), 8), 0.05, 0.4);
  const rempel = Math.sin((Math.PI * (b - 0.3)) / 2);
  const hoch = weich((b - 4.4) / 1) * (1 - weich((b - 7) / 0.95));
  const fuss = (s: Seite): Fuss => ({
    x: vorzeichen(s) * 0.16,
    z: -0.02 - 0.06 * flug,
    y: 0.2 * flug,
    spitze: 0.55 * flug,
    aus: 0.25,
  });
  const arm = (v: number): Hand => {
    const eng: Hand = {
      raum: "brust",
      ort: [v * 0.27, 0.0 + 0.08 * flug, 0.3 - 0.06 * v * rempel],
      ellbogen: [v * 0.6, -0.8, -0.2],
    };
    const faust: Hand = { raum: "brust", ort: [v * 0.28, 0.54 + 0.14 * flug, 0.2], ellbogen: [v, -0.2, 0.1] };
    return imBogen(mischHand(eng, faust, hoch), v, hoch, 0.17);
  };
  return {
    huefte: { x: 0, y: 0.915 - 0.06 * landung + 0.13 * flug, z: -0.02, neigung: [0.06 + 0.05 * landung, 0.16 * rempel, 0] },
    rumpf: [0.06 + 0.07 * landung, 0.08 * rempel, 0.04 * rempel],
    brust: [0.04 + 0.05 * landung, 0.18 * rempel, 0.05 * rempel],
    hals: [-0.05 + 0.1 * landung, -0.16 * rempel, 0],
    kopf: [-0.08 + 0.18 * landung, -0.18 * rempel, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Hymne: breit stehen und langsam wiegen – die Hand auf dem Herzen, dann beide Arme weit ausgebreitet zur Menge */
export function hymne(b: number): Pose {
  const seite = Math.sin((Math.PI * b) / 2);
  const atem = Math.sin((Math.PI * b) / 4);
  const weit = weich((b - 3) / 1.8) * (1 - weich((b - 6.4) / 1.6));
  const arm = (v: number): Hand => {
    const ruhe: Hand =
      v < 0
        ? { raum: "brust", ort: [0.05, 0.06, 0.24], ellbogen: [-0.8, -0.7, 0.1] }
        : { raum: "brust", ort: [0.33, -0.36, 0.1], ellbogen: [0.6, 0, -0.8] };
    const offen: Hand = { raum: "brust", ort: [v * 0.56, 0.3 + 0.04 * v * seite, 0.24], ellbogen: [v * 0.4, -1, -0.2] };
    return imBogen(mischHand(ruhe, offen, weit), v, weit, 0.12);
  };
  // die Ferse des entlasteten Beins löst sich
  const fuss = (s: Seite): Fuss => {
    const frei = klemm(-vorzeichen(s) * seite);
    return { x: vorzeichen(s) * 0.21, z: s === "Left" ? 0.05 : 0, y: 0.03 * frei, spitze: 0.22 * frei, aus: 0.28 };
  };
  return {
    huefte: { x: 0.1 * seite, y: 0.92 - 0.01 * aufSchlag(b), z: 0, neigung: [0, 0.04 * seite, -0.04 * seite] },
    rumpf: [0.02 - 0.06 * weit, 0.03 * seite, 0.04 * seite],
    brust: [0.02 - 0.1 * weit - 0.02 * atem, 0.03 * seite, 0.05 * seite],
    hals: [-0.05 * weit, 0, 0.02 * seite],
    kopf: [0.08 * (1 - weit) - 0.12 * weit, 0.06 * seite, 0.06 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
