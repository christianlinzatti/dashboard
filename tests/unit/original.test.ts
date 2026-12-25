import { afterEach, describe, expect, it, vi } from "vitest";
import { originalSource, originalUrl } from "@/components/info/useOriginalLoader";
import { planChoreography } from "@/lib/dance/plan";
import { mitOriginal, tickerFacts } from "@/lib/info/display";
import { geniusTrivia } from "@/lib/info/genius";
import { createOriginal } from "@/lib/info/original-service";
import { mbJson, originalAusMusicBrainz } from "@/lib/info/original";
import { originalText } from "@/lib/info/original-schema";
import { memoryCache } from "@/lib/lyrics/cache";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { wandTafelAt } from "@/lib/stage/albumabend";
import { WARM_WHITE } from "@/lib/stage/head-motion";
import type { LightFrame } from "@/lib/stage/lights";
import { ORIGINAL_BARS, originalFenster, originalTafelAt, verneigungAt, withOriginal } from "@/lib/stage/original";
import { TITEL_BARS } from "@/lib/stage/tafel";

const ISRC = "GBCEJ0300082";
const wer = (id: string, name = id) => [{ name, joinphrase: "", artist: { id, name } }];
type Auf = { von: string; cover?: boolean; begin?: string };

/** MusicBrainz im Kleinen: Aufnahme von „ich“, Aufnahmen des Werks, Erscheinungsjahre je Künstler */
function mb(o: {
  auf: Auf[];
  jahre: Record<string, string[]>;
  attribute?: string[];
  autoren?: string[];
  titel?: string;
  eigenes?: string;
  werke?: number;
}) {
  const urls: string[] = [];
  const frage = async (url: string) => {
    urls.push(decodeURIComponent(url).replace(/\+/g, " "));
    if (url.includes("/isrc/"))
      return {
        recordings: [
          {
            title: "Lied",
            "artist-credit": wer("ich"),
            "first-release-date": o.eigenes ?? "1981",
            relations: Array.from({ length: o.werke ?? 1 }, (_, i) => ({
              type: "performance",
              attributes: o.attribute ?? ["cover"],
              work: { id: `w${i}` },
            })),
          },
        ],
      };
    if (url.includes("/work/"))
      return {
        title: o.titel ?? "Lied",
        relations: [
          ...(o.autoren ?? ["Autor"]).map((a) => ({ type: "writer", artist: { id: a, name: a } })),
          ...o.auf.map((a) => ({
            type: "performance",
            attributes: a.cover ? ["cover"] : [],
            begin: a.begin ?? null,
            recording: { title: "Lied", "artist-credit": wer(a.von) },
          })),
        ],
      };
    const id = /arid:(\S+)/.exec(urls.at(-1)!)![1]!;
    return {
      recordings: (o.jahre[id] ?? []).map((d) => ({
        title: o.titel ?? "Lied",
        "artist-credit": wer(id),
        "first-release-date": d,
      })),
    };
  };
  return { frage, urls };
}
const suche = (o: Parameters<typeof mb>[0]) => originalAusMusicBrainz(ISRC, mb(o).frage);
const zweimal = (von: string, begin?: string): Auf[] => [{ von, begin }, { von }];

