import { timingSafeEqual } from "node:crypto";
import { pushConfig, runConcertPush, webPushSender } from "@/lib/server/push";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Geplanter Lauf für Konzert-Benachrichtigungen (Vercel Cron täglich, optional stündlich über GitHub Actions).
 * Nur mit `Authorization: Bearer <CRON_SECRET>` – Vercel schickt das bei gesetztem CRON_SECRET selbst mit.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return json({ error: "CRON_SECRET fehlt." }, 503);
  if (!same(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return json({ error: "Nicht erlaubt." }, 401);
  const cfg = pushConfig();
  if (!cfg) return json({ error: "VAPID-Schlüssel fehlen." }, 503);
  const r = await runConcertPush({ send: webPushSender(cfg), tz: process.env.APP_TIMEZONE?.trim() || "Europe/Vienna" });
  return json({ ok: true, ...r });
}
