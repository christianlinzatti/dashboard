import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import { discogsSong, type DiscogsFrage, type DiscogsSong } from "./discogs";

export type DiscogsDienst = (q: DiscogsFrage) => Promise<DiscogsSong | null>;

/**
 * Discogs mit Gedächtnis: Fakten-Ticker (`/api/info`) und Besetzung der Band (`/api/show`) fragen nach demselben Song –
 * geladen wird einmal. Wirft bei Störungen (dann nicht gemerkt).
 */
export function createDiscogs(deps: { cache: Cache; token: string; fetch?: typeof fetch }): DiscogsDienst {
  const laufend = new Map<string, Promise<DiscogsSong | null>>();
  return function discogs(q) {
    // v2: mit Instrumenten
    const key = `discogs:v2:${[q.artist, q.album, q.title].map(normalizeLine).join("|")}`;
    let p = laufend.get(key);
    if (!p) {
      p = (async () => {
        const hit = await deps.cache.get<{ value: DiscogsSong | null }>(key);
        if (hit) return hit.value;
        const value = await discogsSong(q, deps.token, deps.fetch);
        await deps.cache.set(key, { value }, value ? CACHE_TTL.infoFound : CACHE_TTL.infoMissing);
        return value;
      })().finally(() => laufend.delete(key));
      laufend.set(key, p);
    }
    return p;
  };
}

let shared: DiscogsDienst | undefined;
/** Ohne DISCOGS_TOKEN: undefined */
export function discogsDienst(): DiscogsDienst | undefined {
  const token = process.env.DISCOGS_TOKEN;
  return token ? (shared ??= createDiscogs({ cache: getCache(), token })) : undefined;
}