describe("Original einer Coverversion (MusicBrainz)", () => {
  it("nennt, wer das Werk ohne Kennzeichnung „Cover“ gespielt hat, mit dem Jahr der ersten Ausgabe", async () => {
    const m = mb({
      auf: [...zweimal("Gloria", "1965"), { von: "ich" }, { von: "ich" }, { von: "ich" }, { von: "X", cover: true }],
      jahre: { Gloria: ["1976", "1965-05-01"] },
    });
    expect(await originalAusMusicBrainz(ISRC, m.frage)).toEqual({ kuenstler: "Gloria", jahr: 1965 });
    expect(m.urls).toHaveLength(3);
    // ohne diesen Filter verdrängen Konzertmitschnitte die erste Ausgabe
    expect(m.urls[2]).toContain("status:official");
  });

  it("zwei Anwärter: das frühere Erscheinungsjahr entscheidet, ein unbekanntes heißt schweigen", async () => {
    const auf = [...zweimal("Familie", "1984"), ...zweimal("Prinz"), { von: "Prinz" }];
    expect(await suche({ auf, jahre: { Familie: ["1985"], Prinz: ["1993"] }, eigenes: "1990" })).toMatchObject({
      kuenstler: "Familie",
    });
    expect(await suche({ auf, jahre: { Familie: ["1985"], Prinz: ["1980"] }, eigenes: "1990" })).toMatchObject({
      kuenstler: "Prinz",
      jahr: 1980,
    });
    expect(await suche({ auf, jahre: { Familie: ["1985"] }, eigenes: "1990" })).toBeNull();
  });

  it("lieber keine Angabe als eine falsche", async () => {
    const gut = { auf: zweimal("A"), jahre: { A: ["1970"] } };
    expect(await suche(gut)).not.toBeNull();
    // kein Cover, Medley, Volkslied, Platzhalter, jünger als die eigene Aufnahme, nur eine einzelne Aufnahme
    expect(await suche({ ...gut, attribute: ["live"] })).toBeNull();
    expect(await suche({ ...gut, werke: 2 })).toBeNull();
    expect(await suche({ ...gut, autoren: ["[traditional]"] })).toBeNull();
    expect(await suche({ ...gut, auf: zweimal("[unknown]") })).toBeNull();
    expect(await suche({ ...gut, jahre: { A: ["1999"] } })).toBeNull();
    expect(await suche({ ...gut, auf: [{ von: "A" }] })).toBeNull();
    expect(await suche({ ...gut, auf: [{ von: "A" }], autoren: ["A"] })).toMatchObject({ kuenstler: "A" });
    expect(await originalAusMusicBrainz(ISRC, async () => null)).toBeNull();
  });

  it("nennt den Titel nur, wenn das Original anders heißt", async () => {
    const o = { auf: zweimal("A"), jahre: { A: ["1970"] } };
    expect(await suche({ ...o, titel: "Song" })).toEqual({ kuenstler: "A", jahr: 1970, titel: "Song" });
    expect(originalText({ kuenstler: "A", jahr: 1970, titel: "Song" })).toBe("Coverversion – im Original von A: „Song“ (1970)");
  });

  it("merkt sich das Ergebnis, wartet bei Überlast und merkt sich Störungen nicht", async () => {
    const m = mb({ auf: zweimal("A"), jahre: { A: ["1970"] } });
    let belegt = 2;
    const http = vi.fn(async (url: string) =>
      Response.json(belegt-- > 0 ? { error: "The MusicBrainz web server is currently busy." } : await m.frage(url)),
    );
    const cache = memoryCache();
    const dienst = createOriginal({ cache, http, sleep: async () => {} });
    const [a, b] = await Promise.all([dienst(ISRC), dienst(ISRC)]);
    expect(a).toEqual({ kuenstler: "A", jahr: 1970 });
    expect(b).toEqual(a);
    expect(http).toHaveBeenCalledTimes(5);
    await dienst(ISRC);
    expect(http).toHaveBeenCalledTimes(5);

    const leer = memoryCache();
    const aus = createOriginal({ cache: leer, http: async () => new Response("", { status: 503 }), sleep: async () => {} });
    await expect(aus(ISRC)).rejects.toThrow("503");
    expect(await leer.get(`original:v1:${ISRC}`)).toBeNull();
    expect(await mbJson(new Response("", { status: 404 }))).toBeNull();
  });
});

describe("Original laut Genius", () => {
  const genius = (songs: Array<{ title: string; von: string }>) =>
    geniusTrivia({ title: "Lied", artist: "Ich" }, "T", async (url) =>
      Response.json({
        response: url.includes("/search")
          ? { hits: [{ type: "song", result: { id: 1, title: "Lied", url: "u", primary_artist: { name: "Ich" } } }] }
          : {
              song: {
                url: "u",
                song_relationships: [
                  {
                    relationship_type: "cover_of",
                    songs: songs.map((s) => ({ title: s.title, primary_artist: { name: s.von } })),
                  },
                ],
              },
            },
      }),
    ).then((g) => g!.original);

  it("nur bei genau einem fremden Original", async () => {
    expect(await genius([{ title: "Lied", von: "A" }])).toEqual({ kuenstler: "A" });
    expect(await genius([{ title: "Song", von: "A" }])).toEqual({ kuenstler: "A", titel: "Song" });
    expect(await genius([{ title: "Lied", von: "ICH" }])).toBeUndefined();
    expect(
      await genius([
        { title: "Lied", von: "A" },
        { title: "Lied", von: "B" },
      ]),
    ).toBeUndefined();
    expect(await genius([])).toBeUndefined();
  });
});

const neonlicht = fixtures.neonlicht!;
const c = planChoreography(neonlicht, 120);
const einsatz = c.vorspann?.einsatzMs ?? 0;
const mit = (abMs = 0, jahr = 1965): SongStatic => ({ ...neonlicht, original: { kuenstler: "Gloria Jones", jahr, abMs } });

describe("Lader", () => {
  const zustand = { positionMs: 5000 } as Parameters<typeof originalSource.apply>[2];
  it("MusicBrainz geht vor Genius; bei Überlast springt Genius ein, sonst wird später gefragt", () => {
    const g: SongStatic = {
      ...neonlicht,
      info: { artists: {}, photos: [], song: { trivia: [], original: { kuenstler: "Genius" } } },
    };
    expect(originalSource.apply({ original: { kuenstler: "MB", jahr: 1970 } }, g, zustand)).toMatchObject({
      provider: "musicbrainz",
      patch: { original: { kuenstler: "MB", jahr: 1970, abMs: 5000 } },
    });
    expect(originalSource.apply({ original: null, gestoert: true }, g, zustand)).toMatchObject({
      provider: "genius",
      patch: { original: { kuenstler: "Genius" } },
    });
    const leer = { ...neonlicht, info: undefined };
    expect(originalSource.apply({ original: null, gestoert: true }, leer, zustand)).toMatchObject({ retry: "auffrischen" });
    expect(originalSource.apply({ original: null }, leer, zustand)).toEqual({ state: "missing", provider: "musicbrainz" });
  });

  it("fragt nur mit gültigem Aufnahme-Code", () => {
    const code = (isrc?: string) => ({ ...neonlicht, track: { ...neonlicht.track, isrc } });
    expect(originalUrl(code(ISRC.toLowerCase()))).toBe(`/api/original?isrc=${ISRC}`);
    expect(originalUrl(code())).toBeNull();
    expect(originalSource.needed(code("kaputt"))).toBe(false);
  });
});

