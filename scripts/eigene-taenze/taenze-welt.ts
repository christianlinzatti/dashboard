import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { abstand, aufSchlag, klemm, landeOrt, misch, mischHand, stoss, weich, type Landung } from "./hilfen";

/**
 * Tänze für Musikrichtungen, zu denen im Katalog nichts lag (gezählt, docs/KONZEPT.md, „Lücken im Repertoire“): Reggae, Ska, irische Musik,
 * Afrobeats und Gospel. Gebaut wie die übrigen in taenze.ts.
 */

/** Hand im Bogen vorn außen herum statt dicht an der Schulter vorbei (dort schlüge der Unterarm um) */
const imBogen = (h: Hand, v: number, w: number, weite = 0.2): Hand => {
  const bogen = Math.sin(Math.PI * w);
  return { ...h, ort: [h.ort[0] + v * weite * bogen, h.ort[1], h.ort[2] + (weite + 0.05) * bogen] };
};
/** Gewicht −1..1 (links +1): auf dem Bein, das steht */
const lastVon = (schritte: readonly Landung[], b: number, n: number, dauer: number) => {
  const bei = (t: number) =>
    landeOrt(schritte, "Right", (t + n) % n, n, dauer).luft - landeOrt(schritte, "Left", (t + n) % n, n, dauer).luft;
  return [-0.3, -0.15, 0, 0.15, 0.3].reduce((s, d) => s + bei(b + d), 0) / 5;
};

/** Reggae: gemächlich auf der Stelle, jeder Schritt auf dem Schlag */
export const REGGAE: readonly Landung[] = [0, 2, 4, 6].flatMap((v) => [
  { at: v, fuss: "Right", x: -0.17, z: v % 4 ? -0.05 : 0.07 },
  { at: v + 1, fuss: "Left", x: 0.17, z: v % 4 ? 0.07 : -0.05 },
]);
/**
 * Reggae: lockere Knie, tief geht es auf die Drei („One Drop“). Die Unterarme pendeln vor dem Bauch, danach winkt vier
 * Schläge lang eine Hand über dem Kopf.
 */
export function reggae(b: number): Pose {
  const n = 8;
  const dauer = 0.7;
  const [links, rechts] = [landeOrt(REGGAE, "Left", b, n, dauer), landeOrt(REGGAE, "Right", b, n, dauer)];
  const last = lastVon(REGGAE, b, n, dauer);
  const drop = stoss(abstand(b, 2, 4), 0.7, 1.1);
  const wiege = Math.sin((Math.PI * b) / 2);
  const wink = weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));
  const fuss = (o: typeof links): Fuss => ({ x: o.x, z: o.z + 0.12 * o.luft, y: 0.18 * o.luft, spitze: 0.4 * o.luft, aus: 0.28 });
  const pendel = (v: number): Hand => ({
    raum: "brust",
    ort: [v * 0.3, -0.12 + 0.12 * v * last, 0.32 + 0.09 * v * last],
    ellbogen: [v * 0.8, -0.6, -0.5],
  });
  const oben: Hand = { raum: "brust", ort: [-0.32 + 0.16 * wiege, 0.66 - 0.05 * drop, 0.2], ellbogen: [-1, -0.2, 0.1] };
  return {
    huefte: { x: 0.07 * last, y: 0.905 - 0.065 * drop, z: -0.04, neigung: [0.08, 0.1 * wiege, -0.09 * last] },
    rumpf: [0.06 + 0.05 * drop, -0.05 * wiege, 0.05 * last],
    brust: [0.02 + 0.04 * drop, -0.08 * wiege, 0.05 * last],
    hals: [-0.08 + 0.06 * drop, 0, 0],
    // der Kopf wiegt lässig hinterher
    kopf: [-0.12 + 0.16 * drop, 0.1 * wiege, -0.09 * Math.sin((Math.PI * (b - 0.3)) / 2)],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: pendel(1), Right: imBogen(mischHand(pendel(-1), oben, wink), -1, wink) },
  };
}

