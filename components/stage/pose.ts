import type { Gesicht } from "@/lib/avatars/gesicht";
import type { FingerName } from "@/lib/stage/musiker/saiten";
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

/** Finger einer Hand (je zwei Glieder, Grundglied zuerst), dazu je Glied Beugeachse (Knochenraum) und Ruhelage */
export type Hand = Record<FingerName, Object3D[]> & {
  achsen: Record<FingerName, Vector3[]>;
  ruhe: Record<FingerName, Quaternion[]>;
};
const FINGERS: FingerName[] = ["Thumb", "Index", "Middle", "Ring", "Little"];

/** Gesichtsknochen (Lächeln, Augen) einer importierten Figur an ihr eigenes Gesicht setzen (Ruhehaltung, vor allem Weiteren) */
export function setzeGesicht(model: Object3D, g: Gesicht) {
  const kopf = model.getObjectByName("Head");
  if (!kopf) return;
  model.updateMatrixWorld(true);
  const mitte = model.worldToLocal(weltpunkt(kopf));
  for (const [name, x, y, z] of [
    ["FaceSmile", 0, ...g.mund],
    ["FaceEyeLeft", ...g.augen],
    ["FaceEyeRight", -g.augen[0], g.augen[1], g.augen[2]],
  ] as const) {
    const bone = model.getObjectByName(name);
    if (!bone?.parent) continue;
    const at = model.localToWorld(new Vector3(mitte.x + x, mitte.y + y, mitte.z + z));
    bone.position.copy(bone.parent.worldToLocal(at));
  }
  model.updateMatrixWorld(true);
}

const weltpunkt = (o: Object3D) => o.getWorldPosition(new Vector3());

/**
 * Fingerrichtung, Handfläche und Querachse (kleiner Finger → Zeigefinger) in der Welt. Die Fläche zeigt bei beiden Händen
 * dorthin, wohin sich die Finger beugen. Fäustlinge (figur-…) haben keine eigenen Finger, deren Knochen liegen dort noch
 * wie beim Spender – steht der Daumen quer dazu, gilt der Daumen.
 */
export function handAxes(wrist: Object3D, hand: Record<FingerName, Object3D[]>, right: boolean) {
  const at = weltpunkt(wrist);
  const dir = weltpunkt(hand.Middle[0]!).sub(at).normalize();
  const flat = (v: Vector3) => v.addScaledVector(dir, -v.dot(dir)).normalize();
  let quer = flat(weltpunkt(hand.Index[0]!).sub(weltpunkt(hand.Little[0]!)));
  const thumb = flat(weltpunkt(hand.Thumb.at(-1)!).sub(at));
  if (thumb.dot(quer) < DAUMEN_QUER) quer = thumb;
  const palm = quer
    .clone()
    .cross(dir)
    .normalize()
    .multiplyScalar(right ? 1 : -1);
  return { dir, palm, quer };
}
const DAUMEN_QUER = 0.4;

/**
 * Finger einer Hand suchen und ihre Beugeachsen bestimmen (in der Ruhehaltung aufrufen). Die Achsen kommen aus der Lage
 * der Knochen: Importierte Figuren haben andere lokale Achsen – um die feste X-Achse bogen sich deren Finger seitlich.
 */
export function findHand(model: Object3D, right: boolean): Hand | null {
  const side = right ? "Right" : "Left";
  const wrist = model.getObjectByName(`${side}Hand`);
  const bones = Object.fromEntries(
    FINGERS.map((f) => [f, [1, 2].map((i) => model.getObjectByName(`${side}${f}${i}`)).filter((b): b is Object3D => !!b)]),
  ) as Record<FingerName, Object3D[]>;
  if (!wrist || !FINGERS.every((f) => bones[f].length)) return null;
  model.updateMatrixWorld(true);
  const { dir, palm, quer } = handAxes(wrist, bones, right);
  const fingerAxis = new Vector3().crossVectors(dir, palm).normalize();
  // der Daumen legt sich quer vor die Handfläche: zu den Fingern hin und aus der Fläche heraus
  const thumb = bones.Thumb.at(-1)!;
  const along = weltpunkt(thumb).sub(weltpunkt(bones.Thumb.length > 1 ? bones.Thumb[0]! : wrist));
  const thumbAxis = along.cross(quer.multiplyScalar(-0.7).add(palm)).normalize();
  const each = <T>(fn: (b: Object3D, f: FingerName) => T) =>
    Object.fromEntries(FINGERS.map((f) => [f, bones[f].map((b) => fn(b, f))])) as Record<FingerName, T[]>;
  return {
    ...bones,
    achsen: each((b, f) =>
      (f === "Thumb" ? thumbAxis : fingerAxis).clone().applyQuaternion(b.getWorldQuaternion(new Quaternion()).invert()),
    ),
    ruhe: each((b) => b.quaternion.clone()),
  };
}

/** Beugung je Glied bei voller Krümmung (Rad): Finger zur Handfläche, der Daumen quer davor */
const CURL = [1.35, 1.5];
const THUMB_CURL = [0.7, 0.9];
const QC = new Quaternion();
const QR = new Quaternion();

/** Finger beugen (`curl` 0 = gestreckt, 1 = Faust), überblendet mit `amount` – nach der Animation, je Bild */
export function curlFingers(hand: Hand, curl: Readonly<Record<FingerName, number>>, amount: number) {
  if (amount <= 0.001) return;
  for (const f of FINGERS) {
    const k = curl[f] * amount;
    if (Math.abs(k) < 0.001) continue;
    const angles = f === "Thumb" ? THUMB_CURL : CURL;
    hand[f].forEach((bone, i) => bone.quaternion.multiply(QC.setFromAxisAngle(hand.achsen[f][i]!, angles[i]! * k)));
  }
}

/** Finger fest um einen Griff schließen: wie `curlFingers`, aber aus der Ruhelage – die Animation der Finger entfällt */
export function closeFingers(hand: Hand, curl: Readonly<Record<FingerName, number>>, amount = 1) {
  if (amount <= 0.001) return;
  for (const f of FINGERS) {
    const angles = f === "Thumb" ? THUMB_CURL : CURL;
    hand[f].forEach((bone, i) => {
      QC.setFromAxisAngle(hand.achsen[f][i]!, angles[i]! * curl[f]);
      bone.quaternion.slerp(QR.copy(hand.ruhe[f][i]!).multiply(QC), Math.min(amount, 1));
    });
  }
}
