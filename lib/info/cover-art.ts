import { z } from "zod";
import { normalizeLine } from "@/lib/lyrics/text";
import { sourceSignal, sourceUrl } from "@/lib/setup/sources";
import type { BookletBild } from "@/lib/song-context/schema";
import { besterAusschnitt, FOTO_AB, gleich, type Graubild } from "./ausschnitt";
import { baseTitle } from "./genius";
import { SourceBusyError } from "./http";

type Http = (url: string, signal?: AbortSignal) => Promise<Response>;
/** JPEG → verkleinertes Graubild (auf dem Server mit sharp, im Test von Hand) */
export type Verkleinern = (jpeg: ArrayBuffer) => Promise<Graubild>;

const groupsSchema = z.object({
  "release-groups": z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        "primary-type": z.string().nullish(),
        "artist-credit": z.array(z.object({ name: z.string(), artist: z.object({ name: z.string() }).optional() })).default([]),
      }),
    )
    .default([]),
});
const releasesSchema = z.object({
  releases: z
    .array(
      z.object({
        id: z.string(),
        "cover-art-archive": z.object({ count: z.number().default(0), darkened: z.boolean().default(false) }).optional(),
      }),
    )
    .default([]),
});
const indexSchema = z.object({
  images: z
    .array(
      z.object({
        types: z.array(z.string()).default([]),
        approved: z.boolean().default(true),
        thumbnails: z.record(z.string(), z.string()).default({}),
      }),
    )
    .default([]),
});

/** so viele Booklet-Seiten werden höchstens angesehen und so viele davon auf der Wand gezeigt */
const SEITEN_MAX = 30;
export const BOOKLET_MAX = 6;
/** ganz ausgeklappte Hefte: davon bliebe auf der Wand nur ein unscharfer Rest */
const BREIT_MAX = 3;
/** Ausgaben, die der Reihe nach probiert werden (die mit den meisten Bildern zuerst) */
const AUSGABEN = 2;

/** Das Archiv nennt ältere Bilder noch mit http:// */
const sicher = (url: string) => url.replace(/^http:/, "https:");

/** Pausen vor neuen Versuchen, wenn MusicBrainz ausgelastet ist (aus Rechenzentren oft) – hier eilt nichts */
const PAUSEN_MS = [2000, 4000, 8000];
type Deps = { http: Http; verkleinern: Verkleinern; sleep?: (ms: number) => Promise<unknown> };

async function musicbrainz<T>(deps: Deps, schema: z.ZodType<T>, path: string, query: Record<string, string>): Promise<T> {
  const url = sourceUrl("musicbrainz", path, { ...query, fmt: "json" });
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (let versuch = 0; ; versuch++) {
    try {
      const res = await deps.http(url, sourceSignal("musicbrainz"));
      if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
      const body: unknown = await res.json();
      if (body && typeof body === "object" && "error" in body) throw new SourceBusyError("MusicBrainz ausgelastet");
      return schema.parse(body);
    } catch (e) {
      const pause = PAUSEN_MS[versuch];
      if (!(e instanceof SourceBusyError) || pause === undefined) throw e;
      await sleep(pause);
    }
  }
}

/** „Falco 3 (40th Anniversary Edition)“ → „Falco 3“ */
const albumName = (album: string) => album.replace(/\s*[([].*?[)\]]/g, "").replace(/\s+-\s+.*$/, "") || album;

/** Ausgaben des Albums mit Bildern, die mit den meisten zuerst (MusicBrainz) */
async function ausgaben(q: { artist: string; album: string }, deps: Deps): Promise<string[]> {
  const ohne = (s: string) => s.replace(/["\\]/g, "");
  const album = albumName(q.album);
  const gruppen = await musicbrainz(deps, groupsSchema, "/release-group", {
    query: `artist:"${ohne(q.artist)}" AND releasegroup:"${ohne(album)}"`,
    limit: "10",
  });
  const passend = gruppen["release-groups"].filter(
    (g) =>
      baseTitle(g.title) === baseTitle(album) &&
      g["artist-credit"].some((a) => [a.name, a.artist?.name].some((n) => n && normalizeLine(n) === normalizeLine(q.artist))),
  );
  // heißt eine Single wie das Album, zählt das Album
  const gruppe = passend.find((g) => g["primary-type"] === "Album") ?? passend[0];
  if (!gruppe) return [];
  const { releases } = await musicbrainz(deps, releasesSchema, "/release", { "release-group": gruppe.id, limit: "100" });
  const bilder = (r: (typeof releases)[number]) => (r["cover-art-archive"]?.darkened ? 0 : (r["cover-art-archive"]?.count ?? 0));
  // ein einzelnes Bild ist immer das Cover
  return releases
    .filter((r) => bilder(r) > 1)
    .sort((a, b) => bilder(b) - bilder(a))
    .slice(0, AUSGABEN)
    .map((r) => r.id);
}

/**
 * Fotos aus dem Booklet eines Albums (Cover Art Archive): MusicBrainz nennt die Ausgaben, das Archiv ihre gescannten
 * Seiten. Textseiten fallen heraus, von gemischten Seiten bleibt der Ausschnitt mit dem Foto. Rückseiten, CDs und
 * Aufkleber zählen nicht (Barcode, Titelliste), das Cover zeigt das Dashboard ohnehin. Nichts gefunden: leere Liste;
 * wirft bei Störungen.
 */
export async function bookletBilder(q: { artist: string; album: string }, deps: Deps): Promise<BookletBild[]> {
  for (const id of await ausgaben(q, deps)) {
    const res = await deps.http(sourceUrl("coverArtArchive", `/release/${id}`), sourceSignal("coverArtArchive"));
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`Cover Art Archive ${res.status}`);
    const seiten = indexSchema
      .parse(await res.json())
      .images.filter((i) => i.approved && i.types.includes("Booklet") && !i.types.includes("Front"))
      .flatMap((i) => {
        const klein = i.thumbnails["250"] ?? i.thumbnails.small;
        const gross = i.thumbnails["1200"] ?? i.thumbnails["500"] ?? i.thumbnails.large;
        return klein && gross ? [{ klein: sicher(klein), gross: sicher(gross) }] : [];
      })
      .slice(0, SEITEN_MAX);
    const gemessen = await Promise.all(
      seiten.map(async (s, seite) => {
        // eine Seite, die nicht ankommt oder sich nicht lesen lässt, fehlt eben
        const grau = await deps
          .http(s.klein, sourceSignal("coverArtArchive"))
          .then(async (r) => (r.ok ? deps.verkleinern(await r.arrayBuffer()) : null))
          .catch(() => null);
        return grau ? [{ url: s.gross, seite, grau, ...besterAusschnitt(grau) }] : [];
      }),
    ).then((l) => l.flat());
    if (seiten.length && !gemessen.length) throw new Error("Cover Art Archive liefert keine Bilder");
    const fotos = gemessen
      .filter((b) => b.guete >= FOTO_AB && b.grau.breite / b.grau.hoehe <= BREIT_MAX)
      .filter((b, i, l) => !l.slice(0, i).some((a) => gleich(a.grau, b.grau)))
      .sort((a, b) => b.guete - a.guete)
      .slice(0, BOOKLET_MAX)
      // auf der Wand in der Reihenfolge des Hefts
      .sort((a, b) => a.seite - b.seite);
    if (fotos.length) return fotos.map(({ url, ausschnitt }) => ({ url, ausschnitt }));
  }
  return [];
}
