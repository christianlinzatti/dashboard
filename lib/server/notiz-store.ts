import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { notizenSchema, type RegieNotiz } from "@/lib/show/regie-notiz";

/** Regie-Notizen pro Spotify-Konto und Song (lib/show/regie-notiz.ts) */
export function createNotizStore(cache: Cache = getCache()) {
  const key = (uid: string, trackKey: string) => `notiz:v1:${uid}:${trackKey}`;
  return {
    async get(uid: string, trackKey: string): Promise<RegieNotiz[]> {
      const p = notizenSchema.safeParse(await cache.get<unknown>(key(uid, trackKey)));
      return p.success ? p.data : [];
    },
    async set(uid: string, trackKey: string, notizen: RegieNotiz[]) {
      await cache.set(key(uid, trackKey), notizen, CACHE_TTL.regieNotizen);
    },
  };
}

let shared: ReturnType<typeof createNotizStore> | undefined;
export const notizServerStore = () => (shared ??= createNotizStore());
