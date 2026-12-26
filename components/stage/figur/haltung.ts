import { Vector3, Quaternion, Object3D, type Group } from "three";
import type { Vec2 } from "@/lib/dance/formations";
import { blickDrehung } from "@/lib/dance/blicke";

/**
 * Gelenke beugen und Blicke lenken – die Grundbewegungen, aus denen Gesten und Spielhaltungen entstehen.
 * Die Hilfsvektoren werden je Bild wiederverwendet (nichts anlegen in useFrame).
 */

export const GROUND = new Vector3();

const AXIS = new Vector3();

export const Q_ROOT = new Quaternion();

const Q_PARENT = new Quaternion();

const Q_BEND = new Quaternion();

/**
 * Glieder um eine Achse des Modells beugen (x: links-rechts → nach vorn, y: hoch → drehen, z: vorn-hinten → zur Seite), in den
 * lokalen Raum jedes Glieds umgerechnet (die Knochen haben eigene Achsen); die Beugung verteilt sich auf alle.
 */
export function bend(root: Object3D, bones: Object3D[], axis: "x" | "y" | "z", angle: number) {
  // getWorldQuaternion aktualisiert selbst die Kette der Vorfahren (auch das eben gedrehte Glied für das nächste) –
  // das ganze Skelett samt Zubehör jedes Mal neu zu rechnen (updateMatrixWorld(true)) ist unnötig: Das macht der
  // Renderer vor dem Zeichnen ohnehin einmal.
  root.getWorldQuaternion(Q_ROOT);
  for (const b of bones) {
    b.parent!.getWorldQuaternion(Q_PARENT);
    AXIS.set(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0)
      .applyQuaternion(Q_ROOT)
      .applyQuaternion(Q_PARENT.invert());
    b.quaternion.premultiply(Q_BEND.setFromAxisAngle(AXIS, angle / bones.length));
  }
}

/** Oberkörper nach vorn beugen. Positiv = Kopf Richtung Publikum (+z). */
export const bendForward = (root: Object3D, bones: Object3D[], angle: number) => bend(root, bones, "x", angle);

/** Ruhehaltung aller Knochen, um sie vor jedem Bild wiederherzustellen */
type RestPose = Array<{ bone: Object3D; p: Vector3; q: Quaternion; s: Vector3 }>;

export function captureRest(model: Object3D): RestPose {
  const rest: RestPose = [];
  model.traverse((o) => {
    if ((o as Object3D & { isBone?: boolean }).isBone)
      rest.push({ bone: o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
  });
  return rest;
}

export const HAND = new Vector3();

export const MIKRO = new Vector3();

export const BLICK = new Vector3();

export const OBEN = new Vector3();

/** Kopf und Oberkörper zu einem Punkt der Bühne drehen (lib/dance/blicke.ts), `w` 0..1 */
export function schauZu(root: Object3D, neck: Object3D[], spine: Object3D[], g: Group, to: Vec2, w: number) {
  if (w <= 0.001) return;
  const { kopf, rumpf } = blickDrehung(g.rotation.y, [g.position.x, g.position.z], to);
  bend(root, spine, "y", rumpf * w);
  bend(root, neck, "y", kopf * w);
}

/** Nicken zum Einsatz eines anderen und des Schlagzeugers auf die „Eins“ (Rad) */
export const EINSATZ_NICK = 0.22;
