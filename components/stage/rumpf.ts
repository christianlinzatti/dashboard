import { Quaternion, Vector3, type Object3D, type SkinnedMesh } from "three";
import { solveKnee } from "./feet";
import { MIC_KORB, type HandForm, type micImGriff } from "./griff";
import { aimAt, type Arm } from "./pose";

/**
 * Rumpf der Figur als Stapel von Ellipsen (Höhe für Höhe gemessen, Ruhehaltung). Die Tänze sind für schlanke Körper
 * aufgenommen: Bei runden Bäuchen (Pinguin, Bär, Schneemann) steckte das gesenkte Mikrofon samt Hand im Körper.
 */
export type Rumpf = {
  huefte: Object3D;
  brust: Object3D;
  /** Ruhelage der beiden Knochen (Welt beim Messen) */
  ruhe: { huefte: Lage; brust: Lage };
  /** unterste Scheibe (m) und je Scheibe halbe Breite, Tiefe nach vorn und nach hinten (m) */
  y0: number;
  scheiben: ReadonlyArray<readonly [rx: number, vorn: number, hinten: number]>;
};
type Lage = { ort: Vector3; drehung: Quaternion };

const HOEHE = 0.05;
/** Über so viele Scheiben wird geglättet und läuft der Rumpf oben und unten aus */
const RAND = 2;
/** So weit unter der Hüfte endet der Rumpf (m) – darunter kommen die Beine */
const UNTEN = 0.3;
const RUMPFKNOCHEN = new Set(["Hips", "Spine", "Chest"]);
const anteil97 = (l: number[]) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * 0.97)] ?? 0;

const lage = (o: Object3D): Lage => ({
  ort: o.getWorldPosition(new Vector3()),
  drehung: o.getWorldQuaternion(new Quaternion()),
});

/** In der Ruhehaltung mit fertiger Größe messen (wie `gurtung`: Figur noch ohne Gruppe) */
export function rumpfVon(model: Object3D): Rumpf | null {
  const huefte = model.getObjectByName("Hips");
  const brust = model.getObjectByName("Chest");
  if (!huefte || !brust) return null;
  model.updateMatrixWorld(true);
  const ruhe = { huefte: lage(huefte), brust: lage(brust) };
  const y0 = ruhe.huefte.ort.y - UNTEN;
  const breit: number[][] = [];
  const vorn: number[][] = [];
  const hinten: number[][] = [];
  const v = new Vector3();
  model.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    if (!position || !skinIndex || !skinWeight) return;
    const rumpf = m.skeleton.bones.map((b) => RUMPFKNOCHEN.has(b.name));
    for (let i = 0; i < position.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (rumpf[skinIndex.getComponent(i, k)]) w += skinWeight.getComponent(i, k);
      if (w < 0.5) continue;
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      const z = v.z - ruhe.huefte.ort.z;
      const mitte = Math.round((v.y - y0) / HOEHE) + RAND;
      // auch für die Nachbarscheiben: manche Körper haben nur alle 7 cm einen Ring aus Eckpunkten, sonst blieben Löcher
      for (let s = mitte - 1; s <= mitte + 1; s++) {
        if (s < RAND) continue;
        (z < 0 ? (hinten[s] ??= []) : (vorn[s] ??= [])).push(Math.abs(z));
        // Breite nur vorn gemessen: Umhänge und Schwänze hinten gehören nicht zum Bauch
        if (z > -0.03) (breit[s] ??= []).push(Math.abs(v.x));
      }
    }
  });
  const roh = Array.from({ length: breit.length + RAND }, (_, s): readonly [number, number, number] => {
    const rx = anteil97(breit[s] ?? []);
    return [rx, anteil97(vorn[s] ?? []), Math.min(anteil97(hinten[s] ?? []), rx)];
  });
  // Lücken zwischen zwei Ringen (einfache Körper) aus den Nachbarn füllen
  for (let s = 1, letzte = 0; s < roh.length; s++) {
    if (!roh[s]![0]) continue;
    for (let l = letzte + 1; l < s && roh[letzte]![0]; l++) {
      const [a, b, t] = [roh[letzte]!, roh[s]!, (l - letzte) / (s - letzte)];
      roh[l] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    letzte = s;
  }
  // geglättet, oben und unten läuft der Rumpf weich aus – an harten Kanten spränge die Hand
  const glatt = (s: number, k: 0 | 1 | 2) => {
    let summe = 0;
    for (let d = -RAND; d <= RAND; d++) summe += (RAND + 1 - Math.abs(d)) * (roh[s + d]?.[k] ?? 0);
    return summe / (RAND + 1) ** 2;
  };
  const scheiben = roh.map((_, s) => [glatt(s, 0), glatt(s, 1), glatt(s, 2)] as const);
  return { huefte, brust, ruhe, y0: y0 - RAND * HOEHE, scheiben };
}

const Q = new Quaternion();
const QB = new Quaternion();
const QR = new Quaternion();
const A = new Vector3();

/** Weltpunkt in die Ruhelage zurückrechnen (als hinge er fest an diesem Knochen) */
function inRuhe(knochen: Object3D, l: Lage, p: Vector3, out: Vector3) {
  knochen.getWorldQuaternion(Q).invert();
  return out.copy(p).sub(knochen.getWorldPosition(A)).applyQuaternion(Q).applyQuaternion(l.drehung).add(l.ort);
}

