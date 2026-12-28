import { zwischen, type PaarFigur } from "./paarfigur";

/**
 * Salsa zu zweit (lib/stage/paartanz.ts): Schritte auf eins, zwei, drei und fünf, sechs, sieben, auf vier und acht nur die Hüfte. Wer
 * führt, geht vor, wer folgt, zurück; dann tauschen beide die Seiten – erst in Tanzhaltung, beim zweiten Mal dreht sich der
 * Folgende dabei unter dem Arm hindurch. Beide Seitenwechsel gehen linksherum, zusammen einmal ganz.
 */
export const SALSA: PaarFigur = {
  schlaege: 16,
  abstand: { eng: 0.62, weit: 0.9 },
  schritte: [
    { at: 0, fuss: "Left", ausfall: 0.12, weg: 17 },
    { at: 1, fuss: "Right", weg: 15, dreh: 25 },
    { at: 2, fuss: "Left", weg: 14, dreh: 40 },
    { at: 4, fuss: "Right", weg: 14, dreh: 40 },
    { at: 5, fuss: "Left", weg: 13, dreh: 40 },
    { at: 6, fuss: "Right", weg: 15, dreh: 35 },
    { at: 8, fuss: "Left", ausfall: 0.12, weg: 17 },
    { at: 9, fuss: "Right", weg: 18, dreh: 23, auf: 0.02 },
    { at: 10, fuss: "Left", weg: 17, dreh: 36, auf: 0.02 },
    { at: 12, fuss: "Right", weg: 15, dreh: 44, solo: 120 },
    { at: 13, fuss: "Left", weg: 14, dreh: 42, solo: 120, auf: -0.02 },
    { at: 14, fuss: "Right", weg: 11, dreh: 35, solo: 120, auf: -0.02 },
  ],
};
/** wie hoch die gefassten Hände über dem Kopf des Folgenden sind 0..1, solange er sich dreht */
export const salsaBogen = (b: number) => zwischen(SALSA, b, [10.7, 0.8], [14.3, 0.8]);

/**
 * Bachata zu zweit: drei Schritte zur Seite, dann ein Tipp mit der Hüfte – und zurück. Weil das Paar um den Lead herumzieht, ist der
 * Rückweg fast auf der Stelle; beim ersten Mal dreht sich der Folgende dort unter dem Arm.
 */
export const BACHATA: PaarFigur = {
  schlaege: 16,
  abstand: { eng: 0.6, weit: 0.9 },
  schritte: [
    { at: 0, fuss: "Left", weg: 22 },
    { at: 1, fuss: "Right", weg: 20, auf: 0.05 },
    { at: 2, fuss: "Left", weg: 22, auf: 0.05 },
    { at: 3, fuss: "Right", tipp: true },
    { at: 4, fuss: "Right", weg: 8, solo: 120 },
    { at: 5, fuss: "Left", weg: 8, solo: 120 },
    { at: 6, fuss: "Right", weg: 8, solo: 120, auf: -0.05 },
    { at: 7, fuss: "Left", tipp: true, auf: -0.05 },
    { at: 8, fuss: "Left", weg: 20, dreh: 10 },
    { at: 9, fuss: "Right", weg: 19, dreh: 10 },
    { at: 10, fuss: "Left", weg: 20, dreh: 10 },
    { at: 11, fuss: "Right", tipp: true },
    { at: 12, fuss: "Right", weg: 12, dreh: -10 },
    { at: 13, fuss: "Left", weg: 11, dreh: -10 },
    { at: 14, fuss: "Right", weg: 10, dreh: -10 },
    { at: 15, fuss: "Left", tipp: true },
  ],
};
export const bachataBogen = (b: number) => zwischen(BACHATA, b, [2.7, 0.8], [6.3, 0.8]);
