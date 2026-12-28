import { zwischen, type PaarFigur } from "./paarfigur";

/**
 * Discofox zu zweit (lib/stage/paartanz.ts): Schritt, Schritt, Tipp – also drei Schläge je Figur, gegen den Vierertakt. Erst geht das Paar
 * auf, dann dreht sich der Folgende unter dem Arm hindurch, danach geht es geschlossen weiter. Vier solche Figuren und ein
 * zweiter Tipp ergeben vier Takte.
 */
export const DISCOFOX: PaarFigur = {
  schlaege: 16,
  abstand: { eng: 0.62, weit: 0.86 },
  schritte: [
    { at: 0, fuss: "Left", weg: 21, auf: 0.06 },
    { at: 1, fuss: "Right", weg: 17, auf: 0.06 },
    { at: 2, fuss: "Left", tipp: true },
    { at: 3, fuss: "Left", weg: 7, solo: 120 },
    { at: 4, fuss: "Right", weg: 7, solo: 120 },
    { at: 5, fuss: "Left", tipp: true, solo: 120 },
    { at: 6, fuss: "Left", weg: 15, dreh: 28, auf: -0.06 },
    { at: 7, fuss: "Right", weg: 16, dreh: 30, auf: -0.06 },
    { at: 8, fuss: "Left", tipp: true, dreh: 17 },
    { at: 9, fuss: "Left", weg: 23 },
    { at: 10, fuss: "Right", weg: 26 },
    { at: 11, fuss: "Left", tipp: true },
    { at: 12, fuss: "Left", weg: 25, dreh: -32 },
    { at: 13, fuss: "Right", weg: 23, dreh: -32 },
    { at: 14, fuss: "Left", tipp: true, dreh: -11 },
    { at: 15, fuss: "Left", tipp: true },
  ],
};

/** wie hoch die gefassten Hände über dem Kopf des Folgenden sind 0..1, solange er sich dreht */
export const foxBogen = (b: number) => zwischen(DISCOFOX, b, [1.7, 0.8], [5.3, 0.8]);
