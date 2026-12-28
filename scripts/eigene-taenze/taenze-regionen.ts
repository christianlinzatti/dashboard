import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { abstand, aufSchlag, gewicht, imBogen, landeOrt, lastVon, misch, mischHand, stoss, weich, type Landung } from "./hilfen";

/**
 * Tänze für Musik aus aller Welt, zu der im Katalog nichts lag (gezählt, docs/KONZEPT.md, „Lücken im Repertoire“): Polka, Sirtaki,
 * Seemannstanz, Bhangra und Country. Gebaut wie die übrigen in taenze.ts.
 */
const N = 8;
/** gestrecktes Bein (m): beim Kick schwingt es im Bogen um die Hüfte */
const BEIN = 0.8;
/** 1 in der zweiten Hälfte des Tanzes, weich hinein und hinaus */
const zweiteHaelfte = (b: number) => weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));
/** Hand in der Taille, der Ellbogen zeigt nach außen */
const taille = (v: number): Hand => ({ raum: "brust", ort: [v * 0.4, -0.17, 0.05], ellbogen: [v, 0, -0.35] });

/** Polka: Schritt, heran, Schritt zur Seite – danach hüpft sie auf diesem Bein und zieht das andere Knie hoch */
const POLKA: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Left", x: 0.26, z: 0.04, dauer: 0.9 },
  { at: v + 0.5, fuss: "Right", x: 0.08, z: 0 },
  { at: v + 1, fuss: "Left", x: 0.32, z: 0.02 },
  { at: v + 2, fuss: "Right", x: -0.26, z: 0.04, dauer: 0.9 },
  { at: v + 2.5, fuss: "Left", x: -0.08, z: 0 },
  { at: v + 3, fuss: "Right", x: -0.32, z: 0.02 },
]);
/** Polka: von Seite zu Seite mit Hüpfer, die Hände in der Taille; in der zweiten Hälfte winkt eine Hand über dem Kopf */
export function polka(b: number): Pose {
  const dauer = 0.42;
  const k = gewicht(POLKA, b, N, dauer, 0.45);
  // Hüpfer auf dem „und“ nach der Zwei, dabei zieht das andere Knie hoch
  const huepf = stoss(abstand(b, 1.5, 2), 0.32, 0.36);
  const zu = Math.cos((Math.PI * (b - 0.7)) / 2);
  const winkt = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(POLKA, s, b, N, dauer);
    // frei ist nach dem Hüpfer das Bein, das gleich zur anderen Seite tritt
    const frei = stoss(abstand(b, s === "Right" ? 1.55 : 3.55, 4), 0.42, 0.42);
    return {
      x: o.x,
      z: o.z + 0.16 * frei,
      y: 0.07 * o.luft + 0.08 * huepf + 0.2 * frei,
      spitze: 0.3 * o.luft + 0.35 * frei + 0.25 * huepf * (1 - frei),
      aus: 0.25,
    };
  };
  const oben: Hand = { raum: "brust", ort: [-0.34 - 0.16 * zu, 0.62, 0.16], ellbogen: [-1, -0.2, 0.1] };
  return {
    huefte: {
      x: k.x,
      y: 0.9 - 0.022 * aufSchlag(2 * b) + 0.085 * huepf,
      z: k.z - 0.02,
      neigung: [0.03, 0.14 * zu, -0.05 * zu],
    },
    rumpf: [0.02, 0.06 * zu, 0.06 * zu],
    brust: [-0.04, 0.06 * zu, 0.05 * zu],
    hals: [-0.02, 0, -0.03 * zu],
    kopf: [-0.05 + 0.05 * aufSchlag(b), 0.12 * zu, -0.08 * zu],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: taille(1), Right: imBogen(mischHand(taille(-1), oben, winkt), -1, winkt, 0.17) },
  };
}

