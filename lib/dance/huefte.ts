import { AnimationClip, Vector3, type Object3D } from "three";

/**
 * Hüfthöhe nachgeladener Tänze: Sie sind für die Grundfigur gerechnet (Hüfte 0,96 m). Figuren mit kürzeren Beinen
 * (Chibi) schwebten damit über dem Boden – ihre Hüftbewegung wird um die Fußhöhe herum gestaucht, wie bei den eingebauten
 * Tänzen beim Bauen der Figur (scripts/avatars/build-characters.mjs, `proportions`).
 */
const GRUND_HUEFTE = 0.96;

/** Höhe von Hüfte und Fußgelenk in der Ruhehaltung, im Raum der Hüftbewegung */
type Huefte = { y: number; fuss: number };

export function huefteVon(model: Object3D): Huefte | null {
  const hips = model.getObjectByName("Hips");
  const fuss = model.getObjectByName("LeftFoot");
  if (!hips?.parent || !fuss) return null;
  model.updateMatrixWorld(true);
  return { y: hips.position.y, fuss: hips.parent.worldToLocal(fuss.getWorldPosition(new Vector3())).y };
}

export function fuerHuefte(clip: AnimationClip, huefte: Huefte | null): AnimationClip {
  if (!huefte || Math.abs(huefte.y - GRUND_HUEFTE) < 0.02) return clip;
  const f = (huefte.y - huefte.fuss) / (GRUND_HUEFTE - huefte.fuss);
  const tracks = clip.tracks.map((t) => {
    if (t.name !== "Hips.position") return t;
    const neu = t.clone();
    neu.values = t.values.map((v, i) => (i % 3 === 1 ? huefte.fuss + (v - huefte.fuss) * f : v * f)) as Float32Array;
    return neu;
  });
  return new AnimationClip(clip.name, clip.duration, tracks);
}
