import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { createPoliteFetch } from "@/lib/info/http";
import { recordingCredits } from "@/lib/info/musicbrainz";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { ausCredits, type Instrument } from "@/lib/song-context/instrumente";

type Http = (url: string, signal?: AbortSignal) => Promise<Response>;

/** Pausen zwischen den Versuchen: MusicBrainz ist für Rechenzentren oft minutenlang „busy“ */
const PAUSEN_MS = [2000, 4000, 8000, 12_000];
/** danach ist Schluss (die Route darf 60 s laufen) */
const HOECHSTENS_MS = 45_000;

export function createCreditsService(deps: { cache: Cache; http: Http; sleep?: (ms: number) => Promise<void> }) {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const laufend = new Map<string, Promise<Instrument[] | null>>();

  async function laden(isrc: string): Promise<Instrument[] | null> {
    const key = `credits:v1:${isrc}`;
    const hit = await deps.cache.get<{ instrumente: Instrument[] }>(key);
    if (hit) return hit.instrumente;
    const signal = AbortSignal.timeout(HOECHSTENS_MS);
    for (let i = 0; ; i++) {
      try {
        const instrumente = ausCredits(await recordingCredits(isrc, deps.http, signal));
        await deps.cache.set(key, { instrumente }, instrumente.length ? CACHE_TTL.creditsFound : CACHE_TTL.creditsMissing);
        return instrumente;
      } catch (e) {
        // ausgelastet oder nicht erreichbar: nicht merken, beim nächsten Abspielen neu versuchen
        if (i >= PAUSEN_MS.length || signal.aborted) {
          console.warn("Credits (MusicBrainz) fehlgeschlagen:", (e as Error).message);
          return null;
        }
        await sleep(PAUSEN_MS[i]!);
      }
    }
  }

  /** Instrumente der Aufnahme; null, wenn die Quelle nicht antwortet. Wirft nie; dieselbe Aufnahme lädt nur einmal. */
  return function creditsFor(isrc: string): Promise<Instrument[] | null> {
    let p = laufend.get(isrc);
    if (!p) {
      p = laden(isrc)
        .catch((e: Error) => {
          console.warn("Credits fehlgeschlagen:", e.message);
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
