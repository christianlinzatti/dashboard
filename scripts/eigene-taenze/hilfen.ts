import type { Hand, Seite } from "./figur";

/** Rechenhilfen der selbst gebauten Tänze (Zeit in Schlägen) */

export const klemm = (v: number) => Math.max(0, Math.min(1, v));
export const weich = (v: number) => klemm(v) ** 2 * (3 - 2 * klemm(v));
export const misch = (a: number, b: number, w: number) => a + (b - a) * w;
const mischOrt = (a: readonly number[], b: readonly number[], w: number) =>
  [misch(a[0]!, b[0]!, w), misch(a[1]!, b[1]!, w), misch(a[2]!, b[2]!, w)] as [number, number, number];
export const mischHand = (a: Hand, b: Hand, w: number): Hand => ({
  raum: a.raum,
  ort: mischOrt(a.ort, b.ort, w),
  ellbogen: mischOrt(a.ellbogen, b.ellbogen, w),
});
/** 1 genau auf jedem Schlag, 0 dazwischen; größeres `scharf` = kürzerer Ausschlag */
export const aufSchlag = (b: number, scharf = 1) => ((1 + Math.cos(2 * Math.PI * b)) / 2) ** scharf;
/** Abstand zum Schlag `at` im Kreis der Länge n, vorzeichenbehaftet (negativ = davor) */
export const abstand = (b: number, at: number, n: number) => ((((b - at + n / 2) % n) + n) % n) - n / 2;
/** Ausschlag um einen Schlag: steigt über `vor` Schläge an, fällt über `nach` ab */
export const stoss = (d: number, vor: number, nach: number) => (d < 0 ? weich(1 + d / vor) : weich(1 - d / nach));
export const spiegel = (h: Hand): Hand => ({
  raum: h.raum,
  ort: [-h.ort[0], h.ort[1], h.ort[2]],
  ellbogen: [-h.ellbogen[0], h.ellbogen[1], h.ellbogen[2]],
});

/** Ort eines Fußes aus einer Liste von Landungen (Kreis der Länge n): er hebt `dauer` Schläge vorher ab und landet genau auf `at` */
export type Landung = {
  at: number;
  fuss: Seite;
  x: number;
  z: number;
  /** so viele Schläge vorher hebt er ab (sonst wie alle) */ dauer?: number;
};
export function landeOrt(liste: readonly Landung[], s: Seite, b: number, n: number, dauer: number) {
  const eigene = liste.filter((k) => k.fuss === s);
  const i = eigene.findIndex((k) => abstand(b, k.at, n) > -(k.dauer ?? dauer) && abstand(b, k.at, n) <= 0);
  if (i < 0) {
    const steht = eigene.reduce((a, k) => ((b - k.at + n) % n < (b - a.at + n) % n ? k : a));
    return { x: steht.x, z: steht.z, luft: 0 };
  }
  const [von, nach] = [eigene.at(i - 1)!, eigene[i]!];
  const w = weich(1 + abstand(b, nach.at, n) / (nach.dauer ?? dauer));
  return { x: misch(von.x, nach.x, w), z: misch(von.z, nach.z, w), luft: Math.sin(Math.PI * w) };
}

/** Hand im Bogen vorn außen herum statt dicht an der Schulter vorbei (dort schlüge der Unterarm um) */
export const imBogen = (h: Hand, v: number, w: number, weite = 0.2): Hand => {
  const bogen = Math.sin(Math.PI * w);
  return { ...h, ort: [h.ort[0] + v * weite * bogen, h.ort[1], h.ort[2] + (weite + 0.05) * bogen] };
};
/** Gewicht −1..1 (links +1): auf dem Bein, das steht */
export const lastVon = (schritte: readonly Landung[], b: number, n: number, dauer: number) => {
  const bei = (t: number) =>
    landeOrt(schritte, "Right", (t + n) % n, n, dauer).luft - landeOrt(schritte, "Left", (t + n) % n, n, dauer).luft;
  return [-0.3, -0.15, 0, 0.15, 0.3].reduce((s, d) => s + bei(b + d), 0) / 5;
};
/** wo der Körper steht: über den Füßen, die Gewicht tragen, über ± `breite` Schläge gemittelt – so gleitet er */
export function gewicht(schritte: readonly Landung[], b: number, n: number, dauer: number, breite = 0.6) {
  const proben = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((d) => {
    const t = (b + (d * breite) / 0.6 + n) % n;
    const [l, r] = [landeOrt(schritte, "Left", t, n, dauer), landeOrt(schritte, "Right", t, n, dauer)];
    const [gl, gr] = [1 - 0.85 * l.luft, 1 - 0.85 * r.luft];
    return { x: (l.x * gl + r.x * gr) / (gl + gr), z: (l.z * gl + r.z * gr) / (gl + gr) };
  });
  const mittel = (k: "x" | "z") => proben.reduce((s, p) => s + p[k], 0) / proben.length;
  return { x: mittel("x"), z: mittel("z") };
}
/** Hand, die der Reihe nach in Stellungen geht (Kreis der Länge n): `dauer` Schläge vorher löst sie sich, auf `at` ist sie da */
export function handFolge(b: number, n: number, folge: ReadonlyArray<readonly [number, Hand]>, dauer = 1): Hand {
  const i = folge.reduce((a, [at], j) => ((at - b + n) % n < (folge[a]![0] - b + n) % n ? j : a), 0);
  return mischHand(folge.at(i - 1)![1], folge[i]![1], weich(1 - ((folge[i]![0] - b + n) % n) / dauer));
}
