import { B_STAGE_R, B_STAGE_Z, RUNWAY_HALF_W } from "./staging";

/** Sitzplätze der Menge beim Rudern (rudern.ts), in einer eigenen Datei, weil staging.ts die Gruppentänze kennt */

/** Reihen hintereinander: so breit ist eine, so weit sitzt man vom Vordermann weg (m) */
const REIHE = 0.95;
const SITZ = 0.66;
/** nur wer vor der Bühne steht (Winkel zur Mitte, Rad), die an den Seiten setzen sich an ihrem Platz hin */
const VORN = 1.05;
const NAH = 4.8;

/**
 * Sitzplätze der Menge, je Person drei Werte: x, z und ob der Platz in einer Reihe liegt (1). Jeder nimmt den freien Platz, der ihm am
 * nächsten ist – so bleibt auch bei weniger Leuten (niedrige Qualität) alles gleichmäßig verteilt. Laufsteg und B-Bühne bleiben frei.
 */
export function sitzplaetze(spot: Float32Array, runway: boolean): Float32Array {
  const out = Float32Array.from(spot, (v, i) => (i % 3 === 2 ? 0 : v));
  const besetzt = new Set<string>();
  const frei = (x: number, z: number) =>
    Math.hypot(x, z) >= NAH &&
    !(runway && ((z < B_STAGE_Z && Math.abs(x) < RUNWAY_HALF_W + 0.45) || Math.hypot(x, z - B_STAGE_Z) < B_STAGE_R + 0.55));
  for (let i = 0; i < spot.length; i += 3) {
    const [x, z] = [spot[i]!, spot[i + 1]!];
    if (Math.abs(Math.atan2(x, z)) > VORN) continue;
    const [r0, s0] = [Math.floor(x / REIHE), Math.round(z / SITZ)];
    let best: { x: number; z: number; weg: number; platz: string } | null = null;
    for (let r = r0 - 2; r <= r0 + 2; r++)
      for (let s = s0 - 6; s <= s0 + 6; s++) {
        const [px, pz] = [(r + 0.5) * REIHE, s * SITZ];
        const weg = Math.hypot(px - x, pz - z);
        if ((best && weg >= best.weg) || besetzt.has(`${r}:${s}`) || !frei(px, pz)) continue;
        best = { x: px, z: pz, weg, platz: `${r}:${s}` };
      }
    if (!best) continue;
    besetzt.add(best.platz);
    // niemand sitzt ganz genau in der Linie
    const n = i / 3;
    out.set([best.x + 0.06 * Math.sin(n * 2.4), best.z + 0.05 * Math.sin(n * 5.1), 1], i);
  }
  return out;
}
