import { z } from "zod";
import type { Klang } from "@/lib/song-context/charakter";
import { sourceUrl } from "@/lib/setup/sources";

type Http = (url: string, init?: RequestInit) => Promise<Response>;

const anteil = z.number().min(0).max(1);
const schema = z.object({
  content: z.array(
    z.object({
      isrc: z.string().nullish(),
      /** Adresse der Aufnahme bei Spotify (…/track/<id>) */
      href: z.string().nullish(),
      tempo: z.number().nullish(),
      energy: anteil.nullish(),
      acousticness: anteil.nullish(),
      valence: anteil.nullish(),
    }),
  ),
});

export type ReccoWerte = { bpm: number | null; klang: Klang | null };

const mitte = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
const rund = (v: number) => Math.round(v * 100) / 100;

/**
 * Tempo und Klang eines Songs von ReccoBeats (offen, ohne Schlüssel) über die ISRC – Werte, die Spotify neuen Apps nicht
 * mehr gibt. Zu einer ISRC gehören oft viele Veröffentlichungen mit leicht anderen Messungen (Bohemian Rhapsody: 71 und
 * 144 BPM): es zählt die mittlere. Unbekannter Song: beides null.
 */
export async function reccoBeats(isrc: string, http: Http = fetch, signal?: AbortSignal): Promise<ReccoWerte> {
  if (!ISRC_FORM.test(isrc)) return { bpm: null, klang: null };
  return werteAus(await abfragen([isrc], http, signal));
}

const ISRC_FORM = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;
const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
/** so viele Songs beantwortet ReccoBeats höchstens je Anfrage (41 → Fehler 400) */
export const RECCO_JE_ANFRAGE = 40;

/**
 * Tempo und Klang für viele Songs (Playlist „als Konzert“), je 40 in einer Anfrage. Kennungen sind Spotify-IDs (genau
 * eine Aufnahme) oder ISRCs; unbekannte fehlen in der Antwort. Fällt eine Anfrage aus, fehlen nur ihre Songs.
 */
export async function reccoBeatsViele(
  ids: readonly string[],
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<Map<string, ReccoWerte>> {
  const gueltig = [...new Set(ids)].filter((id) => ISRC_FORM.test(id) || SPOTIFY_ID.test(id));
  const teile = Array.from({ length: Math.ceil(gueltig.length / RECCO_JE_ANFRAGE) }, (_, i) =>
    gueltig.slice(i * RECCO_JE_ANFRAGE, (i + 1) * RECCO_JE_ANFRAGE),
  );
  const out = new Map<string, ReccoWerte>();
  const antworten = await Promise.allSettled(teile.map((t) => abfragen(t, http, signal)));
  if (teile.length && antworten.every((a) => a.status === "rejected")) throw (antworten[0] as PromiseRejectedResult).reason;
  antworten.forEach((a, i) => {
    if (a.status === "rejected") return;
    for (const id of teile[i]!) {
      const passend = a.value.filter((c) => c.isrc === id || c.href?.endsWith(`/${id}`));
      if (passend.length) out.set(id, werteAus(passend));
    }
  });
  return out;
}

type Aufnahme = z.infer<typeof schema>["content"][number];

async function abfragen(ids: readonly string[], http: Http, signal?: AbortSignal): Promise<Aufnahme[]> {
  const res = await http(sourceUrl("reccobeats", "/audio-features", { ids: ids.join(",") }), { signal });
  if (!res.ok) throw new Error(`ReccoBeats ${res.status}`);
  return schema.parse(await res.json()).content;
}

function werteAus(content: readonly Aufnahme[]): ReccoWerte {
  const tempi = content.flatMap((c) => (c.tempo && c.tempo >= 50 && c.tempo <= 220 ? [c.tempo] : []));
  const klaenge = content.flatMap(({ energy, acousticness, valence }) =>
    energy != null && acousticness != null && valence != null ? [{ energy, acousticness, valence }] : [],
  );
  return {
    bpm: tempi.length ? Math.round(mitte(tempi) * 10) / 10 : null,
    klang: klaenge.length
      ? {
          energie: rund(mitte(klaenge.map((k) => k.energy))),
          akustisch: rund(mitte(klaenge.map((k) => k.acousticness))),
          heiter: rund(mitte(klaenge.map((k) => k.valence))),
        }
      : null,
  };
}

/** ab hier gilt das Tempo eines leisen, akustischen Songs als doppelt gezählt */
const DOPPELT_AB = 130;

/**
 * Leise, akustische Songs zählen beide Quellen gern doppelt („Someone Like You“: 135 statt 67, „Don't Know Why“: 177
 * statt 88) – die Crew tanzte die Ballade sonst im Laufschritt.
 */
export function ohneDoppelzaehlung(bpm: number, klang: Klang | null): number {
  const leise = klang && klang.energie < 0.5 && klang.akustisch > 0.5;
  return leise && bpm >= DOPPELT_AB ? Math.round(bpm * 5) / 10 : bpm;
}
