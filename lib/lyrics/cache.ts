import { gunzipSync, gzipSync } from "node:zlib";

/** Ab dieser Größe (Bytes JSON) wird komprimiert gespeichert – Lyrics mit Wort-Timings ~30 KB → ~8 KB. */
export const COMPRESS_FROM = 1024;
const GZ = "gz:";

export function encodeValue(value: unknown): string {
  const json = JSON.stringify(value);
  return json.length >= COMPRESS_FROM ? GZ + gzipSync(json).toString("base64") : json;
}

export function decodeValue<T>(raw: string): T {
  return JSON.parse(raw.startsWith(GZ) ? gunzipSync(Buffer.from(raw.slice(GZ.length), "base64")).toString("utf8") : raw) as T;
}

/**
 * Cache für Lyrics: Upstash Redis (über REST, wenn konfiguriert), sonst im Speicher.
 * Vercel-Marketplace setzt KV_REST_API_URL/TOKEN bzw. UPSTASH_REDIS_REST_URL/TOKEN.
 */
export interface Cache {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  /** Zähler hochzählen (neuer Zähler läuft nach ttlSeconds ab); null, wenn der Cache nicht antwortet */
  incr?(key: string, ttlSeconds: number): Promise<number | null>;
  /** Erreichbarkeit prüfen (nur Redis; der Speicher-Cache ist immer da) */
  ping?(): Promise<void>;
}

export function memoryCache(max = 300): Cache {
  const m = new Map<string, { v: unknown; until: number }>();
  return {
    async get<T>(key: string) {
      const e = m.get(key);
      if (!e || e.until < Date.now()) return null;
      m.delete(key); // LRU: ans Ende
      m.set(key, e);
      return e.v as T;
    },
    async set(key, v, ttl) {
      m.set(key, { v, until: Date.now() + ttl * 1000 });
      while (m.size > max) m.delete(m.keys().next().value!);
    },
    async incr(key, ttl) {
      const e = m.get(key);
      const n = (e && e.until >= Date.now() && typeof e.v === "number" ? e.v : 0) + 1;
      m.set(key, { v: n, until: e && e.until >= Date.now() ? e.until : Date.now() + ttl * 1000 });
      return n;
    },
  };
}

/**
 * So lange darf ein Redis-Befehl dauern. Der Cache ist nur ein Beschleuniger: Hängt Upstash, gilt der Eintrag als
 * nicht vorhanden (bzw. das Schreiben als verworfen) – sonst hinge jede API-Route, die den Cache nutzt, mit.
 */
export const CACHE_TIMEOUT_MS = 1500;

export function upstashCache(url: string, token: string, fetchImpl: typeof fetch = fetch, timeoutMs = CACHE_TIMEOUT_MS): Cache {
  const cmd = async (args: unknown[]) => {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Redis ${res.status}`);
    return ((await res.json()) as { result: unknown }).result;
  };
  return {
    async get<T>(key: string) {
      const r = await cmd(["GET", key]).catch(() => null);
      if (typeof r !== "string") return null;
      try {
        return decodeValue<T>(r);
      } catch {
        return null; // beschädigter Eintrag → wie nicht vorhanden
      }
    },
    async set(key, value, ttl) {
      await cmd(["SET", key, encodeValue(value), "EX", ttl]).catch(() => undefined);
    },
    async incr(key, ttl) {
      const n = await cmd(["INCR", key]).catch(() => null);
      if (typeof n !== "number") return null;
      if (n === 1) await cmd(["EXPIRE", key, ttl]).catch(() => undefined);
      return n;
    },
    async ping() {
      const r = await cmd(["PING"]);
      if (r !== "PONG") throw new Error(`Redis antwortet unerwartet (${String(r).slice(0, 40)})`);
    },
  };
}

/** Zugangsdaten für Upstash (Vercel-Marketplace setzt KV_*, die Upstash-Konsole UPSTASH_*) */
export function redisConfig(env: Record<string, string | undefined> = process.env) {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

export type CacheBackend = "redis" | "speicher";
export const cacheBackend = (env: Record<string, string | undefined> = process.env): CacheBackend =>
  redisConfig(env) ? "redis" : "speicher";

/**
 * Upstash Redis ist in Produktion Pflicht: Ohne ihn leben Cache, Alexa-Stand, Einstellungen, Protokoll und
 * Song-Gedächtnis nur im Speicher einer einzelnen, kurzlebigen Server-Instanz (Vercel startet viele davon).
 */
export const REDIS_MISSING =
  "Kein Upstash Redis: Cache, Einstellungen, Alexa-Stand und Protokoll leben nur im Speicher einer Server-Instanz – " +
  "in Vercel unter Storage → Upstash for Redis verbinden (README, Abschnitt „Cache“)";

let shared: Cache | undefined;
export function getCache(): Cache {
  if (shared) return shared;
  const redis = redisConfig();
  if (!redis && process.env.NODE_ENV === "production" && process.env.VITEST === undefined)
    console.warn(`[cache] ${REDIS_MISSING}`);
  shared = redis ? upstashCache(redis.url, redis.token) : memoryCache();
  return shared;
}

export type CacheHealth = { backend: CacheBackend; ok: boolean; latencyMs?: number; error?: string };

/** Ist der Cache erreichbar? (Redis: PING mit Laufzeit; Speicher: immer, aber in Produktion nicht ausreichend) */
export async function cacheHealth(cache: Cache = getCache(), backend: CacheBackend = cacheBackend()): Promise<CacheHealth> {
  if (!cache.ping) return { backend, ok: true };
  const t0 = Date.now();
  try {
    await cache.ping();
    return { backend, ok: true, latencyMs: Date.now() - t0 };
  } catch (e) {
    const err = e as Error;
    return {
      backend,
      ok: false,
      latencyMs: Date.now() - t0,
      error: err.name === "TimeoutError" ? `keine Antwort in ${CACHE_TIMEOUT_MS} ms` : err.message,
    };
  }
}
