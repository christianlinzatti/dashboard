/**
 * Qualität und Bewegungsart jedes Tanz-Clips messen – auf dem gemeinsamen Avatar-Skelett (Vorwärtskinematik).
 *
 *   npm run clips:analyze
 *
 * Schreibt lib/dance/clip-traits.json:
 * - **Qualität** (`issues`): Füße rutschen bei Bodenkontakt, Füße im Boden oder dauernd in der Luft, Hand im
 *   Oberkörper, Beine kreuzen sich durcheinander, Schleifennaht springt. Clips mit Problemen nimmt der Planer nicht.
 * - **Bewegungsart** (`tags`): Arme hoch, Sprung, Drehung, Fortbewegung, Wippen, Weite der Bewegung.
 * - **Posen je Schlag** (`poses`): Hände und Füße relativ zur Hüfte an den ersten Schlägen – der Planer wählt beim
 *   Clipwechsel die Phase des neuen Clips, deren Pose am besten zur alten passt.
 *
 * Alle Längen in Hüfthöhen (skalenfrei; 1 Hüfthöhe ≈ 0,95 m bei einer 1,75 m großen Figur).
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AnimationMixer, Quaternion, Vector3, Euler } from "three";
import { unpackClip, type PackedClip } from "../../lib/dance/clip-pack";
import { buildRig, restFromGltf } from "../../lib/dance/retarget";
import { MIXAMO } from "../../lib/dance/mixamo";
import { format, resolveConfig } from "prettier";
import { groessterRuck } from "./takt";

const ROOT = process.cwd();
/** höchstens so viele Schläge je Clip werden als Posen für Übergänge gespeichert (alle Clips haben weniger) */
const POSE_BEATS = 64;

function readGltfJson(file: string) {
  const b = readFileSync(file);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
}

/** Grenzwerte (Hüfthöhen bzw. Anteile) – darüber gilt ein Clip als fehlerhaft */
export const LIMITS = {
  /**
   * Fuß gleitet bei Bodenkontakt schneller als das (Hüfthöhen/s in der Geschwindigkeit der Aufnahme, 90. Perzentil). Leichtes Rutschen ist normal: die
   * Umwandlung nimmt das Wandern aus der Hüfte (Tänzer bleiben in der Formation) – das gleicht die Fußfixierung auf
   * der Bühne aus (components/stage/feet.ts). Nur was weit darüber liegt (Drehungen, Paartanz-Wege), fällt heraus.
   */
  slide: 2.8,
  /** tiefster Fußpunkt unter der Grundpose (leichtes Einsinken hebt die Bühne aus, tiefes nicht) */
  sink: 0.15,
  /** Anteil der Bilder, in denen eine Hand im Oberkörper steckt */
  handInBody: 0.12,
  /** Anteil der Bilder, in denen die Knie durcheinander gehen */
  kneesCross: 0.15,
  /** Sprung von einem Bild zum nächsten, meist an der Schleifennaht (Hände/Füße, Hüfthöhen; `groessterRuck` in takt.ts) */
  seam: 0.4,
  /**
   * Anteil der Bilder, in denen die Figur sitzt (beide Knie fast auf Hüfthöhe): Sitz-Clips wie Klatschen oder Schlagzeug
   * im Sitzen schweben auf der Bühne in der Luft (Kosaken-Hocken bleiben mit ≈ 55 % darunter)
   */
  sit: 0.8,
};

/**
 * Bodenakrobatik außer Sprüngen: Anteil der Bilder mit dem Kopf unter der Hüfte (Kopfstand, Freeze) oder der Hüfte nah
 * am Boden (Liegen, Bodenfigur, Hüfthöhen über dem tiefsten Fußpunkt)
 */
export const FLOOR = { headDown: 0.1, hipsLow: 0.15, hipsLowBelow: 0.45 };

type Traits = {
  issues: string[];
  slide: number;
  tags: {
    armsUp: number;
    jump: number;
    turn: number;
    travel: number;
    bounce: number;
    reach: number;
    /** Bodenakrobatik (Füße die meiste Zeit in der Luft, Kopf unter der Hüfte oder Hüfte am Boden: Freezes, Flairs, Liegen) */
    floor: boolean;
  };
  poses: number[][];
};

function segDist(p: Vector3, a: Vector3, b: Vector3) {
  const ab = b.clone().sub(a);
  const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-9)));
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}

type Rig = ReturnType<typeof buildRig> & { rest: Map<string, { p: Vector3; q: Quaternion }> };

