import { buildIcs } from "@/lib/concerts/ics";
import { notifyEvents } from "@/lib/favorites";
import { prefsStore, uidForCalendarToken } from "@/lib/server/prefs-store";

export const dynamic = "force-dynamic";

/**
 * Kalender-Abo der gemerkten Konzerte: /api/kalender/<geheimer Link>.ics – ohne Anmeldung abrufbar (Kalender-Apps
 * können sich nicht anmelden), deshalb nur mit dem aktuellen, zufälligen Link. Neuer Link in den Einstellungen macht
 * den alten ungültig.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ datei: string }> }) {
  const { datei } = await params;
  const token = datei.replace(/\.ics$/, "");
  const uid = await uidForCalendarToken(token);
  if (!uid) return new Response("Nicht gefunden.", { status: 404, headers: { "Cache-Control": "no-store" } });
  const prefs = await prefsStore().get(uid);
  const today = new Date().toISOString().slice(0, 10);
  // gemerkte Konzerte und die automatischen Erinnerungen (Umkreis, gefolgt/gemocht)
  const events = notifyEvents(prefs.favorites, prefs.autoEvents, today);
  return new Response(buildIcs(events, { tz: process.env.APP_TIMEZONE?.trim() || undefined }), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="sonic-stage-konzerte.ics"',
      "Cache-Control": "private, max-age=900",
      "X-Robots-Tag": "noindex",
    },
  });
}
