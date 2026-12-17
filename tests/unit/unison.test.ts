import { describe, expect, it } from "vitest";
import {
  UNISON_MAX_BARS,
  UNISON_SLACK_BARS,
  moveParts,
  planChoreography,
  type Choreography,
  type Phrase,
} from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";

/** Läuft zur Zeit t die ganze Crew dieselbe Bewegung auf denselben Schlag? */
function unisonAt(p: Phrase, order: string[], t: number): boolean {
  const parts = order.map((id) => moveParts(p.moves[id]!, p.startMs, p.endMs).findLast((x) => x.from <= t)!.part);
  return parts.every((x) => x.clip === parts[0]!.clip && x.offsetBeats === parts[0]!.offsetBeats);
}

/** Längster Gleichtakt am Stück innerhalb eines Abschnitts (Takte, im Taktraster abgetastet) */
function longestUnison(c: Choreography): number {
  let best = 0;
  let run = 0;
  let section = "";
  for (const p of c.phrases) {
    if (p.section !== section) run = 0;
    section = p.section;
    for (let t = p.startMs; t < p.endMs - 1; t += c.barMs) {
      const bar = Math.min(c.barMs, p.endMs - t) / c.barMs;
      run = p.sync && unisonAt(p, c.order, t + 1) ? run + bar : 0;
      best = Math.max(best, run);
    }
  }
  return best;
}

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
