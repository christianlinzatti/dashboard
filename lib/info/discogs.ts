import { z } from "zod";
import { normalizeLine } from "@/lib/lyrics/text";
import { sourceSignal, sourceUrl } from "@/lib/setup/sources";
import { ausCredits, zusammen, type Instrument } from "@/lib/song-context/instrumente";
import { baseTitle, names } from "./genius";
import type { TickerFact } from "./ticker";

type Http = (url: string, init?: RequestInit) => Promise<Response>;

const credit = z.object({ name: z.string(), role: z.string().default(""), tracks: z.string().default("") });
const track = z.object({
  position: z.string().default(""),
  title: z.string().default(""),
  extraartists: z.array(credit).default([]),
});
const searchSchema = z.object({
  results: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      master_id: z.number().nullish(),
      community: z.object({ have: z.number().default(0) }).nullish(),
    }),
  ),
});
const releaseSchema = z.object({
  tracklist: z.array(track.extend({ sub_tracks: z.array(track).default([]) })).default([]),
  extraartists: z.array(credit).default([]),
  companies: z.array(z.object({ name: z.string(), entity_type_name: z.string().default("") })).default([]),
});
const versionsSchema = z.object({ pagination: z.object({ items: z.number() }) });

type Release = z.infer<typeof releaseSchema>;
type Credit = { name: string; role: string };

/** so viele Ausgaben eines Albums werden verglichen: jede nennt andere Mitwirkende */
const AUSGABEN = 3;
/** erst ab so vielen Ausgaben ist die Zahl eine Erwähnung wert */
const VIELE_AUSGABEN = 20;

/** „Adele (3)“ → „Adele“: Discogs nummeriert gleichnamige Künstler */
const ohneNummer = (name: string) => name.replace(/\s+\(\d+\)$/, "").replace(/\*$/, "");

/** Steht die Position („B2“) in einer Angabe wie „A1 to B2, B4“? Die Reihenfolge kommt aus der Titelliste. */
export function giltFuer(angabe: string, position: string, alle: readonly string[]): boolean {
  const i = alle.indexOf(position);
  return angabe.split(/[,;]/).some((teil) => {
    const [von, bis] = teil.trim().split(/\s+to\s+/i);
    if (!bis) return von === position;
    const a = alle.indexOf(von!);
    const b = alle.indexOf(bis);
    return i >= 0 && a >= 0 && a <= i && i <= b;
  });
}

/** „Drums, Percussion [Shaker, Bells]“ → einzelne Rollen; Hilfsarbeiten zählen nicht */
const rollen = (c: { name: string; role: string }): Credit[] =>
  c.role
    .split(/,(?![^[]*\])/)
    .filter((r) => !/additional|assist|sampl/i.test(r))
    .map((r) => ({ name: ohneNummer(c.name), role: r.replace(/\[.*?\]/g, "").trim() }));

/** Mitwirkende eines Songs auf einer Ausgabe: beim Song genannt oder für das ganze Album; null = Song nicht drauf */
export function mitwirkende(r: Release, title: string): { song: Credit[]; album: Credit[] } | null {
  const tracks = r.tracklist.flatMap((t) => [t, ...t.sub_tracks]);
  const t = tracks.find((x) => baseTitle(x.title) === baseTitle(title));
  if (!t) return null;
  const alle = tracks.map((x) => x.position).filter(Boolean);
  const teil = r.extraartists.filter((c) => c.tracks && giltFuer(c.tracks, t.position, alle));
  return {
    song: [...t.extraartists, ...teil].flatMap(rollen),
    album: r.extraartists.filter((c) => !c.tracks).flatMap(rollen),
  };
}

/** Instrumente der Credits auf Deutsch – die Reihenfolge entscheidet, wer zuerst genannt wird */
const INSTRUMENTE: ReadonlyArray<readonly [RegExp, string]> = [
  [/^((grand|upright|electric) )?piano$/i, "Klavier"],
  [/^((electric|acoustic|lead|rhythm|slide|classical) )?guitar$/i, "Gitarre"],
  [/^((electric|acoustic|double|upright) )?bass( guitar)?$/i, "Bass"],
  [/^drums?$/i, "Schlagzeug"],
  [/^((tenor|alto|baritone|soprano) )?saxophone$/i, "Saxofon"],
  [/^trumpet$/i, "Trompete"],
  [/^trombone$/i, "Posaune"],
  [/^accordion$/i, "Akkordeon"],
  [/^violin$/i, "Geige"],
  [/^cello$/i, "Cello"],
  [/^harp$/i, "Harfe"],
  [/^harmonica$/i, "Mundharmonika"],
  [/^flute$/i, "Flöte"],
  [/^banjo$/i, "Banjo"],
  [/^ukulele$/i, "Ukulele"],
  [/^pedal steel guitar$/i, "Pedal-Steel-Gitarre"],
  [/organ$/i, "Orgel"],
  [/^keyboards?$/i, "Keyboard"],
  [/^synth(esizer)?$/i, "Synthesizer"],
  [/^(percussion|congas|bongos)$/i, "Percussion"],
];

/**
 * Instrumente für die Band auf der Bühne. Nennt eine Ausgabe Musiker beim Song, zählen sie und wer dort ohne
 * Einschränkung für alle Titel steht. Sonst die Band der ersten Ausgabe, die überhaupt eine nennt.
 */
export function instrumenteAus(ausgaben: ReadonlyArray<{ song: Credit[]; album: Credit[] }>): Instrument[] {
  const von = (l: Credit[]) => ausCredits(l.map((c) => c.role));
  const genau = ausgaben.filter((a) => von(a.song).length);
  if (genau.length) return zusammen(...genau.map((a) => von([...a.song, ...a.album])));
  return ausgaben.map((a) => von(a.album)).find((l) => l.length) ?? [];
}

