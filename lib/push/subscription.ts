import { z } from "zod";

/**
 * Push-Abo eines Browsers (PushSubscription.toJSON()). Nur Adressen der bekannten Push-Dienste der Browser – sonst
 * könnte man den Server beliebige Adressen anfragen lassen.
 */
const PUSH_HOST =
  /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com|android\.googleapis\.com)$/;

export function isPushEndpoint(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.port && PUSH_HOST.test(u.hostname);
  } catch {
    return false;
  }
}

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, "kein bekannter Push-Dienst"),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{40,200}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{8,100}$/),
  }),
});
export type PushSub = z.infer<typeof pushSubscriptionSchema>;

/** Inhalt einer Push-Nachricht (liest der Service Worker) */
export type PushPayload = { title: string; body: string; tag: string; url: string };
