import { describe, expect, it } from "vitest";
import { memoryCache } from "@/lib/lyrics/cache";
import { createCreditsService } from "@/lib/music/credits-service";
import { createPoliteFetch } from "@/lib/info/http";
import { lookupArtist } from "@/lib/info/service";
import { createListenbrainz } from "@/lib/music/listenbrainz";

/**
 * Echte Abfrage MusicBrainz → Wikidata → Wikipedia/Commons für einen bekannten Artist.
 * Wikimedia drosselt Cloud-IPs teils stark – dann gilt der Test als übersprungen statt fehlgeschlagen.
 */
describe("Info-Quellen (live)", () => {
  it("liefert Text, Fakten und ein frei lizenziertes Foto für Queen", async () => {
    const http = createPoliteFetch({ minIntervalMs: { "musicbrainz.org": 1100 } });
    let info;
    try {
      info = await lookupArtist("Queen", http, AbortSignal.timeout(30_000));
    } catch (e) {
      if ((e as Error).name === "SourceBusyError" || /ausgelastet|busy/i.test((e as Error).message)) return;
      throw e;
    }
    expect(info).not.toBeNull();
    expect(info!.facts).toContain("Gegründet 1970");
    expect(info!.summary.length).toBeGreaterThan(50);
    expect(info!.wikiUrl).toMatch(/wikipedia\.org/);
  }, 60_000);
});

describe("Deezer-Tempo (live)", () => {
  it("BPM für „Blinding Lights“ über die ISRC", async () => {
    const { deezerBpm } = await import("@/lib/music/deezer");
    const bpm = await deezerBpm("USUG11904206", 200_040);
    expect(bpm).toBeGreaterThan(160);
    expect(bpm).toBeLessThan(180);
  });
});

describe("Credits von MusicBrainz (live)", () => {
  it("Someone Like You: Klavier", async () => {
    const http = createPoliteFetch({ minIntervalMs: { "musicbrainz.org": 1100 } });
    const creditsFor = createCreditsService({ cache: memoryCache(), http });
    const liste = await creditsFor("GBBKS1000351");
    if (!liste) return; // ausgelastet
    expect(liste).toEqual(["klavier"]);
  }, 60_000);
});

describe("ListenBrainz (live)", () => {
  it("Genres, ähnliche Künstler und Hörer für Rammstein", async () => {
    const http = createPoliteFetch({ minIntervalMs: { "musicbrainz.org": 1100, "api.listenbrainz.org": 350 } });
    const lb = createListenbrainz({ cache: memoryCache(), http });
    const a = { name: "Rammstein", id: "6wWVKhxIU2cEi0K81v7HvP" };
    try {
      expect(await lb.genres(a)).toContain("industrial metal");
      expect((await lb.similar(a)).length).toBeGreaterThan(3);
      expect(await lb.listeners(a)).toBeGreaterThan(100_000);
    } catch (e) {
      if ((e as Error).name === "SourceBusyError" || /ausgelastet|busy|Browser-Prüfung|timeout/i.test((e as Error).message))
        return;
      throw e;
    }
  }, 60_000);
});

describe("ReccoBeats (live)", () => {
  it("Tempo und Klang für „Someone Like You“ über die ISRC", async () => {
    const { reccoBeats } = await import("@/lib/music/reccobeats");
    const r = await reccoBeats("GBBKS1000351", fetch, AbortSignal.timeout(10_000));
    expect(r.bpm).toBeGreaterThan(130);
    expect(r.klang!.energie).toBeLessThan(0.5);
    expect(r.klang!.akustisch).toBeGreaterThan(0.7);
  });
});

describe("Discogs (live)", () => {
  it.skipIf(!process.env.DISCOGS_TOKEN)("Mitwirkende für „Someone Like You“ über das Album", async () => {
    const { discogsSong } = await import("@/lib/info/discogs");
    const d = await discogsSong({ title: "Someone Like You", artist: "Adele", album: "21" }, process.env.DISCOGS_TOKEN!);
    expect(d!.facts.map((x) => x.text).join("\n")).toMatch(/Produziert von .*Dan Wilson/);
    expect(d!.instrumente).toEqual(["klavier"]);
  });
  it.skipIf(!process.env.DISCOGS_TOKEN)("Remixer von „Cold Heart“ über die Singles", async () => {
    const { discogsRemixe } = await import("@/lib/info/discogs");
    const r = await discogsRemixe({ title: "Cold Heart - PNAU Remix", artist: "Elton John" }, process.env.DISCOGS_TOKEN!);
    expect(r.map((x) => x.name)).toEqual(expect.arrayContaining(["PNAU", "Claptone"]));
  });
});

describe("Cover Art Archive (live)", () => {
  it("Booklet-Fotos für Adeles „21“, alle im Format der LED-Wand", async () => {
    const { createBooklet, verkleinern } = await import("@/lib/info/cover-art-service");
    const booklet = createBooklet({ cache: memoryCache(), verkleinern });
    try {
      const bilder = await booklet({ artist: "Adele", album: "21" });
      expect(bilder.length).toBeGreaterThan(1);
      for (const b of bilder) expect(b.url).toMatch(/^https:\/\/coverartarchive\.org\/release\//);
    } catch (e) {
      if ((e as Error).name === "SourceBusyError" || /ausgelastet|busy|timeout/i.test((e as Error).message)) return;
      throw e;
    }
  }, 60_000);
});
