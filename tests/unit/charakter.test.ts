import { describe, expect, it } from "vitest";
import { showPatch } from "@/components/show/useShowLoader";
import { planChoreography } from "@/lib/dance/plan";
import {
  charakterText,
  GEWICHT,
  songtypOf,
  songtypVon,
  stimmungVon,
  textWert,
  type Merkmale,
} from "@/lib/song-context/charakter";
import { fixtures } from "@/lib/song-context/fixtures";
import type { Lyrics, SongStatic } from "@/lib/song-context/schema";
import { bandKindOf, crowdStyleFor, planBand } from "@/lib/stage/band";
import { lichtStilOf } from "@/lib/stage/licht-stil";
import { themeFor } from "@/lib/stage/themes";
import { SONGTYPEN, type Songtyp } from "@/lib/song-context/basis";

/** Songtext aus einer Zeile, `n`-mal; `sec` = Dauer je Zeile */
const text = (line: string, sec: number, n = 12): Lyrics => ({
  provider: "test",
  quality: "line",
  sections: [],
  lines: Array.from({ length: n }, (_, i) => ({ text: line, startMs: i * sec * 1000, endMs: (i + 1) * sec * 1000 })),
});
const TRAURIG = text("alone in the rain I cry", 6);
const PARTY = text("hands up everybody jump and dance tonight", 2);
const NEUTRAL = text("we walk along the river to the bridge", 4);

const song = (genres: string[], typ?: Songtyp): SongStatic => ({
  ...fixtures.neonlicht!,
  trackKey: "spotify:x",
  artists: fixtures.neonlicht!.artists.map((a) => ({ ...a, genres: [] })),
  music: { genres, typ },
});
const beide = (m: Merkmale) => {
  const s = stimmungVon(m);
  return [s?.mood, songtypVon(m, s)];
};

describe("Stimmung aus mehreren Quellen", () => {
  it("Gewichte: die Regie wiegt am meisten, das Jahr am wenigsten", () => {
    expect(GEWICHT).toEqual({ regie: 2.5, klang: 2, tags: 1, genre: 1, tempo: 0.8, text: 0.8, jahr: 0.2 });
  });

  it("überstimmt eine einzelne Quelle, die danebenliegt", () => {
    // „happy“ als Tag, aber langsam, traurig und akustisch
    const m = { genres: ["acoustic"], tags: "energetisch" as const, bpm: 68, lyrics: TRAURIG };
    expect(stimmungVon(m)!.mood).toBe("ruhig");
    // „love“/„sad“ als Tag, aber schnell, Party-Text und Dance
    expect(stimmungVon({ genres: ["dance pop"], tags: "ruhig", bpm: 128, lyrics: PARTY })!.mood).toBe("energetisch");
    expect(stimmungVon({ ...m, regie: "energetisch" })!.wert).toBeGreaterThan(stimmungVon(m)!.wert);
  });

  it("ohne Belege keine Aussage, das Jahr allein reicht nicht", () => {
    expect(stimmungVon({ genres: [] })).toBeNull();
    expect(stimmungVon({ genres: ["pop"], releaseDate: "1985-01-01" })).toBeNull();
    expect(stimmungVon({ genres: ["pop"], bpm: 105 })!.mood).toBe("mittel");
  });

  it("Tempo zählt bei Hip-Hop nicht (halbe und doppelte Zählung)", () => {
    expect(stimmungVon({ genres: ["trap"], bpm: 70 })!.stimmen.tempo).toBeUndefined();
    expect(stimmungVon({ genres: ["pop"], bpm: 70 })!.stimmen.tempo).toBe(-1);
  });

  it("gemessener Klang (echte Werte von ReccoBeats)", () => {
    const mood = (energie: number, akustisch: number, heiter: number) =>
      stimmungVon({ genres: [], klang: { energie, akustisch, heiter } })!.mood;
    expect(mood(0.32, 0.89, 0.29)).toBe("ruhig"); // Adele – Someone Like You
    expect(mood(0.2, 0.88, 0.63)).toBe("ruhig"); // Norah Jones – Don't Know Why
    expect(mood(0.45, 0.16, 0.17)).toBe("ruhig"); // Ed Sheeran – Perfect
    expect(mood(0.6, 0.32, 0.59)).toBe("mittel"); // Peter Fox – Haus am See
    expect(mood(0.9, 0, 0.73)).toBe("energetisch"); // Rammstein – Du hast
    expect(mood(0.74, 0.04, 0.83)).toBe("energetisch"); // Helene Fischer – Atemlos
    // überstimmt ein irreführendes Genre, die ruhige Popnummer mit Text wird zur Ballade
    const m = { genres: ["pop", "dance pop"], klang: { energie: 0.32, akustisch: 0.89, heiter: 0.29 }, lyrics: TRAURIG };
    expect(beide(m)).toEqual(["ruhig", "ballade"]);
    expect(charakterText(stimmungVon(m), "ballade")).toContain("aus Klang, Genre, Text");
  });

  it("Text: Wortwahl und Dichte, kurze Texte sagen nichts", () => {
    expect(textWert(TRAURIG)!).toBeLessThan(-0.5);
    expect(textWert(PARTY)!).toBeGreaterThan(0.5);
    expect(Math.abs(textWert(NEUTRAL)!)).toBeLessThan(0.2);
    expect(textWert(text("alone and crying", 5, 2))).toBeNull();
    expect(textWert(undefined)).toBeNull();
    // ohne Zeiten zählt nur die Wortwahl
    expect(textWert({ ...PARTY, quality: "plain", lines: PARTY.lines.map((l) => ({ ...l, startMs: 0, endMs: 0 })) })).toBe(1);
  });
});

