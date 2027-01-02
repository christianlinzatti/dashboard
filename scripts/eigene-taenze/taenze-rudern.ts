import { ruderzug } from "../../lib/stage/rudern";
import { type Fuss, type Hand, type Pose } from "./figur";
import { misch, mischHand } from "./hilfen";

/**
 * Rudern (lib/stage/rudern.ts): auf dem Boden sitzen, die Knie angezogen, die Füße neben dem Vordermann. Auf die Eins greifen beide Hände
 * vorn, dann lehnt sich der Rücken zurück und die Ellbogen ziehen an den Bauch.
 */
export function rudern(b: number): Pose {
  const { lehne, zug } = ruderzug(b / 4);
  const vor = (1 + lehne) / 2;
  const fuss = (v: number): Fuss => ({ x: v * 0.24, z: 0.52, aus: 0.3, hocke: 1 });
  const arm = (v: number): Hand => {
    const vorn: Hand = { raum: "brust", ort: [v * 0.1, 0.02, 0.5], ellbogen: [v, -0.7, 0.2] };
    const bauch: Hand = { raum: "brust", ort: [v * 0.14, -0.14, 0.24], ellbogen: [v, -0.5, -0.5] };
    return mischHand(vorn, bauch, zug);
  };
  return {
    huefte: { x: 0, y: 0.17, z: -0.06 + 0.03 * lehne, neigung: [misch(-0.28, 0.12, vor), 0, 0] },
    rumpf: [misch(-0.12, 0.22, vor), 0, 0],
    brust: [misch(-0.06, 0.16, vor), 0, 0],
    hals: [misch(0.1, -0.1, vor), 0, 0],
    kopf: [misch(0.16, -0.18, vor), 0, 0],
    fuesse: { Left: fuss(1), Right: fuss(-1) },
    haende: { Left: arm(1), Right: arm(-1) },
  };
}
