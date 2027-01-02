import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry } from "three";
import { rng } from "@/lib/dance/rng";
import { schirmTraeger } from "@/lib/stage/bild-publikum";
import { crowdSpots } from "@/lib/stage/crowd";
import { squeezeSpots } from "@/lib/stage/groesse";
import { sitzplaetze } from "@/lib/stage/ruder-reihen";
import { MAX, personGeometry, SIGN_HOLDERS_MAX } from "./shared";

/**
 * Plätze und Gitter der Menge: Silhouetten, Lichtpunkte, wer ein Schild oder einen Schirm trägt. Fest je Tiefe des Publikumsbereichs
 * (`depth`) und Laufsteg (dort sitzt beim Rudern niemand).
 */
export function mengeGeometrie(depth: number, runway: boolean) {
  const spots = crowdSpots(MAX, rng("publikum").next);
  const spot = new Float32Array(MAX * 3);
  const rand = new Float32Array(MAX * 4);
  for (let i = 0; i < MAX; i++) {
    spot.set(spots.subarray(i * 7, i * 7 + 3), i * 3);
    rand.set(spots.subarray(i * 7 + 3, i * 7 + 7), i * 4);
  }
  squeezeSpots(spot, depth);
  const base = personGeometry({ thumb: true });
  const bodies = new InstancedBufferGeometry();
  bodies.setAttribute("position", base.getAttribute("position"));
  bodies.setAttribute("normal", base.getAttribute("normal"));
  bodies.setAttribute("aPart", base.getAttribute("aPart"));
  bodies.setAttribute("aSpot", new InstancedBufferAttribute(spot, 3));
  bodies.setAttribute("aRand", new InstancedBufferAttribute(rand, 4));
  // Platz in den Reihen beim Rudern (lib/stage/rudern.ts)
  const sitz = sitzplaetze(spot, runway);
  bodies.setAttribute("aSitz", new InstancedBufferAttribute(sitz, 3));

  // zwei Lichtpunkte je Person: Handy (rechte Hand) und Armband (linkes Handgelenk)
  const points = new BufferGeometry();
  const dup = (src: Float32Array, w: number) => {
    const out = new Float32Array(MAX * 2 * w);
    for (let i = 0; i < MAX; i++) for (let k = 0; k < 2; k++) out.set(src.subarray(i * w, i * w + w), (i * 2 + k) * w);
    return out;
  };
  points.setAttribute("position", new BufferAttribute(new Float32Array(MAX * 2 * 3), 3));
  points.setAttribute("aSpot", new BufferAttribute(dup(spot, 3), 3));
  points.setAttribute("aRand", new BufferAttribute(dup(rand, 4), 4));
  points.setAttribute("aSitz", new BufferAttribute(dup(sitz, 3), 3));
  points.setAttribute(
    "aKind",
    new BufferAttribute(
      Float32Array.from({ length: MAX * 2 }, (_, i) => i % 2),
      1,
    ),
  );
  // Schilder-Träger: vordere Reihen (nicht ganz am Rand), feste Auswahl
  const holderIdx: number[] = [];
  for (let i = 0; i < MAX && holderIdx.length < SIGN_HOLDERS_MAX; i++) {
    const [x, z] = [spot[i * 3]!, spot[i * 3 + 1]!];
    const r = Math.hypot(x, z);
    if (r > 5.4 && r < 9.5 && Math.abs(x) < 6) holderIdx.push(i);
  }
  // Silhouetten wissen, wer ein Schild trägt: Nummer des Trägers ab 1 (sichtbar bis uSignCount), sonst 0
  const sign = new Float32Array(MAX);
  holderIdx.forEach((i, k) => (sign[i] = k + 1));
  bodies.setAttribute("aSign", new InstancedBufferAttribute(sign, 1));
  const holders = {
    spot: Float32Array.from(holderIdx.flatMap((i) => [...spot.subarray(i * 3, i * 3 + 3)])),
    sitz: Float32Array.from(holderIdx.flatMap((i) => [...sitz.subarray(i * 3, i * 3 + 3)])),
    rand: Float32Array.from(holderIdx.flatMap((i) => [...rand.subarray(i * 4, i * 4 + 4)])),
    idx: holderIdx,
  };
  // wer einen Schirm dabeihat: Silhouetten und Lichter wissen es (der Arm geht hoch), die Schirme selbst stehen in Schirme.tsx
  const schirm = schirmTraeger(spot, holderIdx);
  bodies.setAttribute("aSchirm", new InstancedBufferAttribute(schirm, 1));
  points.setAttribute("aSchirm", new BufferAttribute(dup(schirm, 1), 1));
  return { bodies, points, holders, schirme: { spot, rand, sitz, schirm } };
}
