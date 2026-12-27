import { Quaternion, Vector3, type Object3D, type SkinnedMesh } from "three";
import type { Arm } from "./pose";
import { rueckeHand } from "./rumpf";

/**
 * Großer Kopf (Chibis) als Ellipsoid am Kopfknochen. Die Tänze sind für normale Köpfe aufgenommen: Bei gehobenen Armen
 * steckten Hände und Unterarme sonst bis zu 20 cm tief im eigenen Kopf.
 */
type Grosskopf = {
  knochen: Object3D;
  mitte: Vector3;
  halb: Vector3;
  /** Blickrichtung im Raum des Kopfknochens */
  vorn: Vector3;
};

/** breiter als das (m, halbe Breite) – normale Köpfe treffen die Hände praktisch nie */
const GROSS_AB = 0.24;
/** Rand für die Dicke von Hand und Unterarm (m) */
const RAND = 0.05;
/** höchstens so weit rückt die Hand (m) */
const SCHUB_MAX = 0.35;

/** In der Ruhehaltung mit fertiger Größe messen (Kopfknochen nicht gedreht, ohne Hut) */
export function grosskopfVon(model: Object3D): Grosskopf | null {
  const knochen = model.getObjectByName("Head");
  if (!knochen) return null;
  model.updateMatrixWorld(true);
  const achsen: [number[], number[], number[]] = [[], [], []];
  const v = new Vector3();
  model.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    const kopf = m.skeleton.bones.indexOf(knochen as (typeof m.skeleton.bones)[number]);
    if (!position || !skinIndex || !skinWeight || kopf < 0) return;
    for (let i = 0; i < position.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === kopf) w += skinWeight.getComponent(i, k);
      if (w < 0.6) continue;
      knochen.worldToLocal(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld));
      v.toArray().forEach((x, a) => achsen[a]!.push(x));
    }
  });
  if (!achsen[0].length) return null;
  // Spitzen (Ohren, Haarsträhnen) zählen nicht mit
  const rand = achsen.map((l) => {
    l.sort((a, b) => a - b);
    return [l[Math.floor((l.length - 1) * 0.05)]!, l[Math.floor((l.length - 1) * 0.95)]!] as const;
  });
  const halb = new Vector3().fromArray(rand.map(([a, b]) => (b - a) / 2));
  const groesse = knochen.getWorldScale(v).x;
  return halb.x * groesse < GROSS_AB
    ? null
    : {
        knochen,
        mitte: new Vector3().fromArray(rand.map(([a, b]) => (a + b) / 2)),
        halb,
        vorn: new Vector3(0, 0, 1).applyQuaternion(knochen.getWorldQuaternion(new Quaternion()).invert()),
      };
}

/** so weit darf der Blick sinken (Rad), darüber zählt nur noch ein Teil der Neigung */
const BLICK_AB = 0.12;
const BLICK_REST = 0.25;

const BLICK = new Vector3();
const ACHSE = new Vector3();
const OBEN = new Vector3(0, 1, 0);
const DREHUNG = new Quaternion();
const ELTERN = new Quaternion();

/**
 * Gesicht zeigen: Nicken und Tanz kippen den Kopf nach vorn – bei großen Köpfen sah man von vorn dann nur noch Haare oder
 * Hut. Der Blick sinkt darum nur noch wenig (nach dem Tanz aufrufen, vor den Gesten).
 */
export function zeigGesicht({ knochen, vorn }: Grosskopf) {
  BLICK.copy(vorn).applyQuaternion(knochen.getWorldQuaternion(DREHUNG));
  const sinkt = Math.asin(Math.min(1, Math.max(-1, -BLICK.y)));
  if (sinkt <= BLICK_AB || Math.hypot(BLICK.x, BLICK.z) < 0.1) return;
  ACHSE.crossVectors(BLICK, OBEN).normalize().applyQuaternion(knochen.parent!.getWorldQuaternion(ELTERN).invert());
  knochen.quaternion.premultiply(DREHUNG.setFromAxisAngle(ACHSE, (sinkt - BLICK_AB) * (1 - BLICK_REST)));
}

const P = new Vector3();
const L = new Vector3();
const WELT = new Vector3();
const SCHUB = new Vector3();
const ELLBOGEN = new Vector3();
const HAND = new Vector3();

/** Wie weit muss der Weltpunkt nach außen, damit er nicht im Kopf steckt? 0 außerhalb, an der Oberfläche ohne Sprung */
export function ausDemKopf(k: Grosskopf, p: Vector3, out: Vector3): Vector3 {
  const rand = RAND / (k.knochen.getWorldScale(L).x || 1);
  k.knochen.worldToLocal(L.copy(p)).sub(k.mitte);
  const lang = Math.hypot(L.x / (k.halb.x + rand), L.y / (k.halb.y + rand), L.z / (k.halb.z + rand));
  if (lang >= 1) return out.set(0, 0, 0);
  L.multiplyScalar(1 / Math.max(lang, 0.2)).add(k.mitte);
  return out.copy(k.knochen.localToWorld(L)).sub(p);
}

/** Punkte am Unterarm (Anteil Ellbogen → Handgelenk; über 1: Finger) */
const PUNKTE = [1.25, 1, 0.7] as const;

/** Hände und Unterarme aus dem Kopf rücken (nach allen Gesten, je Bild; Weltmatrizen müssen stimmen) */
export function armeAusDemKopf(k: Grosskopf, arms: readonly Arm[]) {
  for (const arm of arms) {
    arm.fore.getWorldPosition(ELLBOGEN);
    arm.hand.getWorldPosition(HAND);
    SCHUB.set(0, 0, 0);
    for (let i = 0; i < 2; i++)
      for (const f of PUNKTE) {
        // der Ellbogen bleibt etwa, wo er ist: näher an ihm wirkt die Verschiebung der Hand nur anteilig
        const teil = Math.min(1, f);
        SCHUB.addScaledVector(ausDemKopf(k, P.lerpVectors(ELLBOGEN, HAND, f).addScaledVector(SCHUB, teil), WELT), 1 / teil);
      }
    if (SCHUB.lengthSq() < 1e-8) continue;
    rueckeHand(arm, SCHUB.clampLength(0, SCHUB_MAX));
  }
}
