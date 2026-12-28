import { vorzeichen, type Fuss, type Hand, type Pose, type Seite } from "./figur";
import { abstand, gewicht, imBogen, klemm, landeOrt, misch, mischHand, stoss, weich, type Landung } from "./hilfen";

/**
 * Flamenco (lib/song-context/tanzstil.ts): stolz aufgerichtet, die Brust vorn, die Knie weich. Die Arme steigen in runden Bögen, die Füße
 * schlagen den Rhythmus, und am Ende steht eine Pose.
 */
const N = 8;
const DAUER = 0.5;
const TIEF = 0.895;

/** 1 zwischen `von` und `bis`; `dauer` Schläge lang gewechselt, fertig genau zu `von` und `bis` */
const zwischen = (b: number, von: number, bis: number, dauer: number) =>
  weich((b - von + dauer) / dauer) * (1 - weich((b - bis + dauer) / dauer));
/** Schritt mit Absatz: der Fuß hebt sich deutlich und schlägt flach auf */
const stampf = (o: { x: number; z: number; luft: number }, hoch = 0.1, aus = 0.3): Fuss => ({
  x: o.x,
  z: o.z,
  y: hoch * o.luft,
  spitze: 0.25 * o.luft,
  aus,
});
/** die Hände kreisen aus dem Handgelenk (Floreo), beide gegengleich */
const floreo = (h: Hand, v: number, b: number, w = 1): Hand => {
  const a = Math.PI * b;
  return { ...h, ort: [h.ort[0] + v * 0.035 * w * Math.cos(a), h.ort[1] + 0.03 * w * Math.sin(a), h.ort[2]] };
};
const krone = (v: number): Hand => ({ raum: "brust", ort: [v * 0.19, 0.66, 0.16], ellbogen: [v, -0.1, 0.1] });
/** rund vor dem Körper, auf Höhe der Hüfte */
const schale = (v: number): Hand => ({ raum: "brust", ort: [v * 0.2, -0.2, 0.37], ellbogen: [v, -0.3, -0.05] });
/** Hand in der Taille */
const taille = (v: number): Hand => ({ raum: "brust", ort: [v * 0.24, -0.27, 0.14], ellbogen: [v, 0, -0.5] });

