import { describe, expect, it } from "vitest";
import { tanzauswahl } from "@/lib/dance/auswahl";
import { clubtanz, tanztClub } from "@/lib/dance/techno";
import { planChoreography } from "@/lib/dance/plan";
import { rocktanz } from "@/lib/dance/deutschrock";
import { strassentanz } from "@/lib/dance/rap";
import { RICHTUNGEN } from "@/lib/playlists/richtung";
import { bpmParam, demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";

describe("Demos in anderem Tempo und anderer Richtung (?bpm, ?richtung)", () => {
  it("Tempo aus der Adresse: 60 bis 220, alles andere zählt nicht", () => {
    expect(bpmParam("180")).toBe(180);
    expect(bpmParam("172.6")).toBe(173);
    for (const v of [undefined, "", "59", "221", "schnell", "Infinity"]) expect(bpmParam(v)).toBeUndefined();
  });

  it("ohne Angabe bleibt es derselbe Song, sonst ändern sich nur Tempo und Genre – nie die Vorlage", () => {
    for (const song of Object.values(fixtures)) {
      const vorher = structuredClone(song);
      expect(demoAnders(song, {})).toBe(song);
      const anders = demoAnders(song, { bpm: 180, richtung: "deutschrock" });
      expect({ ...anders, music: song.music }).toEqual(song);
      expect(anders.music.bpmHint).toBe(180);
      expect(demoAnders(song, { bpm: 180 }).music.genres).toEqual(song.music.genres);
      expect(song).toEqual(vorher);
    }
  });

  it("jede Richtung tanzt in jeder Demo ihre eigenen Tänze", () => {
    const tanz = { techno: clubtanz, deutschrap: strassentanz, hiphop: strassentanz, deutschrock: rocktanz };
    for (const song of Object.values(fixtures))
      for (const richtung of RICHTUNGEN) {
        const anders = demoAnders(song, { richtung });
        expect(tanzauswahl(anders, anders.music.genres).passt).toBe(tanz[richtung]);
        expect(tanztClub(anders)).toBe(richtung === "techno");
      }
  });

  it("der Tanzplan folgt dem neuen Tempo", () => {
    const song = demoAnders(fixtures.funkenflug!, { bpm: 180 });
    expect(planChoreography(song, song.music.bpmHint!).beatMs).toBeCloseTo(60_000 / 180, 6);
  });
});
