import { describe, expect, it, vi } from "vitest";
import { showPatch, showUrl } from "@/components/show/useShowLoader";
import { avatars } from "@/lib/avatars/catalog";
import { planChoreography } from "@/lib/dance/plan";
import { recordingCredits } from "@/lib/info/musicbrainz";
import { SourceBusyError } from "@/lib/info/http";
import { memoryCache } from "@/lib/lyrics/cache";
import { createCreditsService } from "@/lib/music/credits-service";
import { createShowService } from "@/lib/show/service";
import { fixtures } from "@/lib/song-context/fixtures";
import {
  ausCredits,
  ausTags,
  ausTitel,
  instrumenteOf,
  instrumenteText,
  instrumenteVon,
  type Instrument,
  type Instrumente,
} from "@/lib/song-context/instrumente";
import type { SongStatic } from "@/lib/song-context/schema";
import { besetzung, planBand, solistenOf } from "@/lib/stage/band";
import { lichtNachInstrumenten } from "@/lib/stage/licht-stil";
import { imBereich } from "@/lib/stage/rollen";

const credits = (...liste: Instrument[]): Instrumente => ({ liste, quelle: "credits" });
const ISRC = "GBBKS1000351";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const inst = (...attributes: string[]) => ({ type: "instrument", attributes });

describe("Instrumente erkennen", () => {
  it("Credits aus MusicBrainz: echte Besetzungen", () => {
    // Smells Like Teen Spirit, Take Five, Blinding Lights, Bologna
    expect(ausCredits(["guitar", "drums (drum set)", "bass guitar"])).toEqual(["gitarre", "bass", "schlagzeug"]);
    expect(ausCredits(["piano", "alto saxophone", "drums (drum set)", "double bass"])).toEqual(["klavier", "bass", "schlagzeug"]);
    expect(ausCredits(["guitar", "keyboard", "drums (drum set)", "bass"])).toEqual(["gitarre", "bass", "schlagzeug", "synth"]);
    expect(ausCredits(["piano", "keyboard"])).toEqual(["klavier", "synth"]);
    expect(ausCredits(["bass drum", "drum machine", "electric piano", "Hammond organ"])).toEqual([
      "klavier",
      "schlagzeug",
      "synth",
    ]);
    expect(ausCredits(["strings", "bass clarinet", "steelpan", "toy piano", "violin"])).toEqual([]);
  });

  it("Titel: nur Zusätze zählen, Remixe und Gäste nicht", () => {
    expect(ausTitel("Radioactive (Piano Version)")).toBe("klavier");
    expect(ausTitel("Layla - Acoustic Live")).toBe("gitarre");
    expect(ausTitel("About a Girl [Unplugged]")).toBe("gitarre");
    for (const t of ["Piano Man", "Acoustic", "X (Piano House Remix)", "X (feat. The Piano Guys)", "X - Radio Edit"])
      expect(ausTitel(t), t).toBeUndefined();
  });

  it("Titel vor Credits vor Tags", () => {
    const q = { title: "X (Piano Version)", genres: ["synthpop"], credits: ["gitarre" as const] };
    expect(instrumenteVon(q)).toEqual({ liste: ["klavier"], quelle: "titel" });
    expect(instrumenteVon({ ...q, title: "X" })).toEqual({ liste: ["gitarre"], quelle: "credits" });
    expect(instrumenteVon({ title: "X", genres: ["synthpop"], credits: [] })).toEqual({ liste: ["synth"], quelle: "tags" });
    expect(instrumenteVon({ title: "X", genres: ["pop"] })).toBeUndefined();
    expect(ausTags(["piano rock", "acoustic"])).toEqual(["klavier", "gitarre"]);
    expect(instrumenteText(credits("klavier", "gitarre"))).toBe("Klavier, Gitarre (Credits)");
  });

  it("zum Ansehen per ?instrumente=, Demos haben sonst keine", () => {
    const song = fixtures.neonlicht!;
    expect(instrumenteOf(song, "")).toBeUndefined();
    expect(instrumenteOf(song, "?instrumente=gitarre,klavier")).toEqual(credits("klavier", "gitarre"));
    expect(instrumenteOf(song, "?instrumente=nur:klavier")).toEqual({ liste: ["klavier"], quelle: "titel" });
    expect(instrumenteOf(song, "?instrumente=triangel")).toBeUndefined();
  });
});

