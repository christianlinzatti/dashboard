import { describe, expect, it } from "vitest";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import { planMitrufe } from "@/lib/live/mitruf";
import type { Ton } from "@/lib/show/ton";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { SongStatic } from "@/lib/song-context/schema";
import { crowdAt } from "@/lib/stage/crowd";
import { ohohoAt, ohohoShotAt, reaktionAt, rufeCrowd, spannungAt } from "@/lib/stage/menge-rufe";

const mit = (c: Choreography, song: SongStatic, ton: Ton) => ({ ...c, mitrufe: planMitrufe(c, song, ton) });
const ohne = (c: Choreography) => ({ ...c, mitrufe: undefined });
const rap = mit(planChoreography(neonlicht, 124, { rap: true }), neonlicht, "rap");
const rock = mit(planChoreography(neonlicht, 124, { deutschrock: true }), neonlicht, "deutschrock");
const techno = mit(planChoreography(instrumental, 132), instrumental, "techno");
const von = (c: Choreography, art: string) =>
  c.mitrufe!.filter((m) => m.art === art) as Array<{ startMs: number; endMs: number }>;

describe("Die Rufe der Menge sind zu sehen", () => {
  it("„Ohoho“: alle schwenken mit, ohne zwischen den Rufen abzusetzen", () => {
    const oho = von(rock, "oho");
    expect(oho.length).toBeGreaterThan(1);
    const [ab, bis] = [oho[0]!.startMs, oho.at(-1)!.endMs];
    expect(ohohoAt(rock, ab)).toBe(0);
    expect(ohohoAt(rock, bis)).toBe(0);
    for (let t = ab + 2 * rock.beatMs; t <= bis - 2 * rock.beatMs; t += 97) {
      expect(ohohoAt(rock, t)).toBe(1);
      const f = crowdAt(rock, t);
      expect(f.hands).toBeGreaterThan(0.9);
      expect(f).toMatchObject({ jump: 0, clap: 0, mosh: 0, sway: 1 });
    }
  });

  it("… auch wenn die Menge gerade springt und mosht", () => {
    const wild = { ...crowdAt(rock, 0), jump: 1, mosh: 1, clap: 1, wave: 1, circle: 1, phones: 1, hands: 0.2, sway: 0 };
    const f = rufeCrowd(rock, von(rock, "oho")[0]!.startMs + 2 * rock.barMs, wild);
    expect(f).toMatchObject({ jump: 0, mosh: 0, clap: 0, wave: 0, circle: 0, sway: 1 });
    expect(f.phones).toBeLessThan(0.1);
    expect(f.hands).toBeGreaterThan(0.9);
  });

  it("… und die Kamera geht zwei Takte über die Köpfe, dann von vorn auf die Menge", () => {
    const { startMs } = von(rock, "oho")[0]!;
    expect(shotAt(rock, startMs + rock.barMs)).toBe("ueberkopf");
    expect(shotAt(rock, startMs + 3 * rock.barMs)).toBe("publikum");
    expect(ohohoShotAt(rock, startMs + 4.5 * rock.barMs)).toBeNull();
    expect(ohohoShotAt(rock, startMs - 1)).toBeNull();
  });

  it("vor dem Drop gehen immer mehr Hände hoch, mit ihm ist es vorbei", () => {
    const { startMs, endMs } = von(techno, "spannung")[0]!;
    const bei = [0.1, 0.4, 0.7, 0.99].map((u) => startMs + u * (endMs - startMs));
    const hoch = bei.map((t) => spannungAt(techno, t));
    expect(hoch).toEqual([...hoch].sort((a, b) => a - b));
    expect(hoch[3]).toBeGreaterThan(0.95);
    expect(spannungAt(techno, endMs)).toBe(0);
    expect(crowdAt(techno, bei[3]!).hands).toBeGreaterThan(0.9);
    // nie weniger als ohne die Rufe
    for (const t of bei) expect(crowdAt(techno, t).hands).toBeGreaterThanOrEqual(crowdAt(ohne(techno), t).hands);
  });

  it("nach der Punchline reißen einige kurz die Arme hoch, jedes Mal andere", () => {
    const alle = von(rap, "reaktion");
    expect(alle.length).toBeGreaterThan(0);
    const { startMs } = alle[0]!;
    expect(reaktionAt(rap, startMs - 1)).toBeNull();
    expect(reaktionAt(rap, startMs)!.arme).toBe(0);
    expect(reaktionAt(rap, startMs + 300)!.arme).toBe(1);
    expect(reaktionAt(rap, startMs + 1090)!.arme).toBeLessThan(0.05);
    expect(reaktionAt(rap, startMs + 1100)).toBeNull();
    const zwei = {
      ...rap,
      mitrufe: [40_000, 50_000].map((ms) => ({ art: "reaktion" as const, startMs: ms, endMs: ms + 500, vowel: "o" as const })),
    };
    expect(reaktionAt(zwei, 40_100)!.nr).not.toBe(reaktionAt(zwei, 50_100)!.nr);
  });

  it("ohne Rufe bleibt die Menge, wie sie ist", () => {
    const { startMs } = von(rock, "oho")[0]!;
    const t = startMs + 2 * rock.barMs;
    expect(crowdAt(ohne(rock), t).hands).toBeLessThan(0.9);
    expect(ohohoAt(ohne(rock), t)).toBe(0);
    expect(spannungAt(ohne(techno), von(techno, "spannung")[0]!.endMs - 100)).toBe(0);
    expect(reaktionAt(ohne(rap), von(rap, "reaktion")[0]!.startMs + 300)).toBeNull();
  });
});
