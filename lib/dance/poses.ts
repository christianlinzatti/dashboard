import data from "./clip-poses.json";
import { fromBase64 } from "./clip-pack";

/**
 * Posen der Tanz-Clips je Schlag (`npm run clips:analyze`): Hände und Füße relativ zur Hüfte, in Blickrichtung der
 * Hüfte, in 1/50 Hüfthöhe. Damit wählt der Planer beim Clipwechsel die Phase des neuen Clips, deren Pose am besten zur
 * Pose des alten Clips in diesem Moment passt – statt immer von vorn zu beginnen (sichtbarer Sprung trotz Überblendung).
 */
const VALUES = 12;
const cache = new Map<string, Int8Array | null>();
const POSES = data.clips as Record<string, { p: string }>;

function posesOf(clip: string): Int8Array | null {
  if (!cache.has(clip)) {
    const b64 = POSES[clip]?.p;
    cache.set(clip, b64 ? new Int8Array(fromBase64(b64).buffer) : null);
  }
  return cache.get(clip)!;
}

/** Schläge mit gemessener Pose (0 = Clip nicht gemessen, z. B. eingebaute Dance_*-Clips) */
export const poseBeats = (clip: string) => (posesOf(clip)?.length ?? 0) / VALUES;

/** Abstand zweier Posen (Hüfthöhen, Summe über Hände und Füße) */
export function poseDistance(a: string, beatA: number, b: string, beatB: number): number {
  const pa = posesOf(a);
  const pb = posesOf(b);
  if (!pa || !pb) return Infinity;
  const na = pa.length / VALUES;
  const nb = pb.length / VALUES;
  const ia = (((beatA % na) + na) % na) * VALUES;
  const ib = (((beatB % nb) + nb) % nb) * VALUES;
  let d = 0;
  for (let k = 0; k < VALUES; k += 3)
    d += Math.hypot(pa[ia + k]! - pb[ib + k]!, pa[ia + k + 1]! - pb[ib + k + 1]!, pa[ia + k + 2]! - pb[ib + k + 2]!);
  return d / 50;
}

/**
 * Phase (in Schlägen, gerade Zahl – der Tanz bleibt im Zweier-Raster; im Walzer ganze Takte, `raster` 3) des neuen Clips, die am besten an die Pose des
 * alten Clips auf Schlag `beatOld` anschließt. Ohne Messung: 0 (von vorn).
 */
export function bestEntry(oldClip: string, beatOld: number, newClip: string, raster = 2): number {
  const n = poseBeats(newClip);
  if (!n || !poseBeats(oldClip)) return 0;
  let best = 0;
  let bestD = Infinity;
  for (let k = 0; k < n; k += raster) {
    const d = poseDistance(oldClip, beatOld, newClip, k);
    if (d < bestD - 1e-9) {
      bestD = d;
      best = k;
    }
  }
  return best;
}
