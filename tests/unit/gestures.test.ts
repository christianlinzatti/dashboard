import { describe, expect, it } from "vitest";
import {
  HIGH_FIVE_MAX_WALK,
  HIGH_FIVE_SPACING,
  HIGH_FIVE_KINDS,
  HIP_BUMP_SHIFT,
  HIP_BUMP_SPACING,
  highFiveAt,
  highFiveCast,
  highFiveKinds,
  highFiveLine,
  highFiveMoments,
  highFivePositions,
} from "@/lib/dance/gestures";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";

const c = planChoreography(fixtures.neonlicht!, 124);
const beat = c.beatMs;
// wie in den Demos: Lead vorn in der Mitte, Crew 2 m links und rechts dahinter
const pos: Record<string, [number, number]> = { lead: [0, 0.5], l: [-2, -0.5], r: [2, -0.5] };
const at = (t: number) =>
  highFiveAt(
    c,
    t,
    () => ["r", "lead", "l"],
    () => pos,
  );

describe("Gesten zwischen Figuren: Abklatschen am Refrainende", () => {
  it("am Ende jedes Refrains, auf den kein Refrain folgt", () => {
    // Neonlicht: drei Refrains, gefolgt von Strophe, Bridge und Outro
    expect(highFiveMoments(c)).toEqual([60_000, 108_000, 144_000]);
  });

  it("Fassungen: das erste Mal hoch, danach wechselnd Faust, Low five oder Hüftstoß – nie zweimal gleich hintereinander", () => {
    const kinds = highFiveKinds(c);
    expect(kinds).toHaveLength(3);
    expect(kinds[0]).toBe("hoch");
    kinds.forEach((k, i) => i > 0 && expect(k).not.toBe(kinds[i - 1]));
    // jede Geste trägt ihre Fassung; gleiche Song, gleiche Folge
    highFiveMoments(c).forEach((m, i) => expect(at(m).hands.lead?.kind).toBe(kinds[i]));
    expect(highFiveKinds(c)).toEqual(kinds);
    // über viele Songs kommen alle Fassungen vor
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) highFiveKinds({ ...c, trackKey: `song-${i}` }).forEach((k) => seen.add(k));
    expect(seen).toEqual(new Set(HIGH_FIVE_KINDS));
  });

  it("Hüftstoß: enger in der Reihe, die Paare nacheinander im Takt – Hüfte zum Partner", () => {
    // Neonlicht: das zweite Abklatschen ist ein Hüftstoß
    expect(highFiveKinds(c)[1]).toBe("huefte");
    const hit = 108_000;
    const s = at(hit);
    expect(s.walk).toBe(1);
    expect(s.targets.lead![0] - s.targets.l![0]).toBeCloseTo(HIP_BUMP_SPACING, 9);
    // auf der Phrasengrenze stoßen links und Mitte, einen Schlag später Mitte und rechts
    expect(s.hands).toEqual({
      l: { partners: ["lead"], amount: 1, kind: "huefte" },
      lead: { partners: ["l"], amount: 1, kind: "huefte" },
    });
    const second = at(hit + beat);
    expect(second.hands.lead).toEqual({ partners: ["r"], amount: 1, kind: "huefte" });
    expect(second.hands.r).toEqual({ partners: ["lead"], amount: 1, kind: "huefte" });
    expect(second.hands.l).toBeUndefined();
    // die Hüfte geht zum Partner: links nach rechts, die Mitte erst nach links, dann nach rechts
    const placed = highFivePositions(pos, s);
    expect(placed.l![0]).toBeCloseTo(s.targets.l![0] + HIP_BUMP_SHIFT, 9);
    expect(placed.lead![0]).toBeCloseTo(-HIP_BUMP_SHIFT, 9);
    expect(highFivePositions(pos, second).lead![0]).toBeCloseTo(HIP_BUMP_SHIFT, 9);
    // die Hüften treffen sich: beide schieben zum Partner
    expect(placed.lead![0] - placed.l![0]).toBeCloseTo(HIP_BUMP_SPACING - 2 * HIP_BUMP_SHIFT, 9);
    // der zweite Stoß ist vorbei, bevor die Reihe zurückgeht
    expect(at(hit + 1.9 * beat).hands).toEqual({});
    expect(at(hit + 2 * beat).walk).toBe(1);
    expect(at(hit + 5.5 * beat).walk).toBe(0);
  });

  it("Reihe von links nach rechts um die gemeinsame Mitte, eng nebeneinander", () => {
    const line = highFiveLine(["r", "lead", "l"], pos)!;
    expect(line.order).toEqual(["l", "lead", "r"]);
    expect(line.targets.l![0]).toBeCloseTo(-HIGH_FIVE_SPACING, 9);
    expect(line.targets.lead![0]).toBeCloseTo(0, 9);
    expect(line.targets.r![1]).toBeCloseTo(-1 / 6, 9);
    // zu weit zum Hinlaufen oder allein: keine Geste
    expect(highFiveLine(["a", "b"], { a: [-4, 0], b: [4, 0] })).toBeNull();
    expect(HIGH_FIVE_MAX_WALK).toBeLessThan(4 - HIGH_FIVE_SPACING / 2);
    expect(highFiveLine(["a"], { a: [0, 0] })).toBeNull();
  });

  it("Hände treffen sich genau auf der Phrasengrenze – die Mitte klatscht mit beiden Nachbarn", () => {
    const hit = at(60_000);
    expect(hit.walk).toBe(1);
    expect(hit.hands).toEqual({
      l: { partners: ["lead"], amount: 1, kind: "hoch" },
      lead: { partners: ["l", "r"], amount: 1, kind: "hoch" },
      r: { partners: ["lead"], amount: 1, kind: "hoch" },
    });
    // vorher hinlaufen (Arme noch unten), danach Arme runter und zurück
    const early = at(60_000 - 2.5 * beat);
    expect(early.walk).toBeGreaterThan(0);
    expect(early.walk).toBeLessThan(1);
    expect(early.hands).toEqual({});
    const rising = at(60_000 - 0.75 * beat).hands.lead!.amount;
    expect(rising).toBeGreaterThan(0);
    expect(rising).toBeLessThan(1);
    expect(at(60_000 + 2 * beat).hands).toEqual({});
    expect(at(60_000 + 4 * beat).walk).toBe(0);
    // mitten im Refrain: nichts
    expect(at(50_000)).toEqual({ hands: {}, targets: {}, walk: 0 });
  });

  it("Plätze weich vom eigenen Platz in die Reihe, Unbeteiligte bleiben stehen", () => {
    const s = at(60_000);
    const placed = highFivePositions({ ...pos, band: [5, -3] }, s);
    expect(placed.l![0]).toBeCloseTo(-HIGH_FIVE_SPACING, 9);
    expect(placed.band).toEqual([5, -3]);
    const half = highFivePositions(pos, { ...s, walk: 0.5 });
    expect(half.r![0]).toBeCloseTo((2 + HIGH_FIVE_SPACING) / 2, 9);
    expect(highFivePositions(pos, { ...s, walk: 0 })).toBe(pos);
  });

  it("die Reihe steht beim Hinlaufen fest: Mitmacher und Plätze nur zum Treffer gefragt", () => {
    const seen: number[] = [];
    highFiveAt(
      c,
      60_000 - 2 * beat,
      () => ["l", "r"],
      (ms) => {
        seen.push(ms);
        return pos;
      },
    );
    expect(seen).toEqual([60_000]);
  });

  it("Duett-Sänger im Dialog oder Unisono bleiben beim Duett, sonst klatschen alle", () => {
    const order = ["mira", "kai", "crew"];
    const avatarOf = (a: string | undefined) => (a ? a.replace("artist-", "") : undefined);
    expect(highFiveCast(order, { dialog: 0, handover: 0 }, avatarOf)).toBe(order);
    const dialog = { dialog: 0.6, handover: 0, a: "artist-mira", b: "artist-kai" };
    expect(highFiveCast(order, dialog, avatarOf)).toEqual(["crew"]);
    expect(highFiveCast(order, { dialog: 0, unison: 1, handover: 0, a: "artist-mira", b: "artist-kai" }, avatarOf)).toEqual([
      "crew",
    ]);
  });
});
