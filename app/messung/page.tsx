import type { Metadata } from "next";
import { Messbuehne } from "@/components/hardware/Messbuehne";
import { qualities } from "@/lib/stage/quality";

export const metadata: Metadata = { title: "Messung – Sonic Stage", robots: { index: false } };

/**
 * Bühne im Rahmen des Hardware-Tests (`/hardware`), eine Qualitätsstufe je Aufruf (`?stufe=mittel`), mit `&dauer=1` der Dauertest,
 * mit `&dpr=echt` in der Pixeldichte dieses Bildschirms,
 * mit `&diagnose=1` die Diagnose (`&ohne=spiegelung`: ohne diese Funktion)
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { stufe, dauer, diagnose, ohne, dpr } = await searchParams;
  return (
    <Messbuehne
      stufe={qualities.find((q) => q === stufe) ?? "niedrig"}
      art={dauer === "1" ? "dauer" : diagnose === "1" ? "diagnose" : "stufen"}
      ohne={typeof ohne === "string" ? ohne : undefined}
      echt={dpr === "echt"}
    />
  );
}
