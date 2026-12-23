import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EinzelFoto } from "@/components/photo/EinzelFoto";
import { PHOTO_ID } from "@/lib/server/photo-store";

export const metadata: Metadata = { title: "Erinnerungsfoto · Sonic Stage", robots: { index: false } };

/** Erinnerungsfoto auf dem Handy: Bild und Speichern-Knopf (24 h abrufbar) */
export default async function PhotoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!PHOTO_ID.test(id)) notFound();
  return (
    <main className="flex min-h-dvh flex-col items-center gap-4 bg-[#05030a] p-4 text-white">
      <EinzelFoto id={id} />
    </main>
  );
}
