import "server-only";
import { seal, unseal } from "@/lib/server/crypto";
import { serverEnv } from "@/lib/server/env";
import { readSession } from "@/lib/server/session";
import { liveStore } from "@/lib/server/live-store";
import type { RemoteRole } from "./permissions";
import { isGastStufe, type GastStufe } from "./stufen";

/** Gäste-Links gelten so lange (ein Abend) – danach neuen QR-Code zeigen */
export const GUEST_TTL_MS = 12 * 3600_000;

type GuestClaim = { k: "gast"; uid: string; e: number; exp: number; s: GastStufe };

/** Gäste-Zugang: verschlüsselt und signiert (SESSION_SECRET), an Konto, „Generation“ und Stufe gebunden */
export function createGuestToken(uid: string, epoch: number, stufe: GastStufe, now = Date.now(), ttlMs = GUEST_TTL_MS) {
  const exp = now + ttlMs;
  return {
    token: seal({ k: "gast", uid, e: epoch, exp, s: stufe } satisfies GuestClaim, serverEnv().sessionSecret, "gast"),
    expiresAt: exp,
  };
}

export function readGuestToken(token: string | null | undefined, now = Date.now()): GuestClaim | null {
  if (!token || token.length > 600) return null;
  const c = unseal<GuestClaim>(token, serverEnv().sessionSecret, "gast");
  if (c?.k !== "gast" || typeof c.uid !== "string" || !(c.exp > now)) return null;
  // Links von vor den Stufen (oder mit unbekannter): nur das Kleinste
  return { ...c, s: isGastStufe(c.s) ? c.s : "mitfeiern" };
}

export type RemoteAccess = { uid: string; role: RemoteRole; name?: string; /** nur Gäste */ stufe?: GastStufe };

/**
 * Wer fragt? Mit Spotify-Anmeldung (Cookie) das Konto; sonst ein Gäste-Link (`?gast=` bzw. Kopfzeile `x-ss-gast` –
 * EventSource kann keine Kopfzeilen setzen). Ein Gäste-Link gilt nur, solange der Gastgeber die Links nicht
 * zurückgesetzt hat.
 */
export async function remoteAccess(req: Request): Promise<RemoteAccess | null> {
  const session = await readSession();
  if (session) return { uid: session.uid, role: "konto", name: session.name };
  const url = new URL(req.url);
  const claim = readGuestToken(req.headers.get("x-ss-gast") ?? url.searchParams.get("gast"));
  if (!claim) return null;
  if ((await liveStore().guestEpoch(claim.uid)) !== claim.e) return null;
  return { uid: claim.uid, role: "gast", stufe: claim.s };
}
