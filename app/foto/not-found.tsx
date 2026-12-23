import type { Metadata } from "next";
import { FotoWeg } from "@/components/photo/FotoWeg";

export const metadata: Metadata = { title: "Foto nicht mehr da · Sonic Stage", robots: { index: false } };

/** Foto-Links gelten 24 Stunden – danach (oder bei verstümmeltem Link) steht hier, warum nichts zu sehen ist */
export default function FotoNichtGefunden() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#05030a] p-6 text-white">
      <FotoWeg />
    </main>
  );
}
