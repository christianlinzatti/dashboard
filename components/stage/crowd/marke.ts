import type { CrowdFrame } from "@/lib/stage/typen";
import type { pitAt } from "@/lib/stage/pits";

const PIT_MARKE = { kreis: "moshkreis", wall: "wallofdeath", runter: "hocke" } as const;

/** Was das Publikum gerade tut, als Wort am Canvas (`data-crowd`: Tests und Debug-Panel) */
export function publikumsMarke(
  c: CrowdFrame,
  {
    arme,
    oho,
    rudert,
    pit,
    stampft,
    geld,
  }: { arme: number; oho: number; rudert: number; pit: ReturnType<typeof pitAt>; stampft: boolean; geld: number },
): string {
  if (arme > 0.5) return "schunkeln";
  if (rudert > 0.5) return "rudern";
  if (oho > 0.5) return "schwenken";
  if (c.circle > 0.5) return "circlepit";
  if (pit && pit.offen > 0.5) return PIT_MARKE[pit.art];
  if (geld > 0.5) return "geldregen";
  if (c.mosh > 0.5) return "moshpit";
  if (c.phones > 0.5) return c.lighter > 0.5 ? "feuerzeuge" : "handys";
  if (stampft && c.jump > 0.3 && c.jump < 0.9) return "stampfen";
  if (c.jump > 0.5) return "springen";
  if (c.clap > 0.4) return "klatschen";
  return c.hands > 0.5 ? "haende" : "ruhig";
}
