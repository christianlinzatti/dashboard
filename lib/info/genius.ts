import { z } from "zod";
import { normalizeLine } from "@/lib/lyrics/text";
import { sourceUrl } from "@/lib/setup/sources";
import type { Original } from "./original-schema";
import { compactNumber, type TickerFact } from "./ticker";

type Http = (url: string, init?: RequestInit) => Promise<Response>;
const same = (a: string, b: string) => normalizeLine(a) === normalizeLine(b);
/** Titel ohne Zusätze wie „(feat. …)“, „- Remastered 2011“ */
export const baseTitle = (t: string) => normalizeLine(t.replace(/\s*[([].*?[)\]]/g, "").replace(/\s+-\s+.*$/, ""));

const person = z.object({ name: z.string() });
const searchSchema = z.object({
  response: z.object({
    hits: z.array(
      z.object({
        type: z.string(),
        result: z.object({ id: z.number(), title: z.string(), url: z.string(), primary_artist: person }),
      }),
    ),
  }),
});
const songSchema = z.object({
  response: z.object({
    song: z.object({
      url: z.string(),
      /** „About“-Text (text_format=plain) */
      description: z.object({ plain: z.string().optional() }).partial().nullish(),
      stats: z.object({ pageviews: z.number().optional() }).partial().nullish(),
      producer_artists: z.array(person).default([]),
      writer_artists: z.array(person).default([]),
      song_relationships: z
        .array(
          z.object({ relationship_type: z.string(), songs: z.array(z.object({ title: z.string(), primary_artist: person })) }),
        )
        .default([]),
    }),
  }),
});

/** `trivia`: alle Fakten als Text (ältere Stände); `facts`: dieselben mit Kategorie für den Ticker-Filter */
export type GeniusTrivia = { trivia: string[]; facts: TickerFact[]; url: string; original?: Original };

/** erster Satz eines „About“-Textes, höchstens 200 Zeichen (ohne Platzhalter „?“) */
export function aboutSentence(text: string | undefined): string | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t || t === "?") return null;
  const m = t.match(/^(.{20,200}?[.!?])(\s|$)/);
  const s = m ? m[1]! : t.slice(0, 200);
  return s.length < 20 ? null : s.length === 200 && !m ? `${s.slice(0, 197)}…` : s;
}

/** „A, B und C“, darüber hinaus „u. a.“ */
export const names = (list: Array<{ name: string }>, max: number, exclude: string[]) => {
  const ex = exclude.map(normalizeLine);
  const own = list.map((p) => p.name).filter((n) => !ex.includes(normalizeLine(n)));
  if (!own.length) return null;
  const shown = own.slice(0, max);
  return own.length > max
    ? `${shown.join(", ")} u. a.`
    : shown.length > 1
      ? `${shown.slice(0, -1).join(", ")} und ${shown.at(-1)}`
      : shown[0]!;
};

/**
 * Trivia von Genius (API mit Zugangstoken): Hintergrund („About“), Produzenten, Songwriter, Samples, Aufrufe – jeweils
 * mit Kategorie für den Ticker-Filter.
 * Genius liefert über die API keine Songtexte – nur Metadaten.
 */
export async function geniusTrivia(
  q: { title: string; artist: string; artists?: string[] },
  token: string,
  http: Http = fetch,
  signal?: AbortSignal,
): Promise<GeniusTrivia | null> {
  const headers = { Authorization: `Bearer ${token}` };
  const s = await http(sourceUrl("genius", "/search", { q: `${q.title} ${q.artist}` }), {
    headers,
    signal,
  });
  if (!s.ok) throw new Error(`Genius ${s.status}`);
  const hit = searchSchema
    .parse(await s.json())
    .response.hits.find(
      (h) =>
        h.type === "song" && same(h.result.primary_artist.name, q.artist) && baseTitle(h.result.title) === baseTitle(q.title),
    );
  if (!hit) return null;
  const r = await http(sourceUrl("genius", `/songs/${hit.result.id}`, { text_format: "plain" }), { headers, signal });
  if (!r.ok) throw new Error(`Genius ${r.status}`);
  const song = songSchema.parse(await r.json()).response.song;
  const own = q.artists ?? [q.artist];
  const facts: TickerFact[] = [];
  const add = (kind: TickerFact["kind"], text: string) => facts.push({ kind, text });
  const about = aboutSentence(song.description?.plain);
  if (about) add("trivia", about);
  const prod = names(song.producer_artists, 2, []);
  if (prod) add("songwriting", `Produziert von ${prod}`);
  const writers = names(song.writer_artists, 3, own);
  if (writers) add("songwriting", `Mitgeschrieben von ${writers}`);
  const rel = (type: string) => song.song_relationships.find((x) => x.relationship_type === type)?.songs ?? [];
  const sample = rel("samples")[0] ?? rel("interpolates")[0];
  if (sample)
    add("samples", `${rel("samples").length ? "Sampelt" : "Zitiert"} „${sample.title}“ von ${sample.primary_artist.name}`);
  const sampledIn = rel("sampled_in").length;
  if (sampledIn)
    add("samples", sampledIn === 1 ? "Wurde in einem anderen Song gesampelt" : `Wurde in ${sampledIn} Songs gesampelt`);
  const covers = rel("cover_of")[0];
  if (covers) add("samples", `Coverversion von „${covers.title}“ (${covers.primary_artist.name})`);
  const views = song.stats?.pageviews;
  if (views && views >= 1000) add("charts", `${compactNumber(views)} Aufrufe auf Genius`);
  // nur ein eindeutiges Original: Mashups und Medleys nennen mehrere, eigene Neuaufnahmen den Künstler selbst
  const cover = rel("cover_of").length === 1 && !own.some((n) => same(n, covers!.primary_artist.name)) ? covers : undefined;
  const original: Original | undefined = cover && {
    kuenstler: cover.primary_artist.name.slice(0, 200),
    ...(baseTitle(cover.title) !== baseTitle(q.title) && { titel: cover.title.slice(0, 200) }),
  };
  return { trivia: facts.map((f) => f.text), facts, url: song.url, ...(original?.kuenstler && { original }) };
}
