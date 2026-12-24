import { describe, expect, it, vi } from "vitest";
import { besterAusschnitt, FOTO_AB, gleich, SPALTEN, type Graubild } from "@/lib/info/ausschnitt";
import { bookletBilder } from "@/lib/info/cover-art";
import { createBooklet, verkleinern } from "@/lib/info/cover-art-service";
import { displayUrl } from "@/lib/info/photos";
import { memoryCache } from "@/lib/lyrics/cache";
import { fixtures } from "@/lib/song-context/fixtures";
import type { BookletBild, SongStatic } from "@/lib/song-context/schema";
import { bookletAt, bookletCredit } from "@/lib/stage/booklet";

/** Graubild aus einer Regel je Feld */
const bild = (hoehe: number, f: (x: number, y: number) => number): Graubild => ({
  data: Array.from({ length: SPALTEN * hoehe }, (_, i) => f(i % SPALTEN, Math.floor(i / SPALTEN))),
  breite: SPALTEN,
  hoehe,
});
/** unruhiges Feld wie in einem Foto */
const foto = (x: number, y: number) => 40 + ((x * 73 + y * 151) % 140);
/** verkleinerter Text: gleichmäßiges Hellgrau */
const text = (x: number, y: number) => 222 + ((x + y) % 3) * 6;

describe("Ausschnitt aus Booklet-Seiten", () => {
  it("erkennt Fotos und lässt Textseiten liegen – auf weißem wie auf farbigem Papier", () => {
    expect(besterAusschnitt(bild(16, foto)).guete).toBeGreaterThan(FOTO_AB);
    expect(besterAusschnitt(bild(16, text)).guete).toBeLessThan(0.2);
    expect(besterAusschnitt(bild(32, (x, y) => 90 + ((x + y) % 3) * 6)).guete).toBeLessThan(0.3);
  });

  it("halb Text, halb Foto: nimmt die Hälfte mit dem Foto", () => {
    const { guete, ausschnitt } = besterAusschnitt(bild(16, (x, y) => (x < 16 ? text(x, y) : foto(x, y))));
    expect(guete).toBeGreaterThan(FOTO_AB);
    expect(ausschnitt).toMatchObject({ x: 0.5, b: 0.5 });
  });

  it("liegt immer im Bild, hat das Format der Wand und bleibt bei hohen Bildern eher oben (Gesichter)", () => {
    for (const h of [6, 12, 16, 32, 44]) {
      const { ausschnitt: a } = besterAusschnitt(bild(h, foto));
      expect(a.x + a.b).toBeLessThanOrEqual(1);
      expect(a.y + a.h).toBeLessThanOrEqual(1);
      expect((a.b * SPALTEN) / (a.h * h)).toBeCloseTo(10 / 4.4, 0);
    }
    const { ausschnitt: a } = besterAusschnitt(bild(44, foto));
    expect(a.y + a.h / 2).toBeLessThan(0.45);
  });

  it("erkennt zwei Scans derselben Seite", () => {
    const a = bild(16, foto);
    expect(
      gleich(
        a,
        bild(16, (x, y) => foto(x, y) + 4),
      ),
    ).toBe(true);
    expect(
      gleich(
        a,
        bild(16, (x, y) => foto(y, x)),
      ),
    ).toBe(false);
    expect(gleich(a, bild(30, foto))).toBe(false);
  });
});

const R1 = "c7b3585b-43d7-46d6-9d60-aeb74983043a";
const R2 = "df581c93-3a8c-4d52-a69b-502fe5bb2ea1";
const seite = (nr: number, ...types: string[]) => ({
  types,
  approved: true,
  thumbnails: {
    "250": `http://coverartarchive.org/release/${R1}/${nr}-250.jpg`,
    "1200": `http://coverartarchive.org/release/${R1}/${nr}-1200.jpg`,
  },
});

