import type { Cache } from "@/lib/lyrics/cache";

/**
 * Höchstens so viele KI-Aufrufe (Regie-Brief, Übersetzung) am Tag, über alle Konten. Normal ist ein Aufruf je neuem
 * Song und Zweck, die Antworten werden gecacht – das Budget fängt nur Ausreißer ab (Schleifen, fremde Track-Schlüssel).
 */
export const AI_DAILY_LIMIT = 400;

/** Zähler je UTC-Tag; läuft nach zwei Tagen von selbst ab */
export const aiBudgetKey = (now: number) => `ki-budget:v1:${new Date(now).toISOString().slice(0, 10)}`;

/**
 * Einen KI-Aufruf vom Tagesbudget abziehen; false, wenn es aufgebraucht ist. Antwortet der Cache nicht, geht der Aufruf
 * durch (der Cache ist nur ein Beschleuniger). Ohne Redis zählt jede Serverless-Instanz für sich.
 */
export async function takeAiBudget(cache: Cache, now = Date.now(), limit = AI_DAILY_LIMIT): Promise<boolean> {
  const key = aiBudgetKey(now);
  let used: number | null;
  if (cache.incr) used = await cache.incr(key, 2 * 86_400);
  else {
    used = ((await cache.get<number>(key)) ?? 0) + 1;
    await cache.set(key, used, 2 * 86_400);
  }
  return used === null || used <= limit;
}

export const AI_BUDGET_ERROR = `KI-Tagesbudget (${AI_DAILY_LIMIT} Aufrufe) aufgebraucht – morgen wieder`;