/** Ska: Laufen auf der Stelle, auf jedem Schlag landet ein Fuß */
export const SKA: readonly Landung[] = [0, 2, 4, 6].flatMap((v) => [
  { at: v, fuss: "Right", x: -0.13, z: 0.02 },
  { at: v + 1, fuss: "Left", x: 0.13, z: 0.02 },
]);
/** Skanking: Knie hoch, Oberkörper vor, die Arme rudern gegengleich – der vordere Ellbogen hoch, der andere weit zurück */
export function ska(b: number): Pose {
  const n = 8;
  const dauer = 0.95;
  const [links, rechts] = [landeOrt(SKA, "Left", b, n, dauer), landeOrt(SKA, "Right", b, n, dauer)];
  // rechtes Knie oben: −1 … linkes Knie oben: +1, am höchsten zwischen den Schlägen
  const knie = links.luft - rechts.luft;
  const wucht = aufSchlag(b);
  const fuss = (o: typeof links): Fuss => ({
    x: o.x,
    z: o.z + 0.2 * o.luft,
    y: 0.34 * o.luft,
    spitze: 0.35 * o.luft,
    aus: 0.2,
  });
  const arm = (v: number): Hand => {
    // die Gegenseite des Knies geht nach vorn
    const vor = klemm((1 - v * knie) / 2);
    return {
      raum: "brust",
      ort: [v * misch(0.42, 0.14, vor), misch(-0.2, 0.16, vor), misch(0.0, 0.42, vor)],
      ellbogen: [v * misch(0.5, 0.9, vor), misch(-0.4, -0.7, vor), misch(-0.9, 0, vor)],
    };
  };
  return {
    huefte: { x: -0.05 * knie, y: 0.9 - 0.035 * wucht, z: -0.07, neigung: [0.16, 0.12 * knie, 0.05 * knie] },
    rumpf: [0.14 + 0.04 * wucht, -0.12 * knie, 0],
    brust: [0.1 + 0.04 * wucht, -0.2 * knie, 0],
    hals: [-0.14, 0.1 * knie, 0],
    kopf: [-0.16 + 0.12 * wucht, 0.1 * knie, 0],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Irisch: hoher Kick, vorn gekreuzt landen, vier schnelle Schritte – dann mit dem anderen Bein */
export const IRISCH: readonly Landung[] = (["Right", "Left"] as const).flatMap((s, i) => {
  const v = vorzeichen(s);
  const o: Seite = s === "Right" ? "Left" : "Right";
  const at = 4 * i;
  return [
    { at: at + 1, fuss: s, x: -v * 0.03, z: 0.13, dauer: 1.7 },
    { at: at + 1.5, fuss: o, x: -v * 0.12, z: -0.07 },
    { at: at + 2, fuss: s, x: v * 0.1, z: 0.06 },
    { at: at + 2.5, fuss: o, x: -v * 0.08, z: -0.04 },
    { at: at + 3, fuss: s, x: v * 0.08, z: 0 },
  ];
});
/** beim Kick schwingt das Bein gestreckt im Bogen um die Hüfte (so lang ist es, m) – angewinkelt schlüge das Knie um */
const BEIN = 0.8;
/** Irischer Stepptanz: Oberkörper und Arme bleiben still und gerade, unten fliegen die Füße – immer auf den Ballen */
export function irisch(b: number): Pose {
  const n = 8;
  const dauer = 0.42;
  const kick = { Right: stoss(abstand(b, 0, n), 0.65, 0.95), Left: stoss(abstand(b, 4, n), 0.65, 0.95) };
  const fuss = (s: Seite): Fuss & { luft: number } => {
    const o = landeOrt(IRISCH, s, b, n, dauer);
    const k = kick[s];
    return {
      x: o.x + vorzeichen(s) * 0.03 * k,
      z: o.z + BEIN * Math.sin(k),
      y: 0.045 + 0.08 * o.luft + BEIN * (1 - Math.cos(k)),
      spitze: 0.4 + 0.2 * o.luft - 0.1 * k,
      aus: 0.3 - 0.2 * k,
      luft: o.luft,
    };
  };
  const [links, rechts] = [fuss("Left"), fuss("Right")];
  const last = lastVon(IRISCH, b, n, dauer);
  // federt auf dem Standbein: zum Kick gestreckt, dazwischen auf jedem Schlag
  const hoch = Math.max(kick.Left, kick.Right);
  const arm = (v: number): Hand => ({ raum: "brust", ort: [v * 0.25, -0.44, 0.03], ellbogen: [v * 0.5, 0, -0.9] });
  return {
    huefte: {
      x: 0.05 * last,
      y: 0.95 + 0.012 * hoch - 0.018 * aufSchlag(b) * (1 - hoch),
      z: 0.01,
      neigung: [-0.02 - 0.06 * hoch, 0, -0.02 * last],
    },
    rumpf: [-0.02 + 0.04 * hoch, 0, 0.01 * last],
    brust: [-0.05, 0, 0.01 * last],
    hals: [0, 0, 0],
    kopf: [-0.03, 0.08 * Math.sin((Math.PI * b) / 4), 0],
    fuesse: { Left: links, Right: rechts },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Afrobeats: weit hinaus und wieder heran, erst links, dann rechts – je zwei Schläge */
export const AFRO: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Left", x: 0.34, z: 0.12 },
  { at: v + 1, fuss: "Left", x: 0.13, z: 0 },
  { at: v + 2, fuss: "Right", x: -0.34, z: 0.12 },
  { at: v + 3, fuss: "Right", x: -0.13, z: 0 },
]);
/**
 * Afrobeats: tief in den Knien, die Schultern rollen doppelt so schnell. Vier Schläge kreuzen die Handgelenke vor dem
 * Körper, dann holen die Arme abwechselnd weit zur Seite aus.
 */
export function afro(b: number): Pose {
  const n = 8;
  const dauer = 0.6;
  const [links, rechts] = [landeOrt(AFRO, "Left", b, n, dauer), landeOrt(AFRO, "Right", b, n, dauer)];
  // Seite des Fußes, der gerade hinaus tippt; der Körper sitzt auf dem anderen Bein
  const zu = Math.cos((Math.PI * (b - 0.2)) / 2);
  const feder = aufSchlag(b);
  const roll = Math.sin(2 * Math.PI * b);
  const weit = weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));
  const fuss = (o: typeof links): Fuss => ({ x: o.x, z: o.z, y: 0.09 * o.luft, spitze: 0.3 * o.luft, aus: 0.32 });
  const arm = (v: number): Hand => {
    const kreuz = (1 + Math.cos(Math.PI * b)) / 2;
    const vorn: Hand = {
      raum: "brust",
      // links liegt über rechts, sonst stießen die Unterarme zusammen
      ort: [v * misch(0.3, -0.07, kreuz), -0.13 + 0.05 * v * kreuz, 0.36 + 0.05 * v * kreuz],
      ellbogen: [v, -0.35, -0.2],
    };
    const aus = klemm((1 + v * zu) / 2);
    const seitlich: Hand = {
      raum: "brust",
      ort: [v * misch(0.24, 0.62, aus), misch(-0.02, 0.26, aus) + 0.03 * roll, misch(0.36, 0.24, aus)],
      ellbogen: [v * 0.7, -0.8, -0.2],
    };
    return mischHand(vorn, seitlich, weit);
  };
  return {
    huefte: { x: -0.06 * zu, y: 0.845 - 0.025 * feder, z: -0.09, neigung: [0.2, 0.16 * zu, 0.11 * zu] },
    rumpf: [0.08 + 0.03 * feder, -0.1 * zu, -0.06 * zu],
    brust: [0.02 + 0.07 * roll, -0.1 * zu, -0.05 * zu],
    hals: [-0.1 - 0.03 * roll, 0, 0],
    kopf: [-0.1 + 0.08 * feder, 0.12 * zu, 0.05 * zu],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Gospel: Schritt zur Seite, der andere Fuß stellt heran */
export const GOSPEL: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Left", x: 0.32, z: 0 },
  { at: v + 1, fuss: "Right", x: 0.06, z: 0.02 },
  { at: v + 2, fuss: "Right", x: -0.32, z: 0 },
  { at: v + 3, fuss: "Left", x: -0.06, z: 0.02 },
]);
/** Gospel: wiegen von Seite zu Seite, geklatscht wird auf zwei und vier – danach wiegen beide Hände hoch über dem Kopf */
export function gospel(b: number): Pose {
  const n = 8;
  const dauer = 0.8;
  const [links, rechts] = [landeOrt(GOSPEL, "Left", b, n, dauer), landeOrt(GOSPEL, "Right", b, n, dauer)];
  // am weitesten links auf der Zwei, rechts auf der Vier
  const seite = Math.sin((Math.PI * (b - 0.1)) / 2);
  const hoch = weich((b - 3.5) / 1) * (1 - weich((b - 7) / 1));
  const klatsch = stoss(abstand(b, 1, 2), 0.5, 0.55);
  const fuss = (o: typeof links): Fuss => ({ x: o.x, z: o.z, y: 0.07 * o.luft, spitze: 0.25 * o.luft, aus: 0.18 });
  const arm = (v: number): Hand => {
    const vorn: Hand = {
      raum: "brust",
      ort: [v * misch(0.3, 0.045, klatsch), misch(-0.06, 0.12, klatsch), misch(0.3, 0.38, klatsch)],
      ellbogen: [v * 0.9, -0.7, -0.1],
    };
    const oben: Hand = {
      raum: "brust",
      ort: [v * 0.32 + 0.12 * seite, 0.68 + 0.03 * v * seite, 0.16],
      ellbogen: [v, -0.3, 0.1],
    };
    return imBogen(mischHand(vorn, oben, hoch), v, hoch, 0.16);
  };
  return {
    huefte: { x: 0.13 * seite, y: 0.905 - 0.02 * aufSchlag(b), z: -0.01, neigung: [0.02, 0.06 * seite, -0.05 * seite] },
    rumpf: [0.02 - 0.03 * hoch, 0.04 * seite, -0.05 * seite],
    brust: [0.03 * klatsch * (1 - hoch) - 0.07 * hoch, 0.06 * seite, -0.05 * seite],
    hals: [-0.05 * hoch, 0, -0.02 * seite],
    kopf: [0.09 * klatsch - 0.1 * hoch - 0.03, 0.08 * seite, -0.07 * seite],
    fuesse: { Left: fuss(links), Right: fuss(rechts) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
