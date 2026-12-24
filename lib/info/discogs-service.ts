import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import { remixImTitel } from "@/lib/song-context/remix";
import { discogsRemixe, discogsSong, type DiscogsFrage, type DiscogsSong } from "./discogs";
import type { RemixCredit } from "./remix";

export type DiscogsDienst = (q: DiscogsFrage) => Promise<DiscogsSong | null>;
export type RemixDienst = (q: { title: string; artist: string }) => Promise<RemixCredit[]>;
type Deps = { cache: Cache; token: string; fetch?: typeof fetch };

/** Gemerkt je Schlüssel, gleichzeitige Fragen nach demselben laden einmal. Wirft bei Störungen (dann nicht gemerkt). */
function gemerkt<T>(cache: Cache, gefunden: (value: T) => boolean) {
  const laufend = new Map<string, Promise<T>>();
  return (key: string, lade: () => Promise<T>): Promise<T> => {
    let p = laufend.get(key);
    if (!p) {
      p = (async () => {
        const hit = await cache.get<{ value: T }>(key);
        if (hit) return hit.value;
        const value = await lade();
        await cache.set(key, { value }, gefunden(value) ? CACHE_TTL.infoFound : CACHE_TTL.infoMissing);
        return value;
      })().finally(() => laufend.delete(key));
      laufend.set(key, p);
    }
    return p;
  };
}

/** `normalizeLine` lässt Klammern weg – der Remix „(PNAU Remix)“ braucht trotzdem einen eigenen Eintrag */
const songSchluessel = (title: string) => [title, remixImTitel(title)?.zusatz ?? ""].map(normalizeLine).join("|");

/**
 * Discogs mit Gedächtnis: Fakten-Ticker (`/api/info`) und Besetzung der Band (`/api/show`) fragen nach demselben Song –
 * geladen wird einmal.
 */
export function createDiscogs(deps: Deps): DiscogsDienst {
  const merke = gemerkt<DiscogsSong | null>(deps.cache, (v) => v !== null);
  // v3: Remixe getrennt vom Original
  return (q) =>
    merke(`discogs:v3:${[q.artist, q.album].map(normalizeLine).join("|")}|${songSchluessel(q.title)}`, () =>
      discogsSong(q, deps.token, deps.fetch),
    );
}

/** Remixe eines Songs, mit Gedächtnis */
export function createRemixe(deps: Deps): RemixDienst {
  const merke = gemerkt<RemixCredit[]>(deps.cache, (v) => v.length > 0);
  return (q) =>
    merke(`discogs-remixe:v1:${normalizeLine(q.artist)}|${songSchluessel(q.title)}`, () =>
      discogsRemixe(q, deps.token, deps.fetch),
    );
}

let shared: DiscogsDienst | undefined;
/** Ohne DISCOGS_TOKEN: undefined */
export function discogsDienst(): DiscogsDienst | undefined {
  const token = process.env.DISCOGS_TOKEN;
  return token ? (shared ??= createDiscogs({ cache: getCache(), token })) : undefined;
}

let remixe: RemixDienst | undefined;
/** Ohne DISCOGS_TOKEN: undefined */
export function remixDienst(): RemixDienst | undefined {
  const token = process.env.DISCOGS_TOKEN;
  return token ? (remixe ??= createRemixe({ cache: getCache(), token })) : undefined;
}
