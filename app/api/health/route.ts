import { cacheHealth, REDIS_MISSING } from "@/lib/lyrics/cache";
import { json } from "@/lib/server/spotify-route";

export const dynamic = "force-dynamic";

/**
 * Betriebszustand des Servers (Debug-Panel, /debug, Überwachung): welcher Cache läuft und ob er antwortet.
 * Ohne Anmeldung lesbar, enthält aber nichts Geheimes (keine Adressen, keine Schlüssel).
 * Antwortet 503, wenn ein eingerichteter Redis nicht erreichbar ist.
 */
export async function GET() {
  const production = process.env.NODE_ENV === "production";
  const cache = await cacheHealth();
  const warnings: string[] = [];
  if (cache.backend === "speicher" && production) warnings.push(REDIS_MISSING);
  if (!cache.ok)
    warnings.push(`Redis nicht erreichbar: ${cache.error ?? "unbekannter Fehler"} – der Server arbeitet ohne Cache weiter`);
  const ok = cache.ok;
  return json({ ok, production, cache, warnings, at: Date.now() }, ok ? 200 : 503);
}
