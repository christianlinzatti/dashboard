import { Matrix4, Quaternion, Vector3, type Object3D, type SkinnedMesh } from "three";
import { aimAt, handAxes, type Arm, type Hand } from "./pose";
import { solveKnee } from "./feet";

/**
 * Hände, die wirklich zugreifen (Gitarre, Bass, Mikrofon): Der Arm wird mit seinen echten Längen gelöst (Zwei-Glied-IK
 * wie beim Fußkontakt), die Hand kippt so, dass die Handfläche am Griff liegt, und die Finger schließen sich darum.
 * `reach` (pose.ts) zeigt nur in die Richtung des Ziels – für Gesten in die Luft reicht das, an Dingen liegt die Hand
 * damit bis zu 11 cm daneben. Fingerrichtung, Handfläche und Daumenseite kommen aus dem Skelett: Die lokalen Achsen der
 * Knochen sind je Figur verschieden.
 */
export type HandForm = {
  arm: Arm;
  hand: Hand;
  /** Richtungen im Raum des Handknochens: Handgelenk → Fingeransatz, aus der Handfläche heraus */
  dir: Vector3;
  palm: Vector3;
  /** Handgelenk → Fingeransatz (m) */
  mitte: number;
  /** Ruhelage der Hand am Unterarm */
  ruhe: Quaternion;
};

const world = (o: Object3D) => o.getWorldPosition(new Vector3());

/** Handform ausmessen – in der Ruhehaltung, mit fertiger Größe der Figur */
export function handForm(arm: Arm, hand: Hand | null): HandForm | null {
  if (!hand) return null;
  const { dir, palm } = handAxes(arm.hand, hand, arm.right);
  const mitte = world(hand.Middle[0]!).distanceTo(world(arm.hand));
  const inv = arm.hand.getWorldQuaternion(new Quaternion()).invert();
  return {
    arm,
    hand,
    dir: dir.applyQuaternion(inv),
    palm: palm.applyQuaternion(inv),
    mitte,
    ruhe: arm.hand.quaternion.clone(),
  };
}

const BASIS_L = new Matrix4();
const BASIS_W = new Matrix4();
const THIRD = new Vector3();
const P = new Vector3();

/** Weltdrehung der Hand, bei der die Finger nach `dir` zeigen und die Handfläche nach `palm` (wird dazu rechtwinklig) */
export function handDrehung(f: Pick<HandForm, "dir" | "palm">, dir: Vector3, palm: Vector3, out = new Quaternion()) {
  P.copy(palm).addScaledVector(dir, -palm.dot(dir)).normalize();
  BASIS_W.makeBasis(dir, P, THIRD.crossVectors(dir, P));
  BASIS_L.makeBasis(f.dir, f.palm, THIRD.crossVectors(f.dir, f.palm)).transpose();
  return out.setFromRotationMatrix(BASIS_W.multiply(BASIS_L));
}

const S = new Vector3();
const E = new Vector3();
const H = new Vector3();
const N = new Vector3();
const POL = new Vector3();
const QN = new Quaternion();
const QF = new Quaternion();
const QT = new Quaternion();
const QD = new Quaternion();
const ID = new Quaternion();

/** So viel der Handdrehung übernimmt der Unterarm (sonst verdreht sich das Handgelenk wie ein Bonbonpapier) */
const UNTERARM = 0.5;

/** Richtung Ellbogen → Handgelenk (Welt), wenn das Handgelenk bei `wrist` liegt und der Ellbogen zu `pole` zeigt */
export function unterarmRichtung(arm: Arm, wrist: Vector3, pole: Vector3, out = new Vector3()) {
  arm.upper.getWorldPosition(S);
  arm.fore.getWorldPosition(E);
  arm.hand.getWorldPosition(H);
  solveKnee(S, wrist, S.distanceTo(E), E.distanceTo(H), pole, N);
  return out.copy(wrist).sub(N).normalize();
}

/**
 * Handgelenk an den Weltpunkt `wrist` setzen, Hand in die Weltdrehung `drehung`, Ellbogen in Richtung `pole`; `amount`
 * blendet von der Animation über. Unerreichbare Ziele: der Arm streckt sich dorthin.
 */
