import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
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
 * Refrain in vollem Tempo für Techno (Kreuzsprung, Seitkick, Hämmern) und Deutschrock (Fäuste hoch, Gitarrensprung, Gitarrendreher). In
 * schnellen Songs bleiben dort nur die Tänze, die das volle Tempo schaffen (`vollesTempo` in lib/dance/plan.ts) – je
 * mehr es davon gibt, desto seltener wiederholt sich der Refrain.
 */
const N = 8;
/** 1 in der zweiten Hälfte des Tanzes, weich hinein und hinaus */
const zweiteHaelfte = (b: number) => weich((b - 3.4) / 1) * (1 - weich((b - 7) / 1));
/** Flug von Schlag zu Schlag: kurz am Boden, dann in der Luft, gelandet genau auf dem nächsten */
const flugVon = (phase: number) => Math.sin(Math.PI * klemm((phase - 0.18) / 0.82));
const wegVon = (phase: number) => weich((phase - 0.15) / 0.85);

/** Kreuzsprung: so stehen die Füße auf jedem Schlag – breit, gekreuzt mit rechts vorn, breit, gekreuzt mit links vorn */
const kreuz = (s: Seite, schlag: number) => {
  const v = vorzeichen(s);
  if (schlag % 2 === 0) return { x: 0.27 * v, z: 0 };
  const vorn = (schlag % 4 === 1) === (s === "Right");
  return { x: -0.07 * v, z: vorn ? 0.14 : -0.14 };
};
/** Kreuzsprung: beide Füße springen auf jedem Schlag – auseinander, überkreuz, auseinander; die Unterarme kreuzen mit, erst vor dem Bauch, dann vor dem Gesicht */
export function kreuzSprung(b: number): Pose {
  const s0 = Math.floor(b);
  const [flug, weg] = [flugVon(b - s0), wegVon(b - s0)];
  const landung = stoss(abstand(b, Math.round(b), N), 0.1, 0.4);
  // 1 = breit, 0 = gekreuzt
  const breit = misch(s0 % 2 ? 0 : 1, s0 % 2 ? 1 : 0, weg);
  // die Hüfte dreht zum vorderen Bein hin: rechts vorn = nach links
  const dreh = (n: number) => (n % 4 === 1 ? 1 : n % 4 === 3 ? -1 : 0);
  const d = misch(dreh(s0), dreh(s0 + 1), weg);
  const hoch = zweiteHaelfte(b);
  const fuss = (s: Seite): Fuss => {
    const [von, zu] = [kreuz(s, s0), kreuz(s, s0 + 1)];
    return {
      x: misch(von.x, zu.x, weg),
      z: misch(von.z, zu.z, weg),
      y: 0.11 * flug,
      spitze: 0.45 * flug,
      aus: 0.1 + 0.2 * breit,
    };
  };
  const arm = (v: number): Hand => {
    const zu: Hand = { raum: "brust", ort: [v * 0.02, misch(-0.02, 0.24, hoch), v > 0 ? 0.42 : 0.35], ellbogen: [v, -0.4, 0.7] };
    const auf: Hand = { raum: "brust", ort: [v * 0.45, misch(0, 0.42, hoch), 0.24], ellbogen: [v, -0.6, -0.3] };
    return mischHand(zu, auf, breit);
  };
  return {
    huefte: { x: 0, y: 0.895 - 0.05 * landung - 0.02 * breit + 0.06 * flug, z: -0.03, neigung: [0.07, 0.28 * d, 0] },
    rumpf: [0.07 + 0.05 * landung, -0.12 * d, 0],
    brust: [0.04 + 0.04 * landung - 0.05 * hoch, -0.14 * d, 0],
    hals: [-0.05, 0, 0],
    kopf: [-0.05 + 0.14 * landung - 0.06 * hoch, -0.06 * d, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Seitkick: dieses Bein kickt auf diesem Schlag zur Seite, das andere trägt – erst im Wechsel, dann je zweimal */
export const SEITKICK: readonly Seite[] = ["Right", "Left", "Right", "Left", "Right", "Right", "Left", "Left"];
/** Seitkick: hüpft auf jeden Schlag auf ein Bein, das andere kickt gestreckt zur Seite; die Unterarme schwingen dagegen */
export function seitkick(b: number): Pose {
  const s0 = Math.floor(b);
  const phase = b - s0;
  const [flug, weg] = [flugVon(phase), wegVon(phase)];
  const landung = stoss(abstand(b, Math.round(b), N), 0.08, 0.4);
  const [jetzt, gleich] = [SEITKICK[s0 % N]!, SEITKICK[(s0 + 1) % N]!];
  const kick = (s: Seite) =>
    // zweimal hintereinander: dazwischen zieht das Bein halb heran
    jetzt === s && gleich === s ? 1 - 0.55 * Math.sin(Math.PI * weg) : misch(jetzt === s ? 1 : 0, gleich === s ? 1 : 0, weg);
  const seite = kick("Left") - kick("Right");
  const fuss = (s: Seite): Fuss => {
    const k = kick(s);
    const v = vorzeichen(s);
    return {
      x: v * misch(0.05, 0.56, k),
      z: 0.04 * k,
      y: 0.24 * k + 0.08 * flug,
      spitze: 0.35 * flug * (1 - k) + 0.25 * k,
      aus: 0.12 + 0.25 * k,
    };
  };
  const arm = (v: number): Hand => ({
    raum: "brust",
    ort: [v * 0.24 - 0.16 * seite, 0.1 + 0.07 * v * seite + 0.05 * flug, 0.36],
    ellbogen: [v, -0.6, 0.1],
  });
  return {
    huefte: { x: -0.06 * seite, y: 0.9 - 0.045 * landung + 0.055 * flug, z: -0.02, neigung: [0.05, 0, -0.09 * seite] },
    rumpf: [0.06 + 0.04 * landung, 0.06 * seite, 0.1 * seite],
    brust: [0.03 + 0.04 * landung, 0.1 * seite, 0.08 * seite],
    hals: [-0.04, 0, 0],
    kopf: [-0.05 + 0.12 * landung, 0, -0.05 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Hämmern: breiter Stand, auf jeden Schlag ein Tritt unter der Faust, die gerade fällt */
export const HAEMMERN: readonly Landung[] = Array.from({ length: N }, (_, at) =>
  at % 2 ? { at, fuss: "Left" as const, x: 0.29, z: 0.05 } : { at, fuss: "Right" as const, x: -0.29, z: 0.05 },
);
/** Hämmern: tief in den Knien schlagen die Fäuste im Wechsel auf ein gedachtes Fass, in der zweiten Hälfte beide zusammen */
export function haemmern(b: number): Pose {
  const dauer = 0.6;
  const beide = zweiteHaelfte(b);
  const k = gewicht(HAEMMERN, b, N, dauer, 0.5);
  const last = lastVon(HAEMMERN, b, N, dauer);
  const wucht = stoss(abstand(b, Math.round(b), N), 0.2, 0.55);
  // oben (1) und unten (0): jede Faust fällt schnell und steigt langsam, im Wechsel alle zwei Schläge, zusammen auf jeden
  const fall = (t: number, n: number) => 1 - stoss(abstand(t, 0, n), 0.55, n - 0.65);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(HAEMMERN, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.12 * o.luft, spitze: 0.3 * o.luft, aus: 0.4 };
  };
  const arm = (v: number): Hand => {
    const hoehe = misch(fall(v > 0 ? b - 1 : b, 2), 0.72 * fall(b, 1), beide);
    return {
      raum: "brust",
      ort: [v * misch(0.17, 0.33, hoehe), misch(-0.12, 0.4, hoehe), misch(0.42, 0.24, hoehe) + 0.06 * Math.sin(Math.PI * hoehe)],
      ellbogen: [v, -0.6, 0.15],
    };
  };
  const seite = Math.cos(Math.PI * b) * (1 - beide);
  return {
    huefte: { x: 0.6 * k.x, y: 0.835 - 0.045 * wucht, z: -0.07, neigung: [0.14, 0.08 * seite, 0.04 * last] },
    rumpf: [0.1 + 0.1 * wucht, 0.08 * seite, 0],
    brust: [0.04 + 0.08 * wucht, 0.14 * seite, 0],
    hals: [-0.08, 0, 0],
    kopf: [-0.12 + 0.2 * wucht, -0.1 * seite, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Fäuste hoch: auf eins ein Schritt nach vorn, auf zwei der andere Fuß zurück – links und rechts im Wechsel */
export const FAEUSTE: readonly Landung[] = [0, 4].flatMap((v) => [
  { at: v, fuss: "Left" as const, x: 0.24, z: 0.2 },
  { at: v + 1, fuss: "Right" as const, x: -0.25, z: -0.05 },
  { at: v + 2, fuss: "Right" as const, x: -0.24, z: 0.2 },
  { at: v + 3, fuss: "Left" as const, x: 0.25, z: -0.05 },
]);
/** Fäuste hoch: beide Fäuste stoßen steil nach oben und reißen zurück an die Brust, zum Schluss zweimal schnell – wie beim Mitgrölen ganz vorn */
export function faeusteHoch(b: number): Pose {
  const dauer = 0.6;
  const k = gewicht(FAEUSTE, b, N, dauer, 0.6);
  const auf = Math.max(
    ...[0, 2, 4, 6, 7].map((at) => stoss(abstand(b, at, N), at === 7 || at === 0 ? 0.6 : 0.8, at >= 6 ? 0.55 : 0.95)),
  );
  const seite = Math.cos((Math.PI * (b - 0.1)) / 2);
  const fuss = (s: Seite): Fuss => {
    const o = landeOrt(FAEUSTE, s, b, N, dauer);
    return { x: o.x, z: o.z, y: 0.12 * o.luft, spitze: 0.3 * o.luft, aus: 0.3 };
  };
  const arm = (v: number): Hand => {
    const brust: Hand = { raum: "brust", ort: [v * 0.24, 0.04, 0.32], ellbogen: [v, -0.8, -0.1] };
    const oben: Hand = { raum: "brust", ort: [v * 0.32, 0.66, 0.16], ellbogen: [v, -0.35, 0.1] };
    return imBogen(mischHand(brust, oben, auf), v, auf, 0.1);
  };
  return {
    huefte: { x: 0.7 * k.x, y: 0.865 + 0.03 * auf, z: 0.7 * k.z - 0.04, neigung: [0.07, 0.12 * seite, 0.03 * seite] },
    rumpf: [0.1 - 0.12 * auf, 0.05 * seite, 0],
    brust: [0.08 - 0.15 * auf, 0.08 * seite, 0],
    hals: [-0.03, 0, 0],
    kopf: [0.08 - 0.2 * auf, -0.08 * seite, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Luftgitarre: linke Hand am Hals, die rechte schlägt durch (`durch` 1 = oben, −1 = unten in den Saiten) */
const gitarre = (durch: number, griff: number): Record<Seite, Hand> => ({
  Left: { raum: "brust", ort: [0.5 + 0.06 * griff, 0.09 + 0.05 * griff, 0.34], ellbogen: [0.75, -0.8, -0.1] },
  Right: { raum: "brust", ort: [-0.13 + 0.03 * durch, -0.24 + 0.1 * durch, 0.31], ellbogen: [-1, 0.05, -0.35] },
});

/** Gitarrensprung: auf diesen Schlägen landet er, das vordere Knie ist abwechselnd links und rechts */
export const SPRUNG_LANDUNG = [0, 4] as const;
const ABSPRUNG = 1.3;
/** Gitarrensprung: zwei harte Anschläge breitbeinig, in die Knie, dann springt er mit der Luftgitarre und reißt die Beine auseinander – zweimal */
export function gitarrensprung(b: number): Pose {
  const halb = b % 4;
  const flug = klemm((halb - (4 - ABSPRUNG)) / ABSPRUNG);
  const luft = Math.sin(Math.PI * flug);
  // in der Luft ein Knie vorn hoch, das andere Bein nach hinten angewinkelt
  const vorn: Seite = b < 4 ? "Left" : "Right";
  const hocke = weich((halb - 1.7) / 0.7) * (1 - weich((halb - 2.5) / 0.5));
  const landung = Math.max(...SPRUNG_LANDUNG.map((at) => stoss(abstand(b, at, N), 0.08, 0.9)));
  const anschlag = Math.max(...[0, 1, 2, 4, 5, 6].map((at) => stoss(abstand(b, at, N), 0.3, 0.6)));
  const wippe = aufSchlag(b) * (1 - weich(4 * luft));
  const fuss = (s: Seite): Fuss => {
    const v = vorzeichen(s);
    const nachVorn = s === vorn;
    return {
      x: v * (0.3 - 0.06 * luft),
      z: (s === "Left" ? 0.12 : -0.08) + (nachVorn ? 0.2 : -0.34) * luft,
      y: (nachVorn ? 0.42 : 0.4) * luft,
      spitze: (nachVorn ? 0.3 : 0.9) * luft,
      aus: 0.35 - 0.15 * luft,
    };
  };
  const v = vorzeichen(vorn);
  return {
    huefte: {
      x: 0,
      y: 0.875 - 0.06 * landung - 0.09 * hocke - 0.02 * wippe + 0.24 * luft,
      z: -0.03,
      neigung: [0.08 + 0.1 * hocke - 0.1 * luft, -0.12 * v * luft, 0],
    },
    rumpf: [0.08 + 0.08 * landung + 0.08 * hocke - 0.16 * luft, 0, 0],
    brust: [0.06 + 0.08 * landung + 0.05 * hocke - 0.16 * luft, -0.06, 0],
    hals: [-0.06 + 0.14 * wippe, 0.06, 0],
    kopf: [-0.08 + 0.22 * wippe - 0.14 * luft, 0.08, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    // der große Anschlag kommt mit der Landung
    haende: gitarre(1 - 2 * anschlag, 0.5 + 0.5 * Math.sin((Math.PI * b) / 2)),
  };
}

/** Gitarrendreher: auf jedem Schlag ein Tritt im Wechsel; auf 5 bis 8 geht es dabei einmal herum */
const DREHER_START = 3.4;
const DREHER_ENDE = 7.4;
/** Blickrichtung (Bogenmaß): vorn, dann eine ganze Drehung nach links, gleichmäßig mit weichem Anfang und Ende */
export const dreherWinkel = (b: number) => {
  const u = klemm((b - DREHER_START) / (DREHER_ENDE - DREHER_START));
  return 2 * Math.PI * misch(u, weich(u), 0.6);
};
/** Gitarrendreher: vier Schläge Riff mit dem Kopf im Takt, dann dreht er sich mit der Luftgitarre einmal um sich selbst */
export function gitarrendreher(b: number): Pose {
  const fuss = (s: Seite): Fuss => {
    const v = vorzeichen(s);
    // rechts landet auf den geraden, links auf den ungeraden Schlägen
    const nach = s === "Right" ? 2 * Math.ceil(b / 2 - 1e-9) : 2 * Math.ceil((b - 1) / 2 - 1e-9) + 1;
    const w = weich(1 + (b - nach) / 0.7);
    // der Fuß landet dort, wo der Körper einen halben Schlag später hinsieht; außerhalb von 0..8 geht es mit einer ganzen Drehung weiter
    const lage = (at: number) => {
      const runde = Math.floor(at / N);
      const a = dreherWinkel(Math.min(at - runde * N + 0.5, N)) + 2 * Math.PI * runde;
      return { x: v * 0.24 * Math.cos(a), z: -v * 0.24 * Math.sin(a), a };
    };
    const [von, zu] = [lage(nach - 2), lage(nach)];
    const luft = Math.sin(Math.PI * w);
    return {
      x: misch(von.x, zu.x, w),
      z: misch(von.z, zu.z, w),
      y: 0.13 * luft,
      spitze: 0.3 * luft,
      aus: v * misch(von.a, zu.a, w) + 0.25,
    };
  };
  const dreht = weich((b - 3.2) / 0.7) * (1 - weich((b - 7) / 0.8));
  const wippe = aufSchlag(b);
  const last = Math.cos(Math.PI * b);
  return {
    huefte: {
      x: -0.04 * last * (1 - dreht),
      y: 0.88 - 0.035 * wippe,
      z: -0.02 * (1 - dreht),
      neigung: [0.08 * (1 - dreht), dreherWinkel(b), 0.03 * last],
    },
    rumpf: [0.08 + 0.06 * wippe - 0.12 * dreht, 0, 0],
    brust: [0.06 + 0.06 * wippe - 0.12 * dreht, -0.06, 0],
    hals: [-0.06 + 0.2 * wippe * (1 - dreht), 0.06, 0],
    kopf: [-0.08 + 0.26 * wippe * (1 - 0.7 * dreht) - 0.08 * dreht, 0.08 + 0.2 * dreht, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: gitarre(Math.cos(2 * Math.PI * (b - 0.5)), 0.5 + 0.5 * Math.sin((Math.PI * b) / 2)),
  };
}