describe("Besetzung", () => {
  it("ohne Angaben wie bisher nach Genre", () => {
    expect(besetzung("rock", undefined)).toEqual(["schlagzeug", "gitarre", "bass"]);
    expect(besetzung("dj", undefined)).toEqual(["dj"]);
    expect(besetzung("keys", undefined)).toEqual(["keyboard"]);
    expect(besetzung(null, undefined)).toEqual([]);
  });

  it("unvollständige Credits verkleinern eine Rockband nicht", () => {
    expect(besetzung("rock", credits("gitarre"))).toEqual(["schlagzeug", "gitarre", "bass"]);
    expect(besetzung("rock", credits("klavier", "gitarre"))).toEqual(["schlagzeug", "gitarre", "bass", "keyboard"]);
    expect(besetzung("rock", credits("klavier"), "ballade")).toEqual(["keyboard"]);
  });

  it("Pop bekommt die Band, die zu hören ist", () => {
    expect(besetzung(null, credits("gitarre", "bass", "schlagzeug", "synth"))).toEqual([
      "schlagzeug",
      "gitarre",
      "bass",
      "keyboard",
    ]);
    expect(besetzung(null, credits("klavier"))).toEqual(["keyboard"]);
    // ein einzelner Schlagzeuger oder Bassist ist keine Band
    expect(besetzung(null, credits("schlagzeug"))).toEqual([]);
    expect(besetzung(null, credits("bass"))).toEqual([]);
  });

  it("Jazz als Trio, Akustik mit Gitarre, Soul behält das Klavier", () => {
    expect(besetzung("keys", credits("klavier", "bass", "schlagzeug"))).toEqual(["schlagzeug", "bass", "keyboard"]);
    expect(besetzung("keys", credits("gitarre"), "akustik")).toEqual(["gitarre"]);
    expect(besetzung("keys", credits("gitarre"))).toEqual(["gitarre", "keyboard"]);
  });

  it("DJ bleibt am Pult, Disco mit echter Band nicht", () => {
    const alle = credits("gitarre", "bass", "schlagzeug");
    expect(besetzung("dj", alle, "techno")).toEqual(["dj", "gitarre"]);
    expect(besetzung("dj", credits("gitarre"), "disco")).toEqual(["dj", "gitarre"]);
    expect(besetzung("dj", alle, "disco")).toEqual(["schlagzeug", "gitarre", "bass"]);
  });

  it("Fassung laut Titel: nur dieses Instrument, auch bei Rock", () => {
    expect(besetzung("rock", { liste: ["klavier"], quelle: "titel" })).toEqual(["keyboard"]);
    expect(besetzung("dj", { liste: ["gitarre"], quelle: "titel" })).toEqual(["gitarre"]);
  });

  it("jeder hat seinen eigenen Platz im Bereich der Musiker; Klavier statt Keyboard", () => {
    const all = avatars.map((a) => a.id);
    const song = (genres: string[], i: Instrumente): SongStatic => ({
      ...fixtures.neonlicht!,
      music: { genres, instrumente: i },
    });
    const listen: Instrument[][] = [
      ["klavier", "gitarre", "bass", "schlagzeug"],
      ["synth", "gitarre"],
      ["klavier", "bass", "schlagzeug"],
    ];
    for (const g of ["rock", "techno", "jazz", "pop"])
      for (const liste of listen) {
        const band = planBand(song([g], credits(...liste)), all)!;
        const at = band.members.map((m) => m.position);
        for (const p of at) expect(imBereich("musiker", p)).toBe(true);
        for (let i = 0; i < at.length; i++)
          for (let j = i + 1; j < at.length; j++) expect(Math.abs(at[i]![0] - at[j]![0]), `${g} ${liste}`).toBeGreaterThan(1.3);
        const keys = band.members.find((m) => m.role === "keyboard");
        if (keys) expect(!!keys.klavier).toBe(liste.includes("klavier"));
      }
    expect(planBand(song(["pop"], credits("gitarre", "schlagzeug")), all)!.kind).toBe("live");
  });

  it("Soli gehen reihum an die Besetzung, ein Duell braucht Gitarre und Bass", () => {
    expect(solistenOf(["schlagzeug", "gitarre", "bass"], "rock")).toEqual(["gitarre", "schlagzeug"]);
    expect(solistenOf(["schlagzeug", "bass", "keyboard"], "keys")).toEqual(["keyboard", "schlagzeug"]);
    const funken = fixtures.funkenflug!;
    const mit = (instrumente: Instrumente) =>
      planChoreography({ ...funken, music: { ...funken.music, instrumente } }, 124, { duell: true });
    expect(planChoreography(funken, 124, { duell: true }).duell).toBeTruthy();
    const klavier = mit({ liste: ["klavier"], quelle: "titel" });
    expect(klavier.duell).toBeFalsy();
    expect(new Set(klavier.phrases.flatMap((p) => p.solo ?? []))).toEqual(new Set(["keyboard"]));
  });

  it("Licht: nur Pop folgt den Instrumenten", () => {
    expect(lichtNachInstrumenten("pop", credits("klavier"))).toBe("akustik");
    expect(lichtNachInstrumenten("pop", credits("synth", "schlagzeug"))).toBe("elektronik");
    expect(lichtNachInstrumenten("pop", credits("gitarre", "bass", "schlagzeug"))).toBe("pop");
    expect(lichtNachInstrumenten("rock", credits("klavier"))).toBe("rock");
    expect(lichtNachInstrumenten("pop", undefined)).toBe("pop");
  });
});

