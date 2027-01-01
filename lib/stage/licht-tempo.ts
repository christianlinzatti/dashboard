import { taktVon } from "@/lib/dance/zeit";
import type { Choreography } from "@/lib/dance/typen";
import { sprungTempo } from "./menge-tempo";

/**
 * Wie schnell das Licht mitgeht. Auf jeden Schlag pulst es, solange auch die Menge auf jeden Schlag springt; in noch schnelleren
 * Songs laufen Puls, Farben und Fahrten im halben Tempo, im Walzer auf die Eins. So bleibt es auch bei 190 BPM unter drei
 * Helligkeitswechseln je Sekunde (Lichtempfindlichkeit, WCAG 2.3.1).
 */
type Tempo = Pick<Choreography, "bpm" | "barMs" | "beatMs">;

const VOLL_BIS = 168;
export const lichtTempo = (c: Tempo) => (taktVon(c) === 3 ? (c.bpm > VOLL_BIS ? 1 / 3 : 1) : sprungTempo(c));

/** Abstand der Pulse für die Zeichen auf der Wand und die Leuchtschrift, die nur das Tempo kennen (ms) */
export const pulsMs = (bpm: number) => (bpm > VOLL_BIS ? 120_000 : 60_000) / (bpm || 120);

/** höchstens so viele kräftige Helligkeitswechsel je Sekunde */
export const WECHSEL_MAX = 3;

/** So lange (ms) steht ein Lichtbild mindestens: schneller fährt keine echte Lampe zur nächsten Position */
const BILD_MIN_MS = 850;
/** Schläge je Lichtbild: verdoppelt, wenn es zu kurz stünde */
export const bildSchlaege = (schlaege: number, schlagMs: number) => (schlaege * schlagMs < BILD_MIN_MS ? 2 * schlaege : schlaege);

const bruch = (x: number) => ((x % 1) + 1) % 1;
const abfall = (x: number) => Math.pow(1 - bruch(x), 2);

/**
 * Flackern im Aufbau vor einem großen Einsatz: kräftige Schläge, in der zweiten Hälfte doppelt so dicht, aber höchstens drei je
 * Sekunde. Dass es immer hektischer wird, zeigt ein schwaches Zittern darüber (Achtel, Sechzehntel, Zweiunddreißigstel).
 */
export function aufbauFlackern(schlaege: number, build: number, beatMs: number): { schlag: number; zittern: number } {
  if (build <= 0) return { schlag: 0, zittern: 0 };
  const bpm = 60_000 / beatMs;
  const dicht = 2 * bpm <= VOLL_BIS ? 2 : bpm <= VOLL_BIS ? 1 : 0.5;
  const fein = build < 0.5 ? 2 : build < 0.8 ? 4 : 8;
  return { schlag: abfall(schlaege * (build < 0.5 ? dicht / 2 : dicht)), zittern: abfall(schlaege * fein) };
}

/** Anteil des Zitterns an der Helligkeit: unter zehn Prozent, das gilt nicht als Blitz */
export const ZITTERN = 0.08;

/** Abstand, in dem die Laser auf gehörte Hi-Hats aufblitzen: Sechzehntel und Trap-Wirbel sonst bis zu zwölfmal je Sekunde */
const HAT_ABSTAND_MS = 1000 / WECHSEL_MAX;
/** Hi-Hat, auf die die Laser antworten: die neue, wenn die letzte lang genug her ist (oder der Song zurückgesprungen ist) */
export const laserHat = (letzte: number | null, neu: number | null) =>
  letzte !== null && neu !== null && neu >= letzte && neu - letzte < HAT_ABSTAND_MS ? letzte : neu;
