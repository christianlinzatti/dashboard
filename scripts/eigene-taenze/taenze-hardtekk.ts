import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { abstand, aufSchlag, gewicht, landeOrt, lastVon, misch, mischHand, stoss, weich, type Landung } from "./hilfen";

/**
 * Hardtekk: Tekk-Stampfen, Hacken-Spitze, Doppelkick, Ellbogen-Pumpen und Tekk-Wippen für ruhige Stellen. Anders als beim Techno arbeiten
 * die Füße auch auf den halben Schlägen, der Stand ist tief und die Arme bleiben eng am Körper – große Gesten kämen bei 180 BPM nicht mit.
 */
const N = 8;
/** gestrecktes Bein (m): beim Kick schwingt es im Bogen um die Hüfte */
const BEIN = 0.8;
/** 1 in der zweiten Hälfte des Tanzes, weich hinein und hinaus */
const zweiteHaelfte = (b: number) => weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));

/** Tekk-Stampfen: Tritt auf jeden Schlag, auf drei und sieben drei schnelle hintereinander – so wechselt jedes Mal der Fuß, der beginnt */
export const TEKKSTAMPFEN: readonly Landung[] = [0, 4].flatMap((v) => {
  const [a, c] = v ? (["Left", "Right"] as const) : (["Right", "Left"] as const);
  const x = (s: Seite, weite: number) => vorzeichen(s) * weite;
  return [
    { at: v, fuss: a, x: x(a, 0.2), z: 0.08 },
    { at: v + 1, fuss: c, x: x(c, 0.2), z: 0.08 },
    { at: v + 2, fuss: a, x: x(a, 0.17), z: -0.03 },
    { at: v + 2.5, fuss: c, x: x(c, 0.17), z: -0.03 },
    { at: v + 3, fuss: a, x: x(a, 0.17), z: 0.02 },
  ];
});
/** Tekk-Stampfen: tief in den Knien, der Oberkörper fällt in jeden Tritt; erst hacken die Unterarme dagegen, dann hämmern beide Fäuste neben dem Kopf */
export function tekkStampfen(b: number): Pose {
  const dauer = 0.46;
  const k = gewicht(TEKKSTAMPFEN, b, N, dauer, 0.35);
  const last = lastVon(TEKKSTAMPFEN, b, N, dauer);
  const wucht = Math.max(...TEKKSTAMPFEN.map((s) => stoss(abstand(b, s.at, N), 0.1, 0.38)));
  // die Fäuste holen länger aus als die Knie, sonst rasen sie bei 180 BPM
  const faust = Math.max(...TEKKSTAMPFEN.map((s) => stoss(abstand(b, s.at, N), 0.3, 0.45)));
  const oben = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(TEKKSTAMPFEN, s, b, N, dauer);
    return { x: o.x, z: o.z + 0.1 * o.luft, y: 0.2 * o.luft, spitze: 0.3 * o.luft, aus: 0.24 };
  };
  const arm = (v: number): Hand => {
    const runter = Math.max(0, Math.min(1, 0.5 - 0.9 * v * last));
    const hacken: Hand = {
      raum: "brust",
      ort: [v * misch(0.24, 0.19, runter), misch(0.1, -0.16, runter), misch(0.3, 0.38, runter)],
      ellbogen: [v, -0.7, 0.2],
    };
    const haemmern: Hand = { raum: "brust", ort: [v * 0.33, 0.34 - 0.13 * faust, 0.25 + 0.04 * faust], ellbogen: [v, -0.7, 0] };
    return mischHand(hacken, haemmern, oben);
  };
  return {
    huefte: {
      x: 0.7 * k.x,
      y: 0.875 - 0.05 * wucht,
      z: 0.6 * k.z - 0.07,
      neigung: [0.16 + 0.05 * wucht, 0.14 * last, -0.05 * last],
    },
    rumpf: [0.12 + 0.07 * wucht, -0.06 * last, 0.04 * last],
    brust: [0.06 + 0.06 * wucht - 0.05 * oben, -0.16 * last, 0.04 * last],
    hals: [-0.14 + 0.06 * wucht, 0.04 * last, 0],
    kopf: [-0.16 + 0.22 * wucht, 0.06 * last, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Hacken-Spitze: H = Ferse vorn aufgesetzt, S = Fußspitze hinten, M = steht unter dem Körper */
type Stelle = "H" | "S" | "M";
/** was das rechte Bein auf jedem halben Schlag tut – vier Schläge ruhig, dann doppelt so schnell; links dasselbe, wenn rechts fertig ist */
const SPITZE_LANGSAM: ReadonlyArray<readonly [number, Stelle]> = [
  [0, "H"],
  [1, "S"],
  [1.5, "M"],
];
const SPITZE_SCHNELL: ReadonlyArray<readonly [number, Stelle]> = [
  [0, "H"],
  [0.5, "S"],
  [1, "H"],
  [1.5, "M"],
];
const versetzt = (folge: ReadonlyArray<readonly [number, Stelle]>, um: number) => folge.map(([at, w]) => [at + um, w] as const);
export const HACKENSPITZE: Record<Seite, ReadonlyArray<readonly [number, Stelle]>> = {
  Right: [...SPITZE_LANGSAM, ...versetzt(SPITZE_SCHNELL, 4)],
  Left: [...versetzt(SPITZE_LANGSAM, 2), ...versetzt(SPITZE_SCHNELL, 6)],
};
const STELLE: Record<Stelle, { x: number; z: number; y: number; spitze: number }> = {
  H: { x: 0.15, z: 0.34, y: 0.03, spitze: -0.5 },
  S: { x: 0.08, z: -0.3, y: 0.11, spitze: 0.85 },
  M: { x: 0.12, z: 0, y: 0, spitze: 0 },
};
/** so lange ist der Fuß höchstens unterwegs (Schläge) */
const SPITZE_DAUER = 0.48;
/** Hacken-Spitze: das Standbein federt, das andere tippt Ferse vorn und Spitze hinten; beide Unterarme schlenkern quer vor dem Bauch dagegen */
export function hackenSpitze(b: number): Pose {
  const stand = (s: Seite) => {
    const folge = HACKENSPITZE[s];
    const i = folge.reduce((a, [at], j) => ((at - b + N) % N < (folge[a]![0] - b + N) % N ? j : a), 0);
    const [von, nach] = [STELLE[folge.at(i - 1)![1]], STELLE[folge[i]![1]]];
    const w = weich(1 - ((folge[i]![0] - b + N) % N) / SPITZE_DAUER);
    const luft = Math.sin(Math.PI * w) * Math.min(1, Math.abs(von.z - nach.z) * 2.2);
    return {
      x: misch(von.x, nach.x, w),
      z: misch(von.z, nach.z, w),
      y: misch(von.y, nach.y, w) + 0.1 * luft,
      spitze: misch(von.spitze, nach.spitze, w),
      luft,
    };
  };
  const [links, rechts] = [stand("Left"), stand("Right")];
  // rechts arbeitet auf 0–2 und 4–6, links dazwischen; das Gewicht liegt auf dem anderen Bein
  const seite = Math.cos((Math.PI * (b - 0.7)) / 2);
  const schnell = zweiteHaelfte(b);
  const feder = misch(aufSchlag(b), aufSchlag(2 * b), 0.35);
  // die Arme gehen der Ferse entgegen
  const vor = (rechts.z - links.z) / 0.34;
  const fuss = (s: Seite, o: typeof links): Fuss => ({ x: vorzeichen(s) * o.x, z: o.z, y: o.y, spitze: o.spitze, aus: 0.18 });
  const arm = (v: number): Hand => {
    const schlenkern: Hand = {
      raum: "brust",
      ort: [v * 0.25 - 0.1 * vor, -0.12 + 0.05 * v * vor, 0.33],
      ellbogen: [v, -0.6, -0.1],
    };
    const hoch: Hand = { raum: "brust", ort: [v * 0.27 - 0.08 * vor, 0.12 + 0.05 * v * vor, 0.34], ellbogen: [v, -0.7, 0.1] };
    return mischHand(schlenkern, hoch, schnell);
  };
  return {
    huefte: { x: 0.06 * seite, y: 0.885 - 0.03 * feder, z: -0.05, neigung: [0.1 - 0.03 * vor * seite, 0.12 * vor, 0.04 * seite] },
    rumpf: [0.1 + 0.03 * feder, -0.08 * vor, -0.03 * seite],
    brust: [0.06 + 0.03 * feder, -0.12 * vor, -0.02 * seite],
    hals: [-0.08, 0.04 * vor, 0],
    kopf: [-0.06 + 0.12 * feder, 0.05 * vor, 0],
    fuesse: { Left: fuss("Left", links), Right: fuss("Right", rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Doppelkick, je halben Schlag über vier Schläge: 0.85 = Kick, −0.35 = Ferse holt hinten aus, 0 = trägt */
const KICKS: Record<Seite, readonly number[]> = {
  Right: [0.75, 0.85, 0, 0, 0, 0, 0, -0.35],
  Left: [0, 0, 0, -0.35, 0.75, 0.85, 0, 0],
};
/** Doppelkick: zweimal schnell mit demselben Bein nach vorn, dann ein Tritt in den Boden – und das andere; die Fäuste ziehen beim Tritt nach unten */
export function doppelkick(b: number): Pose {
  const h = 2 * b;
  const h0 = Math.floor(h + 1e-9);
  const phase = Math.max(0, h - h0);
  const schwung = (s: Seite) => {
    const [von, nach] = [KICKS[s][h0 % 8]!, KICKS[s][(h0 + 1) % 8]!];
    // zwischen den beiden Kicks zieht das Knie den Fuß halb zurück
    const zurueck = von > 0.5 && nach > 0.5 ? 0.35 * Math.sin(Math.PI * phase) : 0;
    return misch(von, nach, weich((phase - 0.06) / 0.88)) - zurueck;
  };
  const [links, rechts] = [schwung("Left"), schwung("Right")];
  // Tritt auf 1, 3, 5 und 7; auf den übrigen Schlägen federt das Standbein
  const tritt = stoss(abstand(b, 1, 2), 0.12, 0.5);
  const faust = stoss(abstand(b, 1, 2), 0.4, 0.6);
  const feder = stoss(abstand(b, 0, 2), 0.12, 0.4);
  const seite = Math.cos((Math.PI * (b - 0.3)) / 2);
  const oben = zweiteHaelfte(b);
  const heben = (s: Seite) => Math.sin(Math.PI * phase) * Math.min(1, Math.abs(KICKS[s][(h0 + 1) % 8]! - KICKS[s][h0 % 8]!));
  const fuss = (s: Seite): Fuss => {
    const w = schwung(s);
    const [vor, rueck] = [Math.max(0, w), Math.max(0, -w)];
    return {
      x: vorzeichen(s) * misch(0.13, 0.1, vor),
      z: -0.04 + BEIN * Math.sin(0.82 * vor) - 0.32 * rueck,
      y: BEIN * (1 - Math.cos(0.82 * vor)) + 0.24 * rueck + 0.08 * heben(s),
      spitze: -0.1 * vor + 0.85 * rueck,
      aus: 0.16,
    };
  };
  const arm = (v: number): Hand => {
    const gegen = v * seite;
    const eng: Hand = {
      raum: "brust",
      ort: [v * 0.24, -0.02 + 0.1 * gegen - 0.13 * faust, 0.32 + 0.05 * gegen],
      ellbogen: [v * 0.8, -0.8, -0.3],
    };
    const hoch: Hand = { raum: "brust", ort: [v * 0.3, 0.36 - 0.18 * faust, 0.27], ellbogen: [v, -0.7, 0] };
    return mischHand(eng, hoch, oben);
  };
  const kick = Math.max(0, links, rechts);
  return {
    huefte: {
      x: 0.045 * seite,
      y: 0.895 - 0.055 * tritt - 0.02 * feder,
      z: -0.07,
      neigung: [0.08 - 0.07 * kick, 0.14 * seite, 0],
    },
    rumpf: [0.1 + 0.08 * tritt, -0.08 * seite, 0],
    brust: [0.06 + 0.07 * tritt, -0.14 * seite, 0],
    hals: [-0.09, 0.04 * seite, 0],
    kopf: [-0.1 + 0.2 * tritt + 0.06 * feder, 0.05 * seite, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Ellbogen-Pumpen: kurzer Schritt zur Seite, der andere Fuß stampft heran – jeder Schlag ein Tritt */
export const ELLBOGEN: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Right" as const, x: -0.34, z: 0.03 },
  { at: v + 1, fuss: "Left" as const, x: -0.04, z: 0.03 },
  { at: v + 2, fuss: "Left" as const, x: 0.34, z: 0.03 },
  { at: v + 3, fuss: "Right" as const, x: 0.04, z: 0.03 },
]);
/** Ellbogen-Pumpen: die Ellbogen sitzen an den Rippen und stoßen auf jeden halben Schlag nach hinten, erst beide zusammen, dann im Wechsel */
export function ellbogenPumpen(b: number): Pose {
  const dauer = 0.55;
  const k = gewicht(ELLBOGEN, b, N, dauer, 0.4);
  const seite = Math.cos((Math.PI * (b - 0.4)) / 2);
  const wucht = stoss(abstand(b, Math.round(b), N), 0.12, 0.45);
  const wechsel = zweiteHaelfte(b);
  const zusammen = aufSchlag(2 * b);
  const dreh = Math.cos(2 * Math.PI * b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(ELLBOGEN, s, b, N, dauer);
    return { x: o.x, z: o.z + 0.04 * o.luft, y: 0.14 * o.luft, spitze: 0.3 * o.luft, aus: 0.24 };
  };
  const arm = (v: number): Hand => {
    const zug = misch(zusammen, (1 + v * dreh) / 2, wechsel);
    return {
      raum: "brust",
      ort: [v * 0.25, -0.05 + misch(0.02, 0.16, wechsel) * (1 - zug), 0.4 - 0.15 * zug],
      ellbogen: [v * 0.9, -0.9, 0.3],
    };
  };
  return {
    huefte: { x: 0.75 * k.x, y: 0.875 - 0.045 * wucht, z: -0.05, neigung: [0.13, 0.05 * seite, 0.05 * seite] },
    rumpf: [0.1 + 0.06 * wucht, -0.1 * dreh * wechsel, -0.04 * seite],
    brust: [0.05 + 0.05 * wucht, -0.14 * dreh * wechsel, -0.04 * seite],
    hals: [-0.1, 0.1 * dreh * wechsel, 0],
    kopf: [-0.12 + 0.2 * wucht, 0.04 * seite, 0.04 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Tekk-Wippen: breiter Stand, alle zwei Schläge setzt ein Fuß kurz neu auf */
export const TEKKWIPPEN: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.25, z: 0.07 },
  { at: 2, fuss: "Left", x: 0.25, z: 0.07 },
  { at: 4, fuss: "Right", x: -0.22, z: -0.03 },
  { at: 6, fuss: "Left", x: 0.22, z: -0.03 },
];
/** Tekk-Wippen: der Bass sitzt in den Knien, der Kopf nickt tief; die Fäuste wippen vor dem Bauch, in der zweiten Hälfte kreisen sie umeinander */
export function tekkWippen(b: number): Pose {
  const dauer = 0.6;
  const k = gewicht(TEKKWIPPEN, b, N, dauer, 0.5);
  const seite = Math.cos((Math.PI * (b - 1.4)) / 2);
  const nick = stoss(abstand(b, Math.round(b), N), 0.3, 0.6);
  const kreist = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(TEKKWIPPEN, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.08 * o.luft, spitze: 0.3 * o.luft, aus: 0.26 };
  };
  const arm = (v: number): Hand => {
    const wippt: Hand = {
      raum: "brust",
      ort: [v * 0.2, -0.14 - 0.06 * nick + 0.03 * v * seite, 0.33],
      ellbogen: [v * 0.9, -0.6, -0.3],
    };
    const winkel = Math.PI * b + (v > 0 ? 0 : Math.PI);
    const kreis: Hand = {
      raum: "brust",
      ort: [v * 0.1, 0.0 + 0.09 * Math.sin(winkel), 0.38 + 0.07 * Math.cos(winkel)],
      ellbogen: [v, -0.4, 0.5],
    };
    return mischHand(wippt, kreis, kreist);
  };
  return {
    huefte: {
      x: 0.5 * k.x + 0.06 * seite,
      y: 0.89 - 0.04 * nick,
      z: 0.5 * k.z - 0.05,
      neigung: [0.1, 0.05 * seite, -0.05 * seite],
    },
    rumpf: [0.08 + 0.04 * nick, -0.05 * seite, 0.05 * seite],
    brust: [0.05 + 0.05 * nick, -0.08 * seite, 0.05 * seite],
    hals: [-0.04 + 0.06 * nick, 0, 0],
    kopf: [-0.06 + 0.24 * nick, 0.06 * seite, -0.04 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
