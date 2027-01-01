import { type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { abstand, aufSchlag, gewicht, imBogen, landeOrt, lastVon, mischHand, stoss, weich, type Landung } from "./hilfen";

/**
 * Rap-Refrain in vollem Tempo: Roger Rabbit, Raise the Roof, Woah und Harlem Shake. Die aufgenommenen Hip-Hop-Tänze wirken ab etwa 160 BPM
 * gehetzt und fehlen dort im Refrain (`vollesTempo` in lib/dance/plan.ts) – diese hier bleiben auch dann ruhig in Händen und Füßen.
 */
const N = 8;
const schrittFuss =
  (schritte: readonly Landung[], b: number, dauer: number, hoehe: number, aus: number) =>
  (s: Seite): Fuss => {
    const o = landeOrt(schritte, s, b, N, dauer);
    return { x: o.x, z: o.z, y: hoehe * o.luft, spitze: 0.35 * o.luft, aus };
  };

/** Roger Rabbit: ein Fuß kreuzt hinter den anderen und springt wieder heraus, dann der andere */
export const ROGER: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Right" as const, x: 0.06, z: -0.28 },
  { at: v + 1, fuss: "Right" as const, x: -0.25, z: 0.04 },
  { at: v + 2, fuss: "Left" as const, x: -0.06, z: -0.28 },
  { at: v + 3, fuss: "Left" as const, x: 0.25, z: 0.04 },
]);
/** Roger Rabbit: beim Kreuzen nach hinten ziehen die Fäuste die Jacke auf, beim Heraushüpfen schnellen sie vor der Brust zusammen */
export function rogerRabbit(b: number): Pose {
  const dauer = 0.62;
  const k = gewicht(ROGER, b, N, dauer, 0.5);
  const hinten = (1 + Math.cos(Math.PI * b)) / 2;
  const seite = -Math.cos((Math.PI * (b - 0.2)) / 2);
  const wippe = aufSchlag(b);
  const fuss = schrittFuss(ROGER, b, dauer, 0.15, 0.25);
  const arm = (v: number): Hand => {
    const vorn: Hand = { raum: "brust", ort: [v * 0.1, 0.1, 0.4], ellbogen: [v, -0.5, 0.3] };
    const auf: Hand = { raum: "brust", ort: [v * 0.44, 0.1, 0.2], ellbogen: [v * 0.9, -0.5, -0.5] };
    return mischHand(vorn, auf, hinten);
  };
  return {
    huefte: { x: 0.5 * k.x, y: 0.885 - 0.035 * wippe, z: 0.5 * k.z - 0.02, neigung: [0.14, 0.14 * seite * hinten, 0.04 * seite] },
    rumpf: [0.12 - 0.08 * hinten, 0.04 * seite, 0],
    brust: [0.08 - 0.14 * hinten, 0.1 * seite * hinten, 0.05 * seite],
    hals: [-0.04, 0, 0],
    kopf: [-0.1 + 0.14 * wippe, -0.06 * seite, 0.05 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Raise the Roof: zur Seite, heran, zurück, heran */
export const DACH: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.38, z: 0.02 },
  { at: 1, fuss: "Right", x: 0.02, z: 0 },
  { at: 2, fuss: "Right", x: -0.38, z: 0.02 },
  { at: 3, fuss: "Left", x: -0.02, z: 0 },
  { at: 4, fuss: "Left", x: 0.38, z: 0.02 },
  { at: 5, fuss: "Right", x: 0.02, z: 0 },
  { at: 6, fuss: "Right", x: -0.38, z: 0.02 },
  { at: 7, fuss: "Left", x: -0.02, z: 0 },
];
/** Raise the Roof: beide flachen Hände schieben auf jeden Schlag das Dach höher, die Ellbogen bleiben gebeugt */
export function dachHoch(b: number): Pose {
  const dauer = 0.6;
  const k = gewicht(DACH, b, N, dauer, 0.6);
  const schub = aufSchlag(b);
  const seite = Math.sin((Math.PI * (b + 0.5)) / 2);
  const fuss = schrittFuss(DACH, b, dauer, 0.11, 0.3);
  const arm = (v: number): Hand => ({
    raum: "brust",
    ort: [v * (0.38 - 0.03 * schub), 0.44 + 0.19 * schub, 0.2],
    ellbogen: [v, -0.7, 0.15],
  });
  return {
    huefte: { x: 0.8 * k.x, y: 0.86 + 0.03 * schub, z: -0.04, neigung: [0.05, 0.05 * seite, 0.05 * seite] },
    rumpf: [0.06 - 0.05 * schub, 0, -0.05 * seite],
    brust: [0.04 - 0.08 * schub, 0.05 * seite, -0.05 * seite],
    hals: [0, 0, 0],
    kopf: [0.02 - 0.14 * schub, 0.05 * seite, 0.05 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Woah: zwei Schritte am Platz, auf dem Stopp steht der Fuß breit */
export const WOAH: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.16, z: 0.02 },
  { at: 1, fuss: "Right", x: -0.14, z: 0.02 },
  { at: 2, fuss: "Left", x: 0.34, z: 0.08 },
  { at: 4, fuss: "Right", x: -0.16, z: 0.02 },
  { at: 5, fuss: "Left", x: 0.14, z: 0.02 },
  { at: 6, fuss: "Right", x: -0.34, z: 0.08 },
];
/** Woah: die Fäuste rollen vor der Brust einen Kreis und bleiben auf der Drei hart stehen, der Körper fällt mit hinein – links, dann rechts */
export function woah(b: number): Pose {
  const dauer = 0.6;
  const k = gewicht(WOAH, b, N, dauer, 0.6);
  const halb = b % 4;
  // steht auf der Drei (Schlag 2) und hält bis kurz vor die nächste Eins
  const stopp = weich((halb - 1.55) / 0.45) * (1 - weich((halb - 3.1) / 0.8));
  const nach = (at: number) => stoss(abstand(b, at + 0.6, N), 1, 1.4);
  const seite = nach(2) - nach(6);
  const wippe = aufSchlag(b) * (1 - stopp);
  const last = lastVon(WOAH, b, N, dauer);
  // eine Umdrehung zwischen Zwei und Drei, ein halber Schlag Anlauf
  const winkel = 2 * Math.PI * weich((halb - 0.7) / 1.3) * (b < 4 ? 1 : -1);
  const fuss = schrittFuss(WOAH, b, dauer, 0.09, 0.32);
  const arm = (v: number): Hand => {
    const rolle: Hand = {
      raum: "brust",
      ort: [v * 0.2 + 0.11 * Math.sin(winkel), 0.1 - 0.11 * (1 - Math.cos(winkel)), 0.4],
      ellbogen: [v, -0.5, 0.15],
    };
    // im Stopp sitzt die Faust der Schrittseite außen und tief, die andere hoch vor der Brust
    const aussen = (v * seite + 1) / 2;
    const steht: Hand = { raum: "brust", ort: [v * (0.2 + 0.16 * aussen), 0.16 - 0.2 * aussen, 0.4], ellbogen: [v, -0.5, 0.15] };
    return mischHand(rolle, steht, stopp);
  };
  return {
    huefte: {
      x: 0.8 * k.x,
      y: 0.895 - 0.03 * wippe - 0.085 * stopp,
      z: 0.6 * k.z - 0.05,
      neigung: [0.08 + 0.05 * stopp, 0.1 * seite, 0.05 * last],
    },
    rumpf: [0.07 + 0.08 * stopp, 0.05 * seite, -0.08 * seite],
    brust: [0.04 + 0.06 * stopp, 0.12 * seite, -0.08 * seite],
    hals: [-0.02, 0, 0],
    kopf: [-0.06 + 0.12 * wippe + 0.08 * stopp, 0.06 * seite, 0.1 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Harlem Shake: breiter Stand, der Oberkörper wirft sich auf jeden Schlag zur anderen Seite, die Schulter schnellt hoch; dann fliegen die Arme mit */
export function harlemShake(b: number): Pose {
  // schneller Wurf, kurzer Halt: schärfer als ein Pendel
  const pendel = Math.cos(Math.PI * b);
  const wurf = Math.sign(pendel) * Math.abs(pendel) ** 0.7;
  const weit = weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));
  const wippe = aufSchlag(b);
  const fuss = (v: number): Fuss => {
    // die Ferse der entlasteten Seite hebt sich, der Ballen bleibt stehen
    const frei = Math.max(0, -v * pendel);
    return { x: v * 0.27, z: 0.03 * v, y: 0.05 * frei, spitze: 0.4 * frei, aus: 0.35 };
  };
  const arm = (v: number): Hand => {
    const nah: Hand = {
      raum: "brust",
      ort: [v * 0.34 + 0.04 * wurf, -0.1 + 0.12 * v * wurf, 0.26],
      ellbogen: [v, -0.3, -0.4],
    };
    const schwung: Hand = {
      raum: "brust",
      ort: [v * 0.36 + 0.12 * wurf, 0.12 + 0.14 * v * wurf, 0.34],
      ellbogen: [v, -0.5, -0.1],
    };
    return imBogen(mischHand(nah, schwung, weit), v, weit, 0.04);
  };
  return {
    huefte: { x: 0.09 * pendel, y: 0.865 - 0.035 * wippe, z: -0.05, neigung: [0.08, 0.06 * wurf, 0.07 * pendel] },
    rumpf: [0.08, 0.08 * wurf, -0.12 * wurf],
    brust: [0.04 + 0.04 * wippe, 0.16 * wurf, -0.14 * wurf],
    hals: [-0.02, 0, 0.06 * wurf],
    kopf: [-0.06 + 0.08 * wippe, -0.08 * wurf, 0.12 * wurf],
    fuesse: { Left: fuss(1), Right: fuss(-1) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