export function setArm(f: HandForm, wrist: Vector3, drehung: Quaternion, pole: Vector3, amount = 1) {
  if (amount <= 0.001) return;
  const w = Math.min(amount, 1);
  const { upper, fore, hand } = f.arm;
  upper.getWorldPosition(S);
  fore.getWorldPosition(E);
  hand.getWorldPosition(H);
  const a = S.distanceTo(E);
  const b = E.distanceTo(H);
  const ziel = H.clone().lerp(wrist, w);
  const elbow = solveKnee(S, ziel, a, b, POL.copy(E).lerp(pole, w), E);
  aimAt(upper, fore, elbow.clone());
  aimAt(fore, hand, ziel);
  // Drehung der Hand um die Achse des Unterarms zum Teil schon dort
  fore.getWorldQuaternion(QF);
  hand.getWorldQuaternion(QN).slerp(drehung, w);
  hand.getWorldPosition(N).sub(fore.getWorldPosition(H)).normalize();
  QD.copy(QF).multiply(f.ruhe).invert().premultiply(QN);
  const along = QD.x * N.x + QD.y * N.y + QD.z * N.z;
  const sign = QD.w < 0 ? -1 : 1;
  QT.set(N.x * along * sign, N.y * along * sign, N.z * along * sign, QD.w * sign);
  if (QT.lengthSq() > 1e-6) {
    QT.normalize();
    QF.premultiply(QD.copy(ID).slerp(QT, UNTERARM * w));
    fore.parent!.getWorldQuaternion(QD);
    fore.quaternion.copy(QD.invert().multiply(QF));
  }
  hand.quaternion.copy(QF.invert().multiply(QN));
  fore.updateMatrixWorld(true);
}

/** Mikrofon in der Hand: Abstand der Griffmitte vom Handgelenk (Anteil bis zum Fingeransatz) und von der Handfläche (m) */
const MIC_VOR = 0.88;
const MIC_FLAECHE = 0.023;
/** ab dieser Handlänge (m, Handgelenk bis Fingeransatz) rutscht die Faust tiefer, höchstens so weit */
const MIC_HAND = 0.12;
const MIC_TIEFER = 0.06;
/** Korb über der Griffmitte (m) */
export const MIC_KORB = 0.125;

/** Lage des Mikrofons im Raum des Handknochens: quer durch die Faust, Korb auf der Daumenseite */
export function micImGriff(f: HandForm) {
  // auf der Daumenseite: rechte Hand palm = quer × dir → quer = dir × palm
  const achse = new Vector3().crossVectors(f.dir, f.palm).multiplyScalar(f.arm.right ? 1 : -1);
  const s = f.arm.hand.getWorldScale(new Vector3()).x || 1;
  const at = f.dir
    .clone()
    .multiplyScalar((f.mitte * MIC_VOR) / s)
    .addScaledVector(f.palm, MIC_FLAECHE / s)
    // große Hände greifen tiefer am Griff, sonst verschwindet der Korb darin
    .addScaledVector(achse, Math.min(MIC_TIEFER, Math.max(0, f.mitte - MIC_HAND)) / s);
  return { at, achse };
}

const ACHSE = new Vector3();
const KORB = new Vector3();
const VOR = new Vector3();
const SEITE = new Vector3();
const FLAECHE = new Vector3();
const WRIST = new Vector3();
const UNTER = new Vector3();
const DREH = new Quaternion();
/** Neigung des Mikrofons am Mund: nach oben und zum Gesicht hin (Rest: leicht zur anderen Seite) */
const MIC_HOCH = 0.62;
const MIC_ZUM_MUND = 0.76;
const MIC_QUER = 0.2;
/** Abstand Korbmitte → Mund (m) */
const MIC_ABSTAND = 0.065;

/**
 * Mikrofon so halten, dass die Korbmitte bei `korb` liegt und der Griff entlang `achse` (Griff → Korb, normiert) steht –
 * alles Welt. Die Finger bleiben möglichst in Verlängerung des Unterarms, das hängt am Ziel: zwei Durchgänge genügen.
 */
function micHalten(f: HandForm, korb: Vector3, achse: Vector3, pole: Vector3, amount: number) {
  const griff = micImGriff(f);
  const s = f.arm.hand.getWorldScale(new Vector3()).x || 1;
  WRIST.copy(korb).addScaledVector(achse, -MIC_KORB);
  for (let i = 0; i < 2; i++) {
    unterarmRichtung(f.arm, WRIST, pole, UNTER);
    UNTER.addScaledVector(achse, -UNTER.dot(achse)).normalize();
    FLAECHE.crossVectors(achse, UNTER).multiplyScalar(f.arm.right ? 1 : -1);
    handDrehung(f, UNTER, FLAECHE, DREH);
    WRIST.copy(griff.at)
      .multiplyScalar(s)
      .addScaledVector(griff.achse, MIC_KORB)
      .applyQuaternion(DREH)
      .multiplyScalar(-1)
      .add(korb);
  }
  setArm(f, WRIST, DREH, pole, amount);
}

/** Ellbogen beim Mikrofonhalten: hängt nach unten außen */
function micEllbogen(f: HandForm, blick: Vector3, oben: Vector3) {
  const seite = SEITE.crossVectors(oben, blick).normalize();
  return f.arm.upper
    .getWorldPosition(new Vector3())
    .addScaledVector(oben, -0.6)
    .addScaledVector(seite, f.arm.right ? -0.25 : 0.25)
    .addScaledVector(blick, 0.1);
}

