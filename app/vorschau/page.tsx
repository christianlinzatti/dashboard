import type { Metadata } from "next";
import { Vorschau } from "@/components/vorschau/Vorschau";

export const metadata: Metadata = { title: "Vorschau – Sonic Stage", robots: { index: false } };

/** Bühne für den Rahmen in den Einstellungen (nur diese Seite darf in einem Rahmen stehen, next.config.ts) */
export default function Page() {
  return <Vorschau />;
}
