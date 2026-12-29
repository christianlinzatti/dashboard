import { describe, expect, it } from "vitest";
import { MOTION } from "@/components/stage/crowd/shared";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { CLAP_KINDS, HANDS_KINDS, JUMP_KINDS, crowdKindsAt } from "@/lib/stage/crowd";

/**
 * Publikum mit mehr Repertoire (KONZEPT Stufe 19): je Song und Abschnittsart eine Fassung von Klatschen, Springen und
 * Händen; Grüppchen tanzen die nächste.
 */
const songs = Object.values(fixtures).flatMap((song) =>
  Array.from({ length: 12 }, (_, k) =>
    planChoreography(
      // ein paar davon als Rap: der hat seine feste Art (tests/unit/moshkreis.test.ts)
      {
        ...song!,
        trackKey: `publikum-${k}-${song!.trackKey}`,
        music: { ...song!.music, ...(k > 9 && { typ: "hiphop" as const }) },
      },
      124,
    ),
  ),
);

describe("Publikum mit mehr Repertoire", () => {
  it("je Song und Abschnittsart fest: jeder Refrain geht gleich mit", () => {
    for (const c of songs) {
      const bySection = new Map<string, string>();
      for (const p of c.phrases) {
        const k = JSON.stringify(crowdKindsAt(c, p.startMs + 1));
        expect(bySection.get(p.section) ?? k, `${c.trackKey} ${p.section}`).toBe(k);
        bySection.set(p.section, k);
      }
    }
  });

  it("von Song zu Song verschieden: jede Fassung kommt vor", () => {
    const seen = { clap: new Set<number>(), jump: new Set<number>(), hands: new Set<number>() };
    for (const c of songs)
      for (const p of c.phrases) {
        const k = crowdKindsAt(c, p.startMs + 1);
        seen.clap.add(k.clap);
        seen.jump.add(k.jump);
        seen.hands.add(k.hands);
      }
    expect(seen.clap.size).toBe(CLAP_KINDS.length);
    expect(seen.jump.size).toBe(JUMP_KINDS.length);
    expect(seen.hands.size).toBe(HANDS_KINDS.length);
    // ein Refrain in verschiedenen Songs: nicht immer dieselbe Fassung
    const chorus = new Set(
      songs.map((c) => JSON.stringify(crowdKindsAt(c, c.phrases.find((p) => p.section === "chorus")?.startMs ?? 0))),
    );
    expect(chorus.size).toBeGreaterThan(3);
  });

  it("Rock pogt, Balladen wippen; wo es hoch hergeht, wippt niemand nur", () => {
    for (const c of songs)
      for (const p of c.phrases) {
        const { jump } = crowdKindsAt(c, p.startMs + 1);
        if (c.crowdStyle === "rock") expect(jump).toBe(1);
        else if (c.crowdStyle === "ballade") expect(jump).toBe(2);
        else if (c.crowdStyle === null && p.energy >= 2) expect(jump).not.toBe(2);
      }
  });

  it("Shader: Fassungen je Person, Grüppchen tanzen die nächste (Zellen wie gZeal)", () => {
    for (const u of ["uClapKind", "uJumpKind", "uHandsKind"]) expect(MOTION).toContain(u);
    // Stampfen und Armwippen stehen im Shader als eigene Fassungen
    expect(MOTION).toContain("isKind(gJumpK, 3.0)");
    expect(MOTION).toContain("isKind(gHandsK, 4.0)");
    expect(MOTION).toMatch(/gClapK = mod\(uClapKind \+ alt, 3\.0\)/);
    expect(MOTION).toMatch(/alt = step\([\d.]+, hc\(cell \+ 31\.0\)\)/);
  });
});
