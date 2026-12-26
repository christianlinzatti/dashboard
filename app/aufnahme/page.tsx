import type { Metadata } from "next";
import { Aufnahme } from "@/components/video/Aufnahme";

export const metadata: Metadata = { title: "Aufnahme – Sonic Stage", robots: { index: false } };

/** Zeichnet im Rahmen des Startbildschirms das Kurzvideo vom Höhepunkt (lib/video/aufnahme.ts) */
export default function Page() {
  return <Aufnahme />;
}
