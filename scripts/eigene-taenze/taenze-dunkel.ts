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

/** Tänze für dunkle, kühle und schwebende Musik: Gothic, Industrial, Ambient und Alternative. Gebaut wie die übrigen in taenze.ts. */
const N = 8;

/** Gothic: zwei Schritte vor, zwei zurück, dann einmal zu jeder Seite */
export const GOTHIC: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.08, z: 0.2 },
  { at: 1, fuss: "Right", x: -0.09, z: 0.26 },
  { at: 2, fuss: "Left", x: 0.1, z: -0.02 },
  { at: 3, fuss: "Right", x: -0.1, z: -0.08 },
  { at: 4, fuss: "Left", x: 0.3, z: 0 },
  { at: 5, fuss: "Right", x: 0.04, z: -0.02 },
  { at: 6, fuss: "Right", x: -0.28, z: 0 },
  { at: 7, fuss: "Left", x: -0.03, z: -0.02 },
];
/** Gothic: streift vor dem Gesicht Spinnweben zur Seite, erst mit rechts, dann mit links; der Blick ist gesenkt und hebt sich mit der Hand */
export function gothic(b: number): Pose {
  const dauer = 0.75;
  const k = gewicht(GOTHIC, b, N, dauer, 0.55);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(GOTHIC, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.05 * o.luft, spitze: 0.3 * o.luft, aus: 0.16 };
  };
  const zug = (v: number) => stoss(abstand(b, v < 0 ? 2.4 : 6.4, N), 1.6, 1.3);
  const arm = (v: number): Hand => {
    const h = (x: number, y: number, z: number, e: Hand["ellbogen"]): Hand => ({
      raum: "brust",
      ort: [v * x, y, z],
      ellbogen: e,
    });
    const ruht = h(0.27, -0.38, 0.04, [v * 0.7, -0.1, -0.7]);
    // greift tief auf der anderen Seite zu, zieht vor dem Gesicht hoch und öffnet nach außen
    const t = v < 0 ? 0 : 4;
    return handFolge(
      b,
      N,
      [
        [t + 0.6, h(-0.06, -0.12, 0.34, [v, -0.4, 0])],
        [t + 1.8, h(0.04, 0.34, 0.36, [v, -0.4, 0.2])],
        [t + 3, h(0.46, 0.34, 0.24, [v, -0.6, 0])],
        [t + 4.6, ruht],
      ],
      1.4,
    );
  };
  const [links, rechts] = [zug(1), zug(-1)];
  const wiegt = Math.sin((Math.PI * b) / 2);
  return {
    huefte: {
      x: 0.85 * k.x,
      y: 0.9 - 0.018 * aufSchlag(b),
      z: 0.85 * k.z,
      neigung: [0.03, 0.12 * (links - rechts), -0.04 * wiegt],
    },
    rumpf: [0.06, 0.1 * (links - rechts), 0.02 * wiegt],
    brust: [0.08 - 0.12 * Math.max(links, rechts), 0.1 * (links - rechts), 0.05 * wiegt],
    hals: [0.06, 0, 0],
    kopf: [0.16 - 0.24 * Math.max(links, rechts), 0.1 * (links - rechts), 0.05 * wiegt],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Industrial: breit und schwer, jeder Schlag ein Stampfer */
export const INDUSTRIAL: readonly Landung[] = Array.from({ length: N }, (_, at) => ({
  at,
  fuss: at % 2 ? "Right" : "Left",
  x: at % 2 ? -0.2 : 0.2,
  z: at % 4 < 2 ? 0.05 : -0.03,
}));
/** Industrial: stampft wie eine Maschine, die Arme rasten auf jedem Schlag in die nächste Stellung ein */
export function industrial(b: number): Pose {
  const dauer = 0.62;
  const last = lastVon(INDUSTRIAL, b, N, dauer);
  const wucht = stoss(abstand(b, 0, 1), 0.25, 0.6);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(INDUSTRIAL, s, b, N, dauer);
    return { x: o.x, z: o.z + 0.08 * o.luft, y: 0.17 * o.luft, spitze: 0.15 * o.luft, aus: 0.24 };
  };
  const arm = (v: number): Hand => {
    const h = (x: number, y: number, z: number, e: Hand["ellbogen"]): Hand => ({
      raum: "brust",
      ort: [v * x, y, z],
      ellbogen: e,
    });
    const hoch = h(0.38, 0.4, 0.24, [v, -0.5, 0.1]);
    const tief = h(0.4, -0.26, 0.2, [v, 0.1, -0.5]);
    const kreuz = h(-0.05, 0.06, 0.34 + 0.03 * v, [v, -0.5, 0.1]);
    const aussen = h(0.52, 0.02, 0.22, [v * 0.6, -0.9, -0.4]);
    const [a, z] = v > 0 ? [hoch, tief] : [tief, hoch];
    return handFolge(
      b,
      N,
      [
        [0, a],
        [1, z],
        [2, a],
        [3, kreuz],
        [4, aussen],
        [5, kreuz],
        [6, aussen],
        [7, z],
      ],
      0.6,
    );
  };
  return {
    huefte: { x: 0.06 * last, y: 0.885 - 0.045 * wucht, z: 0, neigung: [0.05, 0.05 * last, 0] },
    rumpf: [0.05 + 0.04 * wucht, -0.05 * last, 0],
    brust: [0.04 + 0.05 * wucht, -0.08 * last, 0],
    hals: [0, 0, 0],
    kopf: [-0.04 + 0.16 * wucht, 0, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Ambient: beide Füße bleiben stehen, das Gewicht wandert, die Arme steigen und sinken im Wechsel wie in Zeitlupe unter Wasser */
export function schweben(b: number): Pose {
  const phase = (2 * Math.PI * b) / N;
  const wiegt = Math.sin(phase);
  const atem = Math.sin(2 * phase);
  const arm = (v: number): Hand => {
    // links steigt, während rechts sinkt; die Hand schleppt hinterher
    const hoehe = Math.sin(phase + (v * Math.PI) / 2);
    const weite = Math.cos(phase + (v * Math.PI) / 2);
    return {
      raum: "brust",
      ort: [v * (0.42 + 0.07 * weite), 0.12 + 0.32 * hoehe, 0.27 + 0.06 * weite],
      ellbogen: [v, -0.55, -0.15],
    };
  };
  const fuss = (v: number): Fuss => ({ x: v * 0.2, z: -0.05 * v, aus: 0.25 });
  return {
    huefte: {
      x: 0.11 * wiegt,
      y: 0.9 + 0.012 * atem,
      z: 0.02 * Math.cos(phase),
      neigung: [0.02, 0.12 * Math.cos(phase), -0.04 * wiegt],
    },
    rumpf: [0.02 - 0.03 * atem, 0.08 * Math.cos(phase), 0.05 * wiegt],
    brust: [-0.02 - 0.05 * atem, 0.1 * Math.cos(phase), 0.08 * wiegt],
    hals: [0, 0, 0],
    kopf: [-0.05 - 0.05 * atem, 0.12 * Math.cos(phase), 0.1 * wiegt],
    fuesse: { Left: fuss(1), Right: fuss(-1) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Alternative: kleiner Schritt zur Seite, Tipp, zurück, Tipp */
export const INDIE: readonly Landung[] = [0, 4].flatMap((t): Landung[] => [
  { at: t, fuss: "Left", x: 0.24, z: 0.03 },
  { at: t + 1, fuss: "Right", x: -0.02, z: 0.05 },
  { at: t + 2, fuss: "Right", x: -0.24, z: -0.02 },
  { at: t + 3, fuss: "Left", x: 0.02, z: 0.05 },
]);
/** Alternative: in sich versunken – nickt im Takt, die Schultern rollen, die Arme baumeln; dann geht eine Hand locker in die Luft */
export function indie(b: number): Pose {
  const dauer = 0.65;
  const k = gewicht(INDIE, b, N, dauer, 0.5);
  const wiegt = Math.sin((Math.PI * (b + 0.5)) / 2);
  const nick = aufSchlag(b);
  const oben = weich((b - 3.6) / 1.2) * (1 - weich((b - 6.8) / 1.1));
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(INDIE, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.055 * o.luft, spitze: 0.3 * o.luft, aus: 0.18 };
  };
  const arm = (v: number): Hand => {
    const baumelt: Hand = {
      raum: "brust",
      ort: [v * (0.31 + 0.03 * nick), -0.3 + 0.05 * nick, 0.17 - 0.09 * v * wiegt],
      ellbogen: [v * 0.7, -0.3, -0.8],
    };
    if (v > 0) return baumelt;
    const luft: Hand = { raum: "brust", ort: [-0.3 + 0.05 * wiegt, 0.44 + 0.04 * nick, 0.24], ellbogen: [-1, -0.5, 0.1] };
    return imBogen(mischHand(baumelt, luft, oben), -1, oben, 0.16);
  };
  return {
    huefte: { x: 0.8 * k.x, y: 0.905 - 0.03 * nick, z: 0.8 * k.z, neigung: [0.03, 0.1 * wiegt, -0.03 * wiegt] },
    rumpf: [0.04 + 0.02 * nick, -0.06 * wiegt, 0.02 * wiegt],
    brust: [0.05 + 0.04 * nick, -0.12 * wiegt, -0.05 * wiegt],
    hals: [0.03, 0, 0],
    kopf: [0.02 + 0.16 * nick - 0.1 * oben, 0.06 * wiegt, -0.08 * wiegt],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
