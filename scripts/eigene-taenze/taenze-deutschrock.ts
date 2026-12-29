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
 * Noch mehr Deutschrock: Luftschlagzeug, Windmühle, Kniefall und Moshen für den Refrain, Klatschen, Mikroständer und Basslauf für die
 * Strophen, Schal und Gürtel für ruhige Stellen. Fuß auf der Box, Pogo und Hymne stehen in taenze-rap-rock.ts.
 */
const N = 8;

/** Luftschlagzeug: rechts durchgehende Achtel, links auf zwei und vier, ein Bein tritt die Trommel; zum Schluss ein Wirbel über alle Trommeln */
export function luftschlagzeug(b: number): Pose {
  const wirbel = weich((b - 5.6) / 0.6) * (1 - weich((b - 7.2) / 0.5));
  // Becken auf der Eins: beide Arme kommen von oben
  const becken = stoss(abstand(b, 0, N), 0.5, 0.35);
  const hoch = stoss(abstand(b, 7.5, N), 0.45, 0.45);
  const tritt = aufSchlag(b);
  const links = aufSchlag((b - 1) / 2, 4);
  const weg = Math.sin((Math.PI * (b - 6.6)) / 1.6) * wirbel;
  const arm = (v: number): Hand => {
    // 1 = Stock auf dem Fell
    const treffer = misch(v < 0 ? aufSchlag(2 * b) : links, (1 - v * Math.cos(4 * Math.PI * b)) / 2, wirbel);
    const spiel: Hand = {
      raum: "brust",
      ort: [v * 0.22 + 0.14 * weg, 0.08 - (v < 0 ? 0.13 : 0.2) * treffer, 0.36],
      ellbogen: [v, -0.6, -0.3],
    };
    const oben: Hand = { raum: "brust", ort: [v * 0.36, 0.5, 0.3], ellbogen: [v, -0.4, 0.2] };
    const schlag: Hand = { raum: "brust", ort: [v * 0.36, 0.02, 0.38], ellbogen: [v, -0.6, -0.3] };
    return imBogen(mischHand(mischHand(spiel, schlag, becken * (1 - hoch)), oben, hoch), v, hoch, 0.12);
  };
  return {
    huefte: { x: 0.04 * weg, y: 0.8 - 0.02 * tritt, z: -0.1, neigung: [0.12, 0.08 * weg, 0] },
    rumpf: [0.1 + 0.05 * tritt - 0.12 * hoch, 0.08 * weg, 0],
    brust: [0.06 + 0.05 * tritt - 0.12 * hoch, 0.14 * weg, 0.03 * weg],
    hals: [-0.08, 0, 0],
    kopf: [-0.12 + 0.28 * tritt - 0.14 * hoch, 0.12 * weg, 0.05 * weg],
    fuesse: {
      Left: { x: 0.28, z: 0.04, aus: 0.45 },
      // die Fußspitze steht, die Ferse tritt auf den Schlag
      Right: { x: -0.27, z: 0.1, y: 0.06 * (1 - tritt), spitze: 0.4 * (1 - tritt), aus: 0.35 },
    },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Windmühle: der rechte Arm kreist gestreckt und schlägt unten in die Saiten – zwei weite Kreise, zwei schnelle, dann oben warten und ein letzter Schlag */
export function windmuehle(b: number): Pose {
  // Umdrehungen; ganze Zahl = unten in den Saiten
  const u = b < 4 ? b / 2 : b < 6 ? 2 + (b - 4) : b < 7.1 ? 4 + 0.5 * weich((b - 6) / 0.8) : 4.5 + 0.5 * weich((b - 7.1) / 0.9);
  const w = 2 * Math.PI * u;
  // von unten nach außen, über den Kopf und vorn wieder herunter
  const [q, h] = [-Math.sin(w), -Math.cos(w)];
  const einschlag = Math.max(...[0, 2, 4, 5, 6].map((at) => stoss(abstand(b, at, N), 0.25, 0.7)));
  const warten = weich((b - 6.3) / 0.5) * (1 - weich((b - 7.2) / 0.6));
  const wippe = aufSchlag(b);
  return {
    huefte: { x: 0.03, y: 0.87 - 0.05 * einschlag + 0.02 * warten, z: -0.04, neigung: [0.06 - 0.1 * warten, 0.1, 0] },
    rumpf: [0.06 + 0.1 * einschlag - 0.14 * warten, 0.04, -0.04 * q],
    brust: [0.04 + 0.08 * einschlag - 0.12 * warten, -0.06, -0.05 * q],
    hals: [-0.04, 0, 0],
    kopf: [-0.06 + 0.2 * einschlag + 0.08 * wippe - 0.16 * warten, 0.08, 0.04 * q],
    fuesse: {
      Left: { x: 0.33, z: 0.14, aus: 0.4 },
      Right: { x: -0.31, z: -0.12, y: 0.03 * warten, spitze: 0.25 * warten, aus: 0.45 },
    },
    haende: {
      Left: { raum: "brust", ort: [0.5, 0.06 + 0.1 * warten, 0.34], ellbogen: [0.75, -0.8, -0.1] },
      // der Ellbogen dreht mit dem Kreis, so klappt der Unterarm nicht um
      Right: { raum: "brust", ort: [-0.24 + 0.36 * q, 0.16 + 0.4 * h, 0.27], ellbogen: [-0.9 * h, 0.9 * q, -0.45] },
    },
  };
}

/** Kniefall: der rechte Fuß geht weit zurück und steht am Ende wieder vorn */
export const KNIEFALL: readonly Landung[] = [
  { at: 1, fuss: "Right", x: -0.2, z: -0.5 },
  { at: 7, fuss: "Right", x: -0.24, z: -0.04 },
];
/** Kniefall: geht mit der Luftgitarre auf ein Knie, spielt dort weit zurückgelehnt sein Solo und springt wieder auf */
export function kniefall(b: number): Pose {
  const unten = weich((b - 0.1) / 1.2) * (1 - weich((b - 5.9) / 1.3));
  const lehnt = weich((b - 1.2) / 1.2) * (1 - weich((b - 5.2) / 1.2));
  const flink = Math.cos(4 * Math.PI * b);
  const wiege = Math.sin((Math.PI * b) / 2);
  const schlag = aufSchlag(b);
  const o = landeOrt(KNIEFALL, "Right", b, N, 0.95);
  // auf dem Knie steht der hintere Fuß auf den Zehen; er muss tiefer bleiben als das Knie, sonst klappt der Unterschenkel um
  const hinten = klemm((-0.04 - o.z) / 0.46);
  const griff = 0.5 + 0.5 * Math.sin((Math.PI * b) / 2 - 0.6);
  return {
    huefte: {
      x: 0.03 * wiege * lehnt,
      y: misch(0.88 - 0.03 * schlag, 0.6, unten),
      z: misch(-0.04, -0.05, unten),
      neigung: [0.06 - 0.16 * lehnt, 0.08, 0],
    },
    rumpf: [0.08 - 0.24 * lehnt + 0.04 * schlag, 0.05 * wiege * lehnt, 0.05 * wiege],
    brust: [0.06 - 0.2 * lehnt, 0.08 * wiege * lehnt, 0.05 * wiege],
    hals: [-0.04 - 0.08 * lehnt, 0, 0],
    kopf: [-0.04 - 0.14 * lehnt + 0.16 * schlag * (1 - 0.6 * lehnt), 0.1, 0.08 * wiege],
    fuesse: {
      Left: { x: 0.23, z: 0.24, aus: 0.3 },
      Right: { x: o.x, z: o.z, y: 0.04 * hinten + 0.1 * o.luft, spitze: 1 * hinten, aus: 0.3 * (1 - hinten) + 0.05 },
    },
    haende: {
      Left: {
        raum: "brust",
        ort: [misch(0.54, 0.4, griff), 0.08 + 0.14 * lehnt - 0.06 * griff, 0.34],
        ellbogen: [0.75, -0.8, -0.1],
      },
      Right: { raum: "brust", ort: [-0.12, -0.24 - 0.035 * flink, 0.31], ellbogen: [-1, 0.05, -0.35] },
    },
  };
}

/** Moshen: tief gebeugt rennt er auf der Stelle, auf jeden Schlag ein Fuß, und schaufelt mit den Armen quer vor dem Körper */
export const MOSHEN: readonly Landung[] = Array.from({ length: 8 }, (_, i) => ({
  at: i,
  fuss: i % 2 ? ("Left" as const) : ("Right" as const),
  // zwei Schläge eng, zwei breit
  x: (i % 2 ? 1 : -1) * (i % 4 < 2 ? 0.14 : 0.27),
  z: i % 4 < 2 ? 0.1 : -0.06,
}));
export function moshen(b: number): Pose {
  const dauer = 0.8;
  const k = gewicht(MOSHEN, b, N, dauer, 0.5);
  const wucht = stoss(abstand(b, Math.round(b), N), 0.14, 0.45);
  // rechter Fuß landet: linker Arm schwingt vor
  const schwung = Math.cos(Math.PI * b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(MOSHEN, s, b, N, dauer);
    return { x: o.x, z: o.z + 0.1 * o.luft, y: 0.25 * o.luft, spitze: 0.35 * o.luft, aus: 0.25 };
  };
  const arm = (v: number): Hand => {
    const vor = (1 + v * schwung) / 2;
    const aussen: Hand = { raum: "brust", ort: [v * 0.54, 0.16, 0.12], ellbogen: [v * 0.4, -0.7, -0.6] };
    const quer: Hand = { raum: "brust", ort: [v * 0.06, 0.02, 0.44], ellbogen: [v, -0.5, 0] };
    return imBogen(mischHand(aussen, quer, vor), v, vor, 0.08);
  };
  return {
    huefte: { x: 0.6 * k.x, y: 0.84 - 0.05 * wucht, z: -0.12 + 0.4 * k.z, neigung: [0.24, -0.14 * schwung, 0] },
    rumpf: [0.2 + 0.05 * wucht, -0.12 * schwung, 0.04 * schwung],
    brust: [0.12 + 0.05 * wucht, -0.2 * schwung, 0.04 * schwung],
    hals: [-0.18, 0.08 * schwung, 0],
    kopf: [-0.22 + 0.2 * wucht, 0.14 * schwung, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Klatschen: Schritt zur Seite, heran, Schritt zurück, heran */
export const KLATSCHEN: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Left" as const, x: 0.32, z: 0.02 },
  { at: v + 1, fuss: "Right" as const, x: -0.04, z: 0 },
  { at: v + 2, fuss: "Right" as const, x: -0.32, z: 0.02 },
  { at: v + 3, fuss: "Left" as const, x: 0.04, z: 0 },
]);
/** Klatschen: auf zwei und vier klatschen die Hände über dem Kopf, dazwischen gehen sie weit auf – mach mit! */
export function klatschen(b: number): Pose {
  const dauer = 0.7;
  const k = gewicht(KLATSCHEN, b, N, dauer, 0.6);
  const last = lastVon(KLATSCHEN, b, N, dauer);
  const zu = aufSchlag((b - 1) / 2, 1.6);
  const wippe = aufSchlag(b);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(KLATSCHEN, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.08 * o.luft, spitze: 0.3 * o.luft, aus: 0.28 };
  };
  const arm = (v: number): Hand => ({
    raum: "brust",
    ort: [v * misch(0.46, 0.035, zu), 0.5 + 0.2 * zu, 0.22 + 0.05 * zu],
    ellbogen: [v, -0.4, 0.1],
  });
  return {
    huefte: { x: 0.85 * k.x, y: 0.91 - 0.03 * wippe, z: -0.02, neigung: [0.02, 0, -0.04 * last] },
    rumpf: [0.03 - 0.03 * zu, 0, 0.03 * last],
    brust: [-0.02 - 0.05 * zu, 0.04 * last, 0.04 * last],
    hals: [-0.04, 0, 0],
    kopf: [-0.08 + 0.1 * wippe, 0.06 * last, 0.05 * last],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Mikroständer: der freie Fuß wechselt alle vier Schläge nach hinten */
export const MIKROSTAENDER: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.22, z: -0.24 },
  { at: 3, fuss: "Right", x: -0.2, z: 0.08 },
  { at: 4, fuss: "Left", x: 0.22, z: -0.24 },
  { at: 7, fuss: "Left", x: 0.2, z: 0.08 },
];
/** Mikroständer: beide Hände am Ständer, er kippt ihn zur Seite und lehnt sich darüber; dann holt eine Hand die Menge dazu */
export function mikrostaender(b: number): Pose {
  const dauer = 0.7;
  const kipp = Math.sin((Math.PI * b) / 4);
  const wippe = aufSchlag(b);
  const ruft = stoss(abstand(b, 3, N), 0.8, 1) - stoss(abstand(b, 7, N), 0.8, 1);
  const k = gewicht(MIKROSTAENDER, b, N, dauer, 0.7);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(MIKROSTAENDER, s, b, N, dauer);
    // hinten steht er auf dem Ballen
    const ballen = klemm((-0.04 - o.z) / 0.2);
    return { x: o.x, z: o.z, y: 0.09 * o.luft + 0.05 * ballen, spitze: 0.3 * o.luft + 0.45 * ballen, aus: 0.3 };
  };
  const arm = (v: number): Hand => {
    // die Hände sitzen übereinander am Ständer
    const am: Hand = {
      raum: "brust",
      ort: [v * 0.03 + 0.13 * kipp, v < 0 ? 0.16 : 0.01, 0.35],
      ellbogen: [v, -0.6, 0.1],
    };
    const holt: Hand = { raum: "brust", ort: [v * 0.46, 0.22 + 0.05 * wippe, 0.32], ellbogen: [v * 0.7, -0.9, 0] };
    return mischHand(am, holt, klemm(v * ruft));
  };
  return {
    huefte: { x: 0.5 * k.x + 0.06 * kipp, y: 0.89 - 0.03 * wippe, z: 0.4 * k.z, neigung: [0.05, 0.06 * kipp, -0.05 * kipp] },
    rumpf: [0.08 + 0.03 * wippe, 0.05 * kipp, -0.09 * kipp],
    brust: [0.05 + 0.03 * wippe, 0.08 * kipp, -0.08 * kipp],
    hals: [0.02, 0, 0.03 * kipp],
    kopf: [0.02 + 0.12 * wippe, -0.05 * kipp, 0.05 * kipp],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Basslauf: drei Schritte nach links, ein Tritt auf der Stelle, dann zurück */
export const BASSLAUF: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.44, z: 0.08 },
  { at: 1, fuss: "Right", x: -0.12, z: -0.02 },
  { at: 2, fuss: "Left", x: 0.54, z: 0.1 },
  { at: 4, fuss: "Right", x: -0.44, z: 0.06 },
  { at: 5, fuss: "Left", x: 0.12, z: 0 },
  { at: 6, fuss: "Right", x: -0.54, z: 0.06 },
];
/** Basslauf: der Bass hängt tief, breitbeinig läuft er damit die Bühne entlang, der Kopf nickt auf jeden Schlag */
export function basslauf(b: number): Pose {
  const dauer = 0.72;
  const k = gewicht(BASSLAUF, b, N, dauer, 0.6);
  const last = lastVon(BASSLAUF, b, N, dauer);
  const nick = aufSchlag(b);
  const zupf = Math.cos(4 * Math.PI * b);
  const griff = 0.5 + 0.5 * Math.sin((Math.PI * b) / 4);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(BASSLAUF, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.09 * o.luft, spitze: 0.25 * o.luft, aus: 0.42 };
  };
  return {
    huefte: { x: 0.85 * k.x, y: 0.82 - 0.03 * nick, z: -0.08, neigung: [0.12, 0.1, -0.04 * last] },
    rumpf: [0.12 + 0.03 * nick, -0.04, 0.04 * last],
    brust: [0.08 + 0.04 * nick, -0.1, 0.05 * last],
    hals: [0.02, 0.06, 0],
    kopf: [0.04 + 0.26 * nick, 0.1 * last, 0.06 * last],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: {
      Left: { raum: "brust", ort: [misch(0.52, 0.42, griff), -0.08 - 0.06 * griff, 0.33], ellbogen: [0.8, -0.7, -0.3] },
      Right: { raum: "brust", ort: [-0.17, -0.34 + 0.02 * zupf, 0.26], ellbogen: [-1, 0.1, -0.4] },
    },
  };
}

