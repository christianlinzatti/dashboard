import { z } from "zod";

/** Echtes Wetter am Heimatort, reduziert auf das, was die Bühne zeigen kann */
export const echtesWetterSchema = z.object({
  art: z.enum(["trocken", "regen", "schnee"]),
  staerke: z.enum(["leicht", "mittel", "stark"]).optional(),
});
export type EchtesWetter = z.infer<typeof echtesWetterSchema>;
export type WetterStaerke = NonNullable<EchtesWetter["staerke"]>;

const WORT: Record<WetterStaerke, { regen: string; schnee: string }> = {
  leicht: { regen: "leichter Regen", schnee: "leichter Schneefall" },
  mittel: { regen: "Regen", schnee: "Schneefall" },
  stark: { regen: "starker Regen", schnee: "starker Schneefall" },
};

export const wetterText = (w: EchtesWetter) => (w.art === "trocken" ? "trocken" : WORT[w.staerke ?? "mittel"][w.art]);
