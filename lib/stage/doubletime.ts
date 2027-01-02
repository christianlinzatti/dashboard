import { easeInOut } from "@/lib/dance/formations";
import { bildTakte } from "@/lib/dance/schnitt";
import type { Choreography, Doubletime } from "@/lib/dance/typen";
import type { CrowdFrame } from "@/lib/stage/typen";

/**
 * Doubletime (KONZEPT Stufe 26, geplant in lib/show/doubletime.ts): solange jemand doppelt so schnell rappt, hören alle zu.
 *
 * - **Kamera:** dicht am Rapper, alle vier Takte einen Takt lang etwas weiter weg; danach über die Köpfe der Menge
 * - **Crew:** bleibt stehen und schaut zu ihm
 * - **Menge:** nickt im Takt, die Hände unten, mehr Handys filmen. Nach der letzten Zeile ruft sie „Ohh!“ (lib/live/mitruf.ts), die Hände
 *   fliegen hoch
 */
type MitDoubletime = Pick<Choreography, "doubletime" | "beatMs" | "barMs">;

/** so viele Takte nah dran, dann einer mit Abstand */
const NAH_BARS = 4;
/** danach reißt die Menge so viele Schläge lang die Hände hoch */
const JUBEL_BEATS = 4;

const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));

const laufend = (c: MitDoubletime, t: number): Doubletime | undefined =>
  c.doubletime?.find((d) => t >= d.startMs && t < d.endMs + c.beatMs);

/** wie sehr gerade alle zuhören (0..1): über zwei Schläge hinein, in einem heraus */
export function doubletimeAt(c: MitDoubletime, t: number): number {
  const d = laufend(c, t);
  return d ? Math.min(weich((t - d.startMs) / (2 * c.beatMs)), weich((d.endMs + c.beatMs - t) / c.beatMs)) : 0;
}

/** … und wie sehr eine Figur stehen bleibt: alle außer dem Rapper */
export const lauschtAt = (c: MitDoubletime, avatarId: string, t: number): number =>
  laufend(c, t)?.wer === avatarId ? 0 : doubletimeAt(c, t);

export function doubletimeShotAt(c: MitDoubletime, t: number): "nah" | "figur" | "ueberkopf" | null {
  const nach = bildTakte(c.barMs) * c.barMs;
  const d = c.doubletime?.find((x) => t >= x.startMs && t < x.endMs + (x.ohhMs === undefined ? 0 : nach));
  if (!d) return null;
  if (t >= d.endMs) return "ueberkopf";
  return Math.floor((t - d.startMs) / c.barMs) % (NAH_BARS + 1) < NAH_BARS ? "nah" : "figur";
}

export function doubletimeCrowd(c: MitDoubletime, t: number, f: CrowdFrame): CrowdFrame {
  const zu = (a: number, b: number, w: number) => a + (b - a) * w;
  const w = doubletimeAt(c, t);
  let out = f;
  if (w > 0) {
    out = { ...f };
    for (const k of ["hands", "jump", "mosh", "circle", "clap", "wave", "surf", "balls"] as const) out[k] = zu(f[k], 0, w);
    out.phones = zu(f.phones, Math.max(f.phones, 0.3), w);
    out.sway = zu(f.sway, 0.25, w);
  }
  const d = c.doubletime?.find((x) => x.ohhMs !== undefined && t >= x.endMs && t < x.endMs + JUBEL_BEATS * c.beatMs);
  if (!d) return out;
  const u = (t - d.endMs) / c.beatMs;
  const jubel = Math.min(weich(u / 0.7), weich((JUBEL_BEATS - u) / 1.5));
  return { ...out, hands: Math.max(out.hands, 0.9 * jubel), jump: Math.max(out.jump, 0.4 * jubel) };
}
