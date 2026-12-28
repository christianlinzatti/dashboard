import { zwischen, type PaarFigur } from "./paarfigur";

/**
 * Rock’n’Roll zu zweit (lib/stage/paartanz.ts): zwei Kicks, dann zweimal Platzwechsel – ein Schritt zurück, voneinander weg, wieder
 * heran und in sechs schnellen Schritten (eins-und-zwei, drei-und-vier) aneinander vorbei. Der Folgende dreht sich dabei unter dem
 * Arm hindurch, erst rechtsherum, beim Rückweg linksherum. Offene Haltung: nur eine Hand ist gefasst – mit großen Köpfen oder kurzen
 * Armen gar keine, dort tanzen beide frei voreinander.
 */
export const ROCKNROLL: PaarFigur = {
  schlaege: 16,
  abstand: { eng: 0.8, weit: 0.98 },
  // weiter außen: beim Platzwechsel kommt sonst einer dem Lead zu nah
  radius: 1.34,
  schritte: [
    { at: 1, fuss: "Left", kick: true, weg: 14 },
    { at: 3, fuss: "Right", kick: true, weg: 14 },
    { at: 4, fuss: "Left", vor: -0.14, auf: 0.04, weg: 4 },
    { at: 5, fuss: "Right", auf: -0.08, weg: 10 },
    { at: 6, fuss: "Left", dreh: 32, solo: 60, auf: -0.04, weg: 10 },
    { at: 6.5, fuss: "Right", dreh: 32, solo: 60, weg: 8 },
    { at: 7, fuss: "Left", dreh: 32, solo: 60, weg: 8 },
    { at: 8, fuss: "Right", dreh: 32, solo: 60, weg: 10 },
    { at: 8.5, fuss: "Left", dreh: 28, solo: 60, auf: 0.04, weg: 6 },
    { at: 9, fuss: "Right", dreh: 24, solo: 60, auf: 0.04, weg: 6 },
    { at: 10, fuss: "Left", vor: -0.14, auf: 0.04, weg: 4 },
    { at: 11, fuss: "Right", auf: -0.08, weg: 10 },
    { at: 12, fuss: "Left", dreh: -32, solo: -60, auf: -0.04, weg: 18 },
    { at: 12.5, fuss: "Right", dreh: -32, solo: -60, weg: 12 },
    { at: 13, fuss: "Left", dreh: -32, solo: -60, weg: 12 },
    { at: 14, fuss: "Right", dreh: -32, solo: -60, weg: 14 },
    { at: 14.5, fuss: "Left", dreh: -28, solo: -60, auf: 0.04, weg: 10 },
    { at: 15, fuss: "Right", dreh: -24, solo: -60, auf: 0.04, weg: 10 },
  ],
};

/** wie hoch die gefassten Hände über dem Kopf des Folgenden sind 0..1, solange er sich dreht */
export const rockBogen = (b: number) =>
  zwischen(ROCKNROLL, b, [5.1, 0.8], [8.6, 0.8]) + zwischen(ROCKNROLL, b, [11.1, 0.8], [14.6, 0.8]);
/** wie weit sich beide im Schritt zurück voneinander weglehnen 0..1 */
export const rockWeg = (b: number) =>
  zwischen(ROCKNROLL, b, [3.4, 0.6], [4.3, 0.7]) + zwischen(ROCKNROLL, b, [9.4, 0.6], [10.3, 0.7]);
