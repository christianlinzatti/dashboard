import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VideoSeite } from "@/components/video/VideoSeite";
import { VIDEO_ID } from "@/lib/server/video-store";

export const metadata: Metadata = { title: "Video vom Höhepunkt · Sonic Stage", robots: { index: false } };

/** Kurzvideo auf dem Handy: ansehen, teilen, speichern (24 h abrufbar) */
export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!VIDEO_ID.test(id)) notFound();
  return (
    <main className="flex min-h-dvh flex-col items-center gap-4 bg-grund p-4 text-white">
      <VideoSeite id={id} />
    </main>
  );
}
