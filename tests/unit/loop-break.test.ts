import { describe, expect, it } from "vitest";
import { mixamoById } from "@/lib/dance/mixamo";
import { moveParts, planChoreography, type Choreography, type Phrase } from "@/lib/dance/plan";
import { funkenflug } from "@/lib/song-context/fixtures/funkenflug";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";

/**
 * Schleifen brechen (KONZEPT Stufe 19): nach LOOP_MAX_REPEATS Wiederholungen eines Clips tanzt die Figur eine Weile einen
 * verwandten und kehrt zurück (A-A-B-A); im Gleichtakt alle zugleich, im Refrain bei jeder Wiederkehr gleich.
 */
const plans = [neonlicht, funkenflug].map((song) => planChoreography(song, song.music.bpmHint ?? 120));
const breaks = (p: Phrase, id: string) => (p.moves[id]!.then ?? []).filter((s) => s.why === "schleife");
const each = plans.map((c) => [c.trackKey, c] as const);

describe("Schleifen brechen", () => {
  it.each(each)("%s: Brüche auf ganzen Takten, nur bei Clips mit gemessener Länge", (_, c: Choreography) => {
    let n = 0;
    for (const p of c.phrases)
      for (const id of c.order) {
        const parts = moveParts(p.moves[id]!, p.startMs, p.endMs);
        parts.forEach(({ part, from }, k) => {
          if (!k || p.moves[id]!.then![k - 1]!.why !== "schleife") return;
          n++;
          const bars = (from - p.startMs) / c.barMs;
          expect(bars).toBeCloseTo(Math.round(bars), 6);
          // gebrochen wurde ein Clip mit Länge (Mixamo); jeder Teil mindestens einen Takt
          const broken = parts[k - 1]!.part.clip;
          if (part.clip !== broken) expect(mixamoById.get(broken)?.beats ?? mixamoById.get(part.clip)?.beats).toBeTruthy();
        });
        for (const { from, to } of parts) expect(to - from).toBeGreaterThanOrEqual(c.barMs - 1e-6);
      }
    expect(n).toBeGreaterThan(0);
  });

  it.each(each)("%s: nach dem Partner zurück zum Clip (A-A-B-A)", (_, c: Choreography) => {
    let back = 0;
    for (const p of c.phrases)
      for (const id of c.order) {
        const parts = moveParts(p.moves[id]!, p.startMs, p.endMs).map((x) => x.part.clip);
        for (let k = 2; k < parts.length; k++) if (parts[k] === parts[k - 2] && parts[k] !== parts[k - 1]) back++;
      }
    expect(back).toBeGreaterThan(0);
  });

  it.each(each)("%s: im Gleichtakt und Kanon wechseln alle zugleich in denselben Clip", (_, c: Choreography) => {
    for (const p of c.phrases) {
      if (p.moment !== "synchron" && p.moment !== "kanon") continue;
      const lead = breaks(p, c.order[0]!).map((s) => [s.atMs, s.clip]);
      for (const id of c.order) expect(breaks(p, id).map((s) => [s.atMs, s.clip])).toEqual(lead);
    }
  });

  it("Refrains sehen bei jeder Wiederkehr gleich aus (ohne den Schlussrefrain)", () => {
    for (const c of plans) {
      const lead = c.order[0]!;
      const choruses = c.phrases.filter((p) => p.section === "chorus" && p.sync);
      const shape = (p: Phrase) =>
        moveParts(p.moves[lead]!, p.startMs, p.endMs).map(({ part, from }) => [
          part.clip,
          Math.round((from - p.startMs) / c.barMs),
        ]);
      for (const p of choruses.slice(1, -1)) expect(shape(p)).toEqual(shape(choruses[0]!));
    }
  });
});
