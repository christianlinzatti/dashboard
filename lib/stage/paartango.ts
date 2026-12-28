import { easeInOut, type Vec2 } from "@/lib/dance/formations";

/**
 * Tango zu zweit (lib/stage/paartanz.ts): Promenade zur gefassten Hand hin, tiefer Ausfallschritt, bei dem sich der Folgende weit zurücklegt, dann gehen beide geschlossen weiter. Der
 * Folgende macht jeden Schritt mit dem anderen Fuß, darum hat er einen eigenen Clip. Weg und Schritte stehen nur hier –
 * die Clips (scripts/eigene-taenze/taenze-paartango.ts) lesen dieselbe Liste, damit die Füße nicht rutschen.
 */
type TangoSchritt = {
  /** Schlag, auf dem der Fuß sitzt */
  at: number;
  /** Fuß dessen, der führt */
  fuss: "Left" | "Right";
  /** so weit kommt das Paar mit diesem Schritt um die Mitte herum (Grad) */
  weg: number;
  /** … und dreht sich dabei nach links (Grad) */
  dreh?: number;
  /** langsam: schleicht länger */
  langsam?: true;
  /** der freie Fuß kreuzt bei beiden vorn, zum Partner hin (m) */
  vor?: number;
  /** Ausfallschritt: wer führt, tritt so weit nach vorn, wer folgt, so weit zurück (m) */
  ausfall?: number;
};

/** vier Takte; danach steht das Paar genau gegenüber, und alles beginnt von vorn */
export const TANGO_SCHLAEGE = 16;
export const TANGO_SCHRITTE: readonly TangoSchritt[] = [
  { at: 0, fuss: "Left", weg: 18 },
  { at: 1, fuss: "Right", weg: 18, vor: 0.1 },
  { at: 2, fuss: "Left", weg: 8, ausfall: 0.34 },
  { at: 6, fuss: "Left", weg: 0 },
  { at: 7, fuss: "Right", weg: 10, dreh: 35 },
  { at: 8, fuss: "Left", weg: 16, dreh: 30 },
  { at: 10, fuss: "Right", weg: 24, dreh: 25, langsam: true },
  { at: 12, fuss: "Left", weg: 23 },
  { at: 13, fuss: "Right", weg: 23 },
  { at: 14, fuss: "Left", weg: 21, dreh: -45 },
  { at: 15, fuss: "Right", weg: 19, dreh: -45 },
];
/** näher als im Walzer; mit großen Köpfen wie dort */
export const TANGO_ABSTAND = { eng: 0.56, weit: 0.84 } as const;
/** Weg des Paars um die Mitte (m) */
const RADIUS = 1.2;
const RAD = Math.PI / 180;

type Stand = { weg: number; dreh: number };

/** wo das Paar steht, wenn Schritt `i` sitzt (über das Ende der Liste hinaus fortlaufend) */
export function tangoNach(i: number): Stand {
  const n = TANGO_SCHRITTE.length;
  const runde = Math.floor(i / n);
  const bis = TANGO_SCHRITTE.slice(0, i - runde * n + 1);
  return {
    weg: runde * Math.PI + bis.reduce((s, k) => s + k.weg, 0) * RAD,
    dreh: bis.reduce((s, k) => s + (k.dreh ?? 0), 0) * RAD,
  };
}

/** Stand nach b Schlägen: der Körper kommt an, kurz nachdem der Fuß sitzt, dann steht er still */
function tangoStand(b: number): Stand {
  const runde = Math.floor(b / TANGO_SCHLAEGE);
  const u = b - runde * TANGO_SCHLAEGE;
  const s = { weg: runde * Math.PI, dreh: 0 };
  // der erste Schritt der nächsten Runde beginnt schon vor ihrem Anfang
  for (const [k, spaeter] of [
    ...TANGO_SCHRITTE.map((x) => [x, 0] as const),
    ...TANGO_SCHRITTE.map((x) => [x, TANGO_SCHLAEGE] as const),
  ]) {
    const dauer = k.langsam ? 1.7 : 1;
    const w = easeInOut(Math.max(0, Math.min(1, (u - k.at - spaeter) / dauer + 0.65)));
    s.weg += w * k.weg * RAD;
    s.dreh += w * (k.dreh ?? 0) * RAD;
  }
  return s;
}

/** Ort und Blickrichtung (rotation.y) in einem Stand – `rolle` 1 führt, −1 folgt; das Paar fängt bei `winkel` an */
export function tangoPlatz({ weg, dreh }: Stand, winkel: number, abstand: number, rolle: 1 | -1): { ort: Vec2; blick: number } {
  const a = winkel + weg;
  // Promenade: der Rücken zur Mitte, die gefasste Hand in Laufrichtung
  const blick = a + dreh;
  const halb = (rolle * abstand) / 2;
  return {
    ort: [RADIUS * Math.sin(a) - halb * Math.sin(blick), RADIUS * Math.cos(a) - halb * Math.cos(blick)],
    blick: rolle > 0 ? blick : blick + Math.PI,
  };
}

export const tangoOrt = (b: number, winkel: number, abstand: number, rolle: 1 | -1) =>
  tangoPlatz(tangoStand(b), winkel, abstand, rolle);

/** wie tief der Ausfallschritt gerade ist 0..1 */
export function tangoTief(b: number): number {
  const u = ((b % TANGO_SCHLAEGE) + TANGO_SCHLAEGE) % TANGO_SCHLAEGE;
  const rampe = (von: number, dauer: number) => easeInOut(Math.max(0, Math.min(1, (u - von) / dauer)));
  return rampe(1.4, 1) * (1 - rampe(4.9, 1.1));
}
