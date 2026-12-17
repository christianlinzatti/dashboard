import {
  AnimationClip,
  Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
  type KeyframeTrack,
} from "three";

/**
 * Spiegelbildliche Clips (Gruppenmuster „Paare“): die Figur tanzt dieselbe Bewegung seitenverkehrt – was die linke Hand
 * tat, tut jetzt die rechte, ein Schritt nach links wird einer nach rechts.
 *
 * Die Knochen haben je Figur eigene lokale Achsen (linke und rechte Seite sind nicht spiegelbildlich ausgerichtet),
 * darum wird nicht einfach die lokale Drehung gespiegelt, sondern in Welt-Drehungen (Figurenraum, Blick nach +z) gerechnet:
 *
 *   W'_b(t) = S(W_b̄(t)) · S(R_b̄)⁻¹ · R_b
 *
 * b̄ = Gegenstück von b (LeftArm ↔ RightArm), R = Welt-Drehung in der Ruhehaltung, S(q) = Spiegelung an der Ebene x = 0
 * (Quaternion (x, −y, −z, w)). In der Ruhehaltung ergibt das wieder die Ruhehaltung; jeder Knochen zeigt zu jeder Zeit
 * spiegelbildlich zu seinem Gegenstück. Läuft ohne DOM (im Test).
 */

export type MirrorBone = {
  name: string;
  /** Elternknochen (null: oberster Knochen) */
  parent: string | null;
  /** lokale Drehung in der Ruhehaltung */
  rest: Quaternion;
};

/**
 * Skelett einer Figur für Spiegel-Clips: Knochen mit Eltern und Ruhedrehung, dazu die Drehung über dem obersten Knochen
 * (z. B. eine gedrehte Armature) im Figurenraum. `bones`: alle Knochen mit ihrer Ruhedrehung.
 */
export function mirrorSkeleton(
  model: Object3D,
  bones: readonly { bone: Object3D; rest: Quaternion }[],
): { bones: MirrorBone[]; base: Quaternion } {
  const known = new Set(bones.map((b) => b.bone));
  const isBone = (o: Object3D | null): o is Object3D => !!o && known.has(o);
  const out = bones.map(({ bone, rest }) => ({
    name: bone.name,
    parent: isBone(bone.parent) ? bone.parent.name : null,
    rest: rest.clone(),
  }));
  const base = new Quaternion();
  const top = bones.find((b) => !isBone(b.bone.parent))?.bone;
  for (let o = top?.parent ?? null; o && o !== model; o = o.parent) base.premultiply(o.quaternion);
  return { bones: out, base };
}

/** Gegenstück eines Knochens: Left ↔ Right, left ↔ right, _l ↔ _r, .L ↔ .R; ohne Seite der Knochen selbst */
export function mirrorName(name: string): string {
  const swaps: [RegExp, (m: string) => string][] = [
    [/Left|Right/, (m) => (m === "Left" ? "Right" : "Left")],
    [/left|right/, (m) => (m === "left" ? "right" : "left")],
    [/([_.])([lLrR])(?=$|[_.\d])/, (m) => m[0] + ({ l: "r", r: "l", L: "R", R: "L" } as Record<string, string>)[m[1]!]!],
  ];
  for (const [re, f] of swaps) if (re.test(name)) return name.replace(re, f);
  return name;
}

/** Spiegelung einer Drehung an der Ebene x = 0 */
const reflect = (q: Quaternion) => q.set(q.x, -q.y, -q.z, q.w);

/**
 * Seitenverkehrte Fassung eines Clips für ein Skelett. `base`: Welt-Drehung des Elternteils der obersten Knochen im
 * Figurenraum (z. B. eine gedrehte „Armature“). Spuren für Knochen, die das Skelett nicht kennt, bleiben, wie sie sind.
 */
