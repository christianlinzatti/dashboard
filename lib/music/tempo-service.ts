import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import type { Klang } from "@/lib/song-context/charakter";
import { deezerBpm } from "./deezer";
import { ohneDoppelzaehlung, reccoBeats, type ReccoWerte } from "./reccobeats";

export type Tempo = { bpm: number | null; source: "deezer" | "reccobeats"; klang?: Klang };

export function createTempoService(deps: { cache: Cache; fetch?: typeof fetch }) {
  async function deezer(isrc: string, durationMs?: number): Promise<number | null> {
    const key = `tempo:v1:${isrc}`;
    const hit = await deps.cache.get<{ bpm: number | null }>(key);
    if (hit) return hit.bpm;
    const bpm = await deezerBpm(isrc, durationMs, deps.fetch, AbortSignal.timeout(4000));
    await deps.cache.set(key, { bpm }, bpm ? CACHE_TTL.tempoFound : CACHE_TTL.tempoMissing);
    return bpm;
  }

  async function recco(isrc: string): Promise<ReccoWerte> {
    const key = `reccobeats:v1:${isrc}`;
    const hit = await deps.cache.get<ReccoWerte>(key);
    if (hit) return hit;
    const werte = await reccoBeats(isrc, deps.fetch, AbortSignal.timeout(4000));
    await deps.cache.set(key, werte, werte.bpm || werte.klang ? CACHE_TTL.tempoFound : CACHE_TTL.tempoMissing);
    return werte;
  }

  /**
   * Tempo-Startwert und Klang je ISRC, beide Quellen gleichzeitig (gecacht; „unbekannt“ kürzer, Fehler gar nicht). Das
   * Tempo kommt von Deezer, sonst von ReccoBeats: Deezer kennt es bei gut der Hälfte der Songs nicht. Ein Ausfall zählt
   * nur, wenn die andere Quelle nichts weiß.
   */
  return async function tempoFor(isrc: string, durationMs?: number): Promise<Tempo> {
    const [dz, rb] = await Promise.allSettled([deezer(isrc, durationMs), recco(isrc)]);
    const von = dz.status === "fulfilled" ? dz.value : null;
    const { bpm: ersatz, klang } = rb.status === "fulfilled" ? rb.value : { bpm: null, klang: null };
    const bpm = von ?? ersatz;
    if (!bpm && !klang) for (const r of [dz, rb]) if (r.status === "rejected") throw r.reason;
    return {
      bpm: bpm && ohneDoppelzaehlung(bpm, klang),
      source: von || !ersatz ? "deezer" : "reccobeats",
      ...(klang ? { klang } : {}),
    };
  };
}

let shared: ReturnType<typeof createTempoService> | undefined;
export function tempoFor(isrc: string, durationMs?: number) {
  shared ??= createTempoService({ cache: getCache() });
  return shared(isrc, durationMs);
}
