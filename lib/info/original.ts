import { z } from "zod";
import { sourceUrl } from "@/lib/setup/sources";
import { baseTitle } from "./genius";
import { SourceBusyError } from "./http";
import { type Original, originalSchema } from "./original-schema";

/** eine Abfrage bei MusicBrainz als JSON; null = nicht gefunden */
export type MbAbfrage = (url: string) => Promise<unknown>;

/** Antwort von MusicBrainz lesen: Überlast kommt teils als Status 200 mit Fehlertext */
export async function mbJson(res: Response): Promise<unknown> {
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
  const body: unknown = await res.json();
  if (body && typeof body === "object" && "error" in body) throw new SourceBusyError(String(body.error));
  return body;
}

const nennung = z.object({
  name: z.string(),
  joinphrase: z.string().nullish(),
  artist: z.object({ id: z.string(), name: z.string() }),
});
const datum = z.string().nullish();
const aufnahme = z.object({
  title: z.string(),
  "artist-credit": z.array(nennung).default([]),
  "first-release-date": datum,
});
type Aufnahme = z.infer<typeof aufnahme>;

const isrcSchema = z.object({
  recordings: z
    .array(
      aufnahme.extend({
        relations: z
          .array(
            z.object({
              type: z.string(),
              attributes: z.array(z.string()).default([]),
              work: z.object({ id: z.string() }).optional(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});
const werkSchema = z.object({
  title: z.string(),
  relations: z
    .array(
      z.object({
        type: z.string(),
        attributes: z.array(z.string()).default([]),
        begin: datum,
        recording: aufnahme.optional(),
        artist: z.object({ id: z.string(), name: z.string() }).optional(),
      }),
    )
    .default([]),
});
const sucheSchema = z.object({ recordings: z.array(aufnahme).default([]) });

/** Platzhalter von MusicBrainz: [unknown], [traditional], Various Artists */
const platzhalter = (a: { id: string; name: string }) =>
  a.name.startsWith("[") || a.id === "89ad4ac3-39f7-470e-963a-56509c546377";
const jahrAus = (d: string | null | undefined) => {
  const j = Number(/^\d{4}/.exec(d ?? "")?.[0]);
  return j >= 1800 ? j : undefined;
};
const nennungText = (r: Aufnahme) => r["artist-credit"].map((a) => a.name + (a.joinphrase ?? "")).join("");
const haeufigster = (l: readonly string[]) => {
  const n = new Map<string, number>();
  for (const x of l) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
};

type Kandidat = { id: string; name: string; anzahl: number; frueh: string | null; jahr?: number };

/** Künstler, die das Werk gespielt haben, ohne dass MusicBrainz es „Cover“ nennt (ohne `ausser`) */
function kandidaten(werk: z.infer<typeof werkSchema>, ausser: ReadonlySet<string>): Kandidat[] {
  const gruppen = new Map<string, { namen: string[]; daten: string[] }>();
  for (const r of werk.relations) {
    const erster = r.recording?.["artist-credit"][0]?.artist;
    if (!r.recording || !erster || r.attributes.includes("cover") || platzhalter(erster)) continue;
    if (r.recording["artist-credit"].some((a) => ausser.has(a.artist.id))) continue;
    const g = gruppen.get(erster.id) ?? { namen: [], daten: [] };
    g.namen.push(nennungText(r.recording));
    g.daten.push(...[r.recording["first-release-date"], r.begin].filter((d) => !!jahrAus(d)).map((d) => d!));
    gruppen.set(erster.id, g);
  }
  return [...gruppen].map(([id, g]) => ({
    id,
    name: haeufigster(g.namen),
    anzahl: g.namen.length,
    frueh: g.daten.sort()[0] ?? null,
  }));
}

/**
 * Original einer Coverversion über MusicBrainz: Aufnahme (ISRC) → Werk → wer es ohne die Kennzeichnung „Cover“ gespielt
 * hat. Die Kennzeichnung fehlt bei manchen Covern; darum zählen nur der Früheste und der mit den meisten Aufnahmen, und
 * das Erscheinungsjahr entscheidet. Lieber keine Angabe als eine falsche: Volkslieder, Medleys und Unklares geben null.
 */
export async function originalAusMusicBrainz(isrc: string, frage: MbAbfrage): Promise<Original | null> {
  const a = isrcSchema.parse(
    (await frage(sourceUrl("musicbrainz", `/isrc/${isrc}`, { inc: "artist-credits+work-rels", fmt: "json" }))) ?? {},
  );
  const gespielt = a.recordings.flatMap((r) => r.relations.filter((x) => x.type === "performance" && x.work));
  const werke = new Set(gespielt.map((x) => x.work!.id));
  if (werke.size !== 1 || !gespielt.every((x) => x.attributes.includes("cover"))) return null;

  const w = await frage(
    sourceUrl("musicbrainz", `/work/${[...werke][0]!}`, { inc: "recording-rels+artist-credits+artist-rels", fmt: "json" }),
  );
  if (!w) return null;
  const werk = werkSchema.parse(w);
  const autoren = werk.relations.flatMap((r) => (r.artist ? [r.artist] : []));
  if (autoren.some(platzhalter)) return null;
  const selbst = new Set(a.recordings.flatMap((r) => r["artist-credit"].map((x) => x.artist.id)));
  const alle = kandidaten(werk, selbst);
  if (!alle.length) return null;
  const frueh = alle.filter((k) => k.frueh).sort((x, y) => (x.frueh! < y.frueh! ? -1 : 1))[0];
  const viele = alle.reduce((x, y) => (y.anzahl > x.anzahl ? y : x));
  const wahl = [...new Set([frueh ?? viele, viele])];
  for (const k of wahl) {
    // nur offizielle Ausgaben: Hunderte Konzertmitschnitte verdrängten sonst die erste aus den 100 Treffern
    const s = sucheSchema.parse(
      (await frage(
        sourceUrl("musicbrainz", "/recording", {
          query: `arid:${k.id} AND recording:"${werk.title.replace(/["\\]/g, " ")}" AND status:official`,
          limit: "100",
          fmt: "json",
        }),
      )) ?? {},
    );
    const jahre = s.recordings
      .filter((r) => baseTitle(r.title) === baseTitle(werk.title))
      .flatMap((r) => jahrAus(r["first-release-date"]) ?? []);
    if (jahre.length) k.jahr = Math.min(...jahre);
  }
  // zwei Anwärter: beide Jahre müssen bekannt sein, das frühere gewinnt; im selben Jahr die früheste Aufnahme
  if (wahl.length > 1 && wahl.some((k) => k.jahr === undefined)) return null;
  const k = wahl.reduce((x, y) => (y.jahr! < x.jahr! ? y : x));
  const eigene = a.recordings.flatMap((r) => jahrAus(r["first-release-date"]) ?? []);
  if (k.jahr && eigene.length && k.jahr > Math.min(...eigene)) return null;
  // eine einzelne Aufnahme kann ein nicht gekennzeichnetes Cover sein – außer, der Künstler hat das Lied geschrieben
  if (k.anzahl < 2 && !autoren.some((x) => x.id === k.id)) return null;
  const titel = a.recordings.some((r) => baseTitle(r.title) === baseTitle(werk.title)) ? undefined : werk.title;
  return originalSchema.parse({
    kuenstler: k.name.slice(0, 200),
    ...(k.jahr ? { jahr: k.jahr } : {}),
    ...(titel ? { titel: titel.slice(0, 200) } : {}),
  });
}