/** `tempo`: BPM der Aufnahme – auf der Bühne läuft sie mit 120 (`lib/dance/clip-pack.ts`) */
function analyze(packed: PackedClip, rig: Rig, beats: number | undefined, tempo = 120): Traits {
  // ein Messwert je aufgenommenem Bild: schneller abgespielte Tänze bekämen sonst größere Schritte und damit „Fehler“
  const FPS = packed.fps;
  // Grundpose wiederherstellen: der vorige Clip hat die Knochen verstellt
  for (const o of rig.order) {
    const r = rig.rest.get(o.name)!;
    o.position.copy(r.p);
    o.quaternion.copy(r.q);
  }
  const clip = unpackClip(packed);
  const mixer = new AnimationMixer(rig.root);
  const action = mixer.clipAction(clip);
  action.play();
  // nach dem Clip wieder lösen (sonst bindet der nächste Mixer zusätzlich)
  const done = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(rig.root);
  };
  const bone = (n: string) => rig.byName.get(n)!;
  const names = ["Hips", "Chest", "Neck", "Head", "LeftFoot", "RightFoot", "LeftHand", "RightHand", "LeftLeg", "RightLeg"];
  const frames = Math.max(2, Math.round(clip.duration * FPS));
  // Grundpose: Hüfthöhe über dem Fuß als Längeneinheit
  rig.root.updateMatrixWorld(true);
  const restFootY = bone("LeftFoot").getWorldPosition(new Vector3()).y;
  const unit = bone("Hips").getWorldPosition(new Vector3()).y - restFootY || 1;
  const P: Record<string, Vector3[]> = Object.fromEntries(names.map((n) => [n, []]));
  const yaw: number[] = [];
  const q = new Quaternion();
  const e = new Euler();
  const sample = (t: number) => {
    mixer.setTime(t);
    rig.root.updateMatrixWorld(true);
  };
  for (let f = 0; f < frames; f++) {
    sample(f / FPS);
    for (const n of names) P[n]!.push(bone(n).getWorldPosition(new Vector3()).divideScalar(unit));
    bone("Hips").getWorldQuaternion(q);
    yaw.push(e.setFromQuaternion(q, "YXZ").y);
  }
  if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify({ restFootY: restFootY / unit, P }));
  const feet = ["LeftFoot", "RightFoot"];
  const footMin = Math.min(...feet.flatMap((n) => P[n]!.map((v) => v.y)));
  // Bodenkontakt: Fuß nahe seinem tiefsten Punkt
  const contact = (v: Vector3) => v.y < footMin + 0.04;
  const slides: number[] = [];
  for (const n of feet)
    for (let f = 1; f < frames; f++) {
      const [a, b] = [P[n]![f - 1]!, P[n]![f]!];
      if (contact(a) && contact(b)) slides.push(Math.hypot(b.x - a.x, b.z - a.z) * FPS);
    }
  slides.sort((a, b) => a - b);
  const slide = slides.length ? slides[Math.floor(slides.length * 0.9)]! * (tempo / 120) : 0;
  const share = (pred: (f: number) => boolean) => {
    let k = 0;
    for (let f = 0; f < frames; f++) if (pred(f)) k++;
    return k / frames;
  };
  const handInBody = share((f) => ["LeftHand", "RightHand"].some((h) => segDist(P[h]![f]!, P.Hips![f]!, P.Neck![f]!) < 0.09));
  // Knie: links/rechts tauschen die Seite (in Blickrichtung der Hüfte) und liegen fast aufeinander
  const kneesCross = share((f) => P.LeftLeg![f]!.distanceTo(P.RightLeg![f]!) < 0.06);
  const both = share((f) => feet.every((n) => P[n]![f]!.y > footMin + 0.1));
  const sitting = share((f) => ["LeftLeg", "RightLeg"].every((k) => P[k]![f]!.y > P.Hips![f]!.y - 0.2));
  const headDown = share((f) => P.Head![f]!.y < P.Hips![f]!.y);
  const hipsLow = share((f) => P.Hips![f]!.y - footMin < FLOOR.hipsLowBelow);
  const armsUp = share((f) => ["LeftHand", "RightHand"].some((h) => P[h]![f]!.y > P.Head![f]!.y));
  let turn = 0;
  for (let f = 1; f < frames; f++) {
    let d = yaw[f]! - yaw[f - 1]!;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    turn += Math.abs(d);
  }
  const hx = P.Hips!.map((v) => v.x);
  const hz = P.Hips!.map((v) => v.z);
  const hy = P.Hips!.map((v) => v.y);
  const mean = hy.reduce((s, v) => s + v, 0) / frames;
  const bounce = Math.sqrt(hy.reduce((s, v) => s + (v - mean) ** 2, 0) / frames);
  const travel = Math.hypot(Math.max(...hx) - Math.min(...hx), Math.max(...hz) - Math.min(...hz));
  // Weite: mittlere Handgeschwindigkeit (Hüfthöhen/s)
  let reach = 0;
  for (const h of ["LeftHand", "RightHand"]) for (let f = 1; f < frames; f++) reach += P[h]![f]!.distanceTo(P[h]![f - 1]!) * FPS;
  reach /= 2 * (frames - 1);
  const seam = groessterRuck(["LeftHand", "RightHand", ...feet].map((n) => P[n]!));
  const issues: string[] = [];
  if (slide > LIMITS.slide) issues.push("Füße rutschen");
  if (footMin < restFootY / unit - LIMITS.sink) issues.push("Fuß im Boden");
  if (handInBody > LIMITS.handInBody) issues.push("Hand im Körper");
  if (kneesCross > LIMITS.kneesCross) issues.push("Beine durcheinander");
  if (seam > LIMITS.seam) issues.push("Schleifennaht springt");
  if (sitting > LIMITS.sit) issues.push("sitzt");
  // Posen an den ersten Schlägen: Hände und Füße relativ zur Hüfte, in Hüft-Blickrichtung gedreht, in 1/50 Hüfthöhe
  const beatSec = beats ? clip.duration / beats : 0.5;
  const poses: number[][] = [];
  for (let k = 0; k < POSE_BEATS && k * beatSec < clip.duration; k++) {
    sample(k * beatSec);
    const hips = bone("Hips").getWorldPosition(new Vector3());
    bone("Hips").getWorldQuaternion(q);
    const inv = new Quaternion().setFromEuler(new Euler(0, -e.setFromQuaternion(q, "YXZ").y, 0));
    poses.push(
      ["LeftHand", "RightHand", "LeftFoot", "RightFoot"].flatMap((n) => {
        const v = bone(n).getWorldPosition(new Vector3()).sub(hips).applyQuaternion(inv).divideScalar(unit);
        return [v.x, v.y, v.z].map((x) => Math.max(-127, Math.min(127, Math.round(x * 50))));
      }),
    );
  }
  done();
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    issues,
    slide: r2(slide),
    tags: {
      armsUp: r2(armsUp),
      jump: r2(both),
      turn: r2(turn / (2 * Math.PI)),
      travel: r2(travel),
      bounce: r2(bounce),
      reach: r2(reach),
      floor: both > 0.6 || headDown > FLOOR.headDown || hipsLow > FLOOR.hipsLow,
    },
    poses,
  };
}