/** Mikrofon an den Mund: Korb dicht vor `mund`, Griff schräg nach vorn unten; `blick` und `oben` sind die Richtungen des Kopfs */
export function micZumMund(f: HandForm, mund: Vector3, blick: Vector3, oben: Vector3, amount: number) {
  if (amount <= 0.001) return;
  SEITE.crossVectors(oben, blick).normalize(); // zur linken Hand der Figur
  ACHSE.copy(oben)
    .multiplyScalar(MIC_HOCH)
    .addScaledVector(blick, -MIC_ZUM_MUND)
    .addScaledVector(SEITE, f.arm.right ? MIC_QUER : -MIC_QUER)
    .normalize();
  KORB.copy(mund).addScaledVector(blick, MIC_ABSTAND).addScaledVector(oben, -0.02);
  // Arme zu kurz für den großen Kopf (Chibi): Faust vor dem Kinn, so weit der Arm reicht, der Korb zeigt zum Mund
  f.arm.upper.getWorldPosition(UNTER);
  const lang = UNTER.distanceTo(f.arm.fore.getWorldPosition(E)) + E.distanceTo(f.arm.hand.getWorldPosition(H));
  if (UNTER.distanceTo(KORB) - MIC_KORB > lang) {
    const faust = UNTER.clone()
      .addScaledVector(blick, 0.85 * lang)
      .addScaledVector(SEITE, (f.arm.right ? 0.3 : -0.3) * lang);
    ACHSE.copy(KORB).addScaledVector(blick, 0.12).sub(faust).normalize();
    KORB.copy(faust).addScaledVector(ACHSE, MIC_KORB);
  }
  micHalten(f, KORB, ACHSE, micEllbogen(f, blick, oben), amount);
}

/** Mikrofon ins Publikum strecken: Korb bei `korb`, er zeigt von der Figur weg und etwas nach oben */
export function micInsPublikum(f: HandForm, korb: Vector3, blick: Vector3, oben: Vector3, amount: number) {
  if (amount <= 0.001) return;
  ACHSE.copy(blick).multiplyScalar(0.8).addScaledVector(oben, 0.6).normalize();
  micHalten(f, korb, ACHSE, micEllbogen(f, blick, oben), amount);
}

const AT = new Matrix4();
const GX = new Vector3();
const GY = new Vector3();
const GZ = new Vector3();
const G0 = new Vector3();
/** halbe Breite des Halses plus Dicke der Hand (m): so weit liegt der Handknochen unter der Halsmitte */
const HALS_HAND = 0.062;

/** Achsen der Gitarre in der Welt: GX zur oberen Kante, GY zum Kopf, GZ vom Körper weg */
function gitarrenAchsen(gitarre: Matrix4, space: Object3D) {
  AT.multiplyMatrices(space.matrixWorld, gitarre);
  AT.extractBasis(GX, GY, GZ);
  GX.normalize();
  GY.normalize();
  GZ.normalize();
}

/**
 * Greifhand am Hals: von unten herum, Daumen dahinter, Finger vorn auf den Saiten. `y` = Lage auf dem Hals, `x` = quer
 * (Vibrato). Reicht der Arm nicht so weit, rutscht die Hand auf dem Hals zum Korpus hin (nie weiter als `yMin`).
 */
export function greifHals(f: HandForm, space: Object3D, gitarre: Matrix4, x: number, y: number, yMin: number) {
  gitarrenAchsen(gitarre, space);
  f.arm.upper.getWorldPosition(UNTER);
  const lang = UNTER.distanceTo(f.arm.fore.getWorldPosition(E)) + E.distanceTo(f.arm.hand.getWorldPosition(H));
  const pole = UNTER.clone().addScaledVector(space.up, -0.5).addScaledVector(GX, -0.3);
  const setze = (yy: number) => {
    G0.set(x, yy, 0).applyMatrix4(AT);
    WRIST.copy(G0)
      .addScaledVector(GX, -HALS_HAND)
      .addScaledVector(GZ, -0.6 * f.mitte);
    for (let i = 0; i < 2; i++) {
      unterarmRichtung(f.arm, WRIST, pole, VOR);
      VOR.multiplyScalar(0.6).addScaledVector(GZ, 0.7).addScaledVector(GX, 0.25);
      VOR.addScaledVector(GY, -0.8 * VOR.dot(GY)).normalize();
      WRIST.copy(G0)
        .addScaledVector(GX, -HALS_HAND)
        .addScaledVector(VOR, -0.75 * f.mitte);
    }
  };
  const reicht = (yy: number) => {
    setze(yy);
    return WRIST.distanceTo(UNTER) < 0.97 * lang;
  };
  // weiteste erreichbare Lage durch Halbieren – in Stufen spränge die Hand am Hals
  if (!reicht(y)) {
    let [von, bis] = [yMin, y];
    for (let i = 0; i < 6; i++) {
      const mitte = (von + bis) / 2;
      if (reicht(mitte)) von = mitte;
      else bis = mitte;
    }
    setze(von);
  }
  setArm(f, WRIST, handDrehung(f, VOR, GX, DREH), pole);
}