/** gespielte Dienste; Seite 3 ist Text, Seite 5 derselbe Scan wie 4 */
function dienste(opts: { ausgelastet?: number; index?: unknown } = {}) {
  let busy = opts.ausgelastet ?? 0;
  const urls: string[] = [];
  const http = vi.fn(async (url: string) => {
    urls.push(url);
    const u = new URL(url);
    if (u.host === "musicbrainz.org" && busy-- > 0)
      return Response.json({ error: "The MusicBrainz web server is currently busy." });
    if (u.pathname === "/ws/2/release-group")
      return Response.json({
        "release-groups": [
          { id: "single", title: "Falco 3", "primary-type": "Single", "artist-credit": [{ name: "Falco" }] },
          { id: "fremd", title: "Falco 3", "primary-type": "Album", "artist-credit": [{ name: "Falco Tribute" }] },
          { id: "album", title: "Falco 3", "primary-type": "Album", "artist-credit": [{ name: "Falco" }] },
        ],
      });
    if (u.pathname === "/ws/2/release")
      return Response.json({
        releases: [
          { id: "nur-cover", "cover-art-archive": { count: 1, darkened: false } },
          { id: R2, "cover-art-archive": { count: 5, darkened: false } },
          { id: "gesperrt", "cover-art-archive": { count: 90, darkened: true } },
          { id: R1, "cover-art-archive": { count: 38, darkened: false } },
        ],
      });
    if (u.pathname === `/release/${R1}`)
      return Response.json(
        opts.index ?? {
          images: [
            seite(1, "Front"),
            seite(2, "Back", "Spine"),
            seite(3, "Booklet"),
            seite(4, "Booklet"),
            seite(5, "Booklet"),
            seite(6, "Booklet"),
            seite(7, "Medium"),
          ],
        },
      );
    const nr = u.pathname.match(/\/(\d)-250\.jpg$/)?.[1];
    return nr ? new Response(nr) : new Response(null, { status: 404 });
  });
  const klein = async (b: ArrayBuffer) => {
    const nr = Number(new TextDecoder().decode(b));
    return bild(16, nr === 3 ? text : nr === 6 ? (x, y) => foto(y, x) : foto);
  };
  return { http, urls, verkleinern: klein, sleep: vi.fn(async () => {}) };
}

describe("Cover Art Archive", () => {
  const falco = { artist: "Falco", album: "Falco 3 (40th Anniversary)" };

  it("nimmt das Album mit den meisten Bildern, nur Booklet-Fotos, jedes einmal und über https", async () => {
    const d = dienste();
    const bilder = await bookletBilder(falco, d);
    expect(bilder.map((b) => b.url)).toEqual([4, 6].map((n) => `https://coverartarchive.org/release/${R1}/${n}-1200.jpg`));
    expect(new URL(d.urls[0]!).searchParams.get("query")).toBe('artist:"Falco" AND releasegroup:"Falco 3"');
    expect(new URL(d.urls[1]!).searchParams.get("release-group")).toBe("album");
    // nur die Booklet-Seiten werden geladen, alle verschlüsselt
    expect(d.urls.filter((u) => u.includes("-250"))).toHaveLength(4);
    expect(d.urls.every((u) => u.startsWith("https://"))).toBe(true);
    expect(displayUrl(bilder[0]!.url)).toMatch(/^\/_next\/image\?url=https%3A%2F%2Fcoverartarchive\.org/);
  });

  it("wartet, wenn MusicBrainz ausgelastet ist, und gibt irgendwann auf", async () => {
    const d = dienste({ ausgelastet: 2 });
    expect(await bookletBilder(falco, d)).toHaveLength(2);
    expect(d.sleep).toHaveBeenCalledTimes(2);
    await expect(bookletBilder(falco, dienste({ ausgelastet: 99 }))).rejects.toThrow(/ausgelastet/);
  });

  it("unbekanntes Album oder keine Booklet-Seiten: leer", async () => {
    expect(await bookletBilder({ artist: "Falco", album: "Einzelhaft" }, dienste())).toEqual([]);
    expect(await bookletBilder(falco, dienste({ index: { images: [seite(1, "Front")] } }))).toEqual([]);
  });

  it("merkt sich das Ergebnis je Album, Störungen nicht", async () => {
    const d = dienste();
    const kaputt = vi.fn(async () => new Response(null, { status: 500 }));
    const cache = memoryCache();
    await expect(createBooklet({ cache, verkleinern: d.verkleinern, fetch: kaputt })(falco)).rejects.toThrow();
    const holen = createBooklet({ cache, verkleinern: d.verkleinern, fetch: d.http as unknown as typeof fetch });
    const a = await holen(falco);
    const n = d.http.mock.calls.length;
    expect(await holen({ artist: "FALCO", album: falco.album })).toEqual(a);
    expect(d.http).toHaveBeenCalledTimes(n);
  });

  it("verkleinert echte Bilddaten auf 32 Spalten", async () => {
    const { default: sharp } = await import("sharp");
    const jpeg = await sharp({ create: { width: 250, height: 125, channels: 3, background: "#808080" } })
      .jpeg()
      .toBuffer();
    const g = await verkleinern(new Uint8Array(jpeg).buffer);
    expect([g.breite, g.hoehe, g.data.length]).toEqual([32, 16, 512]);
    expect(Math.abs(g.data[100]! - 128)).toBeLessThan(4);
  });
});