const PH = new Vector3();
const PB = new Vector3();
/** höchstens so weit rückt die Hand (m) */
const SCHUB_MAX = 0.2;

/**
 * Wie weit muss der Weltpunkt `p` (mit Radius `r`) nach außen, damit er nicht im Rumpf steckt? Verschiebung in der Welt,
 * 0 außerhalb. Der gebeugte Rumpf wird zwischen Hüfte und Brust überblendet.
 */
export function ausDemRumpf(u: Rumpf, p: Vector3, r: number, out: Vector3) {
  inRuhe(u.huefte, u.ruhe.huefte, p, PH);
  inRuhe(u.brust, u.ruhe.brust, p, PB);
  const h = u.ruhe.huefte.ort.y;
  const w = Math.min(1, Math.max(0, ((PH.y + PB.y) / 2 - h) / Math.max(0.01, u.ruhe.brust.ort.y - h)));
  PH.lerp(PB, w);
  const s = (PH.y - u.y0) / HOEHE;
  const i = Math.floor(s);
  const mass = (k: 0 | 1 | 2) => {
    const a = u.scheiben[i]?.[k] ?? 0;
    return a + ((u.scheiben[i + 1]?.[k] ?? 0) - a) * (s - i);
  };
  const x = PH.x - u.ruhe.huefte.ort.x;
  const z = PH.z - u.ruhe.huefte.ort.z;
  const rx = mass(0);
  const rz = mass(z < 0 ? 2 : 1);
  // am Rand läuft auch der Radius des Mikrofons mit aus
  const voll = Math.min(1, Math.min(rx, rz) / 0.06);
  if (voll < 0.05) return out.set(0, 0, 0);
  const lang = Math.hypot(x / (rx + r * voll), z / (rz + r * voll));
  if (lang >= 1) return out.set(0, 0, 0);
  const mehr = Math.min(1 / Math.max(lang, 0.2) - 1, SCHUB_MAX / Math.max(Math.hypot(x, z), 0.01));
  // zurück in die Welt: gedreht wie Hüfte und Brust (gemischt wie oben)
  u.huefte.getWorldQuaternion(Q).multiply(QB.copy(u.ruhe.huefte.drehung).invert());
  u.brust.getWorldQuaternion(QB).multiply(QR.copy(u.ruhe.brust.drehung).invert());
  return out.set(x * mehr, 0, z * mehr).applyQuaternion(Q.slerp(QB, w));
}

/** Punkte des Mikrofons entlang der Achse (Abstand von der Griffmitte, Radius in m): Griffende, Faust, Korb */
const MIC_PUNKTE = [
  [-0.1, 0.015],
  [0, 0.02],
  [MIC_KORB, 0.04],
] as const;
const S = new Vector3();
const E = new Vector3();
const H = new Vector3();
const M = new Vector3();
const D = new Vector3();
const SCHUB = new Vector3();
const HANDDREHUNG = new Quaternion();

/**
 * Steckt das Mikrofon im Rumpf, rückt die ganze Hand nach außen (nach allen Gesten aufrufen, je Bild): Ihre Drehung
 * bleibt, der Ellbogen gibt nach. Außerhalb ändert sich nichts, an der Oberfläche beginnt die Verschiebung bei 0.
 */
export function micAusDemRumpf(u: Rumpf, f: HandForm, mic: ReturnType<typeof micImGriff>) {
  const { hand } = f.arm;
  const s = hand.getWorldScale(M).x || 1;
  SCHUB.set(0, 0, 0);
  // nacheinander: jeder Punkt rechnet mit der Verschiebung der vorigen – so bleibt der Übergang ohne Sprung. Mehrmals, weil
  // ein Punkt den anderen wieder hineinschieben kann (Griff hinter der Hüfte, Korb davor)
  for (let i = 0; i < 3; i++)
    for (const [q, r] of MIC_PUNKTE) {
      M.copy(mic.at).addScaledVector(mic.achse, q / s);
      SCHUB.add(ausDemRumpf(u, hand.localToWorld(M).add(SCHUB), r, D));
    }
  if (SCHUB.lengthSq() < 1e-8) return;
  rueckeHand(f.arm, SCHUB.clampLength(0, SCHUB_MAX));
}

/** Hand um `schub` (Welt) verschieben: Ihre Drehung bleibt, der Ellbogen gibt nach */
export function rueckeHand({ upper, fore, hand }: Arm, schub: Vector3) {
  hand.getWorldQuaternion(HANDDREHUNG);
  upper.getWorldPosition(S);
  fore.getWorldPosition(E);
  hand.getWorldPosition(H);
  const a = S.distanceTo(E);
  const b = E.distanceTo(H);
  H.add(schub);
  aimAt(upper, fore, solveKnee(S, H, a, b, D.copy(E).add(schub), M).clone());
  aimAt(fore, hand, H);
  hand.quaternion.copy(fore.getWorldQuaternion(Q).invert().multiply(HANDDREHUNG));
  hand.updateMatrixWorld(true);
}
