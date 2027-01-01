import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import {
  clipTimes,
  eveningMoments,
  eveningVariety,
  longestLoop,
  repertoire,
  showMoments,
  topClipShare,
} from "@/lib/dance/variety";
import { countdownPhase, singAlongDue, type EveningPhase } from "@/lib/show/evening";
import { funkenflug } from "@/lib/song-context/fixtures/funkenflug";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { AVOID_SONGS } from "@/lib/stage/setlist";
import { FAREWELL_CLIP, WAVE_CLIP } from "@/lib/dance/clips";
import { farewellOf, layersAt } from "@/lib/dance/evaluate";
import { BOW_STYLES, type Choreography } from "@/lib/dance/typen";

/**
 * Abwechslung messen (KONZEPT Stufe 19): simulierte Abende mit 12 Songs eines Genres, mit demselben Abend-Gedächtnis
 * wie in der App (Tänze der letzten AVOID_SONGS Songs werden seltener gewählt). Die Grenzwerte halten den heutigen
 * Stand (Dezember 2026) fest: Wer die Abwechslung verbessert, zieht sie nach – zurückfallen darf sie nicht.
 * Seit „Refrain als Thema mit Variation“ (zweite Hälfte jeder Refrain-Phrase mit einem verwandten Clip) liegt der
 * häufigste Clip je Song bei höchstens 22 % statt 39 %, über den Abend 109–122 statt 95–109 verschiedene Clips (die zehn
 * häufigsten füllen 21–26 % statt 27–36 %). Seit „Schleifen brechen“ läuft derselbe Clip höchstens 5,9-mal am Stück
 * statt 18-mal, je Abend 119–133 verschiedene Clips.
 */

const GENRES = ["dance pop", "hip hop", "rock", "jazz", "soul", "schlager", "folk", "techno", "deutschrock", "latin", "ballad"];
const BPMS = [96, 104, 112, 118, 124, 128, 132, 140, 88, 100, 120, 126];
/** Bogen des Abends: Opener, Steigerung, zwei Songs Höhepunkt, Durchatmen, Zugabe (wie lib/show/evening.ts ihn bildet) */
const PHASES: EveningPhase[] = [
  "auftakt",
  "steigerung",
  "steigerung",
  "steigerung",
  "hoehepunkt",
  "hoehepunkt",
  "durchatmen",
  "steigerung",
  "steigerung",
  "steigerung",
  "steigerung",
  "zugabe",
];

function evening(genre: string): Choreography[] {
  const songs: Choreography[] = [];
  BPMS.forEach((bpm, i) => {
    const song = { ...neonlicht, trackKey: `abend-${genre}-${i}`, music: { ...neonlicht.music, genres: [genre] } };
    const avoid = new Set(songs.slice(-AVOID_SONGS).flatMap((c) => [...clipTimes(c).keys()]));
    const phase = PHASES[i]!;
    const singAlong = singAlongDue(
      songs.map((c) => ({ singAlong: !!c.singAlong })),
      phase,
    );
    const avoidEntrances = new Set(songs.slice(-AVOID_SONGS).flatMap((c) => (c.entrance ? [c.entrance] : [])));
    const avoidFarewells = new Set(songs.slice(-AVOID_SONGS).flatMap((c) => (c.farewell ? [c.farewell] : [])));
    const avoidBows = new Set(songs.slice(-AVOID_SONGS).flatMap((c) => (c.bow ? [c.bow] : [])));
    songs.push(planChoreography(song, bpm, { avoidClips: avoid, phase, singAlong, avoidEntrances, avoidFarewells, avoidBows }));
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
    // tanzt eine Figur ihren Tanz aus der Strophe im Refrain weiter, werden es selten sieben (gemessen: 1 von 60 Songs, bei Rock ebenso)
    const hoechstens = genre === "deutschrock" ? 7 : 6;
    for (const c of eveningOf(genre)) expect(longestLoop(c).repeats).toBeLessThanOrEqual(hoechstens + 1e-6);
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
    // Techno, Rap und Deutschrock tanzen bewusst nur, was zu ihnen gehört (lib/dance/auswahl.ts): weniger verschiedene, dafür passende
    const eigen = ({ techno: 48, deutschrock: 48, "hip hop": 60 } as Record<string, number>)[genre];
    expect(v.distinct).toBeGreaterThanOrEqual(eigen ?? 115);
    expect(v.top10Share).toBeLessThanOrEqual(eigen ? 0.41 : 0.28);
  });
});

