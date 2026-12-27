import { describe, expect, it } from "vitest";
import { avatars } from "@/lib/avatars/catalog";
import { planChoreography } from "@/lib/dance/plan";
import { bandKind, bandKindOf, besetzungOf, crowdStyleFor, planBand } from "@/lib/stage/band";
import { djModus } from "@/lib/stage/dj-modus";
import { funkenflug } from "@/lib/song-context/fixtures/funkenflug";
import { djRemix, REMIX_GENRES } from "@/lib/song-context/remix";
import { genreBias } from "@/lib/dance/clips";
import { mixamoGenreBias } from "@/lib/dance/mixamo";
import { clipTimes } from "@/lib/dance/variety";
import { abendrot } from "@/lib/song-context/fixtures/abendrot";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { loadedMixamo } from "@/lib/dance/mixamo-loader";
import { mixamoById } from "@/lib/dance/mixamo";

const all = avatars.map((a) => a.id);

describe("Band nach Genre", () => {
  it("bei etwa jedem dritten Song legt der Kraken auf, in Demos nie", () => {
    const djs = (prefix: string) =>
      Array.from({ length: 300 }, (_, i) => planBand({ ...instrumental, trackKey: `${prefix}${i}` }, all)!.members[0]!.avatarId);
    const kraken = djs("spotify:track:").filter((id) => id === "kraken-dj").length;
    expect(kraken).toBeGreaterThan(60);
    expect(kraken).toBeLessThan(140);
    expect(djs("demo-")).not.toContain("kraken-dj");
  });

  it("DJ bei Techno, Gitarre + Bass + Schlagzeug bei Rock, Keyboard bei Jazz/Soul, sonst keine", () => {
    expect(bandKind(["techno"])).toBe("dj");
    expect(bandKind(["deep house"])).toBe("dj");
    expect(bandKind(["indie rock"])).toBe("rock");
    expect(bandKind(["heavy metal"])).toBe("rock");
    expect(bandKind(["jazz"])).toBe("keys");
    expect(bandKind(["neo soul"])).toBe("keys");
    expect(bandKind(["dance pop", "german hip hop"])).toBeNull();
    expect(planBand(neonlicht, all)).toBeNull();
    expect(planBand(instrumental, all)?.kind).toBe("dj");
    expect(planBand(abendrot, all)?.kind).toBe("keys");
    const rock = planBand({ ...neonlicht, music: { ...neonlicht.music, genres: ["rock"] } }, all)!;
    expect(rock.members.map((m) => m.role).sort()).toEqual(["bass", "gitarre", "schlagzeug"]);
  });

  it("Musiker sind Avatare, die nicht schon tanzen – bevorzugt passende Typen", () => {
    for (const song of [instrumental, abendrot, { ...neonlicht, music: { ...neonlicht.music, genres: ["rock"] } }]) {
      const band = planBand(song, all)!;
      const cast = new Set(song.cast.map((c) => c.avatarId));
      for (const m of band.members) expect(cast.has(m.avatarId)).toBe(false);
      expect(new Set(band.members.map((m) => m.avatarId)).size).toBe(band.members.length);
    }
    const rock = planBand({ ...neonlicht, cast: [], music: { ...neonlicht.music, genres: ["punk"] } }, all)!;
    expect(rock.members.find((m) => m.role === "gitarre")?.avatarId).toBe("ember-rock");
    // keine freien Avatare → keine Band
    expect(
      planBand(
        instrumental,
        instrumental.cast.map((c) => c.avatarId),
      ),
    ).toBeNull();
  });

  it("Regie-Genres (KI) zählen mit", () => {
    const show = { stage: "club" as const, mood: "mittel" as const, genres: ["techno"], motto: "x", sections: [] };
    expect(planBand({ ...neonlicht, show }, all)?.kind).toBe("dj");
  });

  it("Remix: DJ allein am Pult statt der Band des Originals", () => {
    const titel = (title: string) => ({ ...funkenflug, track: { ...funkenflug.track, title } });
    const original = titel("Paradise");
    const remix = titel("Paradise (Fedde Le Grand Remix)");
    expect(bandKindOf(original)).toBe("rock");
    expect(besetzungOf(remix)).toEqual(["dj"]);
    expect(planBand(remix, all)!.members.map((m) => m.role)).toEqual(["dj"]);
    // auch wenn Credits oder Songtyp noch vom Original stammen
    const credits = { liste: ["gitarre", "bass", "schlagzeug"] as const, quelle: "credits" as const };
    const music = { ...funkenflug.music, typ: "ballade" as const, instrumente: { ...credits, liste: [...credits.liste] } };
    expect(besetzungOf({ ...remix, music })).toEqual(["dj"]);
    expect([crowdStyleFor({ ...original, music }), crowdStyleFor({ ...remix, music })]).toEqual(["ballade", null]);
    // Soli spielt der DJ; ohne Lyrics übernimmt der DJ-Modus
    const soli = new Set(planChoreography(remix, 124).phrases.flatMap((p) => p.solo ?? []));
    expect([...soli].every((s) => s === "dj")).toBe(true);
    expect([djModus({ ...original, lyrics: undefined }), djModus({ ...remix, lyrics: undefined })]).toEqual([false, true]);
  });

  it("Remix: die Crew tanzt House statt des Genres des Originals", () => {
    const genres = ["rock", "ballad", "latin"];
    // Anteil der Tanzzeit mit Clips aus Techno und House, über mehrere Songs gemittelt
    const elektronisch = new Set([...genreBias(REMIX_GENRES), ...mixamoGenreBias(REMIX_GENRES)]);
    const anteil = (title: string, genre: string) => {
      let [house, alle] = [0, 0];
      for (let i = 0; i < 6; i++) {
        const track = { ...neonlicht.track, title };
        const song = { ...neonlicht, trackKey: `remix-${i}`, track, music: { ...neonlicht.music, genres: [genre] } };
        for (const [clip, ms] of clipTimes(planChoreography(song, 124))) {
          alle += ms;
          if (elektronisch.has(clip)) house += ms;
        }
      }
      return house / alle;
    };
    for (const g of genres) {
      const [original, remix] = [anteil("X", g), anteil("X (PNAU Remix)", g)];
      expect(remix, `${g}: ${original.toFixed(2)} → ${remix.toFixed(2)}`).toBeGreaterThan(original * 1.8);
    }
    // gleiche Tänze, egal woher das Original kommt
    expect(anteil("X (PNAU Remix)", "rock")).toBe(anteil("X (PNAU Remix)", "latin"));
  });

  it("Remix vom Pult: nur mit Namen oder tanzbar, nicht neu abgemischt oder akustisch", () => {
    const dj = (title: string, search = "") => djRemix({ track: { title } }, search);
    for (const t of ["X - PNAU Remix", "X (Remix by Clawfinger)", "X (Extended Club Remix)", "X (Dance Remix)"])
      expect(dj(t), t).toBe(true);
    for (const t of [
      "X",
      "X - Remix",
      "X (Official Remix)",
      "X - 2011 Remix",
      "X (Stereo Remix)",
      "X (Piano Remix)",
      "X - Radio Mix",
    ])
      expect(dj(t), t).toBe(false);
    expect(dj("X", "?remix=1")).toBe(true);
  });

  it("Instrument-Animationen liegen im Katalog", () => {
    for (const id of ["Mixamo_PlayingDrums", "Mixamo_GuitarPlaying"]) expect(mixamoById.get(id)?.file).toBeTruthy();
    expect(loadedMixamo).toBeTypeOf("function");
  });
});
