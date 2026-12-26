import { describe, expect, it, vi } from "vitest";
import { resolveOctave } from "@/lib/audio/lock";
import { deezerBpm } from "@/lib/music/deezer";
import { ohneDoppelzaehlung, reccoBeats } from "@/lib/music/reccobeats";
import { createTempoService } from "@/lib/music/tempo-service";
import { CACHE_TTL } from "@/lib/cache-policy";
import { memoryCache } from "@/lib/lyrics/cache";
import { tempoSource } from "@/components/audio/useTempoLoader";
import { energieAt } from "@/lib/show/energie";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { SongStatic } from "@/lib/song-context/schema";
import blinding from "../fixtures/deezer/blinding-lights.json";
import unknownBpm from "../fixtures/deezer/bpm-unknown.json";
import notFound from "../fixtures/deezer/not-found.json";
import adele from "../fixtures/reccobeats/someone-like-you.json";
import falco from "../fixtures/reccobeats/rock-me-amadeus.json";

type Http = (url: string, init?: RequestInit) => Promise<Response>;
const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

describe("Deezer-Tempo (echte Antworten)", () => {
  it("liefert BPM über die ISRC, gerundet", async () => {
    const http = vi.fn<Http>(async () => ok(blinding));
    expect(await deezerBpm("USUG11904206", 200_040, http)).toBe(170.8);
    expect(http.mock.calls[0]![0]).toBe("https://api.deezer.com/track/isrc:USUG11904206");
  });
  it("unbekanntes Tempo (0), unbekannte ISRC, andere Version → kein Wert", async () => {
    expect(await deezerBpm("DEUM71300765", undefined, async () => ok(unknownBpm))).toBeNull();
    expect(await deezerBpm("XXINVALID000", undefined, async () => ok(notFound))).toBeNull();
    expect(await deezerBpm("USUG11904206", 260_000, async () => ok(blinding))).toBeNull(); // Dauer passt nicht
    expect(await deezerBpm("kaputt", undefined, async () => ok(blinding))).toBeNull();
  });
  it("Kontingent/Serverfehler → Ausnahme (wird nicht gecacht)", async () => {
    await expect(
      deezerBpm("USUG11904206", undefined, async () => ok({ error: { code: 4, message: "Quota limit exceeded" } })),
    ).rejects.toThrow("4");
    await expect(deezerBpm("USUG11904206", undefined, async () => ok({}, 503))).rejects.toThrow("503");
  });
});

describe("ReccoBeats (echte Antworten)", () => {
  const ADELE = "GBBKS1000351";
  it("Tempo und Klang über die ISRC, die mittlere Messung zählt", async () => {
    const http = vi.fn<Http>(async () => ok(adele));
    expect(await reccoBeats(ADELE, http)).toEqual({ bpm: 135.2, klang: { energie: 0.32, akustisch: 0.89, heiter: 0.29 } });
    expect(http.mock.calls[0]![0]).toBe(`https://api.reccobeats.com/v1/audio-features?ids=${ADELE}`);
    expect((await reccoBeats("ATB158500018", async () => ok(falco))).bpm).toBe(176.7);
    const einAusreisser = { content: [71, 143.9, 144, 143.9].map((tempo) => ({ tempo })) };
    expect(await reccoBeats("GBUM71029604", async () => ok(einAusreisser))).toEqual({ bpm: 143.9, klang: null });
  });
  it("unbekannt → nichts, unsinniges Tempo fällt weg, Störung wirft", async () => {
    expect(await reccoBeats(ADELE, async () => ok({ content: [] }))).toEqual({ bpm: null, klang: null });
    expect(await reccoBeats("kaputt", async () => ok(adele))).toEqual({ bpm: null, klang: null });
    expect((await reccoBeats(ADELE, async () => ok({ content: [{ tempo: 0 }] }))).bpm).toBeNull();
    await expect(reccoBeats(ADELE, async () => ok({}, 429))).rejects.toThrow("429");
  });
  it("leise und akustisch: doppelt gezähltes Tempo wird halbiert, sonst nicht", () => {
    const leise = { energie: 0.32, akustisch: 0.89, heiter: 0.29 };
    expect(ohneDoppelzaehlung(135.2, leise)).toBe(67.6);
    expect(ohneDoppelzaehlung(95, leise)).toBe(95);
    expect(ohneDoppelzaehlung(171, { energie: 0.73, akustisch: 0, heiter: 0.33 })).toBe(171);
    expect(ohneDoppelzaehlung(171, null)).toBe(171);
  });
});

