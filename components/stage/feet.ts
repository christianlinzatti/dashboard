import { Quaternion, Vector3, type Object3D } from "three";
import { aimAt } from "./pose";

/**
 * Fußkontakt über der Tanz-Animation (nach allen anderen Pose-Ebenen, nach dem Platzieren der Figur):
 *
 * - **Bodenkontakt halten:** Setzt ein Fuß auf, bleibt er an dieser Stelle stehen, bis die Animation ihn wieder hebt
 *   – das Bein folgt per Zwei-Glied-IK (Oberschenkel, Unterschenkel; Knie in der Ebene der Animation). Die Tanz-Clips
 *   sind „auf der Stelle“ umgewandelt (Wandern aus der Hüfte genommen, damit die Formation hält); ohne Halten gleiten
 *   die Füße dabei über den Boden.
 * - **Nicht einsinken:** Steht der tiefere Fuß unter dem Boden, hebt sich die ganze Figur um diesen Betrag.
 *
 * Gehaltene Punkte liegen im Raum der Drehbühne (drehen mit) und relativ zur Hubhöhe. Bei einem Sprung in der Songzeit
 * (Spulen, Pause) wird losgelassen. Je Bein ein paar Vektorrechnungen und zwei Knochen-Ausrichtungen.
 */

export type Leg = {
  upper: Object3D;
  lower: Object3D;
  foot: Object3D;
  /** gehaltener Punkt (Bühnenraum: um −stageAngle gedreht, y relativ zur Standhöhe) */
  lock: Vector3 | null;
  /** 0..1 – wie stark gehalten wird (weiches Loslassen) */
  weight: number;
};

export function findLegs(model: Object3D): Leg[] {
  return (["Left", "Right"] as const)
    .map((s) => ({
      upper: model.getObjectByName(`${s}UpLeg`),
      lower: model.getObjectByName(`${s}Leg`),
      foot: model.getObjectByName(`${s}Foot`),
    }))
    .filter((l): l is { upper: Object3D; lower: Object3D; foot: Object3D } => !!l.upper && !!l.lower && !!l.foot)
    .map((l) => ({ ...l, lock: null, weight: 0 }));
}

/**
 * Kniepunkt für ein Bein von `hip` nach `target` (Längen a, b), in der Ebene, in der das Knie gerade steht (`knee`).
 * Rein (für Tests): Ziel außer Reichweite → Bein gestreckt in Zielrichtung.
 */
export function solveKnee(hip: Vector3, target: Vector3, a: number, b: number, knee: Vector3, out = new Vector3()) {
  const axis = target.clone().sub(hip);
  const d = Math.min(Math.max(axis.length(), 1e-6), (a + b) * 0.999);
  axis.normalize();
  const along = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(a * a - along * along, 0));
  const pole = knee.clone().sub(hip);
  pole.addScaledVector(axis, -pole.dot(axis));
  if (pole.lengthSq() < 1e-10) pole.set(0, 0, 1).addScaledVector(axis, -axis.z);
  pole.normalize();
  return out.copy(hip).addScaledVector(axis, along).addScaledVector(pole, h);
}

/** Fuß gilt als aufgesetzt, wenn das Fußgelenk höchstens so viel über seiner Ruhehöhe steht (m) */
export const CONTACT = 0.035;
/** weiter als das (m) vom gehaltenen Punkt entfernt: loslassen (sonst überstreckt das Bein) */
export const MAX_PULL = 0.28;
/** Loslassen über diese Zeit (ms) */
export const RELEASE_MS = 120;
/** höchstens so weit hebt der Bodenausgleich die Figur (m) */
export const MAX_LIFT = 0.12;

const H = new Vector3();
const K = new Vector3();
const F = new Vector3();
const T = new Vector3();
const KNEE = new Vector3();
const QF = new Quaternion();
const QP = new Quaternion();

/** Zustand je Figur: Ruhehöhe der Fußgelenke über dem Boden (m) und letzte Songzeit */
export type FeetState = { legs: Leg[]; ankle: number; lastT: number | null };

/**
 * Nach dem Platzieren der Figur aufrufen. `root` = skalierter Körper (Kind von `group`), `groundY` = Standhöhe (Welt),
 * `stageAngle` = Drehung der Drehbühne (Band: 0), `t` = Songzeit, `active` = Fußkontakt einschalten (sonst nur
 * Bodenausgleich), `ground` = Bodenausgleich (Figur wird je Bild neu gesetzt).
 */
export function settleFeet(
  s: FeetState,
  group: Object3D,
  root: Object3D,
  groundY: number,
  stageAngle: number,
  t: number,
  active: boolean,
  ground = true,
) {
  if (!s.legs.length) return;
  group.updateMatrixWorld(true);
  // Bodenausgleich: tiefstes Fußgelenk nicht unter seine Ruhehöhe
  let low = Infinity;
  for (const l of s.legs) low = Math.min(low, l.foot.getWorldPosition(F).y);
  const sink = groundY + s.ankle - low;
  if (ground && sink > 0.002) {
    root.position.y += Math.min(sink, MAX_LIFT) / (group.scale.y || 1);
    group.updateMatrixWorld(true);
  }
  // Songzeit springt (Spulen, Pause, neuer Song) oder aus: loslassen
  const jump = s.lastT === null || Math.abs(t - s.lastT) > 250 || t < s.lastT;
  const dt = s.lastT === null ? 0 : Math.max(0, t - s.lastT);
  s.lastT = t;
  if (!active || jump) {
    for (const l of s.legs) {
      l.lock = null;
      l.weight = 0;
    }
    if (!active) return;
  }
  const cos = Math.cos(stageAngle);
  const sin = Math.sin(stageAngle);
  for (const l of s.legs) {
    l.foot.getWorldPosition(F);
    const down = F.y - groundY <= s.ankle + CONTACT;
    // Punkt im Raum der Drehbühne ↔ Welt
    const toStage = (v: Vector3) => T.set(v.x * cos - v.z * sin, v.y - groundY, v.x * sin + v.z * cos);
    const toWorld = (v: Vector3) => T.set(v.x * cos + v.z * sin, v.y + groundY, -v.x * sin + v.z * cos);
    if (down && !l.lock) {
      l.lock = toStage(F).clone();
      l.weight = 1;
    }
    if (l.lock) {
      const target = toWorld(l.lock);
      const pulled = target.distanceTo(F) > MAX_PULL;
      if (!down || pulled) l.weight = Math.max(0, l.weight - dt / RELEASE_MS);
      if (l.weight <= 0) {
        l.lock = null;
        continue;
      }
      // Ziel: gehaltener Punkt, beim Loslassen zur Animation zurück
      target.lerp(F, 1 - l.weight);
      l.upper.getWorldPosition(H);
      l.lower.getWorldPosition(K);
      const a = H.distanceTo(K);
      const b = K.distanceTo(F);
      // Fuß behält seine Weltdrehung (bleibt flach auf dem Boden)
      l.foot.getWorldQuaternion(QF);
      solveKnee(H, target, a, b, K, KNEE);
      const goal = target.clone();
      aimAt(l.upper, l.lower, KNEE);
      aimAt(l.lower, l.foot, goal);
      l.foot.parent!.getWorldQuaternion(QP);
      l.foot.quaternion.copy(QP.invert().multiply(QF));
      l.foot.updateMatrixWorld(true);
    }
  }
}
