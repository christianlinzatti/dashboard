import { rng } from "@/lib/dance/rng";
import type { Choreography, RefrainLaser } from "@/lib/dance/typen";

/**
 * Laser, die nur in den Refrains leuchten und dort Figuren zeigen (Hinterhof: hauswand-laser.ts, Zeche: zechen-laser.ts): wann welche Figur
 * dran ist und wann die Kamera sie zeigt. Nur an den Plan angehängt.
 */

/** nach so vielen Takten kommt die nächste Figur, wenn danach noch mindestens die Hälfte bleibt */
const WECHSEL_BARS = 8;

/** Alle Refrains; ohne Refrain (Instrumentals) die lauten Teile. Jeder Song fängt mit einer anderen Figur an (`strom` = eigener Zufall). */
export function planRefrainLaser<F extends string>(
  c: Pick<Choreography, "phrases" | "barMs" | "trackKey">,
  figuren: readonly F[],
  strom: string,
  immer?: F,
): RefrainLaser<F>[] {
  const refrains = c.phrases.filter((p) => p.section === "chorus");
  const teile: Array<{ startMs: number; endMs: number }> = [];
  for (const { startMs, endMs } of refrains.length ? refrains : c.phrases.filter((p) => p.energy >= 3)) {
    const last = teile.at(-1);
    if (last && startMs - last.endMs < 1) last.endMs = endMs;
    else teile.push({ startMs, endMs });
  }
  let n = Math.floor(rng(`${c.trackKey}:${strom}`).next() * figuren.length);
  const lang = WECHSEL_BARS * c.barMs;
  return teile.flatMap(({ startMs, endMs }) => {
    const stuecke = Math.max(1, Math.floor((endMs - startMs) / lang + 0.5));
    return Array.from({ length: stuecke }, (_, i) => ({
      startMs: startMs + i * lang,
      endMs: i === stuecke - 1 ? endMs : startMs + (i + 1) * lang,
      figur: immer ?? figuren[n++ % figuren.length]!,
    }));
  });
}

const glatt = (v: number) => {
  const u = Math.max(0, Math.min(1, v));
  return u * u * (3 - 2 * u);
};

/** Welche Figur zur Songzeit t läuft und wie hell (0..1); null außerhalb */
export function refrainLaserAt<F extends string>(
  plan: readonly RefrainLaser<F>[] | undefined,
  t: number,
  beatMs: number,
): (RefrainLaser<F> & { hell: number }) | null {
  const w = plan?.find((x) => t >= x.startMs && t < x.endMs);
  return w ? { ...w, hell: Math.min(glatt((t - w.startMs) / 80), glatt((w.endMs - t) / beatMs)) } : null;
}

/** Kamera: im vierten und fünften Takt jeder Figur zurück, dass man die Laser ganz sieht (davor steht sie auf Sänger und Menge) */
export const refrainLaserShotAt = (plan: readonly RefrainLaser[] | undefined, t: number, barMs: number): boolean =>
  !!plan?.some((w) => t >= w.startMs + 3 * barMs && t < Math.min(w.startMs + 5 * barMs, w.endMs - barMs));
