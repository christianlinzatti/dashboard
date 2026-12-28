import { afterEach, describe, expect, it, vi } from "vitest";
import { sanitizeBrief, type ShowBrief } from "@/lib/show/brief";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { BLENDE_MS, songbildAt, songbilder, songbildId, songbildStaerke } from "@/lib/stage/songbild";
import { HIMMEL_WORTE, ORT_WORTE, ZEICHEN_WORTE } from "@/lib/stage/songbild-worte";

/** Song aus einer Strophe (0–20 s) mit je 5 s je Zeile und einem Refrain danach */
const lied = (title: string, strophe: string[], refrain: string[] = ["la la la"], brief?: Partial<ShowBrief>): SongStatic => {
  const vorlage = fixtures.neonlicht!;
  const zeile = (text: string, i: number, ab: number) => ({
    ...vorlage.lyrics!.lines[0]!,
    text,
    words: undefined,
    startMs: ab + i * 5000,
    endMs: ab + i * 5000 + 4500,
  });
  const ende = strophe.length * 5000;
  return {
    ...vorlage,
    trackKey: `test:${title}`,
    track: { ...vorlage.track, title },
    show: brief as ShowBrief | undefined,
    lyrics: {
      ...vorlage.lyrics!,
      lines: [...strophe.map((t, i) => zeile(t, i, 0)), ...refrain.map((t, i) => zeile(t, i, ende))],
      sections: [
        { kind: "verse", startMs: 0, endMs: ende },
        { kind: "chorus", startMs: ende, endMs: ende + refrain.length * 5000 },
      ],
    },
  } as SongStatic;
};
const ids = (s: SongStatic) => songbilder(s).map(songbildId);
const leise = ["na na na", "du weißt es doch", "ich sag es dir", "noch einmal"];

describe("Wandbild zum Songthema", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("die Wand zeigt, wovon die Zeilen gerade singen – nur in der Strophe, nicht im Refrain", () => {
    const s = lied("Unterwegs", [
      "Wir fahren auf der Straße",
      "die Sterne über uns",
      "weiter, immer weiter",
      "und keiner hält uns auf",
      "Da liegt das Meer im Regen",
      "ein Schiff am Horizont",
      "wir bleiben einfach stehen",
      "und reden bis es hell wird",
    ]);
    expect(ids(s)).toEqual(["strasse-sterne-auto", "meer-regen-schiff"]);
    const [a, b] = songbilder(s);
    expect([a!.startMs, a!.endMs, b!.startMs, b!.endMs]).toEqual([0, 20_000, 20_000, 40_000]);
    expect(songbildAt(s, 41_000)).toBeNull();
  });

  it("singen die Zeilen von nichts, gilt das Thema des Songs; hat er keins, bleibt das Künstlerfoto", () => {
    expect(ids(lied("Ocean Eyes", leise))).toEqual(["meer-nacht-keins"]);
    expect(ids(lied("Weißt du", leise))).toEqual([]);
    // ein einzelnes Wort irgendwo ist noch kein Thema, zwei verschiedene Zeilen schon; die gleiche Zeile zählt einmal
    expect(ids(lied("Weißt du", leise, ["der Regen", "der Regen", "der Regen"]))).toEqual([]);
    expect(ids(lied("Weißt du", leise, ["der Regen fällt", "im Regen stehen"]))).toEqual(["huegel-regen-keins"]);
  });

  it("die KI-Regie nennt das Thema, der Text geht vor", () => {
    const bild = { ort: "wald", himmel: "mond", zeichen: "keins" } as const;
    expect(ids(lied("Weißt du", leise, ["la"], { bild }))).toEqual(["wald-mond-keins"]);
    expect(ids(lied("Weißt du", ["Mitten in der Stadt", ...leise.slice(1)], ["la"], { bild }))).toEqual(["stadt-mond-keins"]);
  });

  it("Schiffe fahren auf dem Wasser, Autos auf der Straße", () => {
    expect(ids(lied("x", ["Komm auf mein Boot", ...leise.slice(1)]))).toEqual(["meer-nacht-schiff"]);
    expect(ids(lied("x", ["Komm in mein Auto", ...leise.slice(1)]))).toEqual(["strasse-nacht-auto"]);
    expect(ids(lied("x", ["Ein Boot in der Wüste", ...leise.slice(1)]))).toEqual(["wueste-nacht-keins"]);
    expect(ids(lied("x", ["Mit dem Auto ans Meer", ...leise.slice(1)]))).toEqual(["meer-nacht-keins"]);
  });

  it.each([
    ["under the stars, by the ocean", "meer-sterne-keins"],
    ["Sternenhimmel über der Großstadt", "stadt-sterne-keins"],
    ["la luna y el corazón", "huegel-mond-herz"],
    ["星空 と 海", "meer-sterne-keins"],
    // Fallen: sehen, was auch immer, Rockstar, Donnerstag, im Namen des Hundes
    ["I see you, lo que sea, superstar", ""],
    ["Donnerstag bin ich wieder da", ""],
    ["we were starting something", ""],
  ])("„%s“ → %s", (zeile, id) => {
    expect(ids(lied("x", [zeile, ...leise.slice(1)]))).toEqual(id ? [id] : []);
  });

  it("jedes Wort steht nur bei einem Ort, einem Himmel, einem Zeichen", () => {
    for (const worte of [ORT_WORTE, HIMMEL_WORTE, ZEICHEN_WORTE]) {
      const alle = Object.values(worte).flatMap((t) => t.split(" "));
      expect(alle.filter((w, i) => alle.indexOf(w) !== i)).toEqual([]);
      expect(alle.filter((w) => w !== w.toLowerCase() || !w)).toEqual([]);
    }
  });

  it("blendet rein aus der Songzeit und steht nie kürzer als acht Sekunden", () => {
    for (const s of Object.values(fixtures))
      for (const b of songbilder(s)) {
        expect(b.endMs - b.startMs).toBeGreaterThanOrEqual(8000);
        expect(songbildStaerke(b, b.startMs)).toBe(0);
        expect(songbildStaerke(b, b.startMs + BLENDE_MS)).toBe(1);
        expect(songbildStaerke(b, b.endMs)).toBe(0);
      }
    expect(ids(fixtures.neonlicht!)[0]).toBe("strasse-nacht-herz");
    expect(ids(fixtures.funkenflug!)).toEqual(["strasse-sonne-auto"]);
  });

  it("?songbild= gibt das Bild vor oder schaltet es ab; Unbekanntes zählt nicht", () => {
    const mit = (search: string) => {
      vi.stubGlobal("window", { location: { search } });
      return ids(lied("x", leise));
    };
    expect(mit("?songbild=meer,sonne,schiff")).toEqual(["meer-sonne-schiff"]);
    expect(mit("?songbild=__proto__,wald")).toEqual(["wald-nacht-keins"]);
    vi.stubGlobal("window", { location: { search: "?songbild=0" } });
    expect(ids(fixtures.funkenflug!)).toEqual([]);
  });

  it("alte Regieanweisungen ohne Bild bleiben gültig", () => {
    const alt = { stage: "club", mood: "ruhig", genres: [], motto: "x", sections: [] };
    expect(sanitizeBrief(alt)).toMatchObject({ motto: "x" });
    expect(sanitizeBrief({ ...alt, bild: { ort: "meer", himmel: "sonne", zeichen: "schiff" } })?.bild?.ort).toBe("meer");
  });
});
