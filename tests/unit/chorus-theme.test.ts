import { describe, expect, it } from "vitest";
import { layersAt, partAt, weightShiftAt } from "@/lib/dance/evaluate";
import { THEME_MIN_BARS, planChoreography } from "@/lib/dance/plan";
import { funkenflug } from "@/lib/song-context/fixtures/funkenflug";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { Move } from "@/lib/dance/typen";
import { clipSize } from "@/lib/dance/clip-wahl";
import { lastPart, moveClips, moveParts } from "@/lib/dance/bewegung";

/**
 * Refrain als Thema mit Variation (KONZEPT Stufe 19): jede Refrain-Phrase beginnt mit der festen Routine (Wiedererkennung)
 * und antwortet in der zweiten Hälfte mit einem verwandten Clip, im Schlussrefrain mit einem größeren.
 */
const plans = [neonlicht, funkenflug].map((song) => planChoreography(song, song.music.bpmHint ?? 120));
const answerOf = (m: Move) => m.then?.find((s) => s.why === "antwort");

describe("Refrain als Thema mit Variation", () => {
  it.each(plans.map((c) => [c.trackKey, c] as const))("%s: Routine bleibt, zweite Hälfte antwortet", (_, c) => {
    const choruses = c.phrases.filter((p) => p.section === "chorus" && p.sync);
    expect(choruses.length).toBeGreaterThan(1);
    const lead = c.order[0]!;
    const routine = choruses[0]!.moves[lead]!.clip;
    for (const p of choruses) {
      const bars = Math.round((p.endMs - p.startMs) / c.barMs);
      for (const id of c.order) {
        const m = p.moves[id]!;
        expect(m.clip).toBe(routine);
        if (bars < 2 * THEME_MIN_BARS) continue;
        const answer = answerOf(m);
        expect(answer).toBeDefined();
        expect(answer!.clip).not.toBe(routine);
        // auf einem Takt, beide Hälften mindestens THEME_MIN_BARS lang
        const at = (answer!.atMs - p.startMs) / c.barMs;
        expect(at).toBeCloseTo(Math.round(at), 6);
        expect(at).toBeGreaterThanOrEqual(THEME_MIN_BARS);
        expect((p.endMs - answer!.atMs) / c.barMs).toBeGreaterThanOrEqual(THEME_MIN_BARS - 1e-6);
      }
      // alle antworten mit demselben Clip
      expect(new Set(c.order.map((id) => answerOf(p.moves[id]!)?.clip)).size).toBe(1);
    }
  });

  it("Schlussrefrain antwortet anders und nicht kleiner als die Refrains davor, die alle gleich antworten", () => {
    for (const c of plans) {
      const choruses = c.phrases.filter((p) => p.section === "chorus" && answerOf(p.moves[c.order[0]!]!));
      const lead = c.order[0]!;
      const answers = choruses.map((p) => answerOf(p.moves[lead]!)!.clip);
      expect(new Set(answers.slice(0, -1)).size).toBe(1);
      expect(answers.at(-1)).not.toBe(answers[0]);
      expect(clipSize(answers.at(-1)!)).toBeGreaterThanOrEqual(clipSize(answers[0]!));
    }
  });

  it("Wiedergabe: Wechsel zur Antwort mitten in der Phrase, mit Überblendung und Gewichtsverlagerung", () => {
    const c = plans[0]!;
    const lead = c.order[0]!;
    const p = c.phrases.find((x) => answerOf(x.moves[lead]!))!;
    const answer = answerOf(p.moves[lead]!)!;
    const at = answer.atMs;
    const before = partAt(c, lead, at - 1)!.m.clip;
    expect(before).not.toBe(answer.clip);
    expect(partAt(c, lead, at)!.m.clip).toBe(answer.clip);
    expect(partAt(c, lead, at)!.prev?.clip).toBe(before);
    // halber Schlag nach dem Wechsel: beide Clips überblendet, die Figur geht kurz in die Knie
    const mid = layersAt(c, lead, at + c.beatMs / 2);
    expect(mid.map((l) => l.clip)).toEqual([before, answer.clip]);
    expect(weightShiftAt(c, lead, at + c.beatMs / 2)).toBeGreaterThan(0);
    // einen Takt später nur noch die Antwort
    expect(layersAt(c, lead, at + c.barMs).map((l) => l.clip)).toEqual([answer.clip]);
  });

  it("die Phrase danach schließt an den letzten Wechsel an (nicht an die Routine)", () => {
    for (const c of plans) {
      const i = c.phrases.findIndex((x) => x.moves[c.order[0]!]!.then?.length);
      const next = c.phrases[i + 1];
      if (!next) continue;
      for (const id of c.order) {
        const before = lastPart(c.phrases[i]!.moves[id]!);
        const m = c.phrases[i]!.moves[id]!;
        expect(before.clip).toBe(m.then?.at(-1)?.clip ?? m.clip);
        expect(partAt(c, id, next.startMs)!.prev?.clip).toBe(before.clip);
      }
    }
  });

  it("Clips einer Bewegung für Laden und Abend-Gedächtnis", () => {
    const step = (clip: string, atMs: number) => ({ clip, atMs, clipStartMs: atMs, offsetBeats: 2, why: "schleife" as const });
    const m = { clip: "A", clipStartMs: 0, offsetBeats: 0, then: [step("B", 4000), step("A", 6000), step("C", 8000)] };
    expect(moveClips(m)).toEqual(["A", "B", "C"]);
    expect(lastPart(m)).toEqual({ clip: "C", clipStartMs: 8000, offsetBeats: 2 });
    expect(moveParts(m, 0, 10000).map(({ part, from, to }) => [part.clip, from, to])).toEqual([
      ["A", 0, 4000],
      ["B", 4000, 6000],
      ["A", 6000, 8000],
      ["C", 8000, 10000],
    ]);
    expect(moveClips({ clip: "A", clipStartMs: 0, offsetBeats: 0 })).toEqual(["A"]);
  });
});
