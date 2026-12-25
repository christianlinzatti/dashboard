import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

/** Wofür ein Siegel gilt – je Zweck ein eigener Schlüssel, ein Gäste-Link lässt sich so nie als Sitzung öffnen */
export type SiegelZweck = "sitzung" | "gast" | "oauth";

function pruefeGeheimnis(secret: string) {
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET fehlt oder ist kürzer als 32 Zeichen");
}

/** Schlüssel je Zweck, aus dem einen SESSION_SECRET abgeleitet (HKDF-SHA-256) */
function key(secret: string, zweck: SiegelZweck) {
  pruefeGeheimnis(secret);
  return Buffer.from(hkdfSync("sha256", secret, "", `sonic-stage/siegel/v1/${zweck}`, 32));
}

/** AES-256-GCM: verschlüsselt + authentifiziert (Manipulation wird erkannt). */
export function seal(data: unknown, secret: string, zweck: SiegelZweck): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret, zweck), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function unseal<T>(token: string | undefined, secret: string, zweck: SiegelZweck): T | null {
  return oeffne<T>(token, () => key(secret, zweck));
}

/**
 * Siegel von vor der Trennung (bis Dezember 2026 ein gemeinsamer Schlüssel für alles). Nur für die Sitzung, damit
 * angemeldete Geräte angemeldet bleiben – neu geschrieben wird nur noch mit eigenem Schlüssel. Den Inhalt prüfen:
 * auch alte Gäste-Links lassen sich hiermit öffnen.
 */
export function unsealAlt<T>(token: string | undefined, secret: string): T | null {
  return oeffne<T>(token, () => {
    pruefeGeheimnis(secret);
    return createHash("sha256").update(secret).digest();
  });
}

function oeffne<T>(token: string | undefined, schluessel: () => Buffer): T | null {
  if (!token) return null;
  try {
    const [iv, tag, body] = token.split(".").map((p) => Buffer.from(p, "base64url"));
    // volle 16 Byte Prüfsumme verlangen: Node nimmt sonst auch gekürzte (ab 4 Byte) an, das erleichtert Fälschungen
    if (!iv || iv.length !== 12 || !tag || tag.length !== 16 || !body) return null;
    const decipher = createDecipheriv("aes-256-gcm", schluessel(), iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** PKCE: zufälliger Verifier + S256-Challenge. */
export function pkcePair() {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function randomState() {
  return randomBytes(16).toString("base64url");
}
