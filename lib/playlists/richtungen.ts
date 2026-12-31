import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { createPoliteFetch } from "@/lib/info/http";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { deezerArtistByName, deezerRelated, deezerWerke } from "@/lib/music/deezer";
import { mapLimited } from "@/lib/net/parallel";
import { kuenstlerKennung as kennung, richtungAus, type Richtung } from "./richtung";

type Http = (url: string, init?: RequestInit) => Promise<Response>;

const KEY = "playlists:richtungen:v1";
/** so viele Künstler bleiben gemerkt (ein gemeinsamer Eintrag: Upstash zählt jeden Befehl) */
const HOECHSTENS = 4000;
const PARALLEL = 6;
/** danach antwortet der Server mit dem, was er weiß; die Seite fragt noch einmal */
const FRIST_MS = 12_000;

const gleich = (a: string, b: string) => kennung(a) === kennung(b);

export function createRichtungen(deps: { cache: Cache; http: Http; fristMs?: number }) {
  async function eine(name: string, signal: AbortSignal): Promise<Richtung | null> {
    const kuenstler = await deezerArtistByName(name, gleich, deps.http, signal);
    if (!kuenstler) return null;
    const werke = await deezerWerke(kuenstler.id, deps.http, signal);
    const r = richtungAus(werke);
    if (r !== "nachfrage") return r;
    const verwandt = (await deezerRelated(kuenstler.id, 20, deps.http, signal)).map((v) => v.name);
    const genauer = richtungAus(werke, verwandt);
    return genauer === "nachfrage" ? null : genauer;
  }

  /**
   * Richtungen vieler Künstler, einmal gefundene bleiben gemerkt. Wofür Zeit oder Kontingent nicht reichen, zählt `offen` –
   * es wird nicht gemerkt und beim nächsten Mal nachgeholt.
   */
  return async function richtungen(namen: readonly string[]) {
    const bekannt = new Map(Object.entries((await deps.cache.get<Record<string, Richtung | null>>(KEY)) ?? {}));
    const fehlend = new Map(namen.map((n) => [kennung(n), n] as const).filter(([k]) => !bekannt.has(k)));
    const neu = new Map<string, Richtung | null>();
    if (fehlend.size) {
      const signal = AbortSignal.timeout(deps.fristMs ?? FRIST_MS);
      let stoerung = false;
      await mapLimited([...fehlend], PARALLEL, async ([k, name]) => {
        if (stoerung || signal.aborted) return;
        try {
          neu.set(k, await eine(name, signal));
        } catch {
          stoerung = true;
        }
      });
      if (neu.size) {
        // inzwischen kann ein anderes Gerät geplant haben: seine Funde behalten
        const stand = { ...(await deps.cache.get<Record<string, Richtung | null>>(KEY)), ...Object.fromEntries(neu) };
        const eintraege = Object.entries(stand).slice(-HOECHSTENS);
        await deps.cache.set(KEY, Object.fromEntries(eintraege), CACHE_TTL.playlistKlang);
      }
    }
    return {
      von: (name: string): Richtung | null => neu.get(kennung(name)) ?? bekannt.get(kennung(name)) ?? null,
      /** nachgeschlagen (auch ohne Ergebnis)? */
      bekannt: (name: string) => neu.has(kennung(name)) || bekannt.has(kennung(name)),
      offen: fehlend.size - neu.size,
    };
  };
}

/** Deezer erlaubt 50 Abfragen in 5 Sekunden */
export function deezerRichtungen() {
  const hoeflich = createPoliteFetch({ minIntervalMs: { "api.deezer.com": 115 } });
  return createRichtungen({ cache: getCache(), http: (url, init) => hoeflich(url, init?.signal ?? undefined) });
}
