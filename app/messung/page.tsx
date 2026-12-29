import type { Metadata } from "next";
import { Messbuehne } from "@/components/hardware/Messbuehne";
import { qualities } from "@/lib/stage/quality";

export const metadata: Metadata = { title: "Messung – Sonic Stage", robots: { index: false } };

/** Bühne im Rahmen des Hardware-Tests (`/hardware`), eine Qualitätsstufe je Aufruf (`?stufe=mittel`) */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { stufe } = await searchParams;
  return <Messbuehne stufe={qualities.find((q) => q === stufe) ?? "niedrig"} />;
}
