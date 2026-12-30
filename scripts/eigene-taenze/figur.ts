import { Euler, Matrix4, Quaternion, Vector3, type Object3D } from "three";
import { solveKnee } from "../../components/stage/feet";
import { buildRig, type RestBone, type Sampled } from "../../lib/dance/retarget";

/**
 * Baukasten für selbst gebaute Tänze: Eine Pose sagt, wo Hüfte, Füße und Hände sind und wie sich der Rumpf neigt;
 * Arme und Beine findet die Zwei-Glied-Rechnung (Ellbogen und Knie). Blick nach +Z, links ist +X, Längen in Metern der
 * Grundfigur (Hüfte 0,96 m), Winkel im Bogenmaß.
 */
export type Seite = "Left" | "Right";
export const SEITEN = ["Left", "Right"] as const;
/** links +1, rechts −1 */
export const vorzeichen = (s: Seite) => (s === "Left" ? 1 : -1);

/** [nicken nach vorn, nach links drehen, zur rechten Seite neigen] */
export type Neigung = [number, number, number];
export type Fuss = {
  x: number;
  z: number;
  /** Höhe des Gelenks über dem Stand */ y?: number;
  /** Zehen nach unten */ spitze?: number;
  aus?: number;
  /** tiefe Hocke 0..1: das Knie zeigt auch nach oben (steht der Oberschenkel waagerecht, klappte er sonst um) */
  hocke?: number;
};
export type Hand = {
  /** Ort der Hand: im Raum der Brust (dreht sich mit dem Oberkörper) oder im Raum der Bühne */
  ort: [number, number, number];
  raum: "brust" | "welt";
  /** wohin der Ellbogen zeigt (Richtung im selben Raum) */
  ellbogen: [number, number, number];
};
export type Pose = {
  huefte: { x: number; y: number; z: number; neigung: Neigung };
  rumpf: Neigung;
  brust: Neigung;
  hals: Neigung;
  kopf: Neigung;
  fuesse: Record<Seite, Fuss>;
  haende: Record<Seite, Hand>;
};

const drehung = ([x, y, z]: Neigung) => new Quaternion().setFromEuler(new Euler(x, y, z, "YXZ"));
const ortVon = (o: Object3D) => o.getWorldPosition(new Vector3());
const lageVon = (o: Object3D) => o.getWorldQuaternion(new Quaternion());