describe("Tempo-Dienst", () => {
  const dienst = (deezer: () => Response, recco: () => Response, cache = memoryCache()) => {
    const http = vi.fn<Http>(async (u) => (u.includes("reccobeats") ? recco() : deezer()));
    return { svc: createTempoService({ cache, fetch: http as typeof fetch }), http };
  };
  const leer = () => ok({ content: [] });

  it("cacht Treffer lang, unbekannt kürzer", async () => {
    const cache = memoryCache();
    const set = vi.spyOn(cache, "set");
    const { svc, http } = dienst(() => ok(blinding), leer, cache);
    expect(await svc("USUG11904206", 200_040)).toEqual({ bpm: 170.8, source: "deezer" });
    await svc("USUG11904206", 200_040);
    expect(http).toHaveBeenCalledTimes(2); // je Quelle einmal
    expect(set).toHaveBeenCalledWith("tempo:v1:USUG11904206", { bpm: 170.8 }, CACHE_TTL.tempoFound);
    expect(set).toHaveBeenCalledWith("reccobeats:v1:USUG11904206", { bpm: null, klang: null }, CACHE_TTL.tempoMissing);
    await dienst(() => ok(unknownBpm), leer, cache).svc("DEUM71300765");
    expect(set).toHaveBeenCalledWith("tempo:v1:DEUM71300765", { bpm: null }, CACHE_TTL.tempoMissing);
  });

  it("Deezer kennt das Tempo nicht: ReccoBeats, bei Balladen ohne Doppelzählung", async () => {
    const r = await dienst(
      () => ok(unknownBpm),
      () => ok(adele),
    ).svc("GBBKS1000351");
    expect(r).toEqual({ bpm: 67.6, source: "reccobeats", klang: { energie: 0.32, akustisch: 0.89, heiter: 0.29 } });
    // Deezer geht beim Tempo vor, der Klang kommt trotzdem dazu
    const beide = await dienst(
      () => ok(blinding),
      () => ok(falco),
    ).svc("USUG11904206");
    expect(beide).toMatchObject({ bpm: 170.8, source: "deezer", klang: { akustisch: 0.32 } });
  });

  it("fällt eine Quelle aus, reicht die andere; wissen beide nichts, bleibt der Ausfall ein Fehler", async () => {
    const weg = () => ok({}, 503);
    expect(await dienst(weg, () => ok(falco)).svc("ATB158500018")).toMatchObject({ bpm: 176.7, source: "reccobeats" });
    expect(await dienst(() => ok(blinding), weg).svc("USUG11904206")).toEqual({ bpm: 170.8, source: "deezer" });
    await expect(dienst(weg, leer).svc("USUG11904206")).rejects.toThrow("Deezer");
    await expect(dienst(() => ok(notFound), weg).svc("USUG11904206")).rejects.toThrow("ReccoBeats");
    expect(await dienst(() => ok(notFound), leer).svc("USUG11904206")).toEqual({ bpm: null, source: "deezer" });
  });
});

describe("Tempo und Klang im Song-Kontext", () => {
  const klang = { energie: 0.32, akustisch: 0.89, heiter: 0.29 };
  const mit = (music: SongStatic["music"]): SongStatic => ({ ...neonlicht, music });
  const zustand = () => {
    const setLive = vi.fn();
    return { setLive, state: { live: { tempoLocked: false }, setLive } as unknown as Parameters<typeof tempoSource.apply>[2] };
  };

  it("lädt, solange Tempo oder Klang fehlt", () => {
    const needed = (music: SongStatic["music"]) =>
      tempoSource.needed({ ...mit(music), track: { ...neonlicht.track, isrc: "GBBKS1000351" } });
    expect(needed({ genres: [] })).toBe(true);
    expect(needed({ genres: [], bpmHint: 120, klang })).toBe(true);
    expect(needed({ genres: [], bpmHint: 120, bpmNetz: 120, klang })).toBe(false);
  });

  it("setzt beides; ein schon gemessenes Tempo bleibt", () => {
    const a = zustand();
    const r = tempoSource.apply({ bpm: 67.6, source: "reccobeats", klang }, mit({ genres: [] }), a.state);
    expect(r).toMatchObject({ state: "ok", provider: "reccobeats", patch: { music: { bpmHint: 67.6, klang } } });
    expect(r.detail).toBe("67.6 BPM · Energie 32 %, akustisch 89 %, heiter 29 %");
    expect(a.setLive).toHaveBeenCalledWith({ bpm: 67.6 });
    const b = zustand();
    const g = tempoSource.apply(
      { bpm: 67.6, klang },
      { ...mit({ genres: [], bpmHint: 68 }), memory: { drops: [], plays: 1, bpm: 68, bpmSeen: 1 } },
      b.state,
    );
    expect(g.patch!.music).toEqual({ genres: [], bpmHint: 68, bpmNetz: 67.6, klang });
    expect(b.setLive).toHaveBeenCalledWith({ bpm: 68 });
    expect(tempoSource.apply({ bpm: null }, mit({ genres: [] }), b.state)).toEqual({ state: "missing", provider: "deezer" });
  });

  it("ohne bekannten Aufbau zeigt die Kopfzeile die gemessene Energie", () => {
    const ohne = { ...mit({ genres: [], klang }), lyrics: undefined, memory: undefined };
    expect(energieAt(ohne, { micActive: false, energy: 0 }, 30_000)).toBe(0.3);
  });
});

describe("Oktavfehler mit Startwert auflösen", () => {
  it("halbes, doppeltes, 1,5-faches Tempo wird korrigiert", () => {
    expect(resolveOctave(85.4, 170.8)).toBeCloseTo(170.8);
    expect(resolveOctave(341, 170.8)).toBeCloseTo(170.5);
    expect(resolveOctave(80, 120)).toBe(120);
    expect(resolveOctave(172, 170.8)).toBe(172); // passt schon
  });
  it("ohne Startwert oder ohne Nähe bleibt der Messwert", () => {
    expect(resolveOctave(97, undefined)).toBe(97);
    expect(resolveOctave(97, 170)).toBe(97);
    expect(resolveOctave(0, 120)).toBe(0);
  });
});
