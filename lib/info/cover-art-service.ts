import "server-only";
import sharp from "sharp";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { normalizeLine } from "@/lib/lyrics/text";
import type { BookletBild } from "@/lib/song-context/schema";
import { SPALTEN } from "./ausschnitt";
import { bookletBilder, type Verkleinern } from "./cover-art";
import { createPoliteFetch } from "./http";

export const verkleinern: Verkleinern = async (jpeg) => {
  const bild = sharp(Buffer.from(jpeg), { limitInputPixels: 4_000_000 });
  const { width, height } = await bild.metadata();
  const hoehe = Math.min(64, Math.max(4, Math.round((SPALTEN * height) / width)));
  const { data, info } = await bild
    .resize(SPALTEN, hoehe, { fit: "fill" })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, breite: info.width, hoehe: info.height };
};

/** Booklet-Fotos je Album mit Gedächtnis: alle Songs eines Albums teilen sich einen Eintrag. Wirft bei Störungen. */
export function createBooklet(deps: { cache: Cache; verkleinern: Verkleinern; fetch?: typeof fetch }) {
  const http = createPoliteFetch({
    // MusicBrainz: höchstens eine Anfrage je Sekunde
    minIntervalMs: { "musicbrainz.org": 1100, "coverartarchive.org": 60 },
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  });
  return async function booklet(q: { artist: string; album: string }): Promise<BookletBild[]> {
    const key = `booklet:v1:${[q.artist, q.album].map(normalizeLine).join("|")}`;
    const hit = await deps.cache.get<{ bilder: BookletBild[] }>(key);
    if (hit) return hit.bilder;
    const bilder = await bookletBilder(q, { http, verkleinern: deps.verkleinern });
    await deps.cache.set(key, { bilder }, bilder.length ? CACHE_TTL.infoFound : CACHE_TTL.infoMissing);
    return bilder;
  };
}

let shared: ReturnType<typeof createBooklet> | undefined;
export const bookletFor = (q: { artist: string; album: string }) =>
  (shared ??= createBooklet({ cache: getCache(), verkleinern }))(q);