/** Lage aus Knochenrichtung und Beugeseite (Knie nach vorn, Ellbogen nach hinten) – legt auch die Drehung um die Längsachse fest */
function rahmen(richtung: Vector3, seite: Vector3) {
  const y = richtung.clone().normalize();
  const x = new Vector3().crossVectors(y, seite).normalize();
  const z = new Vector3().crossVectors(x, y);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

const VORN = new Vector3(0, 0, 1);
const HINTEN = new Vector3(0, 0, -1);
/** Bilder je Schlag: 30 Bilder/s bei 120 Schlägen je Minute, wie alle Clips */
export const BILDER_JE_SCHLAG = 15;

/** Rechnet eine Bewegung (Pose je Schlag, wiederholt sich nach `schlaege`) in Knochendrehungen um */
export function berechne(rest: RestBone[], schlaege: number, pose: (schlag: number) => Pose): Sampled {
  const rig = buildRig(rest);
  const b = (n: string) => rig.byName.get(n)!;
  const ruhe = new Map(rig.order.map((o) => [o.name, { ort: ortVon(o), lage: lageVon(o), lokal: o.quaternion.clone() }]));
  const r = (n: string) => ruhe.get(n)!;
  const laenge = (a: string, c: string) => r(a).ort.distanceTo(r(c).ort);
  const setze = (n: string, welt: Quaternion) => {
    const o = b(n);
    o.quaternion.copy(lageVon(o.parent!).invert().multiply(welt)).normalize();
    o.updateMatrixWorld(true);
  };
  /** Knochen `n` so drehen, dass er zum Punkt `ziel` zeigt und sich zur Seite `beuge` beugt */
  const richte = (n: string, kind: string, ruheBeuge: Vector3, ziel: Vector3, beuge: Vector3) => {
    const grund = rahmen(r(kind).ort.clone().sub(r(n).ort), ruheBeuge);
    const soll = rahmen(ziel.clone().sub(ortVon(b(n))), beuge);
    setze(n, soll.multiply(grund.invert()).multiply(r(n).lage));
  };
  const glied = ([oben, mitte, ende]: [string, string, string], ziel: Vector3, beuge: Vector3, ruheBeuge: Vector3) => {
    const start = ortVon(b(oben));
    const gelenk = solveKnee(start, ziel, laenge(oben, mitte), laenge(mitte, ende), start.clone().add(beuge));
    richte(oben, mitte, ruheBeuge, gelenk, beuge);
    richte(mitte, ende, ruheBeuge, ziel, beuge);
  };

  const knochen = [
    "Hips",
    "Spine",
    "Chest",
    "Neck",
    "Head",
    ...SEITEN.flatMap((s) => ["Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot"].map((n) => s + n)),
  ];
  const frames = schlaege * BILDER_JE_SCHLAG;
  const rotations = new Map(knochen.map((n) => [n, new Float32Array(frames * 4)]));
  const hips = new Float32Array(frames * 3);
  for (let f = 0; f < frames; f++) {
    for (const o of rig.order) o.quaternion.copy(r(o.name).lokal);
    const p = pose(f / BILDER_JE_SCHLAG);
    b("Hips").position.set(p.huefte.x, p.huefte.y, p.huefte.z);
    b("Hips").quaternion.copy(drehung(p.huefte.neigung));
    b("Spine").quaternion.copy(drehung(p.rumpf));
    b("Chest").quaternion.copy(drehung(p.brust));
    b("Neck").quaternion.copy(drehung(p.hals));
    b("Head").quaternion.copy(drehung(p.kopf));
    rig.root.updateMatrixWorld(true);
    for (const s of SEITEN) {
      const fuss = p.fuesse[s];
      const aus = (fuss.aus ?? 0.15) * vorzeichen(s);
      const ziel = new Vector3(fuss.x, r(`${s}Foot`).ort.y + (fuss.y ?? 0), fuss.z);
      const knie = new Vector3(0, fuss.hocke ?? 0, 1).applyAxisAngle(new Vector3(0, 1, 0), aus);
      glied([`${s}UpLeg`, `${s}Leg`, `${s}Foot`], ziel, knie, VORN);
      setze(`${s}Foot`, drehung([fuss.spitze ?? 0, aus, 0]).multiply(r(`${s}Foot`).lage));

      const hand = p.haende[s];
      const brust = b("Chest");
      const ort = new Vector3(...hand.ort);
      const ellbogen = new Vector3(...hand.ellbogen);
      if (hand.raum === "brust") {
        ellbogen.applyQuaternion(lageVon(brust));
        brust.localToWorld(ort);
      }
      glied([`${s}Arm`, `${s}ForeArm`, `${s}Hand`], ort, ellbogen, HINTEN);
    }
    for (const n of knochen) {
      const spur = rotations.get(n)!;
      const q = b(n).quaternion;
      // Vorzeichen wie im Bild davor: q und −q sind dieselbe Drehung, dazwischen darf nichts springen
      if (f && q.x * spur[f * 4 - 4]! + q.y * spur[f * 4 - 3]! + q.z * spur[f * 4 - 2]! + q.w * spur[f * 4 - 1]! < 0)
        q.set(-q.x, -q.y, -q.z, -q.w);
      q.toArray(spur, f * 4);
    }
    b("Hips").position.toArray(hips, f * 3);
  }
  return { fps: 30, frames, rotations, hips };
}