describe("Credits abrufen", () => {
  it("nimmt bei mehreren Aufnahmen die mit den meisten Angaben; unbekannter Code ist kein Fehler", async () => {
    const urls: string[] = [];
    const body = {
      recordings: [
        { relations: [] },
        { relations: [{ type: "vocal", attributes: ["lead vocals"] }, inst("piano"), inst("guitar")] },
      ],
    };
    expect(await recordingCredits(ISRC, async (u) => (urls.push(u), json(body)))).toEqual(["piano", "guitar"]);
    expect(urls).toEqual([`https://musicbrainz.org/ws/2/isrc/${ISRC}?inc=artist-rels&fmt=json`]);
    expect(await recordingCredits(ISRC, async () => json({ error: "Not Found" }, 404))).toEqual([]);
    await expect(recordingCredits(ISRC, async () => json({ error: "busy" }))).rejects.toBeInstanceOf(SourceBusyError);
  });

  it("ausgelastet: versucht es mit wachsenden Pausen weiter, merkt sich das Ergebnis", async () => {
    let n = 0;
    const http = vi.fn(async () => (++n < 4 ? json({ error: "busy" }) : json({ recordings: [{ relations: [inst("piano")] }] })));
    const waits: number[] = [];
    const creditsFor = createCreditsService({ cache: memoryCache(), http, sleep: async (ms) => void waits.push(ms) });
    // zwei Anfragen zugleich laden nur einmal
    expect(await Promise.all([creditsFor(ISRC), creditsFor(ISRC)])).toEqual([["klavier"], ["klavier"]]);
    expect(waits).toEqual([2000, 4000, 8000]);
    await creditsFor(ISRC);
    expect(http).toHaveBeenCalledTimes(4);
  });

  it("gibt irgendwann auf, ohne das zu merken", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const http = vi.fn(async () => json({ error: "busy" }));
    const creditsFor = createCreditsService({ cache: memoryCache(), http, sleep: async () => undefined });
    expect(await creditsFor(ISRC)).toBeNull();
    await creditsFor(ISRC);
    expect(http).toHaveBeenCalledTimes(10);
    warn.mockRestore();
  });

  it("die Regie wartet höchstens vier Sekunden und lässt den Rest nachlaufen", async () => {
    const q = { trackKey: "t", title: "X", artists: ["Y"], durationMs: 200_000, isrc: ISRC };
    const deps = { cache: memoryCache(), http: async () => json({ artists: null }), audioDbKey: "1" };
    const schnell = createShowService({ ...deps, credits: async () => ["klavier"] });
    expect((await schnell(q)).instrumente).toEqual(["klavier"]);
    expect("instrumente" in (await schnell({ ...q, isrc: undefined }))).toBe(false);

    // Discogs ergänzt MusicBrainz und reicht allein, wenn es ausgelastet ist; eine Störung dort schadet nicht
    const mitDiscogs = (credits: Instrument[] | null, discogs: () => Promise<Instrument[]>) =>
      createShowService({
        ...deps,
        credits: async () => credits,
        discogs: async () => ({ facts: [], instrumente: await discogs() }),
      })({ ...q, album: "Z" });
    expect((await mitDiscogs(["klavier"], async () => ["bass", "klavier"])).instrumente).toEqual(["klavier", "bass"]);
    expect((await mitDiscogs(null, async () => ["gitarre"])).instrumente).toEqual(["gitarre"]);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect((await mitDiscogs(["klavier"], () => Promise.reject(new Error("Discogs 429")))).instrumente).toEqual(["klavier"]);
    warn.mockRestore();

    vi.useFakeTimers();
    const later = vi.fn();
    const haengt = createShowService({ ...deps, credits: () => new Promise(() => undefined), later });
    const r = haengt(q);
    await vi.advanceTimersByTimeAsync(4000);
    expect("instrumente" in (await r)).toBe(false);
    expect(later).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe("Regie-Antwort", () => {
  const song = (title: string, isrc?: string): SongStatic => {
    const s = fixtures.neonlicht!;
    return {
      ...s,
      artists: s.artists.map((a) => ({ ...a, genres: [] })),
      music: { genres: [] },
      track: { ...s.track, title, isrc },
    };
  };
  const antwort = { genres: ["rock"], brief: null, source: { tags: "quellen", brief: null } };

  it("setzt Instrumente und zeigt sie in der Diagnose; Klavierfassung ist eine Ballade", () => {
    const p = showPatch(song("X"), { ...antwort, instrumente: ["klavier", "gitarre"] }, true);
    expect(p.music!.instrumente).toEqual(credits("klavier", "gitarre"));
    expect(p.status!.music!.detail).toContain("Klavier, Gitarre (Credits)");
    const fassung = showPatch(song("X (Piano Version)"), antwort, true);
    expect(fassung.music).toMatchObject({ typ: "ballade", instrumente: { liste: ["klavier"], quelle: "titel" } });
    expect(showPatch(song("X (Acoustic)"), antwort, true).music!.typ).toBe("akustik");
    expect(showPatch(song("X"), antwort, true).music!.instrumente).toBeUndefined();
  });

  it("schickt nur gültige Codes mit", () => {
    expect(showUrl(song("X", ISRC.toLowerCase()))).toContain(`isrc=${ISRC}`);
    expect(showUrl(song("X", "kaputt"))).not.toContain("isrc");
    expect(showUrl(song("X"))).not.toContain("isrc");
  });
});
