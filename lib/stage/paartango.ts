import { zwischen, type PaarFigur } from "./paarfigur";

/**
 * Tango zu zweit (lib/stage/paartanz.ts): Promenade zur gefassten Hand hin, tiefer Ausfallschritt, bei dem sich der Folgende weit
 * zurücklegt, dann gehen beide geschlossen weiter. Näher als im Walzer; mit großen Köpfen wie dort.
 */
export const TANGO: PaarFigur = {
  schlaege: 16,
  abstand: { eng: 0.56, weit: 0.84 },
  schritte: [
    { at: 0, fuss: "Left", weg: 18 },
    { at: 1, fuss: "Right", weg: 18, vor: 0.1 },
    { at: 2, fuss: "Left", weg: 8, ausfall: 0.34 },
    { at: 6, fuss: "Left" },
    { at: 7, fuss: "Right", weg: 10, dreh: 35 },
    { at: 8, fuss: "Left", weg: 16, dreh: 30 },
    { at: 10, fuss: "Right", weg: 24, dreh: 25, langsam: true },
    { at: 12, fuss: "Left", weg: 23 },
    { at: 13, fuss: "Right", weg: 23 },
    { at: 14, fuss: "Left", weg: 21, dreh: -45 },
    { at: 15, fuss: "Right", weg: 19, dreh: -45 },
  ],
};

/** wie tief der Ausfallschritt gerade ist 0..1 */
export const tangoTief = (b: number) => zwischen(TANGO, b, [1.4, 1], [4.9, 1.1]);