/** Anschlaghand über den Saiten: Handfläche zum Korpus, Fingerspitzen am Punkt (x, y, z) der Gitarre */
export function schlagSaiten(f: HandForm, space: Object3D, gitarre: Matrix4, x: number, y: number, z: number) {
  gitarrenAchsen(gitarre, space);
  G0.set(x, y, z).applyMatrix4(AT);
  f.arm.upper.getWorldPosition(UNTER);
  // Ellbogen seitlich hinter dem Korpus
  const pole = UNTER.clone().addScaledVector(space.up, -0.35).addScaledVector(GY, -0.4).addScaledVector(GZ, -0.1);
  WRIST.copy(G0);
  for (let i = 0; i < 2; i++) {
    unterarmRichtung(f.arm, WRIST, pole, VOR);
    VOR.addScaledVector(GZ, -0.85 * VOR.dot(GZ) - 0.12).normalize();
    WRIST.copy(G0)
      .addScaledVector(VOR, -1.25 * f.mitte)
      .addScaledVector(GZ, 0.03);
  }
  setArm(f, WRIST, handDrehung(f, VOR, FLAECHE.copy(GZ).negate(), DREH), pole);
}

/** Brust, an der ein umgehängtes Instrument hängt: Ruhelage im Raum der Figur und wie weit der Bauch davor steht (m) */
export type Gurtung = { brust: Object3D; ort: Vector3; drehung: Quaternion; bauch: number };

const KORPUS_HINTEN = 0.2 - 0.03;
const BAUCH_MAX = 0.16;

/** In der Ruhehaltung mit fertiger Größe messen (Figur noch ohne Gruppe: Welt = Raum der Figur) */
export function gurtung(model: Object3D): Gurtung | null {
  const brust = model.getObjectByName("Chest");
  if (!brust) return null;
  model.updateMatrixWorld(true);
  const tiefen: number[] = [];
  const v = new Vector3();
  model.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const n = m.geometry.getAttribute("position").count;
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 4000))) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      if (Math.abs(v.x) < 0.14 && v.y > 0.86 && v.y < 1.16) tiefen.push(v.z);
    }
  });
  tiefen.sort((a, b) => a - b);
  const vorn = tiefen[Math.floor(tiefen.length * 0.97)] ?? 0;
  return {
    brust,
    ort: brust.getWorldPosition(new Vector3()),
    drehung: brust.getWorldQuaternion(new Quaternion()).invert(),
    bauch: Math.min(BAUCH_MAX, Math.max(0, vorn + 0.01 - KORPUS_HINTEN)),
  };
}

const RAUM_Q = new Quaternion();
const JETZT = new Vector3();
const DREHUNG = new Quaternion();
const GIEREN = new Quaternion();
const EINS = new Vector3(1, 1, 1);
/** Vor- und Seitneigung macht das Instrument nur zum Teil mit (es hängt am Gurt), Drehungen ganz */
const NEIGUNG = 0.6;

/** Umgehängtes Instrument folgt der Brust: Lage im Raum von `space`, vor die feste Lage des Instruments zu multiplizieren */
export function folgeBrust(u: Gurtung, space: Object3D, out: Matrix4) {
  space.getWorldQuaternion(RAUM_Q);
  u.brust.getWorldQuaternion(DREHUNG).multiply(u.drehung).premultiply(RAUM_Q.invert());
  if (DREHUNG.w < 0) DREHUNG.set(-DREHUNG.x, -DREHUNG.y, -DREHUNG.z, -DREHUNG.w);
  GIEREN.set(0, DREHUNG.y, 0, DREHUNG.w);
  if (GIEREN.lengthSq() < 1e-6) GIEREN.identity();
  GIEREN.normalize();
  DREHUNG.multiply(QD.copy(GIEREN).invert()); // Rest: Neigung
  DREHUNG.copy(QT.identity().slerp(DREHUNG, NEIGUNG)).multiply(GIEREN);
  space.worldToLocal(u.brust.getWorldPosition(JETZT));
  // um die Brust drehen, davor um den Bauch nach vorn
  VOR.set(-u.ort.x, -u.ort.y, -u.ort.z + u.bauch)
    .applyQuaternion(DREHUNG)
    .add(JETZT);
  return out.compose(VOR, DREHUNG, EINS);
}
