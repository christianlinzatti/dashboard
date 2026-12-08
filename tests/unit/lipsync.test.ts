import { describe, expect, it } from "vitest";
import {
  BACKING_KEEP,
  BACKING_STEP,
  backingAt,
  ANSWER_TURN,
  answerTurn,
  backingPositions,
  BACKING_TURN,
  backingTurn,
  backingWindows,
  lineSegments,
  lipsyncTracks,
  mouthAt,
  syllablesOf,
} from "@/lib/dance/lipsync";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { derive } from "@/lib/song-context/derive";
import { hoshizora } from "@/lib/song-context/fixtures/hoshizora";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";

describe("Lippensynchron", () => {
  it("Silben aus Vokalen: a weit offen, o/u rund, e/i breit", () => {
    expect(syllablesOf("Neonlicht")).toHaveLength(2); // Vokalgruppen „eo“ und „i“
    expect(syllablesOf("Morgen")).toHaveLength(2);
    const [a] = syllablesOf("da");
    const [o] = syllablesOf("so");
    const [i] = syllablesOf("die");
    expect(a!.open).toBe(1);
    expect(o!.round).toBe(1);
    expect(i!.round).toBe(0);
    expect(syllablesOf("…")).toEqual([]);
    expect(syllablesOf("星空")).toHaveLength(2); // ohne lateinische Vokale: je Zeichen
  });

  it("Mund öffnet in der Silbe und ist dazwischen zu", () => {
    const segs = lineSegments({
      startMs: 1000,
      endMs: 2000,
      text: "la la",
      words: [
        { startMs: 1000, endMs: 1400, text: "la" },
        { startMs: 1600, endMs: 2000, text: "la" },
      ],
    });
    expect(segs).toHaveLength(2);
    expect(mouthAt(segs, 1150).open).toBeGreaterThan(0.6);
    expect(mouthAt(segs, 1500).open).toBe(0);
    expect(mouthAt(segs, 999).open).toBe(0);
    expect(mouthAt(segs, 1001).open).toBeLessThan(0.1); // öffnet erst
  });

  it("Feature-Song: jeder singt seine Zeilen, im Refrain singt die Crew leiser mit", () => {
    const byArtist = new Map(neonlicht.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    const tracks = lipsyncTracks(neonlicht, (a) => (a ? byArtist.get(a) : undefined));
    const lead = neonlicht.cast.find((c) => c.role === "lead")!.avatarId;
    const feature = neonlicht.cast.find((c) => c.role === "feature")!.avatarId;
    expect(tracks.get(lead)!.length).toBeGreaterThan(20);
    expect(tracks.get(feature)!.length).toBeGreaterThan(5);
    // eine Strophenzeile des Features: der Lead singt dort nicht
    const kaiLine = neonlicht.lyrics!.lines.find(
      (l) => l.agent && neonlicht.lyrics!.singers?.[l.agent] === neonlicht.cast.find((c) => c.role === "feature")!.artistId,
    )!;
    const mid = (kaiLine.startMs + kaiLine.endMs) / 2;
    const inChorus = neonlicht.lyrics!.sections.some((s) => s.kind === "chorus" && mid >= s.startMs && mid < s.endMs);
    if (!inChorus) expect(tracks.get(lead)!.some((s) => s.startMs <= mid && s.endMs > mid)).toBe(false);
    // Refrain: Backup singt mit, aber leiser
    const backup = neonlicht.cast.find((c) => c.role === "backup")!.avatarId;
    const chorus = neonlicht.lyrics!.sections.find((s) => s.kind === "chorus")!;
    const bk = tracks.get(backup)!.filter((s) => s.startMs >= chorus.startMs && s.startMs < chorus.endMs);
    expect(bk.length).toBeGreaterThan(0);
    expect(Math.max(...bk.map((s) => s.open))).toBeLessThanOrEqual(0.45);
  });

  it("mehrstimmig: die Hintergrundstimme singt, wer die Zeile nicht selbst singt", () => {
    const byArtist = new Map(neonlicht.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    const tracks = lipsyncTracks(neonlicht, (a) => (a ? byArtist.get(a) : undefined));
    const line = neonlicht.lyrics!.lines.find((l) => l.background)!;
    const bgWord = line.background!.words!.at(-1)!;
    const t = (bgWord.startMs + bgWord.endMs) / 2;
    const singer = byArtist.get(neonlicht.lyrics!.singers![line.agent!]!)!;
    const backing = neonlicht.cast.map((c) => c.avatarId).filter((id) => id !== singer);
    expect(backing.length).toBeGreaterThan(0);
    for (const id of backing) {
      const seg = tracks.get(id)!.find((s) => s.startMs <= t && s.endMs > t);
      expect(seg, id).toBeDefined();
      expect(seg!.open).toBeGreaterThan(0.45 * 0.5); // lauter als das leise Mitsingen im Refrain
    }
    // die Hauptstimme singt die Hintergrundstimme nicht
    expect(
      tracks.get(singer)!.some((s) => s.startMs <= t && s.endMs > t && s.startMs >= line.background!.words![0]!.startMs),
    ).toBe(false);
    // keine überlappenden Silben in einer Spur (sonst springt der Mund)
    for (const segs of tracks.values())
      for (let i = 1; i < segs.length; i++) expect(segs[i]!.startMs).toBeGreaterThanOrEqual(segs[i - 1]!.endMs - 1);
  });

  it("Hintergrundstimme mit eigenem Sänger: nur er singt sie, fast voll; die Crew nicht", () => {
    const byArtist = new Map(neonlicht.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    const idx = neonlicht.lyrics!.lines.findIndex((l) => l.background);
    const line = neonlicht.lyrics!.lines[idx]!;
    // Kai singt die Zeile, Mira (v1) das Echo
    const song = {
      ...neonlicht,
      lyrics: {
        ...neonlicht.lyrics!,
        lines: neonlicht.lyrics!.lines.map((l, i) => (i === idx ? { ...l, background: { ...l.background!, agent: "v1" } } : l)),
      },
    };
    const tracks = lipsyncTracks(song, (a) => (a ? byArtist.get(a) : undefined));
    const w = line.background!.words!.at(-1)!;
    const t = (w.startMs + w.endMs) / 2;
    const mira = byArtist.get("demo-mira")!;
    const seg = tracks.get(mira)!.find((s) => s.startMs <= t && s.endMs > t)!;
    expect(seg.open).toBeGreaterThan(0.45);
    const crew = neonlicht.cast.map((c) => c.avatarId).filter((id) => id !== mira && id !== byArtist.get("demo-kai"));
    for (const id of crew) expect(tracks.get(id)?.some((s) => s.startMs <= t && s.endMs > t) ?? false).toBe(false);
    // die Zeilenstimme singt das Echo nicht doppelt
    for (const segs of tracks.values())
      for (let i = 1; i < segs.length; i++) expect(segs[i]!.startMs).toBeGreaterThanOrEqual(segs[i - 1]!.endMs - 1);
  });

  it("Geste zur Hintergrundstimme: Zeitfenster für alle, die sie singen, weich hoch und runter", () => {
    const byArtist = new Map(neonlicht.cast.filter((c) => c.artistId).map((c) => [c.artistId!, c.avatarId]));
    const windows = backingWindows(neonlicht, (a) => (a ? byArtist.get(a) : undefined));
    // „(Takt für Takt)“ singt Mira (eigener Sänger), „(jetzt die Zeit)“ alle außer Kai
    const mira = byArtist.get("demo-mira")!;
    const kai = byArtist.get("demo-kai")!;
    const echo = neonlicht.lyrics!.lines.find((l) => l.background?.agent)!.background!.words!;
    const [a, b] = [echo[0]!.startMs, echo.at(-1)!.endMs];
    expect(windows.get(mira)).toContainEqual([a, b]);
    expect(windows.get(kai)).toBeUndefined();
    expect(backingAt(windows.get(mira), (a + b) / 2)).toBe(1);
    expect(backingAt(windows.get(mira), a - 125)).toBeCloseTo(0.5, 9);
    expect(backingAt(windows.get(mira), b + 300)).toBe(0);
    const crew = neonlicht.cast.find((c) => c.avatarId !== mira && c.avatarId !== kai)!.avatarId;
    expect(windows.get(crew)).toHaveLength(1);
  });

  it("Anzeige: bgIdx zählt die schon begonnenen Wörter der Hintergrundstimme", () => {
    const line = neonlicht.lyrics!.lines.find((l) => l.background)!;
    const [first, second] = line.background!.words!;
    expect(derive(neonlicht, first!.startMs - 10).bgIdx).toBe(-1);
    expect(derive(neonlicht, first!.startMs + 10).bgIdx).toBe(0);
    expect(derive(neonlicht, second!.startMs + 10).bgIdx).toBe(1);
    expect(derive(neonlicht, line.startMs + 10).bgIdx).toBe(-1);
  });

  it("japanischer Song nutzt die Umschrift; Instrumental ohne Lyrics bleibt stumm", () => {
    const lead = hoshizora.cast[0]!.avatarId;
    expect(lipsyncTracks(hoshizora, () => undefined).get(lead)!.length).toBeGreaterThan(10);
    expect(lipsyncTracks(instrumental, () => undefined).size).toBe(0);
  });

  it("Sänger rückt für seine Hintergrundstimme zur Hauptstimme – die Crew bleibt am Platz", () => {
    const windows = new Map<string, Array<[number, number]>>([
      ["mira", [[1000, 2000]]],
      ["crew", [[1000, 2000]]],
    ]);
    const pos = { kai: [0, 0], mira: [-2, 0], crew: [2, 0], nah: [-1, 0] } as const;
    const singers = new Set(["kai", "mira", "nah"]);
    // vorher und nachher unverändert (dasselbe Objekt)
    expect(backingPositions(pos, windows, singers, "kai", 0)).toBe(pos);
    const mid = backingPositions(pos, windows, singers, "kai", 1500);
    expect(mid.mira![0]).toBeCloseTo(-2 + BACKING_STEP, 9);
    expect(mid.crew).toEqual(pos.crew);
    expect(mid.kai).toEqual(pos.kai);
    // nie näher als BACKING_KEEP
    const close = backingPositions(pos, new Map([["nah", [[1000, 2000]] as Array<[number, number]>]]), singers, "kai", 1500);
    expect(close.nah).toEqual(pos.nah);
    expect(BACKING_KEEP).toBeGreaterThan(1);
    // sanft: auf halbem Weg der Rampe die Hälfte
    const half = backingPositions(pos, windows, singers, "kai", 1000 - 350);
    expect(half.mira![0]).toBeCloseTo(-2 + BACKING_STEP / 2, 9);
    // wer gerade selbst die Hauptstimme singt, rückt nicht
    expect(backingPositions(pos, windows, singers, "mira", 1500).mira).toEqual(pos.mira);
  });

  it("Sänger dreht sich für seine Hintergrundstimme halb zur Hauptstimme", () => {
    const windows = new Map<string, Array<[number, number]>>([
      ["mira", [[1000, 2000]]],
      ["crew", [[1000, 2000]]],
    ]);
    const pos = { kai: [0, 0], mira: [-2, 0], crew: [2, 0] } as const;
    const singers = new Set(["kai", "mira"]);
    // Kai steht rechts (+x) von Mira: Drehung nach +x, aber nur zum Teil
    expect(backingTurn("mira", pos, windows, singers, "kai", 1500)).toBeCloseTo((Math.PI / 2) * BACKING_TURN, 9);
    expect(backingTurn("mira", pos, windows, singers, "kai", 0)).toBe(0);
    expect(backingTurn("crew", pos, windows, singers, "kai", 1500)).toBe(0);
    expect(backingTurn("kai", pos, windows, singers, "kai", 1500)).toBe(0);
  });

  it("Hauptstimme dreht sich zur Antwort kurz zum Hintergrund-Sänger und wieder nach vorn", () => {
    const windows = new Map<string, Array<[number, number]>>([["mira", [[1000, 4000]]]]);
    const pos = { kai: [0, 0], mira: [-2, 0] } as const;
    const singers = new Set(["kai", "mira"]);
    const beat = 500;
    const turn = (t: number) => answerTurn("kai", pos, windows, singers, "kai", t, beat);
    expect(turn(600)).toBe(0);
    expect(turn(1200)).toBeCloseTo((-Math.PI / 2) * ANSWER_TURN, 9);
    // nach einem Schlag (plus Ausklang) wieder nach vorn, obwohl Mira weiter singt
    expect(turn(1000 + beat + 400)).toBe(0);
    expect(turn(3000)).toBe(0);
    // nur die Hauptstimme dreht sich
    expect(answerTurn("mira", pos, windows, singers, "kai", 1200, beat)).toBe(0);
  });
});
