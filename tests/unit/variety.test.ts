import { describe, expect, it } from "vitest";
import { planChoreography, type Choreography } from "@/lib/dance/plan";
import { clipTimes, eveningVariety, longestLoop, repertoire, topClipShare } from "@/lib/dance/variety";
import { funkenflug } from "@/lib/song-context/fixtures/funkenflug";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { AVOID_SONGS } from "@/lib/stage/setlist";

/**
 * Abwechslung messen (KONZEPT Stufe 19): simulierte Abende mit 12 Songs eines Genres, mit demselben Abend-Gedächtnis
 * wie in der App (Tänze der letzten AVOID_SONGS Songs werden seltener gewählt). Die Grenzwerte halten den heutigen
 * Stand (Dezember 2026) fest: Wer die Abwechslung verbessert, zieht sie nach – zurückfallen darf sie nicht.
 * Seit „Refrain als Thema mit Variation“ (zweite Hälfte jeder Refrain-Phrase mit einem verwandten Clip) liegt der
 * häufigste Clip je Song bei höchstens 22 % statt 39 %, über den Abend 109–122 statt 95–109 verschiedene Clips (die zehn
 * häufigsten füllen 21–26 % statt 27–36 %). Seit „Schleifen brechen“ läuft derselbe Clip höchstens 5,9-mal am Stück
 * statt 18-mal, je Abend 119–133 verschiedene Clips.
 */

const GENRES = ["dance pop", "hip hop", "rock", "jazz", "soul", "schlager", "folk", "techno", "latin", "ballad"];
const BPMS = [96, 104, 112, 118, 124, 128, 132, 140, 88, 100, 120, 126];

function evening(genre: string): Choreography[] {
  const songs: Choreography[] = [];
  BPMS.forEach((bpm, i) => {
    const song = { ...neonlicht, trackKey: `abend-${genre}-${i}`, music: { ...neonlicht.music, genres: [genre] } };
    const avoid = new Set(songs.slice(-AVOID_SONGS).flatMap((c) => [...clipTimes(c).keys()]));
    songs.push(planChoreography(song, bpm, { avoidClips: avoid }));
  });
  return songs;
}

const evenings = new Map(GENRES.map((g) => [g, evening(g)]));
const eveningOf = (genre: string) => {
  const songs = evenings.get(genre);
  if (!songs) throw new Error(`kein Abend für ${genre}`);
  return songs;
};

describe("Abwechslung im Song", () => {
  it.each(GENRES)("%s: kein Clip beherrscht einen Song (Anteil an der Tanzzeit)", (genre) => {
    for (const c of eveningOf(genre)) expect(topClipShare(c).share).toBeLessThanOrEqual(0.25);
  });

  it.each(GENRES)("%s: dieselbe Schleife läuft nicht ewig am Stück", (genre) => {
    for (const c of eveningOf(genre)) expect(longestLoop(c).repeats).toBeLessThanOrEqual(6);
  });

  it("Demos: kein Clip über 20 % der Tanzzeit (vor der Refrain-Variation: fast ein Drittel)", () => {
    for (const song of [neonlicht, funkenflug]) {
      expect(topClipShare(planChoreography(song, song.music.bpmHint ?? 120)).share).toBeLessThanOrEqual(0.2);
    }
  });
});

describe("Abwechslung über den Abend", () => {
  it.each(GENRES)("%s: viele verschiedene Tänze, die zehn häufigsten füllen nicht den Abend", (genre) => {
    const v = eveningVariety(eveningOf(genre));
    expect(v.distinct).toBeGreaterThanOrEqual(115);
    expect(v.top10Share).toBeLessThanOrEqual(0.28);
  });
});

describe("Repertoire je Genre", () => {
  it.each(GENRES)("%s: genug Clips auf dem Höhepunkt (Energie 3) und im Ruhigen (Energie 0)", (genre) => {
    expect(repertoire([genre], 3).length).toBeGreaterThanOrEqual(10);
    expect(repertoire([genre], 0).length).toBeGreaterThanOrEqual(19);
  });
});

describe("Messfunktionen", () => {
  it("Anteile und Schleifen an einer kleinen Choreografie", () => {
    const phrase = (startMs: number, endMs: number, a: string, b: string) => ({
      startMs,
      endMs,
      moves: { a: { clip: a, clipStartMs: startMs, offsetBeats: 0 }, b: { clip: b, clipStartMs: startMs, offsetBeats: 0 } },
    });
    const c = {
      beatMs: 500,
      order: ["a", "b"],
      phrases: [phrase(0, 4000, "Mixamo_Jump_alt", "Idle_Breathe"), phrase(4000, 8000, "Mixamo_Jump_alt", "Dance_Waltz")],
    } as unknown as Choreography;
    // Ruhepose zählt nicht: 8 s Sprung, 4 s Walzer
    expect(topClipShare(c)).toEqual({ clip: "Mixamo_Jump_alt", share: 8 / 12 });
    expect(longestLoop(c).clip).toBe("Mixamo_Jump_alt");
    expect(longestLoop(c).repeats).toBeGreaterThan(0);
    expect(eveningVariety([c, c])).toEqual({ distinct: 2, top10Share: 1 });
  });
});