describe("Booklet auf der LED-Wand", () => {
  const b = (n: number): BookletBild => ({ url: `https://x/${n}.jpg`, ausschnitt: { x: 0, y: 0, b: 1, h: 1 } });
  const teil = (kind: "intro" | "verse" | "chorus" | "instrumental" | "outro", startMs: number, endMs: number) => ({
    kind,
    startMs,
    endMs,
    confidence: 1,
    energy: 0.5,
  });
  const basis = fixtures.neonlicht!;
  const song = (sections: ReturnType<typeof teil>[], booklet = [b(1), b(2), b(3)]) =>
    ({
      ...basis,
      booklet,
      track: { ...basis.track, durationMs: 200_000 },
      lyrics: { ...basis.lyrics!, sections },
      memory: undefined,
    }) as SongStatic;
  const nr = (s: SongStatic, t: number) => bookletAt(s, t)?.bild.url.match(/\d/)?.[0] ?? null;

  it("nur in ruhigen Teilen, zuerst das Logo, dann zwei Fotos, dann wieder das Logo", () => {
    const s = song([teil("intro", 0, 40_000), teil("verse", 40_000, 80_000), teil("outro", 80_000, 110_000)]);
    expect([5, 15, 25, 35].map((x) => nr(s, x * 1000))).toEqual([null, "1", "2", null]);
    expect(nr(s, 60_000)).toBeNull();
    expect([85, 95, 105].map((x) => nr(s, x * 1000))).toEqual(["3", "1", null]);
    expect(bookletAt(s, 15_000)!.danach.url).toContain("2");
  });

  it("ein kurzer ruhiger Teil hat einen Platz, ein kurzer Rest gehört zum letzten", () => {
    const s = song([teil("intro", 0, 4000), teil("verse", 4000, 30_000), teil("instrumental", 30_000, 44_000)]);
    expect(nr(s, 31_000)).toBe("1");
    expect(nr(s, 43_900)).toBe("1");
  });

  it("ohne bekannten Aufbau im selben Wechsel über den ganzen Song", () => {
    const s = song([]);
    expect([5, 15, 25, 35, 45].map((x) => nr(s, x * 1000))).toEqual([null, "1", "2", null, "3"]);
    expect(nr(s, 250_000)).toBeNull();
  });

  it("ohne Booklet und in Demos ändert sich nichts; Bildnachweis nur für fremde Bilder", () => {
    expect(bookletAt(song([], []), 15_000)).toBeNull();
    for (const f of Object.values(fixtures)) for (let t = 0; t < 200_000; t += 5000) expect(bookletAt(f, t)).toBeNull();
    expect(bookletCredit(b(1), "Falco 3")).toBe("Bild: Booklet „Falco 3“ · Cover Art Archive");
    expect(bookletCredit({ ...b(1), url: "/demo/x.svg" }, "A")).toBeNull();
  });
});