/** „Es spielen Dan Wilson (Klavier) und Jesse Harris (Gitarre)“ – je Instrument und je Person einmal */
function musiker(credits: Credit[], own: string[]): string | null {
  const wer: string[] = [];
  const genannt = new Set(own.map(normalizeLine));
  for (const [re, instrument] of INSTRUMENTE) {
    const c = credits.find((x) => re.test(x.role) && !genannt.has(normalizeLine(x.name)));
    if (!c) continue;
    genannt.add(normalizeLine(c.name));
    wer.push(`${c.name} (${instrument})`);
  }
  const text = names(
    wer.map((name) => ({ name })),
    3,
    [],
  );
  return text && `${wer.length > 1 ? "Es spielen" : "Es spielt"} ${text}`;
}

const einmal = (credits: Credit[], role: RegExp) => [
  ...new Map(credits.filter((c) => role.test(c.role)).map((c) => [normalizeLine(c.name), { name: c.name }])).values(),
];
const PRODUZENT = /^(co-)?producer$/i;
const AUTOR = /^(written-by|music by|lyrics by|composed by|songwriter|words by)$/i;

export type DiscogsFrage = { title: string; artist: string; artists?: string[]; album: string };
export type DiscogsSong = { facts: TickerFact[]; instrumente: Instrument[] };

/**
 * Fakten und Instrumente von Discogs: wer den Song produziert, geschrieben und eingespielt hat, wo das Album entstand, wie viele Ausgaben
 * es gibt. Gesucht wird über das Album (die Suche nach dem Titel findet vor allem Mitschnitte und Sampler). Verglichen
 * werden die Ausgaben, die am häufigsten gesammelt werden: sie sind am besten gepflegt. Genutzt werden nur frei
 * verwendbare Angaben (CC0) – keine Bilder, keine Marktpreise, keine Sammlerzahlen in der Anzeige.
 */
export async function discogsSong(q: DiscogsFrage, token: string, http: Http = fetch): Promise<DiscogsSong | null> {
  const get = async <T>(schema: z.ZodType<T>, path: string, query: Record<string, string> = {}): Promise<T> => {
    const res = await http(sourceUrl("discogs", path, query), {
      headers: { Authorization: `Discogs token=${token}`, "User-Agent": "music-dashboard/1.0" },
      signal: sourceSignal("discogs"),
    });
    if (!res.ok) throw new Error(`Discogs ${res.status}`);
    return schema.parse(await res.json());
  };
  const album = q.album.replace(/\s*[([].*?[)\]]/g, "").replace(/\s+-\s+.*$/, "") || q.album;
  const { results } = await get(searchSchema, "/database/search", {
    type: "release",
    artist: q.artist,
    release_title: album,
    per_page: "100",
  });
  const treffer = results
    .filter((r) => {
      const [wer = "", ...was] = r.title.split(" - ");
      return normalizeLine(ohneNummer(wer)) === normalizeLine(q.artist) && baseTitle(was.join(" - ")) === baseTitle(album);
    })
    .sort((a, b) => (b.community?.have ?? 0) - (a.community?.have ?? 0))
    .slice(0, AUSGABEN);
  if (!treffer.length) return null;
  const master = treffer.find((r) => r.master_id)?.master_id;
  const [releases, ausgaben] = await Promise.all([
    Promise.all(treffer.map((r) => get(releaseSchema, `/releases/${r.id}`))),
    master ? get(versionsSchema, `/masters/${master}/versions`, { per_page: "1" }).then((v) => v.pagination.items) : 0,
  ]);
  const passend = releases.flatMap((r) => {
    const m = mitwirkende(r, q.title);
    return m ? [{ ...m, studios: r.companies.filter((c) => c.entity_type_name === "Recorded At") }] : [];
  });
  if (!passend.length) return null;

  const own = q.artists ?? [q.artist];
  const facts: TickerFact[] = [];
  // Angaben zum Song selbst gehen vor denen zum ganzen Album
  const listen = [...passend.map((p) => p.song), ...passend.map((p) => p.album)];
  const erste = (role: RegExp) => listen.map((l) => einmal(l, role)).find((l) => l.length) ?? [];
  const prod = names(erste(PRODUZENT), 2, []);
  if (prod) facts.push({ kind: "songwriting", text: `Produziert von ${prod}` });
  const autoren = erste(AUTOR);
  const andere = names(autoren, 3, own);
  const selbst = autoren.some((a) => own.some((o) => normalizeLine(o) === normalizeLine(a.name)));
  if (andere) facts.push({ kind: "songwriting", text: `${selbst ? "Mitgeschrieben" : "Geschrieben"} von ${andere}` });
  // wer nur für das ganze Album genannt ist, spielt nicht unbedingt in diesem Song
  const spielt = passend.map((p) => musiker(p.song, own)).find(Boolean);
  if (spielt) facts.push({ kind: "songwriting", text: spielt });
  const studios = passend.map((p) => p.studios).find((s) => s.length) ?? [];
  const wo = names(
    [...new Set(studios.map((s) => ohneNummer(s.name)))].map((name) => ({ name })),
    2,
    [],
  );
  if (wo) facts.push({ kind: "trivia", text: `Album aufgenommen in: ${wo}` });
  if (ausgaben >= VIELE_AUSGABEN)
    facts.push({ kind: "trivia", text: `Album in ${ausgaben.toLocaleString("de-AT")} Ausgaben erschienen` });
  return { facts: facts.map((f) => ({ ...f, text: f.text.slice(0, 300) })), instrumente: instrumenteAus(passend) };
}
