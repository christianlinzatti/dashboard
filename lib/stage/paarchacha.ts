import { zwischen, type PaarFigur } from "./paarfigur";

/**
 * Cha-Cha-Cha zu zweit (lib/stage/paartanz.ts): auf zwei und drei ein Wiegeschritt vor oder zurück, dann „Cha-Cha-Cha“ – drei schnelle
 * Schritte auf vier, und, eins. Im ersten und dritten Takt geht das seitwärts; im zweiten bleibt das Paar fast stehen, und der
 * Folgende dreht sich unter dem Arm – dort ist die Kamera nah. Im vierten öffnet sich das Paar im Wiegeschritt in Laufrichtung.
 */
export const CHACHA: PaarFigur = {
  schlaege: 16,
  abstand: { eng: 0.62, weit: 0.9 },
  schritte: [
    { at: 0, fuss: "Right", weg: 13 },
    { at: 1, fuss: "Left", ausfall: 0.12, weg: 8 },
    { at: 2, fuss: "Right", weg: 6 },
    { at: 3, fuss: "Left", weg: 14 },
    { at: 3.5, fuss: "Right", weg: 12 },
    { at: 4, fuss: "Left", weg: 14, auf: 0.04 },
    { at: 5, fuss: "Right", weg: 5, solo: 120 },
    { at: 6, fuss: "Left", weg: 5, solo: 120 },
    { at: 7, fuss: "Right", weg: 4, solo: 70, auf: -0.02 },
    { at: 7.5, fuss: "Left", weg: 4, solo: 50, auf: -0.02 },
    { at: 8, fuss: "Right", weg: 5 },
    { at: 9, fuss: "Left", ausfall: 0.12, weg: 7 },
    { at: 10, fuss: "Right", weg: 6 },
    { at: 11, fuss: "Left", weg: 13 },
    { at: 11.5, fuss: "Right", weg: 11 },
    { at: 12, fuss: "Left", weg: 13 },
    { at: 13, fuss: "Right", ausfall: -0.1, weg: 6, dreh: 45 },
    { at: 14, fuss: "Left", weg: 8, dreh: 45 },
    { at: 15, fuss: "Right", weg: 14, dreh: -45 },
    { at: 15.5, fuss: "Left", weg: 12, dreh: -45 },
  ],
};
/** wie hoch die gefassten Hände über dem Kopf des Folgenden sind 0..1, solange er sich dreht */
export const chachaBogen = (b: number) => zwischen(CHACHA, b, [4, 0.8], [7.3, 0.7]);
