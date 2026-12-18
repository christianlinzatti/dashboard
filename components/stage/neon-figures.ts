import type { Object3D } from "three";

/**
 * Figuren auf der Bühne für den Leuchtanzug-Moment (lib/stage/leuchtanzug.ts): `Avatar` trägt sein Modell hier ein,
 * `NeonSuits` liest daraus die Knochen. Schlüssel bestimmt die Farbe (reihum, stabil über die Bilder).
 */
export type NeonFigure = { key: string; root: Object3D };

export const neonFigures = new Set<NeonFigure>();