async function main() {
  const first = readdirSync(join(ROOT, "avatars")).find((f) => f.endsWith(".glb"))!;
  const built = buildRig(restFromGltf(readGltfJson(join(ROOT, "avatars", first))));
  const rig: Rig = {
    ...built,
    rest: new Map(built.order.map((o) => [o.name, { p: o.position.clone(), q: o.quaternion.clone() }])),
  };
  const out: Record<string, Traits> = {};
  const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : undefined;
  for (const c of MIXAMO) {
    if (!c.file || c.skip) continue;
    if (only && c.id !== only) continue;
    const path = join(ROOT, "public", c.file.split("?")[0]!);
    try {
      out[c.id] = analyze(JSON.parse(readFileSync(path, "utf8")) as PackedClip, rig, c.beats, c.detectedBpm);
    } catch (err) {
      console.log(`– ${c.id}: ${(err as Error).message}`);
    }
  }
  const bad = Object.entries(out).filter(([, t]) => t.issues.length);
  console.log(`${Object.keys(out).length} Clips gemessen, ${bad.length} mit Problemen`);
  for (const [id, t] of bad) console.log(`  ${id}: ${t.issues.join(", ")} (Rutschen ${t.slide})`);
  if (only) return;
  // Eigenschaften (klein, vom Planer gebraucht) und Posen je Schlag (für Übergänge) getrennt
  const write = async (name: string, hinweis: string, clips: Record<string, unknown>) => {
    const file = join(ROOT, "lib/dance", name);
    const text = JSON.stringify({ hinweis, clips });
    writeFileSync(file, await format(text, { ...(await resolveConfig(file)), filepath: file }));
  };
  await write(
    "clip-traits.json",
    "erzeugt von npm run clips:analyze – nicht von Hand bearbeiten (Längen in Hüfthöhen)",
    Object.fromEntries(Object.entries(out).map(([id, t]) => [id, { issues: t.issues, slide: t.slide, tags: t.tags }])),
  );
  // je Schlag 12 Werte (Hände und Füße relativ zur Hüfte, 1/50 Hüfthöhe) als Int8 in Base64 – klein genug für den Planer
  await write(
    "clip-poses.json",
    "erzeugt von npm run clips:analyze – je Schlag Hände und Füße relativ zur Hüfte (Int8, 1/50 Hüfthöhe, Base64)",
    Object.fromEntries(
      // je Clip ein Objekt { p: … } statt direkt der Zeichenkette: Clip-Namen wie „HokeyPokey“ enthalten „key“, direkt
      // davor hielte der Secret-Scan (Gitleaks, Regel generic-api-key) die Daten für einen Schlüssel
      Object.entries(out).map(([id, t]) => [id, { p: Buffer.from(Int8Array.from(t.poses.flat()).buffer).toString("base64") }]),
    ),
  );
}

void main();