describe("Show-Momente über den Abend", () => {
  // Alle Simulationen teilen die Songstruktur von Neonlicht – die Zahlen gelten je Genre gleich
  const moments = eveningMoments(eveningOf("dance pop"));

  it("Countdown nur beim Opener, auf dem Höhepunkt und bei der Zugabe (vorher 24 je Abend)", () => {
    expect(moments.countdown).toEqual({ count: 8, songs: 4 });
    eveningOf("rock").forEach((c, i) => expect(showMoments(c).countdown > 0).toBe(countdownPhase(PHASES[i]!)));
  });

  it("Mitsing-Moment höchstens jeden dritten Song, bei der Zugabe immer (vorher in jedem Song)", () => {
    expect(moments.mitsingen.songs).toBe(5);
    const sung = eveningOf("soul").map((c) => !!c.singAlong);
    sung.forEach((s, i) => {
      if (s && PHASES[i] !== "zugabe") expect(sung.slice(Math.max(0, i - 2), i)).not.toContain(true);
    });
    expect(sung.at(-1)).toBe(true);
  });

  it("Auftritt in wechselnden Fassungen: Opener winkt, keine Fassung zweimal in drei Songs (vorher immer Winken)", () => {
    for (const genre of GENRES) {
      const entrances = eveningOf(genre).map((c) => c.entrance);
      expect(entrances[0]).toBe(WAVE_CLIP);
      expect(new Set(entrances).size).toBeGreaterThanOrEqual(4);
      entrances.forEach((e, i) => expect(entrances.slice(Math.max(0, i - AVOID_SONGS), i)).not.toContain(e));
      // der Lead beginnt den Song (beim Opener nach dem Vorspann) mit der Fassung
      for (const c of eveningOf(genre))
        expect(c.phrases.find((p) => p.startMs >= (c.vorspann?.einsatzMs ?? 0))!.moves[c.order[0]!]!.clip).toBe(c.entrance);
    }
    expect(planChoreography(neonlicht, neonlicht.music.bpmHint ?? 120).entrance).toBe(WAVE_CLIP);
  });

  it("Abgang in wechselnden Fassungen: Opener und Zugabe winken, sonst nie wie die letzten Songs oder der eigene Auftritt", () => {
    for (const genre of GENRES) {
      const songs = eveningOf(genre);
      const exits = songs.map((c) => farewellOf(c));
      expect(exits[0]).toBe(FAREWELL_CLIP);
      expect(exits.at(-1)).toBe(FAREWELL_CLIP);
      expect(new Set(exits).size).toBeGreaterThanOrEqual(4);
      exits.forEach((e, i) => {
        if (i === 0 || i === exits.length - 1) return;
        expect(exits.slice(Math.max(0, i - AVOID_SONGS), i)).not.toContain(e);
        expect(e).not.toBe(songs[i]!.entrance);
      });
      // im vorletzten Takt tanzt die Crew die Geste des Songs
      for (const c of songs) {
        const t = (c.durationMs ?? 0) - 1.2 * c.barMs;
        expect(layersAt(c, c.order[0]!, t).map((l) => l.clip)).toEqual([farewellOf(c)]);
      }
    }
    expect(planChoreography(neonlicht, neonlicht.music.bpmHint ?? 120).farewell).toBe(FAREWELL_CLIP);
  });

  it("Verbeugung in wechselnden Fassungen: Opener und Zugabe gemeinsam, sonst nie wie die zwei Songs davor", () => {
    for (const genre of GENRES) {
      const bows = eveningOf(genre).map((c) => c.bow);
      expect(bows[0]).toBe("gemeinsam");
      expect(bows.at(-1)).toBe("gemeinsam");
      // vier Fassungen, gemieden werden die zwei Songs davor: mindestens drei verschiedene je Abend
      expect(new Set(bows).size).toBeGreaterThanOrEqual(3);
      for (const b of bows) expect(BOW_STYLES).toContain(b);
      bows.forEach((b, i) => {
        if (i > 0 && i < bows.length - 1) expect(bows.slice(Math.max(0, i - AVOID_SONGS), i)).not.toContain(b);
      });
    }
  });

  it("heutiger Stand der übrigen Rituale: in jedem Song (Ziel: Repertoire und Abend-Budget, KONZEPT Stufe 19)", () => {
    expect(moments.auftritt.songs).toBeLessThanOrEqual(12);
    expect(moments.abklatschen.count).toBeLessThanOrEqual(36);
    expect(moments.finale.songs).toBeLessThanOrEqual(12);
    expect(moments.abgang.songs).toBeLessThanOrEqual(12);
    // ein Höhepunkt je Refrain bleibt gewollt (Jubeln, Einschlag) – nur der Countdown davor ist rar
    expect(moments.hoehepunkt.count).toBe(36);
  });

  it("ohne Abendphase (Demos) wie beim ersten Song: Countdown vor dem ersten und dem letzten Refrain", () => {
    expect(showMoments(planChoreography(neonlicht, neonlicht.music.bpmHint ?? 120)).countdown).toBe(2);
    expect(showMoments(planChoreography(neonlicht, neonlicht.music.bpmHint ?? 120, { phase: "steigerung" })).countdown).toBe(0);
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
    const voll = longestLoop(c).repeats;
    expect(voll).toBeGreaterThan(0);
    // im halben Tempo läuft die Schleife halb so oft
    const halb = structuredClone(c);
    for (const p of halb.phrases) p.moves.a!.half = true;
    expect(longestLoop(halb).repeats).toBeCloseTo(voll / 2);
    expect(eveningVariety([c, c])).toEqual({ distinct: 2, top10Share: 1 });
  });
});
