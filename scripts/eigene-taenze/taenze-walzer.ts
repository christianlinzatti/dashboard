import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { abstand, aufSchlag, klemm, landeOrt, misch, mischHand, stoss, weich, type Landung } from "./hilfen";

/**
 * Tänze im Dreivierteltakt (lib/song-context/takt.ts), je zwei Takte = sechs Schläge: im ersten Takt führt der linke Fuß,
 * im zweiten der rechte. Alle tragen dasselbe Heben und Senken – schwer auf die Eins, auf Zwei hinauf, auf Drei oben.
 */
export const WALZER_SCHLAEGE = 6;
const N = WALZER_SCHLAEGE;
const DAUER = 0.75;

/** Heben und Senken im Takt: 0 auf der Eins, 1 um die Drei */
const heben = (b: number) => {
  const u = ((b % 3) + 3) % 3;
  return weich((u - 0.35) / 1.25) * (1 - weich((u - 2.25) / 0.75));
};
/** hin und her: links (+1) im ersten Takt, rechts (−1) im zweiten, weich dazwischen */
const pendel = (b: number, spaeter = 0) => Math.sin((Math.PI * (b + 0.7 - spaeter)) / 3);

/** wo der Körper steht: über den Füßen, die Gewicht tragen, gut einen Schlag lang gemittelt – so gleitet er */
function koerper(schritte: readonly Landung[], b: number, dauer: number) {
  const proben = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((d) => {
    const t = (b + d + N) % N;
    const [l, r] = (["Left", "Right"] as const).map((s) => landeOrt(schritte, s, t, N, dauer)) as [Ort, Ort];
    const [gl, gr] = [1 - 0.85 * l.luft, 1 - 0.85 * r.luft];
    return { x: (l.x * gl + r.x * gr) / (gl + gr), z: (l.z * gl + r.z * gr) / (gl + gr) };
  });
  const mittel = (k: "x" | "z") => proben.reduce((s, p) => s + p[k], 0) / proben.length;
  return { x: mittel("x"), z: mittel("z") };
}
type Ort = { x: number; z: number; luft: number };
/** gleitet flach über den Boden; auf Zwei und Drei steht die Figur auf den Ballen */
const gleitfuss = (o: Ort, hub: number): Fuss => ({
  x: o.x,
  z: o.z,
  y: 0.045 * o.luft + 0.05 * hub,
  spitze: 0.15 * o.luft + 0.42 * hub,
  aus: 0.2,
});

/** Walzer-Grundschritt: vor, seit, schließen – rück, seit, schließen */
export const WALZER: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.29, z: 0.18 },
  { at: 1, fuss: "Right", x: -0.29, z: 0.18 },
  { at: 2, fuss: "Left", x: -0.08, z: 0.18 },
  { at: 3, fuss: "Right", x: -0.29, z: -0.16 },
  { at: 4, fuss: "Left", x: 0.29, z: -0.16 },
  { at: 5, fuss: "Right", x: 0.08, z: -0.16 },
];
/** Grundschritt in Tanzhaltung: die linke Hand führt zur Seite, die rechte liegt im Rücken der gedachten Partnerin */
export function walzer(b: number): Pose {
  const hub = heben(b);
  const k = koerper(WALZER, b, DAUER);
  // im Schwung neigt sich der Körper in die Bewegung, der Kopf bleibt über der linken Hand
  const neige = pendel(b, 1.2);
  const fuss = (s: Seite) => gleitfuss(landeOrt(WALZER, s, b, N, DAUER), hub);
  return {
    huefte: { x: k.x, y: 0.885 + 0.095 * hub, z: k.z - 0.01, neigung: [0.01, 0.1 * neige, -0.03 * neige] },
    rumpf: [-0.02, 0.05 * neige, 0.05 * neige],
    brust: [-0.05, 0.08 * neige, 0.06 * neige],
    hals: [-0.04, 0.12, 0],
    kopf: [-0.04 - 0.05 * hub, 0.22, -0.06],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: {
      Left: { raum: "brust", ort: [0.52, 0.12 + 0.03 * hub, 0.24], ellbogen: [0.3, -1, -0.4] },
      Right: { raum: "brust", ort: [-0.16, 0.03 + 0.02 * hub, 0.36], ellbogen: [-1, 0.05, 0.1] },
    },
  };
}

