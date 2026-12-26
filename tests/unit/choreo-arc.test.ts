import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { bestEntry, poseBeats, poseDistance } from "@/lib/dance/poses";
import { CLIP_TRAITS } from "@/lib/dance/traits";
import { fixtures } from "@/lib/song-context/fixtures";
import { sectionFit } from "@/lib/dance/clip-wahl";
import { lastPart } from "@/lib/dance/bewegung";

const plans = Object.values(fixtures).map((s) => ({ s, c: planChoreography(s, s.music.bpmHint ?? 120) }));
const size = (clip: string) => {
  const t = CLIP_TRAITS[clip]?.tags;
  return t ? t.reach / 4 + t.armsUp * 0.5 + t.jump * 0.6 + t.bounce * 2 : null;
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1);

describe("Choreografie nach Songstruktur (lib/dance/plan.ts)", () => {
  it("Refrain: jede Wiederholung tanzt dieselbe Routine (Wiedererkennung)", () => {
    let checked = 0;
    for (const { c } of plans) {
      const routines = c.phrases.filter((p) => p.section === "chorus" && p.sync).map((p) => p.moves[c.order[0]!]!.clip);
      if (routines.length < 2) continue;
      expect(new Set(routines).size, c.trackKey).toBe(1);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("Schlussrefrain ist der Höhepunkt: mindestens so viel Energie wie jeder Refrain davor", () => {
    for (const { s, c } of plans) {
      if (s.show) continue; // Regie (KI) gibt die Energie vor
      const chorus = c.phrases.filter((p) => p.section === "chorus");
      if (chorus.length < 2) continue;
      const last = chorus.at(-1)!;
      for (const p of chorus) expect(last.energy, c.trackKey).toBeGreaterThanOrEqual(p.energy);
    }
  });

  it("Strophen zurückhaltender als Refrains (gemessene Größe der Bewegung)", () => {
    const sizes = (kind: string) =>
      plans.flatMap(({ c }) =>
        c.phrases
          .filter((p) => p.section === kind)
          .flatMap((p) => Object.values(p.moves).map((m) => size(m.clip)))
          .filter((x): x is number => x !== null),
      );
    expect(mean(sizes("verse"))).toBeLessThan(mean(sizes("chorus")));
    // die Bewertung selbst: großer Clip passt in den Refrain besser als in die Strophe
    const big = Object.keys(CLIP_TRAITS).sort((a, b) => (size(b) ?? 0) - (size(a) ?? 0))[0]!;
    expect(sectionFit(big, "chorus")).toBeGreaterThan(sectionFit(big, "verse"));
  });

  it("Übergänge: der neue Clip setzt mit der Pose ein, die am besten an die alte anschließt", () => {
    let better = 0;
    let total = 0;
    for (const { c } of plans)
      c.phrases.forEach((p, i) => {
        const prev = c.phrases[i - 1];
        // nach dem Vorspann kommt die Band erst auf die Bühne – kein Anschluss an die Ruhehaltung davor
        if (!prev || prev.endMs === c.vorspann?.einsatzMs) return;
        for (const id of c.order) {
          // mit Refrain-Variation schließt die Phrase an deren zweiten Teil an
          const [a, b] = [lastPart(prev.moves[id]!), p.moves[id]!];
          // Kanon, Frage–Antwort und die gespiegelte Figur eines Paars folgen bewusst der Phase einer anderen
          if (
            a.clip === b.clip ||
            !poseBeats(a.clip) ||
            !poseBeats(b.clip) ||
            p.moment === "kanon" ||
            p.moment === "frage" ||
            b.mirror
          )
            continue;
          const beatOld = Math.round(((p.startMs - a.clipStartMs) / 1000) * c.timeScale * 2 + a.offsetBeats);
          const chosen = poseDistance(a.clip, beatOld, b.clip, b.offsetBeats);
          const fromStart = poseDistance(a.clip, beatOld, b.clip, 0);
          total++;
          if (chosen <= fromStart + 1e-9) better++;
          if (!p.sync) expect(b.offsetBeats).toBe(bestEntry(a.clip, beatOld, b.clip));
        }
      });
    expect(total).toBeGreaterThan(5);
    expect(better / total).toBeGreaterThan(0.9);
  });
});

describe("Geste des Sängers (crowdGestureAt)", () => {
  it("zum Einsatz von Vorrefrain und Refrain, sonst nicht", async () => {
    const { crowdGestureAt } = await import("@/lib/dance/evaluate");
    const { c } = plans[0]!;
    const chorus = c.phrases.find((p) => p.section === "chorus" && p.moment !== "solo")!;
    expect(crowdGestureAt(c, chorus.startMs + c.beatMs * 2.5)).toBeCloseTo(1);
    expect(crowdGestureAt(c, chorus.startMs + c.beatMs * 8)).toBe(0);
    const verse = c.phrases.find((p) => p.section === "verse")!;
    expect(crowdGestureAt(c, verse.startMs + c.beatMs * 2.5)).toBe(0);
  });
});