describe("Songtyp", () => {
  it("aus den Genres, das wichtigste zuerst", () => {
    const typ = (...genres: string[]) => songtypVon({ genres }, null);
    expect(typ("schlager", "pop")).toBe("schlager");
    expect(typ("disco house")).toBe("disco");
    expect(typ("folk metal")).toBe("metal");
    expect(typ("reggaeton", "latin pop")).toBe("latin");
    expect(typ("german hip hop")).toBe("hiphop");
    expect(typ("trip-hop")).toBeUndefined();
    expect(typ("singer-songwriter")).toBe("akustik");
    expect(typ("deep house")).toBe("techno");
    expect(typ("pop", "rock", "jazz")).toBeUndefined();
    // Randbemerkungen ganz hinten zählen nicht
    expect(typ("pop", "rock", "indie", "british", "disco")).toBeUndefined();
  });

  it("die ruhige Rocknummer ist eine Ballade, die laute nicht; Instrumentales und Techno nie", () => {
    const m = { genres: ["rock", "hard rock"], bpm: 66, lyrics: TRAURIG };
    expect(beide(m)).toEqual(["ruhig", "ballade"]);
    expect(beide({ ...m, bpm: 140, lyrics: PARTY })).toEqual(["energetisch", undefined]);
    expect(beide({ ...m, tags: "ruhig", lyrics: undefined })).toEqual(["ruhig", undefined]);
    expect(beide({ genres: ["techno"], tags: "ruhig", regie: "ruhig", bpm: 80, lyrics: TRAURIG })).toEqual(["ruhig", "techno"]);
  });

  it("Demos haben keinen Typ, ?typ= erzwingt ihn", () => {
    for (const f of Object.values(fixtures)) expect(songtypOf(f, "")).toBeUndefined();
    expect(songtypOf(fixtures.neonlicht!, "?typ=metal")).toBe("metal");
    expect(songtypOf(fixtures.neonlicht!, "?typ=polka")).toBeUndefined();
  });
});

describe("Wirkung auf die Show", () => {
  it("Rockballade: Feuerzeuge statt Rockpublikum, weiche Farben, ruhigere Bühne – die Band bleibt", () => {
    const laut = song(["rock"]);
    const ballade = song(["rock"], "ballade");
    expect([crowdStyleFor(laut), crowdStyleFor(ballade)]).toEqual(["rock", "ballade"]);
    expect(bandKindOf(ballade)).toBe("rock");
    expect([themeFor(laut), themeFor(ballade)]).toEqual(["festival", "weltraum"]);
    expect(lichtStilOf(ballade).familie).toBe("seele");
    expect(planChoreography(ballade, 70).crowdStyle).toBe("ballade");
    // eine passende Genre-Bühne bleibt
    expect(themeFor(song(["soul"], "ballade"))).toBe("jazz");
  });

  it("Band je Typ: Hip-Hop und Disco mit DJ, Pop-Ballade am Keyboard, Latin nach Genre", () => {
    expect(bandKindOf(song(["hip hop"], "hiphop"))).toBe("dj");
    expect(bandKindOf(song(["pop"], "ballade"))).toBe("keys");
    expect(bandKindOf(song(["latin"], "latin"))).toBeNull();
    expect(planBand(song(["disco"], "disco"), ["neon-pulse", "retro-bot"])?.kind).toBe("dj");
  });

  it("jeder Typ ergibt einen gültigen Plan", () => {
    for (const typ of SONGTYPEN) expect(planChoreography(song(["pop"], typ), 120).phrases.length).toBeGreaterThan(5);
  });

  it("showPatch setzt Stimmung und Typ und nennt sie in der Diagnose", () => {
    const live: SongStatic = { ...song([]), music: { genres: [], bpmHint: 66 }, lyrics: TRAURIG };
    const r = { genres: ["rock"], mood: "energetisch" as const, brief: null, source: { tags: "quellen", brief: null } };
    const p = showPatch(live, r, true);
    expect(p.music).toMatchObject({ genres: ["rock"], mood: "mittel" });
    const ruhig = showPatch(live, { ...r, mood: undefined }, true);
    expect(ruhig.music).toMatchObject({ mood: "ruhig", typ: "ballade" });
    expect(ruhig.status!.music!.detail).toMatch(/^Ballade · ruhig \(−0,\d\d aus Genre, Tempo, Text\)$/);
    expect(charakterText(null, undefined)).toBeUndefined();
  });
});
