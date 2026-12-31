import { Box3, Mesh, SkinnedMesh, Vector3, type Object3D } from "three";
import { TARGET_HEIGHT } from "@/components/stage/types";

/** Luft zwischen Scheitel (oder Hut) und Namensschild (m) */
const LUFT = 0.05;

/** Woran das Namensschild einer Figur hängt */
export type Schildplatz = {
  kopf: Object3D;
  huefte: Object3D | null;
  /** so weit über dem Kopfgelenk (m) – bis über Scheitel, Haare und Hut */
  ueber: number;
};

/** Kopf und Abstand des Schilds in der Grundhaltung messen; `hoehe` ist die Größe der Figur mit allem, was zum Körper gehört */
export function schildplatzVon(model: Object3D, hoehe: number = TARGET_HEIGHT): Schildplatz | null {
  const kopf = model.getObjectByName("Head");
  if (!kopf) return null;
  model.updateMatrixWorld(true);
  let oben = hoehe;
  const box = new Box3();
  // Zubehör am Kopf (Hut, Haarkugeln, Kopfhörer) ragt über die vermessene Figur hinaus
  kopf.traverse((o) => {
    if (!(o instanceof Mesh) || o instanceof SkinnedMesh) return;
    oben = Math.max(oben, box.setFromObject(o).max.y);
  });
  return { kopf, huefte: model.getObjectByName("Hips") ?? null, ueber: oben + LUFT - kopf.getWorldPosition(new Vector3()).y };
}

const KOPF = new Vector3();
const HUEFTE = new Vector3();

/** Wohin das Schild gehört (Welt): über den Kopf – steht die Figur kopf, über die Hüfte, sonst läge es auf dem Körper */
export function schildZiel({ kopf, huefte, ueber }: Schildplatz, ziel: Vector3): Vector3 {
  kopf.updateWorldMatrix(true, false);
  KOPF.setFromMatrixPosition(kopf.matrixWorld);
  const y = huefte ? Math.max(KOPF.y, HUEFTE.setFromMatrixPosition(huefte.matrixWorld).y) : KOPF.y;
  return ziel.set(KOPF.x, y + ueber, KOPF.z);
}
