import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Galerie } from "@/components/photo/Galerie";
import { PHOTO_ID, photoStore } from "@/lib/server/photo-store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fotos des Abends · Sonic Stage", robots: { index: false } };

/** Alle Erinnerungsfotos eines Abends auf dem Handy (24 h abrufbar), jedes einzeln speicherbar */
export default async function GalleryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!PHOTO_ID.test(id)) notFound();
  const ids = await photoStore().getGallery(id);
  if (!ids) notFound();
  return (
    <main className="flex min-h-dvh flex-col items-center gap-4 bg-[#05030a] p-4 text-white">
      <Galerie ids={ids} />
    </main>
  );
}
