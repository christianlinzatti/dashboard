import { z } from "zod";
import { sourceUrl } from "@/lib/setup/sources";
import { compactNumber, type TickerFact } from "./ticker";

type Http = (url: string, signal?: AbortSignal) => Promise<Response>;

const num = z.coerce.number().int().nonnegative();
const schema = z.object({ track: z.object({ listeners: num.optional(), playcount: num.optional() }) });

/**
 * „Charts“ für den Fakten-Ticker: wie beliebt der Song weltweit ist (Hörer und Plays auf Last.fm, ohne Benutzer).
 * Null, wenn Last.fm den Song nicht kennt oder er kaum gehört wird.
 */
export async function lastfmChartFacts(
  apiKey: string,
  q: { artist: string; title: string },
  http: Http,
  signal?: AbortSignal,
): Promise<TickerFact[] | null> {
  const res = await http(
    sourceUrl("lastfm", "/", {
      method: "track.getinfo",
      artist: q.artist,
      track: q.title,
      api_key: apiKey,
      format: "json",
      autocorrect: 1,
    }),
    signal,
  );
  if (!res.ok) throw new Error(`Last.fm ${res.status}`);
  const body: unknown = await res.json();
  if (body && typeof body === "object" && "error" in body) return null; // unbekannter Song
  const r = schema.safeParse(body);
  if (!r.success) return null;
  const { listeners = 0, playcount = 0 } = r.data.track;
  if (listeners < 1000) return null;
  return [{ kind: "charts", text: `${compactNumber(listeners)} Hörer und ${compactNumber(playcount)} Plays auf Last.fm` }];
}

const artistSchema = z.object({ artist: z.object({ stats: z.object({ listeners: num.optional() }).optional() }) });

/**
 * Hörerzahl eines Künstlers auf Last.fm (weltweit, alle Songs) – bestimmt die Größe der Bühne (lib/stage/groesse.ts).
 * Null, wenn Last.fm den Künstler nicht kennt.
 */
export async function lastfmArtistListeners(
  apiKey: string,
  artist: string,
  http: Http,
  signal?: AbortSignal,
): Promise<number | null> {
  const res = await http(
    sourceUrl("lastfm", "/", { method: "artist.getinfo", artist, api_key: apiKey, format: "json", autocorrect: 1 }),
    signal,
  );
  if (!res.ok) throw new Error(`Last.fm ${res.status}`);
  const body: unknown = await res.json();
  if (body && typeof body === "object" && "error" in body) return null;
  const r = artistSchema.safeParse(body);
  return r.success ? (r.data.artist.stats?.listeners ?? null) : null;
}

/** Titel vergleichbar machen: ohne Zusätze in Klammern und „- Remastered …“, klein, ohne Satzzeichen */
function songKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s*[([].*?[)\]]/g, "")
    .replace(/\s+-\s+.*$/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Platz des Songs in den Charts (lib/music/deezer.ts, `deezerChartTracks`) – null, wenn er nicht drinsteht. Künstler
 * und Titel müssen passen (Titel ohne Zusätze wie „(feat. …)“ oder „- Radio Edit“).
 */
export function chartRankOf(
  chart: ReadonlyArray<{ rank: number; title: string; artist: string }>,
  q: { artist: string; title: string },
): number | null {
  const title = songKey(q.title);
  const artist = songKey(q.artist);
  if (!title || !artist) return null;
  return chart.find((c) => songKey(c.title) === title && songKey(c.artist) === artist)?.rank ?? null;
}
