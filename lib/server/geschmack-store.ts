import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { geschmackSchema, leererGeschmack, lerne, type Bericht, type Geschmack } from "@/lib/show/geschmack";

/** Gelernter Geschmack pro Spotify-Konto (lib/show/geschmack.ts): nur Zähler, keine Songliste */
export function createGeschmackStore(cache: Cache = getCache()) {
  const key = (uid: string) => `geschmack:v1:${uid}`;
  const get = async (uid: string): Promise<Geschmack> => {
    const p = geschmackSchema.safeParse((await cache.get<unknown>(key(uid))) ?? {});
    return p.success ? p.data : leererGeschmack();
  };
  return {
    get,
    async lerne(uid: string, b: Bericht, now = Date.now()): Promise<Geschmack> {
      const neu = lerne(await get(uid), b, now);
      await cache.set(key(uid), neu, CACHE_TTL.geschmack);
      return neu;
    },
    async vergiss(uid: string): Promise<Geschmack> {
      await cache.set(key(uid), null, 1);
      return leererGeschmack();
    },
  };
}

let shared: ReturnType<typeof createGeschmackStore> | undefined;
export const geschmackServerStore = () => (shared ??= createGeschmackStore());
