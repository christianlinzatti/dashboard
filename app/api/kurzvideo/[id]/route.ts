import { videoSpeicher } from "@/lib/server/video-store";

export const dynamic = "force-dynamic";

/** Kurzvideo ausliefern (ohne Anmeldung: wer den QR-Code scannt, hat die nicht erratbare Adresse) */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bytes = await videoSpeicher().get(id);
  if (!bytes) return new Response("Video nicht (mehr) da.", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "video/mp4",
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="sonic-stage-${id.slice(0, 6)}.mp4"`,
    },
  });
}
