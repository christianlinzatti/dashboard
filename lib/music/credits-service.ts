import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { HOECHSTENS_MS, mitGeduld, type Schlaf } from "@/lib/info/geduld";
import { createPoliteFetch } from "@/lib/info/http";
import { recordingCredits } from "@/lib/info/musicbrainz";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { ausCredits, type Instrument } from "@/lib/song-context/instrumente";

type Http = (url: string, signal?: AbortSignal) => Promise<Response>;

export function createCreditsService(deps: { cache: Cache; http: Http; sleep?: Schlaf }) {
  const laufend = new Map<string, Promise<Instrument[] | null>>();

  async function laden(isrc: string): Promise<Instrument[] | null> {
    const key = `credits:v1:${isrc}`;
    const hit = await deps.cache.get<{ instrumente: Instrument[] }>(key);
    if (hit) return hit.instrumente;
    const signal = AbortSignal.timeout(HOECHSTENS_MS);
    // ausgelastet oder nicht erreichbar: nicht merken, beim nächsten Abspielen neu versuchen (wirft)
    return mitGeduld(
      async () => {
        const instrumente = ausCredits(await recordingCredits(isrc, deps.http, signal));
        await deps.cache.set(key, { instrumente }, instrumente.length ? CACHE_TTL.creditsFound : CACHE_TTL.creditsMissing);
        return instrumente;
      },
      signal,
      deps.sleep,
    );
  }

  /** Instrumente der Aufnahme; null, wenn die Quelle nicht antwortet. Wirft nie; dieselbe Aufnahme lädt nur einmal. */
  return function creditsFor(isrc: string): Promise<Instrument[] | null> {
    let p = laufend.get(isrc);
    if (!p) {
      p = laden(isrc)
        .catch((e: Error) => {
          console.warn("Credits (MusicBrainz) fehlgeschlagen:", e.message);
          return null;
        })
        .finally(() => laufend.delete(isrc));
      laufend.set(isrc, p);
    }
    return p;
  };
}

let shared: ReturnType<typeof createCreditsService> | undefined;
export function creditsFor(isrc: string) {
  shared ??= createCreditsService({
    cache: getCache(),
    http: createPoliteFetch({ minIntervalMs: { "musicbrainz.org": 1100 } }),
  });
  return shared(isrc);
}
