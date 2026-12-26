import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { longestUnison, unisonAt } from "@/lib/dance/variety";
import { fixtures } from "@/lib/song-context/fixtures";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { UNISON_MAX_BARS, UNISON_SLACK_BARS } from "@/lib/dance/plan-phrase";

const genres = ["dance pop", "hip hop", "rock", "ballad", "techno"];
// Neonlicht (Refrain mit Antwort) und das Instrumental (lange Teile ohne Wechsel)
const songs = [neonlicht, fixtures.instrumental!].flatMap((song) =>
  genres.flatMap((g) =>
    Array.from({ length: 6 }, (_, i) =>
      planChoreography({ ...song, trackKey: `gleichtakt-${g}-${i}`, music: { ...song.music, genres: [g] } }, 96 + i * 12),
    ),
  ),
);

describe("Gleichtakt höchstens 8 Takte am Stück (KONZEPT Stufe 19, neue Gruppenmuster)", () => {
  it("über viele Songs: kein Gleichtakt länger als UNISON_MAX_BARS (plus kurzer angehängter Rest)", () => {
    for (const c of songs) expect(longestUnison(c)).toBeLessThan(UNISON_MAX_BARS + UNISON_SLACK_BARS);
  });

  it("Neonlicht: der Refrain antwortet als Welle – je Platz von links nach rechts einen Schlag später", () => {
    const c = planChoreography(neonlicht, 124);
    const chorus = c.phrases.find((p) => p.section === "chorus")!;
    expect(chorus.sync).toBe(true);
    expect((chorus.endMs - chorus.startMs) / c.barMs).toBeGreaterThan(UNISON_MAX_BARS + UNISON_SLACK_BARS - 1e-6);
    const answer = (id: string) => chorus.moves[id]!.then!.find((s) => s.why === "antwort")!;
    const offsets = c.order.map((id) => answer(id).offsetBeats);
    const byX = [...c.order].sort((a, b) => chorus.positions[a]![0] - chorus.positions[b]![0]);
    const sorted = byX.map((id) => answer(id).offsetBeats);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
    expect(new Set(offsets).size).toBe(c.order.length);
    // davor im Gleichtakt, danach als Welle; ohne Nachzügler des Gleichtakts
    expect(unisonAt(chorus, c.order, chorus.startMs + c.barMs)).toBe(true);
    expect(unisonAt(chorus, c.order, answer(c.order[0]!).atMs + 1)).toBe(false);
    for (const id of c.order) expect(answer(id).followBeats).toBeUndefined();
  });

  it("ohne Wechsel bis zum achten Takt kommt ein verwandter Clip als Welle – auf einem ganzen Takt", () => {
    const waves = songs.flatMap((c) =>
      c.phrases.flatMap((p) => (p.moves[c.order[0]!]!.then ?? []).filter((s) => s.why === "welle").map((s) => ({ c, p, s }))),
    );
    expect(waves.length).toBeGreaterThan(0);
    for (const { c, p, s } of waves) {
      const bars = (s.atMs - p.startMs) / c.barMs;
      expect(bars).toBeCloseTo(Math.round(bars), 6);
      expect(bars).toBeLessThanOrEqual(UNISON_MAX_BARS + 1e-6);
      expect(bars).toBeGreaterThanOrEqual(1);
    }
  });

  it("aufeinanderfolgende Phrasen im selben Abschnitt: nach einer im Gleichtakt folgt keine zweite", () => {
    for (const c of songs)
      c.phrases.forEach((p, i) => {
        const prev = c.phrases[i - 1];
        if (!prev || prev.section !== p.section || !prev.sync || !p.sync) return;
        // die Phrase davor hat sich schon gelöst
        expect(unisonAt(prev, c.order, prev.endMs - 1)).toBe(false);
      });
  });
});
