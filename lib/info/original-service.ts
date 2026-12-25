import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { HOECHSTENS_MS, mitGeduld, type Schlaf } from "./geduld";
import { createPoliteFetch } from "./http";
import { mbJson, originalAusMusicBrainz } from "./original";
import type { Original } from "./original-schema";

type Http = (url: string, signal?: AbortSignal) => Promise<Response>;

/** Original je Aufnahme mit Gedächtnis; dieselbe Aufnahme lädt nur einmal. Wirft, wenn MusicBrainz nicht antwortet. */
export function createOriginal(deps: { cache: Cache; http: Http; sleep?: Schlaf }) {
  const laufend = new Map<string, Promise<Original | null>>();

  async function laden(isrc: string): Promise<Original | null> {
    const key = `original:v1:${isrc}`;
    const hit = await deps.cache.get<{ original: Original | null }>(key);
    if (hit) return hit.original;
    const signal = AbortSignal.timeout(HOECHSTENS_MS);
    const original = await originalAusMusicBrainz(isrc, (url) =>
      mitGeduld(async () => mbJson(await deps.http(url, signal)), signal, deps.sleep),
    );
    await deps.cache.set(key, { original }, original ? CACHE_TTL.creditsFound : CACHE_TTL.creditsMissing);
    return original;
  }

  return function originalFor(isrc: string): Promise<Original | null> {
    let p = laufend.get(isrc);
    if (!p) {
      p = laden(isrc).finally(() => laufend.delete(isrc));
      laufend.set(isrc, p);
    }
    return p;
  };
}

let shared: ReturnType<typeof createOriginal> | undefined;
export const originalFor = (isrc: string) =>
  (shared ??= createOriginal({
    cache: getCache(),
    http: createPoliteFetch({ minIntervalMs: { "musicbrainz.org": 1100 } }),
  }))(isrc);
