import { describe, expect, it } from "vitest";
import { blendBeats, layersAt } from "@/lib/dance/evaluate";
import { MIRRORED_CHORUS, planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { Choreography } from "@/lib/dance/typen";
import { moveParts } from "@/lib/dance/bewegung";

/**
 * Refrain als Thema mit Variation (KONZEPT Stufe 19), Teil (2): der zweite Refrain tanzt die Routine samt Antwort
 * seitenverkehrt – wenn danach noch ein Schlussrefrain kommt (der hat seine eigene Steigerung).
 */
// Refrain-Abschnitte: aufeinanderfolgende Refrain-Phrasen gehören zusammen
const chorusNos = (c: Choreography) => {
  const out = new Map<number, number>();
  let no = -1;
  let prev: string | undefined;
  for (const p of c.phrases) {
    if (p.section === "chorus" && prev !== "chorus") no++;
    if (p.section === "chorus") out.set(p.startMs, no);
    prev = p.section;
  }
  return out;
};
const neon = planChoreography(fixtures.neonlicht!, 124);
const variants = Object.values(fixtures).flatMap((song) =>
  Array.from({ length: 12 }, (_, k) => planChoreography({ ...song, trackKey: `refrain-spiegel-${k}` }, 124)),
);

describe("Zweiter Refrain gespiegelt", () => {
  it("Neonlicht (drei Refrains): der zweite tanzt Routine und Antwort seitenverkehrt, erster und letzter nicht", () => {
    const nos = chorusNos(neon);
    expect(Math.max(...nos.values())).toBe(2);
    for (const p of neon.phrases.filter((x) => x.section === "chorus")) {
      const mirrored = nos.get(p.startMs) === MIRRORED_CHORUS;
      for (const id of neon.order) {
        const parts = moveParts(p.moves[id]!, p.startMs, p.endMs);
        expect(parts.length).toBeGreaterThan(1); // mit Antwort
        for (const x of parts) expect(!!x.part.mirror, `${p.startMs} ${id}`).toBe(mirrored);
      }
    }
  });

  it("dieselbe Routine wie im ersten Refrain – nur seitenverkehrt", () => {
    const [first, second] = [0, 1].map((n) => neon.phrases.find((p) => chorusNos(neon).get(p.startMs) === n)!);
    for (const id of neon.order) {
      expect(second!.moves[id]!.clip).toBe(first!.moves[id]!.clip);
      expect(second!.moves[id]!.then?.map((x) => x.clip)).toEqual(first!.moves[id]!.then?.map((x) => x.clip));
    }
  });

  it("nur zwei Refrains (Funkenflug): der zweite ist der Schlussrefrain und bleibt ungespiegelt", () => {
    const c = planChoreography(fixtures.funkenflug!, 124);
    expect(Math.max(...chorusNos(c).values())).toBe(1);
    for (const p of c.phrases) for (const id of c.order) expect(p.moves[id]!.mirror).toBeUndefined();
  });

  it("in Varianten: nur im zweiten von mindestens drei Refrains und nur gemeinsam getanzt (Gleichtakt, Kanon)", () => {
    let seen = 0;
    for (const c of variants) {
      const nos = chorusNos(c);
      const last = Math.max(-1, ...nos.values());
      for (const p of c.phrases.filter((x) => x.moment !== "paare")) {
        // Bewegung und Antwort; Schleifen-Brüche dürfen auf die andere Seite wechseln (A-A-Ā-A)
        const all = c.order.flatMap((id) => [
          !!p.moves[id]!.mirror,
          ...(p.moves[id]!.then ?? []).filter((x) => x.why !== "schleife").map((x) => !!x.mirror),
        ]);
        const expected =
          p.section === "chorus" &&
          nos.get(p.startMs) === MIRRORED_CHORUS &&
          last > MIRRORED_CHORUS &&
          (p.moment === "synchron" || p.moment === "kanon");
        expect(
          all.every((m) => m === expected),
          `${c.trackKey} ${p.startMs}`,
        ).toBe(true);
        if (expected) seen++;
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it("Einstieg und Ausstieg werden übergeblendet (Seitenwechsel über zwei Schläge)", () => {
    const i = neon.phrases.findIndex((p) => chorusNos(neon).get(p.startMs) === MIRRORED_CHORUS);
    const [before, inside] = [neon.phrases[i - 1]!, neon.phrases[i]!];
    const id = neon.order[0]!;
    const from = moveParts(before.moves[id]!, before.startMs, before.endMs).at(-1)!.part;
    expect(blendBeats(neon, from, inside.moves[id]!, inside.startMs)).toBe(2);
    const layers = layersAt(neon, id, inside.startMs + 200);
    expect(layers.some((l) => l.mirror)).toBe(true);
    expect(layers.some((l) => !l.mirror)).toBe(true);
  });
});
