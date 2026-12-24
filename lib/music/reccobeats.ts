import { z } from "zod";
import type { Klang } from "@/lib/song-context/charakter";
import { sourceUrl } from "@/lib/setup/sources";

type Http = (url: string, init?: RequestInit) => Promise<Response>;

const anteil = z.number().min(0).max(1);
const schema = z.object({
  content: z.array(
    z.object({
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
  if (!/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc)) return { bpm: null, klang: null };
  const res = await http(sourceUrl("reccobeats", "/audio-features", { ids: isrc }), { signal });
  if (!res.ok) throw new Error(`ReccoBeats ${res.status}`);
  const { content } = schema.parse(await res.json());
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
