import type { Choreography } from "@/lib/dance/typen";
import { isHalftime } from "@/lib/dance/bewegung";
import { koerperAt, type Tanzart } from "@/lib/dance/tanzart";
import { bend, bendForward } from "@/components/stage/figur/haltung";
import type { Figur } from "@/components/stage/figur/bau";
import { grid } from "@/lib/stage/musiker/raster";

/**
 * Legt die Tanzart der Figur (lib/dance/tanzart.ts) über den Tanz: Sprung und Kippen der ganzen Figur, dazu Rücken, Kopf
 * und Unterarme. Nach dem Grundgroove aufrufen (der setzt die Höhe), vor den Gesten – die führen ihre Hände danach.
 */
export function tanzeAufIhreArt(
  figur: Figur,
  art: Tanzart,
  o: { c: Choreography; t: number; anchorMs?: number | null; id: string; mirror: boolean; staerke: number },
) {
  const { root, spine, neck, arms } = figur;
  root.rotation.z = 0;
  if (o.staerke < 0.01) return;
  const { beats, phrase } = grid(o.c, o.t, o.anchorMs ?? null);
  const halb = phrase && (phrase.moves[o.id]?.half ?? isHalftime(phrase));
  const k = koerperAt(art, halb ? beats / 2 : beats, o.staerke, o.mirror);
  if (k.druck) {
    // Füße bleiben am Boden: nur die Höhe wird kleiner
    root.scale.y *= 1 - k.druck;
    root.position.y *= 1 - k.druck;
  }
  root.position.y += k.hub;
  root.rotation.z = k.kippen;
  const kopf = neck.slice(-1);
  [...spine, ...kopf].forEach((b, i) => k.welle[i] && bendForward(root, [b], k.welle[i]));
  if (k.kopf) bend(root, kopf, "y", k.kopf);
  if (k.schlackern) for (const arm of arms) bend(root, [arm.fore], "z", k.schlackern * (arm.right ? 1 : -1));
}