describe("Tafel „Im Original von …“", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("steht nach dem Songtitel vier Takte lang, ohne Coverversion nie", () => {
    const f = originalFenster(c, mit())!;
    expect(f.vonMs).toBeGreaterThan(einsatz + TITEL_BARS * c.barMs);
    expect(f.bisMs - f.vonMs).toBe(ORIGINAL_BARS * c.barMs);
    expect(wandTafelAt(c, mit(), f.vonMs + c.barMs)).toMatchObject({
      kind: "original",
      sub: "IM ORIGINAL VON",
      text: "GLORIA JONES",
      fuss: "1965",
      amount: 1,
    });
    expect(originalTafelAt(c, mit(), f.vonMs - 1)).toBeNull();
    expect(originalTafelAt(c, mit(), f.bisMs)).toBeNull();
    expect(wandTafelAt(c, neonlicht, f.vonMs + c.barMs)?.kind).not.toBe("original");
  });

  it("kommt die Angabe später, wartet die Tafel auf die nächste Eins; zu spät bleibt sie weg", () => {
    const f = originalFenster(c, mit(40_300))!;
    expect(f.vonMs).toBeGreaterThanOrEqual(40_300);
    expect(f.vonMs - 40_300).toBeLessThan(c.barMs);
    const takte = (f.vonMs - einsatz) / c.barMs;
    expect(Math.abs(takte - Math.round(takte))).toBeLessThan(1e-6);
    expect(originalFenster(c, mit(c.durationMs * 0.6))).toBeNull();
  });

  it("?original= zeigt sie in Demos", () => {
    vi.stubGlobal("window", { location: { search: "?original=Die%20Ersten|1984|Altes%20Lied" } });
    const f = originalFenster(c, neonlicht)!;
    expect(originalTafelAt(c, neonlicht, f.vonMs + c.barMs)).toMatchObject({ text: "DIE ERSTEN", fuss: "„Altes Lied“ · 1984" });
  });

  it("Licht wie zur Zeit des Originals, nur solange die Tafel steht", () => {
    const lf = {
      heads: Array.from({ length: 4 }, () => ({ color: "#0000ff" })),
      signal: { base: "#0000ff", accent: "#0000ff" },
    } as unknown as LightFrame;
    const f = originalFenster(c, mit())!;
    const mitte = f.vonMs + 2 * c.barMs;
    const alt = withOriginal(lf, f, c, mitte);
    expect(alt.heads[0]!.color).not.toBe("#0000ff");
    expect(alt.heads[0]!.color).toBe(alt.heads[1]!.color);
    expect(alt.heads[0]!.color).not.toBe(WARM_WHITE);
    // Neon: zwei Farben im Wechsel; seit den Neunzigern bleibt das Licht, wie es ist
    const neon = withOriginal(lf, originalFenster(c, mit(0, 1984)), c, mitte);
    expect(neon.heads[0]!.color).not.toBe(neon.heads[1]!.color);
    expect(withOriginal(lf, originalFenster(c, mit(0, 2006)), c, mitte)).toBe(lf);
    expect(withOriginal(lf, f, c, f.vonMs)).toBe(lf);
    expect(withOriginal(lf, f, c, f.bisMs + 1)).toBe(lf);
    expect(withOriginal(lf, null, c, mitte)).toBe(lf);
  });

  it("die Band verneigt sich einmal, während die Tafel steht", () => {
    const f = originalFenster(c, mit())!;
    const bei = (bars: number) => verneigungAt(f.vonMs, c, f.vonMs + bars * c.barMs, 0.5);
    expect(bei(0.9)).toBe(0);
    expect(bei(1.6)).toBe(1);
    expect(bei(2.3)).toBe(0);
  });

  it("Ticker und Alexa: ein Fakt, nicht doppelt neben dem von Genius", () => {
    expect(tickerFacts(mit(), ["samples"])).toContain(
      `${neonlicht.track.title} · Coverversion – im Original von Gloria Jones (1965)`,
    );
    const genius = [{ kind: "samples" as const, text: "Coverversion von „Lied“ (Gloria Jones)" }];
    expect(mitOriginal(mit(), genius)).toEqual(genius);
    expect(mitOriginal(neonlicht, [])).toEqual([]);
  });
});