/** Balancé: zur Seite, dahinter tippen, wieder auf den Standfuß – links, dann rechts */
export const WIEGEN: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.3, z: 0.03 },
  { at: 1, fuss: "Right", x: 0.13, z: -0.17 },
  { at: 2, fuss: "Left", x: 0.3, z: 0.03, dauer: 0.5 },
  { at: 3, fuss: "Right", x: -0.3, z: 0.03 },
  { at: 4, fuss: "Left", x: -0.13, z: -0.17 },
  { at: 5, fuss: "Right", x: -0.3, z: 0.03, dauer: 0.5 },
];
/** Wiegeschritt: der Arm auf der Seite, zu der es geht, öffnet sich weit, der andere rundet sich vor der Brust */
export function walzerWiegen(b: number): Pose {
  const hub = heben(b);
  const k = koerper(WIEGEN, b, DAUER);
  const seite = pendel(b);
  const spaet = pendel(b, 0.45);
  const fuss = (s: Seite) => gleitfuss(landeOrt(WIEGEN, s, b, N, DAUER), hub);
  const arm = (v: number): Hand => {
    const offen: Hand = { raum: "brust", ort: [v * 0.62, 0.24 + 0.06 * hub, 0.2], ellbogen: [v * 0.2, -1, -0.5] };
    const rund: Hand = { raum: "brust", ort: [v * 0.02, 0.0 + 0.04 * hub, 0.42], ellbogen: [v, -0.35, 0.1] };
    return mischHand(rund, offen, (1 + v * spaet) / 2);
  };
  return {
    huefte: { x: 0.85 * k.x, y: 0.885 + 0.09 * hub, z: k.z * 0.6, neigung: [0.02, 0.08 * seite, 0.05 * seite] },
    rumpf: [0, 0.06 * seite, -0.09 * seite],
    brust: [-0.02, 0.1 * spaet, -0.08 * spaet],
    hals: [0, 0.08 * spaet, -0.03 * spaet],
    // der Blick geht der offenen Hand nach
    kopf: [-0.03, 0.26 * spaet, -0.08 * spaet],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Linksdrehung: auf jedem Schlag ein Schritt, in zwei Takten einmal herum. Der stehende Fuß dreht nicht mit. */
const DREH_DAUER = 0.8;
const drehwinkel = (b: number) => (2 * Math.PI * b) / N;
/** Drehung mit wechselnden Armen: im ersten Takt weit offen, im zweiten rund über dem Kopf */
export function walzerDrehung(b: number): Pose {
  const hub = heben(b);
  const fuss = (s: Seite): Fuss => {
    const v = vorzeichen(s);
    // Landungen links auf 0, 2, 4, rechts auf 1, 3, 5 – fortlaufend gezählt, auch über die Naht
    const erste = s === "Left" ? 0 : 1;
    const i = Math.ceil((b - erste) / 2 - 1e-9);
    const nach = erste + 2 * i;
    const w = weich(1 + (b - nach) / DREH_DAUER);
    // er setzt schon in die Richtung auf, in die der Körper unterwegs ist
    const lage = (at: number) => {
      const a = drehwinkel(at + 0.6);
      return { x: v * 0.13 * Math.cos(a), z: -v * 0.13 * Math.sin(a), a };
    };
    const [von, zu] = [lage(nach - 2), lage(nach)];
    const luft = Math.sin(Math.PI * w);
    // um den Standfuß herum, nicht durch ihn hindurch
    const weit = 1 + 0.5 * luft;
    return {
      x: misch(von.x, zu.x, w) * weit,
      z: misch(von.z, zu.z, w) * weit,
      y: 0.05 * luft + 0.045 * hub,
      spitze: 0.15 * luft + 0.35 * hub,
      aus: v * misch(von.a, zu.a, w) + 0.12,
    };
  };
  const hoch = weich((b - 1.9) / 1.4) * (1 - weich((b - 4.6) / 1.4));
  const arm = (v: number): Hand => {
    const offen: Hand = { raum: "brust", ort: [v * 0.6, 0.16, 0.24], ellbogen: [v * 0.3, -1, -0.5] };
    const krone: Hand = { raum: "brust", ort: [v * 0.17, 0.66, 0.16], ellbogen: [v, -0.1, 0.15] };
    const h = mischHand(offen, krone, hoch);
    return { ...h, ort: [h.ort[0] + v * 0.12 * Math.sin(Math.PI * hoch), h.ort[1], h.ort[2]] };
  };
  return {
    huefte: { x: 0, y: 0.895 + 0.085 * hub, z: 0, neigung: [0, drehwinkel(b), 0] },
    rumpf: [-0.02, 0.06, 0.03],
    brust: [-0.05, 0.08, 0.04],
    hals: [-0.02, 0.06, 0],
    kopf: [-0.04 - 0.06 * hoch, 0.14, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Schunkelwalzer: ein Schritt zur Seite, der andere Fuß zieht nach */
export const KLATSCHEN: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.32, z: 0 },
  { at: 1, fuss: "Right", x: 0.08, z: 0 },
  { at: 3, fuss: "Right", x: -0.32, z: 0 },
  { at: 4, fuss: "Left", x: -0.08, z: 0 },
];
/** Hm-klatsch-klatsch: auf die Eins schwingen die Arme auf, auf Zwei und Drei wird neben dem Kopf geklatscht */
export function walzerKlatschen(b: number): Pose {
  const k = koerper(KLATSCHEN, b, DAUER);
  const seite = pendel(b, 0.2);
  const eins = stoss(abstand(b, 0, 3), 0.7, 0.8);
  const zu = Math.max(stoss(abstand(b, 1, 3), 0.55, 0.45), stoss(abstand(b, 2, 3), 0.45, 0.5));
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(KLATSCHEN, s, b, N, DAUER);
    return { x: o.x, z: o.z, y: 0.09 * o.luft, spitze: 0.3 * o.luft, aus: 0.22 };
  };
  const arm = (v: number): Hand => {
    const auf: Hand = { raum: "brust", ort: [v * 0.5, -0.12, 0.3], ellbogen: [v * 0.5, -0.8, -0.6] };
    const neben: Hand = {
      raum: "brust",
      ort: [0.14 * seite + v * misch(0.22, 0.05, zu), 0.24, 0.38],
      ellbogen: [v, -0.7, 0],
    };
    return mischHand(neben, auf, eins);
  };
  return {
    huefte: {
      x: 0.9 * k.x,
      y: 0.925 - 0.05 * eins - 0.012 * aufSchlag(b),
      z: 0,
      neigung: [0.03, 0.1 * seite, 0.06 * seite],
    },
    rumpf: [0.03 * eins, 0.05 * seite, -0.1 * seite],
    brust: [0.02, 0.06 * seite, -0.08 * seite],
    hals: [0, 0.05 * seite, 0],
    kopf: [-0.05 + 0.08 * zu, 0.16 * seite, -0.1 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** so lang schwingt das Bein um die Hüfte (m) */
const BEIN = 0.82;
/** Schwungwalzer: auf der Eins ein Schritt, dann schwingt das freie Bein hoch, und beide Arme fliegen zum V */
export function walzerSchwung(b: number): Pose {
  const kick = { Right: stoss(abstand(b, 1.45, N), 1.05, 1.25), Left: stoss(abstand(b, 4.45, N), 1.05, 1.25) };
  const hoch = Math.max(kick.Left, kick.Right);
  const eins = stoss(abstand(b, 0, 3), 0.55, 0.6);
  // +1: auf dem linken Bein
  const last = kick.Right - kick.Left;
  const seite = pendel(b, 0.1);
  const fuss = (s: Seite): Fuss => {
    const v = vorzeichen(s);
    const a = 0.95 * kick[s];
    return {
      // vor dem Standbein vorbei, leicht nach innen
      x: v * (0.13 - 0.1 * kick[s]),
      z: BEIN * Math.sin(a),
      y: BEIN * (1 - Math.cos(a)) + 0.045 * kick[s === "Left" ? "Right" : "Left"],
      spitze: 0.5 * kick[s] + 0.3 * kick[s === "Left" ? "Right" : "Left"],
      aus: 0.18 - 0.1 * kick[s],
    };
  };
  const arm = (v: number): Hand => {
    const unten: Hand = { raum: "brust", ort: [v * 0.42, -0.14, 0.32], ellbogen: [v * 0.6, -0.7, -0.6] };
    const oben: Hand = { raum: "brust", ort: [v * 0.46, 0.56, 0.18], ellbogen: [v, -0.5, -0.1] };
    const h = mischHand(unten, oben, klemm(hoch));
    return { ...h, ort: [h.ort[0] + v * 0.1 * Math.sin(Math.PI * hoch), h.ort[1], h.ort[2]] };
  };
  return {
    huefte: {
      x: 0.09 * last,
      y: 0.93 - 0.055 * eins + 0.03 * hoch,
      z: -0.03 * hoch,
      neigung: [-0.05 * hoch + 0.05 * eins, 0.12 * seite, -0.03 * last],
    },
    rumpf: [0.06 * eins - 0.02 * hoch, 0.05 * seite, 0.02 * last],
    brust: [-0.06 * hoch, 0.08 * seite, 0.03 * last],
    hals: [-0.03 * hoch, 0, 0],
    kopf: [0.05 * eins - 0.1 * hoch, 0.1 * seite, -0.05 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