/** Sirtaki: zur Seite, dahinter kreuzen, zur Seite, Kick – und zurück */
export const SIRTAKI: readonly Landung[] = (["Right", "Left"] as const).flatMap((s, i) => {
  const v = vorzeichen(s);
  const o: Seite = s === "Right" ? "Left" : "Right";
  return [
    // vorher schwingt das Bein im Kick nach vorn
    { at: 4 * i, fuss: s, x: v * 0.12, z: 0.02, dauer: 1.8 },
    { at: 4 * i + 1, fuss: o, x: v * 0.22, z: -0.17 },
    { at: 4 * i + 2, fuss: s, x: v * 0.36, z: 0 },
  ];
});
/** Sirtaki: die Arme weit offen wie auf den Schultern der Nachbarn, tief in die Knie zum Kick; danach schnipsen beide Hände oben */
export function sirtaki(b: number): Pose {
  const dauer = 0.72;
  const k = gewicht(SIRTAKI, b, N, dauer, 0.6);
  const kick = { Left: stoss(abstand(b, 3, N), 0.8, 0.75), Right: stoss(abstand(b, 7, N), 0.8, 0.75) };
  const tief = Math.max(kick.Left, kick.Right);
  // −1 = nach rechts unterwegs
  const zu = -Math.sin((Math.PI * (b + 0.6)) / 4);
  const oben = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(SIRTAKI, s, b, N, dauer);
    const w = 0.72 * kick[s];
    return {
      x: o.x,
      z: o.z + BEIN * Math.sin(w),
      y: 0.07 * o.luft * (1 - kick[s]) + BEIN * (1 - Math.cos(w)),
      spitze: 0.3 * o.luft * (1 - kick[s]) - 0.15 * kick[s],
      aus: 0.2,
    };
  };
  const arm = (v: number): Hand => {
    const offen: Hand = { raum: "brust", ort: [v * 0.77, 0.17 + 0.03 * aufSchlag(b), 0.14], ellbogen: [v * 0.2, -1, -0.5] };
    const hoch: Hand = {
      raum: "brust",
      ort: [v * 0.52, 0.55 + 0.04 * v * Math.sin(Math.PI * b), 0.18],
      ellbogen: [v, -0.6, -0.1],
    };
    return mischHand(offen, hoch, oben);
  };
  return {
    huefte: { x: k.x, y: 0.915 - 0.075 * tief - 0.012 * aufSchlag(b), z: k.z - 0.04 * tief, neigung: [0.02, 0.1 * zu, 0] },
    rumpf: [-0.02 - 0.05 * tief, -0.03 * zu, 0.04 * zu],
    brust: [-0.08, -0.04 * zu, 0.04 * zu],
    hals: [0, 0.06 * zu, 0],
    kopf: [-0.06 + 0.16 * tief, 0.3 * zu * (1 - tief), -0.03 * zu],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Seemannstanz: Ferse vor, heran, andere Ferse vor, heran – dann breit stehen und am Tau ziehen */
export const SEEMANN: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.12, z: 0.27 },
  { at: 1, fuss: "Right", x: -0.13, z: 0 },
  { at: 2, fuss: "Left", x: 0.12, z: 0.27 },
  { at: 3, fuss: "Left", x: 0.13, z: 0 },
  { at: 4, fuss: "Left", x: 0.2, z: 0.24 },
  { at: 5, fuss: "Right", x: -0.22, z: -0.12 },
  { at: 7, fuss: "Left", x: 0.13, z: 0 },
];
/** Seemannstanz: mit verschränkten Armen die Fersen aufsetzen, danach holen beide Hände Zug um Zug ein Tau ein */
export function seemann(b: number): Pose {
  const dauer = 0.75;
  const k = gewicht(SEEMANN, b, N, dauer, 0.45);
  const zug = weich((b - 3.3) / 0.9) * (1 - weich((b - 6.7) / 1.1));
  const ferse = { Right: stoss(abstand(b, 0, N), 0.4, 0.5), Left: stoss(abstand(b, 2, N), 0.4, 0.5) };
  const feder = aufSchlag(b);
  // welche Hand gerade zieht (links +1)
  const holt = Math.sin(Math.PI * (b - 0.2));
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(SEEMANN, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.12 * o.luft, spitze: 0.2 * o.luft - 0.38 * ferse[s], aus: 0.24 };
  };
  const arm = (v: number): Hand => {
    // die Unterarme liegen übereinander, links oben
    const zu: Hand = { raum: "brust", ort: [-v * 0.13, -0.04 + 0.045 * v, 0.3 + 0.03 * v], ellbogen: [v, -0.45, 0.25] };
    const tau: Hand = { raum: "brust", ort: [v * 0.06, 0.3 - 0.24 * v * holt, 0.38], ellbogen: [v, -0.7, 0] };
    return mischHand(zu, tau, zug);
  };
  return {
    huefte: {
      x: 0.8 * k.x,
      y: 0.9 - 0.028 * feder - 0.03 * zug,
      z: 0.75 * k.z - 0.05 * zug,
      neigung: [0.02 - 0.06 * zug, 0.05 * holt * zug, 0],
    },
    rumpf: [-0.02 - 0.05 * zug, 0.1 * holt * zug, 0],
    brust: [-0.04, 0.14 * holt * zug, 0],
    hals: [0, -0.06 * holt * zug, 0],
    kopf: [0.07 * feder * (1 - zug) - 0.16 * zug, -0.1 * holt * zug, 0.1 * Math.sin((Math.PI * b) / 2) * (1 - zug)],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Bhangra: Ferse schräg hinaus und wieder heran, rechts und links im Wechsel */
export const BHANGRA: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Right", x: -0.36, z: 0.2 },
  { at: v + 1, fuss: "Right", x: -0.15, z: 0 },
  { at: v + 2, fuss: "Left", x: 0.36, z: 0.2 },
  { at: v + 3, fuss: "Left", x: 0.15, z: 0 },
]);
/** Bhangra: federt auf jedem Schlag, beide Hände pumpen über dem Kopf; danach streckt sich ein Arm zur Seite, der andere liegt am Ohr */
export function bhangra(b: number): Pose {
  const dauer = 0.72;
  const last = lastVon(BHANGRA, b, N, dauer);
  const feder = aufSchlag(b, 1.3);
  const pumpt = aufSchlag(b + 0.5);
  const roll = Math.sin(2 * Math.PI * b);
  // Seite der Ferse, die draußen ist (links +1)
  const seite = -Math.cos((Math.PI * (b - 0.4)) / 2);
  const zur = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(BHANGRA, s, b, N, dauer);
    const ferse = stoss(abstand(b, s === "Right" ? 0 : 2, 4), 0.35, 0.45);
    return { x: o.x, z: o.z, y: 0.2 * o.luft, spitze: 0.35 * o.luft - 0.4 * ferse, aus: 0.35 };
  };
  const arm = (v: number): Hand => {
    const hoch: Hand = {
      raum: "brust",
      ort: [v * (0.42 + 0.05 * pumpt), 0.5 + 0.15 * pumpt, 0.16],
      ellbogen: [v, -0.35, 0],
    };
    const gestreckt = weich((1 + 1.5 * v * seite) / 2);
    const ohr: Hand = { raum: "brust", ort: [v * 0.29, 0.36, 0.17], ellbogen: [v, 0.15, 0.1] };
    const aus: Hand = { raum: "brust", ort: [v * 0.72, 0.36 + 0.04 * pumpt, 0.2], ellbogen: [v * 0.3, -1, -0.2] };
    return mischHand(hoch, mischHand(ohr, aus, gestreckt), zur);
  };
  return {
    huefte: { x: 0.07 * last, y: 0.9 - 0.055 * feder, z: 0.02, neigung: [0.06, 0.08 * seite, -0.05 * last] },
    rumpf: [0.03, 0.05 * seite, 0.05 * last],
    brust: [0.02 + 0.045 * roll, 0.06 * seite, 0.04 * last - 0.08 * seite * zur],
    hals: [-0.05, 0, 0],
    kopf: [-0.1 + 0.07 * feder, 0.26 * seite * zur, -0.09 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Country: Ferse, Ferse, Stiefel hoch vors andere Schienbein, Stampfer – dann mit dem anderen Bein */
export const COUNTRY: readonly Landung[] = (["Right", "Left"] as const).flatMap((s, i) => {
  const v = vorzeichen(s);
  return [
    { at: 4 * i, fuss: s, x: v * 0.17, z: 0.28 },
    { at: 4 * i + 1, fuss: s, x: v * 0.17, z: 0.28, dauer: 0.55 },
    { at: 4 * i + 3, fuss: s, x: v * 0.16, z: 0, dauer: 1.7 },
  ];
});
/** Country: die Daumen im Gürtel, die Hand klatscht auf den Stiefel; in der zweiten Hälfte kreist die Rechte wie mit einem Lasso */
export function country(b: number): Pose {
  const dauer = 0.7;
  const k = gewicht(COUNTRY, b, N, dauer, 0.45);
  const hoch = { Right: stoss(abstand(b, 2, N), 0.7, 0.75), Left: stoss(abstand(b, 6, N), 0.7, 0.75) };
  const [heben, feder] = [Math.max(hoch.Left, hoch.Right), aufSchlag(b)];
  const lasso = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(COUNTRY, s, b, N, dauer);
    const at = s === "Right" ? 0 : 4;
    const ferse = Math.max(stoss(abstand(b, at, N), 0.4, 0.4), stoss(abstand(b, at + 1, N), 0.4, 0.4));
    return {
      x: misch(o.x, -vorzeichen(s) * 0.02, hoch[s]),
      z: misch(o.z, 0.24, hoch[s]),
      y: 0.09 * o.luft * (1 - hoch[s]) + 0.36 * hoch[s],
      spitze: 0.15 * o.luft - 0.42 * ferse,
      aus: 0.2 + 0.35 * hoch[s],
    };
  };
  const guertel = (v: number): Hand => ({
    raum: "brust",
    ort: [v * 0.37, -0.21 + 0.01 * feder, 0.1],
    ellbogen: [v, -0.1, -0.35],
  });
  // links klatscht auf den rechten Stiefel; auf den linken nicht, da kreist die Rechte schon oben
  const klatsch: Hand = { raum: "brust", ort: [0.1, -0.42, 0.34], ellbogen: [1, -0.1, -0.2] };
  const w = 2 * Math.PI * b;
  const kreis: Hand = {
    raum: "brust",
    ort: [-0.27 + 0.13 * Math.cos(w), 0.62, 0.12 + 0.13 * Math.sin(w)],
    ellbogen: [-1, -0.2, 0.15],
  };
  const arm = {
    Left: mischHand(guertel(1), klatsch, stoss(abstand(b, 2, N), 0.6, 0.6)),
    Right: imBogen(mischHand(guertel(-1), kreis, lasso), -1, lasso, 0.18),
  };
  const last = lastVon(COUNTRY, b, N, dauer);
  return {
    huefte: {
      x: 0.55 * k.x + 0.05 * last,
      y: 0.905 - 0.022 * feder - 0.015 * heben,
      z: 0.5 * k.z,
      neigung: [0.04, 0, -0.05 * last],
    },
    rumpf: [0.03 + 0.12 * hoch.Right, 0.05 * hoch.Right, 0.04 * last],
    brust: [0.02 + 0.1 * hoch.Right, 0, 0.03 * last],
    hals: [0, 0, 0],
    kopf: [0.02 + 0.07 * feder, 0.12 * last, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: arm,
  };
}
