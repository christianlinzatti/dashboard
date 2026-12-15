import { cacheHealth, REDIS_MISSING } from "@/lib/lyrics/cache";
import { setupStatus } from "@/lib/setup/registry";
import { loginLocked } from "@/lib/server/env";
import { api } from "@/lib/api/contracts";
import { respond } from "@/lib/api/server";

export const dynamic = "force-dynamic";

/**
 * Betriebszustand des Servers (Debug-Panel, /debug, Überwachung): welcher Cache läuft und ob er antwortet, und je
 * Funktion der Einrichtungsstand aus dem Register (lib/setup/registry.ts) samt Abschnitt der Anleitung.
 * Ohne Anmeldung lesbar, enthält aber nichts Geheimes (keine Adressen, keine Schlüssel).
 * Antwortet 503, wenn ein eingerichteter Redis nicht erreichbar ist.
 */
export async function GET() {
  const production = process.env.NODE_ENV === "production";
  const cache = await cacheHealth();
  const warnings: string[] = [];
  if (cache.backend === "speicher" && production) warnings.push(REDIS_MISSING);
  if (loginLocked())
    warnings.push("ALLOWED_SPOTIFY_USERS fehlt – neue Anmeldungen sind gesperrt (sonst käme jedes Spotify-Konto herein)");
  if (!cache.ok)
    warnings.push(`Redis nicht erreichbar: ${cache.error ?? "unbekannter Fehler"} – der Server arbeitet ohne Cache weiter`);
  const ok = cache.ok;
  // Einrichtung je Funktion aus dem Register: nur „gesetzt/fehlt“ und Variablennamen, nie Werte
  const setup = setupStatus(process.env);
  for (const f of setup)
    if (f.state === "fehlt" && f.essential && f.id !== "cache")
      warnings.push(`${f.label}: ${f.missing.join(", ")} fehlt – ${f.without}`);
  return respond(api.health, { ok, production, cache, setup, warnings, at: Date.now() }, ok ? 200 : 503);
}
