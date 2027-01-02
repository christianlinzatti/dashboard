import { describe, expect, it } from "vitest";
import { showPatch } from "@/components/show/useShowLoader";
import { tanzauswahl } from "@/lib/dance/auswahl";
import { harttanz } from "@/lib/dance/techno";
import { nurStilClips } from "@/lib/dance/mixamo";
import { tonOf } from "@/lib/show/ton";
import { DEMO_REMIXE, demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import { mitOberbegriff } from "@/lib/song-context/genres";
import { djRemix } from "@/lib/song-context/remix";
import type { SongStatic } from "@/lib/song-context/schema";
import { musikAusTitel, richtungImTitel } from "@/lib/song-context/titel-richtung";
import { songFromTrack } from "@/lib/spotify/map";
import type { SpotifyTrack } from "@/lib/spotify/types";
import { bandKindOf, besetzungOf, crowdStyleFor, songGenres } from "@/lib/stage/band";
import { lichtStilOf } from "@/lib/stage/licht-stil";
import { themeFor } from "@/lib/stage/themes";
import { wallPattern } from "@/lib/stage/wall";

type Brief = NonNullable<SongStatic["show"]>;

/** Song wie im Live-Betrieb: aus dem Spotify-Titel, dann mit der Antwort der Regie, die vom Original erzählt */
function live(title: string, genres: string[], stage?: Brief["stage"]): SongStatic {
  const track = {
    id: "t1",
    name: title,
    duration_ms: 200_000,
    explicit: false,
    artists: [{ id: "a1", name: "Künstler" }],
    album: { name: "Album", images: [] },
  } as unknown as SpotifyTrack;
  const song = songFromTrack(track, { genres: { a1: genres }, today: "2027-03-03" });
  const brief = stage && { stage, mood: "ruhig" as const, genres, motto: "x", sections: [] };
  const antwort = { genres, mood: "ruhig", brief, source: {} } as unknown as Parameters<typeof showPatch>[1];
  return { ...song, ...showPatch(song, antwort, true) } as SongStatic;
}

const RAP = ["german hip hop", "rap"];
const ROCK = ["deutschrock", "rock"];

describe("Hardtekk und Techno am Titel erkennen", () => {
  it.each([
    ["Shape of You Hardtekk", "hardtekk"],
    ["Hardtekk Baby", "hardtekk"],
    ["Растаман (Hardtekk Remix) – ultra sped up", "hardtekk"],
    ["RITMO (HARDTEK REMIX)", "hardtekk"],
    ["Chasing Cars (HardTekk-Remix)", "hardtekk"],
    ["Penis Tanken (Hardtekk_Remix)", "hardtekk"],
    ["Molotov (Tekkno Edit)", "hardtekk"],
    ["Homeoffice Party (Tekk Remix)", "hardtekk"],
    ["Song - Tekk Edit", "hardtekk"],
    ["Song (Tekk)", "hardtekk"],
    ["BASSTEKK (Slowed & Reverb)", "hardtekk"],
    ["Hung Up (Schranz Remix)", "schranz"],
    ["Jump (Hardstyle Remix)", "hardstyle"],
    ["I KISSED A GIRL HARDSTYLE", "hardstyle"],
    ["Ichibang (Toïo 'Frenchcore' Remix)", "gabber"],
    ["FE!N (Hard Techno Edit)", "hard techno"],
    ["Ella, elle l'a (Techno Remix)", "techno"],
    ["VIELLEICHT VIELLEICHT (Techno)", "techno"],
    ["Paradise (Techno Sped Up)", "techno"],
    ["Hohe Tannen (Dark Techno Edit)", "techno"],
  ])("„%s“ → %s", (title, genre) => {
    expect(richtungImTitel(title)).toEqual(mitOberbegriff([genre]));
    expect(richtungImTitel(title)!.some((g) => g.includes("techno") || g === "hardstyle")).toBe(true);
  });

  it.each([
    "Techno",
    "Techno (Live)",
    "Techno (feat. Waka Flocka Flame)",
    "Nobody Listen to Techno (Radio Edit)",
    "Techno & Tequila",
    "Technology",
    "This Beat Is Technotronic (Single Mix)",
    "Tekk",
    "Tekken",
    "TEKKEN (feat. Simba La Rue)",
    "Gabber",
    "Hardstyle",
    "Hardcore (Remix)",
    "Paradise (PNAU Remix)",
    "Song (feat. MC Hardtekk)",
    "Song feat. Tekkno Boys",
    "Hardtekk Nacht (Acoustic Version)",
    "Song (Sped Up)",
    "Architektur",
    "Autotek",
  ])("„%s“ sagt nichts über die Richtung", (title) => expect(richtungImTitel(title)).toBeNull());

  it("verlangsamte Fassungen gelten nicht als energiegeladen", () => {
    expect(musikAusTitel("Song (Hardtekk)")?.mood).toBe("energetisch");
    expect(musikAusTitel("Song (Hardtekk) (Slowed)")).toEqual({ genres: ["hardtekk", "techno"], typ: "techno" });
  });

  it.each([
    ["Rap", RAP, "hinterhof"],
    ["Deutschrock", ROCK, "zeche"],
    ["Soul", ["soul", "jazz"], "jazz"],
  ] as const)("%s als „(Hardtekk Remix)“ läuft ganz als Techno, auch wenn die Regie das Original meint", (_, genres, stage) => {
    for (const regie of [undefined, stage]) {
      const song = live("Song (XY Hardtekk Remix)", [...genres], regie);
      expect([song.music.typ, song.music.mood, song.music.genres]).toEqual(["techno", "energetisch", ["hardtekk", "techno"]]);
      expect([bandKindOf(song), besetzungOf(song), crowdStyleFor(song), tonOf(song, "")]).toEqual([
        "dj",
        ["dj"],
        "techno",
        "techno",
      ]);
      expect([themeFor(song), themeFor(song, "auto", undefined, stage)]).toEqual(["lagerhalle", "lagerhalle"]);
      expect([lichtStilOf(song).familie, wallPattern(song)]).toEqual(["elektronik", "tunnel"]);
      expect(tanzauswahl(song, songGenres(song)).passt).toBe(harttanz);
      expect(nurStilClips(songGenres(song)).has("Eigen_Hakken")).toBe(true);
      // der Künstler bleibt, wer er ist
      expect(song.artists[0]!.genres).toEqual(mitOberbegriff([...genres]));
    }
    // das Original bleibt, wie es war
    const original = live("Song", [...genres], stage);
    expect([original.music.typ === "techno", themeFor(original)]).toEqual([false, stage]);
  });

  it("die Regie darf den Club wählen, und die Gitarre aus den Credits spielt nicht mit", () => {
    const song = live("Song (Hardtekk Remix)", ROCK, "club");
    expect(themeFor(song)).toBe("club");
    const instrumente = { liste: ["gitarre" as const, "schlagzeug" as const], quelle: "credits" as const };
    expect(besetzungOf({ ...song, music: { ...song.music, instrumente } })).toEqual(["dj"]);
  });

  it("ein Remix ohne Richtung tanzt weiter House im Club", () => {
    const song = live("Song (PNAU Remix)", RAP);
    expect([djRemix(song), djRemix(live("Song (XY Hardtekk Remix)", RAP))]).toEqual([true, false]);
    expect([themeFor(song), song.music.genres]).toEqual(["club", mitOberbegriff(RAP)]);
    expect(crowdStyleFor(song)).not.toBe("techno");
  });

  it("Demos als Remix (?remix=hardtekk) – ohne Angabe derselbe Song, und keine Demo heißt von selbst so", () => {
    for (const song of Object.values(fixtures)) {
      expect(richtungImTitel(song.track.title)).toBeNull();
      for (const remix of DEMO_REMIXE) {
        const anders = demoAnders(song, { remix });
        expect([anders.track.title, anders.music.typ]).toEqual([`${song.track.title} (${remix} Remix)`, "techno"]);
        expect([crowdStyleFor(anders), themeFor(anders)]).toEqual(["techno", "lagerhalle"]);
      }
    }
  });
});
