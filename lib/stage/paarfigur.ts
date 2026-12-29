import { easeInOut, type Vec2 } from "@/lib/dance/formations";

/**
 * Paarfiguren aus einer Schrittliste (Tango, Discofox, Rock’n’Roll, Salsa, Bachata, Cha-Cha-Cha – lib/stage/paartanz.ts). Weg und Schritte stehen nur in der Liste; die
 * Clips (scripts/eigene-taenze/paarfuesse.ts) lesen sie auch, damit die Füße nicht rutschen. Der Folgende macht jeden Schritt
 * mit dem anderen Fuß, darum gibt es je Rolle einen Clip.
 */
type PaarSchritt = {
  /** Schlag, auf dem der Fuß sitzt */
  at: number;
  /** Fuß dessen, der führt */
  fuss: "Left" | "Right";
  /** so weit kommt das Paar mit diesem Schritt um die Mitte herum (Grad) */
  weg?: number;
  /** … und dreht sich dabei nach links (Grad) */
  dreh?: number;
  /** der Folgende dreht sich allein nach rechts, unter dem Arm hindurch (Grad) */
  solo?: number;
  /** die beiden gehen so weit auseinander (m, negativ: wieder zusammen) */
  auf?: number;
  /** langsam: schleicht länger */
  langsam?: true;
  /** nur angetippt, ohne Gewicht */
  tipp?: true;
  /** erst schwingt das Bein nach vorn außen (einen Schlag vorher ganz oben), dann setzt es auf */
  kick?: true;
  /** der Fuß tritt bei beiden so weit vor, zum Partner hin (m, negativ: zurück) */
  vor?: number;
  /** Ausfallschritt: wer führt, tritt so weit nach vorn, wer folgt, so weit zurück (m) */
  ausfall?: number;
};

/** Die Schritte bringen das Paar genau gegenüber (`weg` zusammen 180°), dann beginnt die Liste von vorn */
export type PaarFigur = {
  schlaege: number;
  schritte: readonly PaarSchritt[];
  /** Abstand der beiden zueinander (m), eng und mit großen Köpfen */
  abstand: { eng: number; weit: number };
  /** Weg des Paars um die Mitte (m), sonst `RADIUS` */
  radius?: number;
};

/** 1 führt, −1 folgt */
export type Rolle = 1 | -1;

/** Weg des Paars um die Mitte (m) */
const RADIUS = 1.2;
const RAD = Math.PI / 180;
const MASSE = ["weg", "dreh", "solo", "auf"] as const;
type Stand = Record<(typeof MASSE)[number], number>;

const summe = (schritte: readonly PaarSchritt[], anteil: (k: PaarSchritt) => number = () => 1): Stand =>
  Object.fromEntries(MASSE.map((m) => [m, schritte.reduce((s, k) => s + anteil(k) * (k[m] ?? 0), 0)])) as Stand;
const plus = (a: Stand, b: Stand, mal = 1): Stand => Object.fromEntries(MASSE.map((m) => [m, a[m] + mal * b[m]])) as Stand;

/** wo das Paar steht, wenn Schritt `i` sitzt (über das Ende der Liste hinaus fortlaufend) */
export function standNach({ schritte }: PaarFigur, i: number): Stand {
  const runde = Math.floor(i / schritte.length);
  return plus(summe(schritte.slice(0, i - runde * schritte.length + 1)), summe(schritte), runde);
}

/** Stand nach b Schlägen: der Körper kommt an, kurz nachdem der Fuß sitzt, dann steht er still */
function standBei({ schlaege, schritte }: PaarFigur, b: number): Stand {
  const runde = Math.floor(b / schlaege);
  const u = b - runde * schlaege;
  const anteil = (spaeter: number) => (k: PaarSchritt) =>
    easeInOut(Math.max(0, Math.min(1, (u - k.at - spaeter) / (k.langsam ? 1.7 : 1) + 0.65)));
  // der erste Schritt der nächsten Runde beginnt schon vor ihrem Anfang
  return plus(plus(summe(schritte, anteil(0)), summe(schritte, anteil(schlaege))), summe(schritte), runde);
}

/** Ort und Blickrichtung (rotation.y) in einem Stand; das Paar fängt bei `winkel` an */
export function platzIm(
  { radius = RADIUS }: PaarFigur,
  stand: Stand,
  winkel: number,
  abstand: number,
  rolle: Rolle,
): { ort: Vec2; blick: number } {
  const a = winkel + stand.weg * RAD;
  // ohne Drehung: der Führende mit dem Rücken zur Mitte, die gefasste Hand in Laufrichtung
  const blick = a + stand.dreh * RAD;
  const halb = (rolle * (abstand + stand.auf)) / 2;
  return {
    ort: [radius * Math.sin(a) - halb * Math.sin(blick), radius * Math.cos(a) - halb * Math.cos(blick)],
    blick: rolle > 0 ? blick : blick + Math.PI - stand.solo * RAD,
  };
}

/** Ort und Blickrichtung nach b Schlägen – um die Mitte (0, 0) */
export const figurOrt = (figur: PaarFigur, b: number, winkel: number, abstand: number, rolle: Rolle) =>
  platzIm(figur, standBei(figur, b), winkel, abstand, rolle);

/** 0..1..0 je Runde: steigt ab `von` und fällt ab `bis` (Schläge) */
export function zwischen({ schlaege }: PaarFigur, b: number, [von, auf]: [number, number], [bis, ab]: [number, number]): number {
  const u = ((b % schlaege) + schlaege) % schlaege;
  const rampe = (start: number, dauer: number) => easeInOut(Math.max(0, Math.min(1, (u - start) / dauer)));
  return rampe(von, auf) * (1 - rampe(bis, ab));
}
