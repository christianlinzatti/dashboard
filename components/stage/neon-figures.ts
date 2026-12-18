import type { Object3D } from "three";
import type { NeonShape } from "@/lib/stage/neon-props";

/**
 * Leuchtanzug-Moment: Register der Figuren auf der Bühne (Tänzer, Band, Gäste). Jede `Avatar` trägt hier ihre Wurzel
 * ein; `NeonSuits` liest daraus die Knochen und zeichnet sie als Neon-Strichfiguren. Kein React-State – nur im Bild
 * gelesen.
 */
export type NeonFigure = { key: string; id: string; root: Object3D };
export const neonFigures = new Set<NeonFigure>();

/** Instrumente der Musiker: Umrisse (`lib/stage/neon-props.ts`) im Raum von `obj`, in der Farbe von Figur `owner` */
export type NeonProp = { owner: string; obj: Object3D; shapes: readonly NeonShape[] };
export const neonProps = new Set<NeonProp>();