/** Braceo: langsame Schritte über Kreuz nach vorn und zurück */
export const BRACEO: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.03, z: 0.2, dauer: 1 },
  { at: 2, fuss: "Right", x: -0.14, z: 0.1, dauer: 1 },
  { at: 4, fuss: "Right", x: -0.03, z: 0.2, dauer: 1 },
  { at: 6, fuss: "Left", x: 0.14, z: 0.1, dauer: 1 },
];
/** Braceo: ein Arm steigt außen herum über den Kopf, während der andere sinkt; der Blick folgt der unteren Hand */
export function flamenco(b: number): Pose {
  const k = gewicht(BRACEO, b, N, 1, 0.6);
  // linker Arm oben von Schlag 1 bis 5, der rechte in der anderen Hälfte
  const links = zwischen((b + 1) % N, 2, 6, 2);
  const seite = 2 * links - 1;
  const arm = (v: number): Hand => {
    const w = v > 0 ? links : 1 - links;
    return floreo(imBogen(mischHand(schale(v), krone(v), w), v, w, 0.3), v, b);
  };
  const fuss = (s: Seite) => stampf(landeOrt(BRACEO, s, b, N, 1), 0.06);
  return {
    huefte: { x: k.x + 0.03 * seite, y: TIEF, z: k.z - 0.02, neigung: [-0.02, 0.12 * seite, 0.05 * seite] },
    rumpf: [-0.04, 0.05 * seite, -0.05 * seite],
    brust: [-0.12, 0.08 * seite, -0.05 * seite],
    hals: [-0.02, -0.12 * seite, 0],
    kopf: [0.03, -0.32 * seite, 0.04 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Palmas: Klatscher auf den Schlag und schnelle dazwischen */
export const PALMAS: readonly number[] = [0, 1, 2, 2.5, 3, 4, 5, 6, 6.5, 7];
/** dazu schlägt ein Absatz: vier Schläge rechts, vier links */
export const ABSATZ: readonly Landung[] = [
  { at: 0, fuss: "Right", x: -0.13, z: 0.13 },
  { at: 1, fuss: "Right", x: -0.13, z: 0.13 },
  { at: 2, fuss: "Right", x: -0.13, z: 0.13 },
  { at: 3, fuss: "Right", x: -0.13, z: 0 },
  { at: 4, fuss: "Left", x: 0.13, z: 0.13 },
  { at: 5, fuss: "Left", x: 0.13, z: 0.13 },
  { at: 6, fuss: "Left", x: 0.13, z: 0.13 },
  { at: 7, fuss: "Left", x: 0.13, z: 0 },
];
/** Palmas: seitlich vor der Schulter geklatscht, zur Mitte hin wechselt die Seite */
export function flamencoPalmas(b: number): Pose {
  const zu = Math.max(...PALMAS.map((at) => stoss(abstand(b, at, N), 0.24, 0.24)));
  const seite = 1 - 2 * zwischen(b, 4, 8, 1);
  const tritt = Math.max(...ABSATZ.map((k) => stoss(abstand(b, k.at, N), 0.12, 0.3)));
  const fuss = (s: Seite) => stampf(landeOrt(ABSATZ, s, b, N, DAUER), 0.07);
  const hand = (v: number): Hand => ({
    raum: "brust",
    ort: [0.08 * seite + v * misch(0.14, 0.025, zu), 0.17 + v * 0.02 * seite, 0.36],
    ellbogen: [v * 0.7, -1, -0.2],
  });
  return {
    huefte: { x: 0.05 * seite, y: TIEF - 0.015 * tritt, z: 0, neigung: [0, 0.14 * seite, 0.04 * seite] },
    rumpf: [-0.02, 0.05 * seite, -0.03 * seite],
    brust: [-0.08, 0.08 * seite, -0.02 * seite],
    hals: [0.02 * tritt, 0.06 * seite, 0],
    kopf: [0.05 * tritt, 0.22 * seite, 0.06 * seite],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: hand(1), Right: hand(-1) },
  };
}

/** Marcaje: drei Schritte zur Seite, dann steht der freie Fuß auf dem Ballen */
export const MARCAJE: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.3, z: 0 },
  { at: 1, fuss: "Right", x: 0.06, z: 0.12 },
  { at: 2, fuss: "Left", x: 0.42, z: 0 },
  { at: 3, fuss: "Right", x: 0.2, z: 0.14 },
  { at: 4, fuss: "Right", x: -0.3, z: 0 },
  { at: 5, fuss: "Left", x: -0.06, z: 0.12 },
  { at: 6, fuss: "Right", x: -0.42, z: 0 },
  { at: 7, fuss: "Left", x: -0.2, z: 0.14 },
];
/** Marcaje: eine Hand in der Taille, der andere Arm rund über dem Kopf; die Hüfte schwingt mit jedem Schritt */
export function flamencoMarcaje(b: number): Pose {
  const k = gewicht(MARCAJE, b, N, DAUER, 0.4);
  // nach links steht der rechte Arm oben: der Bogen öffnet sich in die Laufrichtung
  const links = zwischen((b + 1) % N, 1, 5, 1.3);
  const richtung = 2 * links - 1;
  const huefte = Math.cos(Math.PI * b);
  const arm = (v: number): Hand => {
    const w = v > 0 ? 1 - links : links;
    return imBogen(mischHand(taille(v), krone(v), w), v, w, 0.28);
  };
  const fuss = (s: Seite) => stampf(landeOrt(MARCAJE, s, b, N, DAUER), 0.07, 0.3);
  return {
    huefte: {
      x: 0.9 * k.x,
      y: TIEF - 0.012 * (1 - huefte),
      z: 0.5 * k.z - 0.02,
      neigung: [0, 0.22 * richtung + 0.06 * huefte, 0.07 * huefte],
    },
    rumpf: [-0.02, 0.04 * richtung, 0.04 * richtung - 0.05 * huefte],
    brust: [-0.1, 0.04 * richtung, 0.07 * richtung - 0.02 * huefte],
    hals: [0, 0.14 * richtung, 0],
    kopf: [-0.02, 0.32 * richtung, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** Zapateado: Schläge auf jedem halben Schlag, dann ein letzter auf 3 und auf 7 */
export const ZAPATEADO: readonly Landung[] = [0, 4].flatMap((t) =>
  [0, 0.5, 1, 1.5, 2, 3].map((d, i): Landung => {
    const links = (i % 2 === 0) === (t === 0);
    return { at: t + d, fuss: links ? "Left" : "Right", x: links ? 0.11 : -0.11, z: d === 3 ? 0.1 : 0.03, dauer: 0.42 };
  }),
);
/** Fußwerk: oben bleibt alles ruhig, die Hände am Revers; der letzte Schlag reißt den Kopf zur Seite */
export function flamencoZapateado(b: number): Pose {
  const tritt = Math.max(...ZAPATEADO.map((k) => stoss(abstand(b, k.at, N), 0.1, 0.25)));
  const schluss = [stoss(abstand(b, 3, N), 0.3, 0.9), stoss(abstand(b, 7, N), 0.3, 0.9)] as const;
  const seite = schluss[0] - schluss[1];
  const fuss = (s: Seite) => stampf(landeOrt(ZAPATEADO, s, b, N, 0.42), 0.11, 0.2);
  const revers = (v: number): Hand => ({
    raum: "brust",
    ort: [v * 0.13, 0.04 + 0.03 * Math.abs(seite), 0.31],
    ellbogen: [v, -0.35, -0.1],
  });
  return {
    huefte: { x: 0, y: 0.865 - 0.012 * tritt, z: -0.02, neigung: [0.04, 0.12 * seite, 0] },
    rumpf: [0.02, 0.04 * seite, 0],
    brust: [-0.1 - 0.05 * Math.abs(seite), 0.08 * seite, 0],
    hals: [0.06 - 0.06 * Math.abs(seite), 0.14 * seite, 0],
    kopf: [0.1 - 0.14 * Math.abs(seite), 0.42 * seite, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: revers(1), Right: revers(-1) },
  };
}

/** Llamada: drei Schläge mit dem Fuß, der letzte weit nach vorn in die Pose */
export const LLAMADA: readonly Landung[] = [
  { at: 0, fuss: "Left", x: 0.12, z: 0 },
  { at: 1, fuss: "Right", x: -0.12, z: 0 },
  { at: 2, fuss: "Left", x: 0.24, z: 0.24, dauer: 0.7 },
  { at: 4, fuss: "Right", x: -0.12, z: 0 },
  { at: 5, fuss: "Left", x: 0.12, z: 0 },
  { at: 6, fuss: "Right", x: -0.24, z: 0.24, dauer: 0.7 },
];
/** Llamada: die Arme holen unten aus und schießen zum dritten Schlag in die Pose, die Brust weit offen; dort steht alles still */
export function flamencoLlamada(b: number): Pose {
  const k = gewicht(LLAMADA, b, N, DAUER, 0.35);
  const [links, rechts] = [zwischen(b, 2, 4, 0.7), zwischen(b, 6, 8, 0.7)];
  const [seite, da] = [links - rechts, links + rechts];
  const tritt = Math.max(...LLAMADA.map((l) => stoss(abstand(b, l.at, N), 0.12, 0.35))) * (1 - da);
  const arm = (v: number): Hand => {
    const oben = v > 0 ? links : rechts;
    const hinten = v > 0 ? rechts : links;
    const unten: Hand = { raum: "brust", ort: [v * 0.5, -0.24, -0.04], ellbogen: [v, 0, -0.7] };
    return imBogen(mischHand(mischHand(schale(v), unten, hinten), krone(v), oben), v, oben, 0.24);
  };
  const fuss = (s: Seite) => stampf(landeOrt(LLAMADA, s, b, N, DAUER), 0.13);
  return {
    huefte: { x: k.x, y: TIEF - 0.02 * tritt - 0.035 * da, z: k.z - 0.02, neigung: [-0.04 * da, 0.25 * seite, 0.05 * seite] },
    rumpf: [0.06 - 0.14 * da, 0.06 * seite, -0.04 * seite],
    brust: [-0.04 - 0.16 * da, 0.1 * seite, -0.05 * seite],
    hals: [0.04 - 0.06 * da, -0.16 * seite, 0],
    kopf: [0.1 - 0.12 * da, -0.42 * seite, 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}

/** so lange dauert die Drehung, danach zwei Schläge mit dem Fuß und die Pose */
export const VUELTA_ENDE = 5;
const winkel = (b: number) => 2 * Math.PI * weich(b / VUELTA_ENDE);
const VUELTA: ReadonlyArray<readonly [number, Seite]> = [
  [0, "Left"],
  [1, "Right"],
  [2, "Left"],
  [3, "Right"],
  [4, "Left"],
  [5, "Right"],
  [6, "Left"],
  [7, "Right"],
];
/** Vuelta: einmal ganz herum, die Arme rund über dem Kopf; dann öffnen sie sich außen herum wieder nach unten */
export function flamencoVuelta(b: number): Pose {
  const fuss = (s: Seite): Fuss => {
    const v = vorzeichen(s);
    const eigene = VUELTA.filter(([, f]) => f === s).map(([at]) => at);
    // Landungen fortlaufend gezählt, auch über die Naht
    const nach = [...eigene, eigene[0]! + N].find((at) => at >= b - 1e-9)!;
    const w = weich(1 + (b - nach) / 0.8);
    const lage = (at: number) => {
      const a = at < 0 ? 0 : winkel(Math.min(at + 0.5, N));
      return { x: v * 0.12 * Math.cos(a), z: -v * 0.12 * Math.sin(a), a };
    };
    const [von, zu] = [lage(nach - 2), nach >= N ? { ...lage(nach - N), a: lage(nach - N).a + 2 * Math.PI } : lage(nach)];
    const luft = Math.sin(Math.PI * w);
    const weit = 1 + 0.5 * luft;
    return {
      x: misch(von.x, zu.x, w) * weit,
      z: misch(von.z, zu.z, w) * weit,
      y: (b > VUELTA_ENDE ? 0.11 : 0.05) * luft,
      spitze: 0.2 * luft,
      aus: v * misch(von.a, zu.a, w) + 0.2,
    };
  };
  const hoch = zwischen(b, 1.5, 7.5, 1.5);
  const tritt = Math.max(stoss(abstand(b, 6, N), 0.12, 0.35), stoss(abstand(b, 7, N), 0.12, 0.35));
  const arm = (v: number): Hand => floreo(imBogen(mischHand(schale(v), krone(v), hoch), v, hoch, 0.3), v, b, 0.6);
  return {
    huefte: { x: 0, y: TIEF + 0.02 * hoch - 0.02 * tritt, z: 0, neigung: [0, winkel(b), 0] },
    rumpf: [-0.02, 0, 0],
    brust: [-0.08 - 0.06 * hoch, 0, 0],
    hals: [0, 0.08 * hoch, 0],
    // der Kopf eilt der Drehung voraus
    kopf: [-0.02, 0.35 * Math.sin(Math.PI * klemm(b / VUELTA_ENDE)), 0],
    fuesse: { Left: fuss("Left"), Right: fuss("Right") },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