/** Schal: beide Hände spannen den Schal über dem Kopf, der ganze Körper wiegt langsam von Seite zu Seite wie die Kurve im Stadion */
export function schal(b: number): Pose {
  const wiege = Math.sin((Math.PI * b) / 4);
  const zug = aufSchlag(b / 2);
  const fuss = (v: number): Fuss => {
    const frei = klemm(-v * wiege);
    return { x: v * 0.23, z: v > 0 ? 0.03 : 0, y: 0.035 * frei, spitze: 0.25 * frei, aus: 0.3 };
  };
  const arm = (v: number): Hand => ({
    raum: "brust",
    ort: [v * (0.36 + 0.04 * zug) + 0.05 * wiege, 0.62 - 0.07 * v * wiege, 0.2],
    ellbogen: [v, -0.5, 0.1],
  });
  return {
    huefte: { x: 0.13 * wiege, y: 0.915 - 0.012 * aufSchlag(b), z: -0.01, neigung: [0, 0, -0.03 * wiege] },
    rumpf: [0, 0.03 * wiege, -0.06 * wiege],
    brust: [-0.06, 0.04 * wiege, -0.09 * wiege],
    hals: [-0.05, 0, -0.03 * wiege],
    kopf: [-0.1, 0.05 * wiege, -0.05 * wiege],
    fuesse: { Left: fuss(1), Right: fuss(-1) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Gürtel: lässiger Stand, die Hände an der Taille, die Ferse tippt und der Kopf nickt; dann klopft eine Faust zweimal auf die Brust */
export function guertel(b: number): Pose {
  const nick = aufSchlag(b - 0.05);
  const wiege = Math.sin((Math.PI * b) / 4);
  const faust = weich((b - 3.6) / 1.2) * (1 - weich((b - 6.4) / 1.3));
  const klopf = Math.max(stoss(abstand(b, 5, N), 0.4, 0.4), stoss(abstand(b, 6, N), 0.4, 0.4));
  const taille = (v: number): Hand => ({ raum: "brust", ort: [v * 0.38, -0.3, 0.1], ellbogen: [v * 0.9, 0.1, -0.5] });
  const brust: Hand = { raum: "brust", ort: [0.04, 0.08, 0.34 - 0.08 * klopf], ellbogen: [-1, -0.4, 0.3] };
  return {
    huefte: { x: 0.07 + 0.02 * wiege, y: 0.915 - 0.015 * nick, z: -0.02, neigung: [-0.02, 0.05 * wiege, -0.06] },
    rumpf: [0.01 + 0.02 * nick, 0.03 * wiege, 0.05],
    brust: [-0.02 + 0.03 * nick, 0.06 * wiege + 0.06 * faust, 0.03 + 0.03 * wiege],
    hals: [0.02 + 0.08 * nick, 0, 0],
    kopf: [-0.02 + 0.16 * nick, 0.12 * wiege, 0.04 * wiege],
    fuesse: {
      Left: { x: 0.2, z: -0.02, aus: 0.35 },
      Right: { x: -0.24, z: 0.12, y: 0.045 * (1 - nick), spitze: 0.32 * (1 - nick), aus: 0.4 },
    },
    haende: { Left: taille(1), Right: imBogen(mischHand(taille(-1), brust, faust), -1, faust, 0.1) },
  };
}
