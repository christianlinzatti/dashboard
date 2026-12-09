import type { FingerName } from "@/lib/stage/musicians";
import { Quaternion, Vector3, type Object3D } from "three";

/**
 * Einfache Pose-Korrekturen über die Animation gelegt (nach mixer.update): Arme greifen zu einem Punkt (zwei-
 * gliedrig, Ellbogen nach außen-unten), der Kopf nickt. Achsen-unabhängig: gedreht wird in Weltrichtungen und in
 * den lokalen Raum jedes Knochens umgerechnet – die Avatare haben unterschiedliche Knochenachsen.
 */
const A = new Vector3();
const B = new Vector3();
const T = new Vector3();
const Q = new Quaternion();
const QP = new Quaternion();
const QL = new Quaternion();

/** Knochen so drehen, dass er (Richtung Knochen → Kind) auf den Weltpunkt `target` zeigt */
export function aimAt(bone: Object3D, child: Object3D, target: Vector3) {
  bone.getWorldPosition(A);
  child.getWorldPosition(B);
  const cur = B.sub(A).normalize();
  const want = T.copy(target).sub(A).normalize();
  Q.setFromUnitVectors(cur, want);
  bone.parent!.getWorldQuaternion(QP);
  // Weltdrehung in den Elternraum: local' = P⁻¹ · Q · P · local
  QL.copy(QP).invert().multiply(Q).multiply(QP);
  bone.quaternion.premultiply(QL);
  bone.updateMatrixWorld(true);
}

export type Arm = { upper: Object3D; fore: Object3D; hand: Object3D; right: boolean };

export function findArms(model: Object3D): Arm[] {
  return (["Left", "Right"] as const)
    .map((s) => ({
      upper: model.getObjectByName(`${s}Arm`),
      fore: model.getObjectByName(`${s}ForeArm`),
      hand: model.getObjectByName(`${s}Hand`),
      right: s === "Right",
    }))
    .filter((a): a is Arm => !!a.upper && !!a.fore && !!a.hand);
}

const S = new Vector3();
const E = new Vector3();
const H = new Vector3();

/**
 * Hand zu einem Punkt (im Raum von `space`, z. B. der Avatar-Gruppe) führen: Oberarm zeigt auf einen Ellbogenpunkt
 * zwischen Schulter und Ziel (etwas nach außen und unten), Unterarm auf das Ziel.
 */
export function reach(space: Object3D, arm: Arm, targetLocal: Vector3) {
  arm.upper.getWorldPosition(S);
  space.localToWorld(H.copy(targetLocal));
  const side = Math.sign(space.worldToLocal(E.copy(S)).x) || 1;
  // Ellbogen: auf halbem Weg, nach außen und unten gedrückt
  E.copy(targetLocal);
  space.worldToLocal(T.copy(S));
  E.lerp(T, 0.5);
  E.x += side * 0.12;
  E.y -= 0.14;
  space.localToWorld(E);
  aimAt(arm.upper, arm.fore, E);
  aimAt(arm.fore, arm.hand, H);
}

/**
 * Wie `reach`, aber nur anteilig (0..1): die Hand wandert von ihrer animierten Lage zum Ziel – für weiche
 * Übergänge in eine Geste und wieder heraus.
 */
export function reachPartly(space: Object3D, arm: Arm, targetLocal: Vector3, amount: number) {
  if (amount <= 0.001) return;
  arm.hand.getWorldPosition(H);
  space.worldToLocal(H);
  H.lerp(targetLocal, Math.min(amount, 1));
  reach(space, arm, H.clone());
}

/** Seite (links -1 / rechts +1) eines Arms im Raum von `space` */
export function sideOf(space: Object3D, arm: Arm) {
  arm.upper.getWorldPosition(S);
  return Math.sign(space.worldToLocal(S).x) || 1;
}

/** Finger einer Hand (je zwei Glieder, Grundglied zuerst) – alle Figuren teilen dasselbe Skelett */
export type Hand = Record<FingerName, Object3D[]>;
const FINGERS: FingerName[] = ["Thumb", "Index", "Middle", "Ring", "Little"];

export function findHand(model: Object3D, right: boolean): Hand | null {
  const side = right ? "Right" : "Left";
  const hand = Object.fromEntries(
    FINGERS.map((f) => [f, [1, 2].map((i) => model.getObjectByName(`${side}${f}${i}`)).filter((b): b is Object3D => !!b)]),
  ) as Hand;
  return FINGERS.every((f) => hand[f].length) ? hand : null;
}

/**
 * Beugung je Glied bei voller Krümmung (Rad): Finger um die lokale X-Achse (dorthin sind sie in Ruhe leicht gebeugt),
 * der Daumen um Z – so legt er sich an die Hand, statt seitlich abzustehen (beide Hände an Figuren geprüft)
 */
const CURL = [1.35, 1.5];
const THUMB_CURL = [0.7, 0.9];
const X_AXIS = new Vector3(1, 0, 0);
const Z_AXIS = new Vector3(0, 0, 1);
const QC = new Quaternion();

/** Finger beugen (`curl` 0 = gestreckt, 1 = Faust), überblendet mit `amount` – nach der Animation, je Bild */
export function curlFingers(hand: Hand, curl: Readonly<Record<FingerName, number>>, amount: number) {
  if (amount <= 0.001) return;
  for (const f of FINGERS) {
    const k = curl[f] * amount;
    if (Math.abs(k) < 0.001) continue;
    const angles = f === "Thumb" ? THUMB_CURL : CURL;
    const axis = f === "Thumb" ? Z_AXIS : X_AXIS;
    hand[f].forEach((bone, i) => bone.quaternion.multiply(QC.setFromAxisAngle(axis, angles[i]! * k)));
  }
}
