import "server-only";
import { seal, unseal } from "@/lib/server/crypto";
import { serverEnv } from "@/lib/server/env";
import { readSession } from "@/lib/server/session";
import { liveStore } from "@/lib/server/live-store";
import type { RemoteRole } from "./permissions";

/** Gäste-Links gelten so lange (ein Abend) – danach neuen QR-Code zeigen */
export const GUEST_TTL_MS = 12 * 3600_000;

type GuestClaim = { k: "gast"; uid: string; e: number; exp: number };

/** Gäste-Zugang: verschlüsselt und signiert (SESSION_SECRET), an Konto und „Generation“ gebunden */
export function createGuestToken(uid: string, epoch: number, now = Date.now(), ttlMs = GUEST_TTL_MS) {
  const exp = now + ttlMs;
  return { token: seal({ k: "gast", uid, e: epoch, exp } satisfies GuestClaim, serverEnv().sessionSecret), expiresAt: exp };
}

export function readGuestToken(token: string | null | undefined, now = Date.now()): GuestClaim | null {
  if (!token || token.length > 600) return null;
  const c = unseal<GuestClaim>(token, serverEnv().sessionSecret);
  return c?.k === "gast" && typeof c.uid === "string" && c.exp > now ? c : null;
}

export type RemoteAccess = { uid: string; role: RemoteRole; name?: string };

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
  return { uid: claim.uid, role: "gast" };
}
