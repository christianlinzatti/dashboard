import { cookies } from "next/headers";
import { z } from "zod";
import { seal, unseal, unsealAlt } from "./crypto";
import { serverEnv, userAllowed } from "./env";

export const SESSION_COOKIE = "ss_session";
export const OAUTH_COOKIE = "ss_oauth";

export type Session = {
  /** Spotify-User-ID */
  uid: string;
  name: string;
  accessToken: string;
  /** Ablauf des Access-Tokens (ms seit Epoch) */
  expiresAt: number;
  refreshToken: string;
  scope: string;
};

export type OAuthState = { state: string; verifier: string; redirectUri: string; createdAt: number };

/**
 * Nur echte Sitzungen annehmen. Seit jeder Zweck seinen eigenen Schlüssel hat, ist das die zweite Sicherung – für
 * Siegel von davor (`unsealAlt`) die einzige: dort teilten sich Gäste-Links und Sitzung einen Schlüssel.
 */
const sessionSchema = z.object({
  uid: z.string().min(1),
  name: z.string(),
  accessToken: z.string().min(1),
  expiresAt: z.number(),
  refreshToken: z.string(),
  scope: z.string(),
});

const YEAR = 60 * 60 * 24 * 365;

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function readSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const secret = serverEnv().sessionSecret;
  // alte Cookies gelten weiter; die nächste Token-Erneuerung (stündlich) schreibt sie mit dem eigenen Schlüssel neu
  const parsed = sessionSchema.safeParse(unseal(token, secret, "sitzung") ?? unsealAlt(token, secret));
  return parsed.success && userAllowed(parsed.data.uid) ? parsed.data : null;
}

export async function writeSession(session: Session) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, seal(session, serverEnv().sessionSecret, "sitzung"), cookieOptions(YEAR));
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function writeOAuthState(s: OAuthState) {
  const jar = await cookies();
  jar.set(OAUTH_COOKIE, seal(s, serverEnv().sessionSecret, "oauth"), cookieOptions(600));
}

export async function takeOAuthState(): Promise<OAuthState | null> {
  const jar = await cookies();
  const s = unseal<OAuthState>(jar.get(OAUTH_COOKIE)?.value, serverEnv().sessionSecret, "oauth");
  jar.delete(OAUTH_COOKIE);
  return s;
}