export function mirrorClip(clip: AnimationClip, bones: readonly MirrorBone[], base = new Quaternion()): AnimationClip {
  const byName = new Map(bones.map((b) => [b.name, b]));
  // Eltern vor Kindern
  const order: MirrorBone[] = [];
  const seen = new Set<string>();
  const visit = (b: MirrorBone) => {
    if (seen.has(b.name)) return;
    seen.add(b.name);
    const p = b.parent ? byName.get(b.parent) : undefined;
    if (p) visit(p);
    order.push(b);
  };
  bones.forEach(visit);

  const rotTracks = new Map<string, QuaternionKeyframeTrack>();
  const posTracks = new Map<string, KeyframeTrack>();
  const others: KeyframeTrack[] = [];
  for (const tr of clip.tracks) {
    const dot = tr.name.lastIndexOf(".");
    const bone = tr.name.slice(0, dot);
    const prop = tr.name.slice(dot + 1);
    if (byName.has(bone) && prop === "quaternion") rotTracks.set(bone, tr as QuaternionKeyframeTrack);
    else if (byName.has(bone) && prop === "position") posTracks.set(bone, tr);
    else others.push(tr);
  }
  const twin = (name: string) => (byName.has(mirrorName(name)) ? mirrorName(name) : name);
  // bewegt werden alle Knochen mit Spur und ihre Gegenstücke
  const out = order.filter((b) => rotTracks.has(b.name) || rotTracks.has(twin(b.name)));

  // Welt-Drehungen in der Ruhehaltung und der feste Ausgleich S(R_b̄)⁻¹ · R_b
  const worldOf = (local: (b: MirrorBone) => Quaternion) => {
    const w = new Map<string, Quaternion>();
    for (const b of order) {
      const parent = (b.parent && w.get(b.parent)) || base;
      w.set(b.name, parent.clone().multiply(local(b)));
    }
    return w;
  };
  const restWorld = worldOf((b) => b.rest);
  const offset = new Map(
    out.map((b) => [
      b.name,
      reflect(restWorld.get(twin(b.name))!.clone())
        .invert()
        .multiply(restWorld.get(b.name)!),
    ]),
  );

  // Zeitpunkte: alle Schlüsselbilder der Drehspuren
  const times = Float32Array.from(new Set([...rotTracks.values()].flatMap((t) => [...t.times]))).sort();
  // Kugel-Interpolation (slerp) wie beim Abspielen
  const interp = new Map([...rotTracks].map(([n, t]) => [n, t.InterpolantFactoryMethodLinear(new Float32Array(4))]));
  const values = new Map(out.map((b) => [b.name, new Float32Array(times.length * 4)]));
  const local = new Map<string, Quaternion>();
  times.forEach((t, k) => {
    for (const b of order) {
      const r = interp.get(b.name)?.evaluate(t);
      local.set(b.name, r ? new Quaternion(r[0], r[1], r[2], r[3]).normalize() : b.rest);
    }
    const world = worldOf((b) => local.get(b.name)!);
    const mirrored = new Map<string, Quaternion>();
    for (const b of order) {
      const o = offset.get(b.name);
      if (!o) {
        // ohne Spur: Ruhehaltung relativ zum (gespiegelten) Elternteil
        const parent = (b.parent && mirrored.get(b.parent)) || base;
        mirrored.set(b.name, parent.clone().multiply(b.rest));
        continue;
      }
      const w = reflect(world.get(twin(b.name))!.clone()).multiply(o);
      mirrored.set(b.name, w);
      const parent = (b.parent && mirrored.get(b.parent)) || base;
      const q = parent.clone().invert().multiply(w);
      // auf der Halbkugel des vorigen Bildes bleiben (sonst dreht die Interpolation den langen Weg)
      const v = values.get(b.name)!;
      const sign = k > 0 && q.x * v[k * 4 - 4]! + q.y * v[k * 4 - 3]! + q.z * v[k * 4 - 2]! + q.w * v[k * 4 - 1]! < 0 ? -1 : 1;
      v.set([q.x * sign, q.y * sign, q.z * sign, q.w * sign], k * 4);
    }
  });

  const tracks: KeyframeTrack[] = out.map(
    (b) => new QuaternionKeyframeTrack(`${b.name}.quaternion`, Float32Array.from(times), values.get(b.name)!),
  );
  // Hüfte (und andere Positionsspuren): seitlich spiegeln – im Figurenraum, über die Drehung des Elternteils
  for (const [name, tr] of posTracks) {
    const b = byName.get(name)!;
    const parentRest = (b.parent && restWorld.get(b.parent)) || base;
    const inv = parentRest.clone().invert();
    const v = Float32Array.from(tr.values);
    const p = new Vector3();
    for (let i = 0; i < v.length; i += 3) {
      p.set(v[i]!, v[i + 1]!, v[i + 2]!).applyQuaternion(parentRest);
      p.x = -p.x;
      p.applyQuaternion(inv);
      v.set([p.x, p.y, p.z], i);
    }
    tracks.push(new VectorKeyframeTrack(`${twin(name)}.position`, Float32Array.from(tr.times), v));
  }
  return new AnimationClip(`${clip.name}:gespiegelt`, clip.duration, [...tracks, ...others]);
}
