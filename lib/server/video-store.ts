import "server-only";
import { randomBytes } from "node:crypto";
import { memoryCache, upstashCache, type Cache } from "@/lib/lyrics/cache";
import { MAX_TEILE, TEIL_BYTES } from "@/lib/video/grenzen";
import { PHOTO_ID, PHOTO_TTL_S } from "./photo-store";

/**
 * Kurzvideos vom Höhepunkt: wie die Erinnerungsfotos 24 h unter einer nicht erratbaren Adresse, aber in Teilen – ein
 * Eintrag bei Upstash darf höchstens 1 MB groß sein. Abrufbar erst, wenn der letzte Teil da ist.
 */
export const VIDEO_ID = PHOTO_ID;
/** höchstens so viele Videos je Konto und Stunde (gezählt im Store, über alle Serverless-Instanzen) */
export const VIDEO_HOURLY_MAX = 10;

type Kopf = { uid: string; teile: number; fertig: boolean };
const kopfKey = (id: string) => `kurzvideo:${id}`;
const teilKey = (id: string, nr: number) => `kurzvideo:${id}:${nr}`;

/** MP4 erkennen: die Datei beginnt mit dem Block „ftyp“ – nur Videos, keine beliebigen Dateien */
export const isMp4 = (b: Uint8Array) => b.length > 8 && String.fromCharCode(b[4]!, b[5]!, b[6]!, b[7]!) === "ftyp";

export function createVideoStore(cache: Cache) {
  return {
    async allowUpload(uid: string, now = Date.now()): Promise<boolean> {
      if (!cache.incr) return true;
      const n = await cache.incr(`kurzvideo-stunde:${uid}:${Math.floor(now / 3_600_000)}`, 3700);
      return n === null || n <= VIDEO_HOURLY_MAX;
    },
    /** Teil ablegen; der erste (ohne `id`) legt das Video an. Null: nicht das eigene, schon fertig oder unpassend */
    async put(uid: string, bytes: Uint8Array, nr: number, teile: number, id?: string): Promise<string | null> {
      if (!(teile >= 1 && teile <= MAX_TEILE && nr >= 0 && nr < teile) || bytes.length > TEIL_BYTES) return null;
      if ((nr === 0) !== (id === undefined)) return null;
      const video = id ?? randomBytes(16).toString("base64url");
      if (id !== undefined) {
        const kopf = VIDEO_ID.test(id) ? await cache.get<Kopf>(kopfKey(id)) : null;
        if (!kopf || kopf.uid !== uid || kopf.fertig || kopf.teile !== teile) return null;
      }
      await cache.set(teilKey(video, nr), Buffer.from(bytes).toString("base64"), PHOTO_TTL_S);
      if (nr === 0 || nr === teile - 1)
        await cache.set(kopfKey(video), { uid, teile, fertig: nr === teile - 1 } satisfies Kopf, PHOTO_TTL_S);
      return video;
    },
    async get(id: string): Promise<Buffer | null> {
      if (!VIDEO_ID.test(id)) return null;
      const kopf = await cache.get<Kopf>(kopfKey(id));
      if (!kopf?.fertig) return null;
      const teile = await Promise.all(Array.from({ length: kopf.teile }, (_, i) => cache.get<string>(teilKey(id, i))));
      // fehlt ein Teil, ist das Video unbrauchbar – dann lieber „nicht mehr da“ als ein kaputtes
      return teile.every((t) => typeof t === "string") ? Buffer.concat(teile.map((t) => Buffer.from(t!, "base64"))) : null;
    },
  };
}

let shared: ReturnType<typeof createVideoStore> | undefined;
export function videoSpeicher() {
  if (shared) return shared;
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  shared = createVideoStore(url && token ? upstashCache(url, token, fetch, 8000) : memoryCache(40));
  return shared;
}
