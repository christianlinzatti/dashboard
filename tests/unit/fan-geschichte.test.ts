import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import {
  FAN_FIGURES,
  FAN_SIGN,
  FAN_STEPS,
  fanAt,
  fanArrivedMs,
  fanFigure,
  fanHolder,
  fanStoryFor,
  forcedFanStory,
  planFanBuehne,
} from "@/lib/show/fan-geschichte";
import { avatars } from "@/lib/avatars/catalog";
import { fixtures } from "@/lib/song-context/fixtures";
import { signTexts, signTiles } from "@/lib/stage/fan-signs";
import { gastSpot } from "@/lib/stage/gastauftritt";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { fanStoryOf } from "@/lib/stage/setlist";

const song = fixtures.neonlicht!;
const plain = planChoreography(song, 124);
const zugabe = planChoreography(song, 124, { fan: { step: FAN_STEPS, buehne: true } });
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

describe("Geschichte im Publikum (lib/show/fan-geschichte.ts)", () => {
  it("Song für Song eine Stufe weiter vorn; erster Song ohne, nach dem Bühnenbesuch ein neuer Fan", () => {
    expect(fanStoryFor([], "auftakt")).toBeNull();
    expect(fanStoryFor([{}], "auftakt")).toBeNull();
    expect(fanStoryFor([{}], "steigerung")).toEqual({ step: 1, buehne: false });
    expect(fanStoryFor([{}, {}, {}], "hoehepunkt")).toEqual({ step: 3, buehne: false });
    expect(
      fanStoryFor(
        Array.from({ length: 9 }, () => ({})),
        "steigerung",
      )?.step,
    ).toBe(FAN_STEPS);
    expect(fanStoryFor([{}, {}], "zugabe")).toEqual({ step: 2, buehne: true });
    // direkt nach dem Bühnenbesuch keiner, danach beginnt die Geschichte von vorn
    expect(fanStoryFor([{}, { fanOnStage: true }], "steigerung")).toBeNull();
    expect(fanStoryFor([{}, { fanOnStage: true }, {}], "steigerung")).toEqual({ step: 1, buehne: false });
    // Demos: nur der eigene Song im Gedächtnis – kein Fan, auch nicht mit ?abend=zugabe
    expect(fanStoryOf([{ trackKey: song.trackKey }], song.trackKey, "zugabe")).toBeNull();
  });

  it("Demos ohne; mit Fan ändert sich sonst nichts am Plan", () => {
    for (const f of Object.values(fixtures)) expect(planChoreography(f!, 124).fan).toBeUndefined();
    const { fan, ...rest } = zugabe;
    expect(fan?.step).toBe(FAN_STEPS);
    expect(rest).toEqual(plain);
    expect(planChoreography(song, 124, { fan: { step: 2, buehne: false } }).fan).toEqual({ step: 2 });
  });

  it("Träger je Stufe näher an der Bühne, zur Zugabe der vorderste", () => {
    const dist = [9, 6, 8, 5.5, 7];
    const picks = [1, 2, 3, 4, 5].map((step) => dist[fanHolder(dist, dist.length, { step, buehne: false })]!);
    expect(picks[0]).toBe(9);
    expect(picks.at(-1)).toBe(5.5);
    for (let i = 1; i < picks.length; i++) expect(picks[i]!).toBeLessThanOrEqual(picks[i - 1]!);
    expect(dist[fanHolder(dist, dist.length, { step: 1, buehne: true })]).toBe(5.5);
    // nur die ersten `count` Träger stehen im Publikum
    expect(fanHolder(dist, 2, { step: 1, buehne: false })).toBe(0);
    expect(fanHolder(dist, 0, { step: 1, buehne: false })).toBe(-1);
  });

  it("Schild: nur der Fan trägt es, die anderen reihum die übrigen; ohne Fan wie bisher", () => {
    const texts = signTexts(song, undefined, FAN_SIGN);
    expect(texts[0]).toBe(FAN_SIGN);
    expect(signTexts(song)).not.toContain(FAN_SIGN);
    const tiles = [...signTiles(12, texts.length, { holder: 4, tile: 0 })];
    expect(tiles.filter((t) => t === 0)).toHaveLength(1);
    expect(tiles[4]).toBe(0);
    expect([...signTiles(12, 8)]).toEqual(Array.from({ length: 12 }, (_, i) => i % 8));
  });

  it("zur Zugabe: im letzten Refrain auf der Bühne, winkt, geht ab; Blitz zur Ankunft", () => {
    const b = zugabe.fan!.buehne!;
    const lastChorus = zugabe.phrases.filter((p) => p.section === "chorus").at(-1)!;
    expect(b.offMs).toBe(lastChorus.endMs);
    expect(b.onMs).toBeLessThan(b.offMs);
    expect(fanAt(b, b.inMs - 1)).toBeNull();
    expect(fanAt(b, (b.inMs + b.onMs) / 2)?.phase).toBe("kommt");
    expect(fanAt(b, (b.onMs + b.offMs) / 2)).toEqual({ phase: "da", u: 1 });
    expect(fanAt(b, (b.offMs + b.waveMs) / 2)).toEqual({ phase: "da", u: 1, wave: true });
    expect(fanAt(b, (b.waveMs + b.outMs) / 2)?.phase).toBe("geht");
    expect(fanAt(b, b.outMs)).toBeNull();
    expect(b.outMs).toBeLessThan(song.track.durationMs - 3 * zugabe.barMs);
    expect(fanArrivedMs(zugabe, b.onMs + 10)).toBe(10);
    expect(lightsAt(song, zugabe, 6, { ...base, t: b.onMs + 20 }).surge).toBeGreaterThan(0.9);
    // kurzer letzter Refrain: kein Platz
    expect(planFanBuehne([{ section: "chorus", startMs: 0, endMs: 4000 }], 2000, 60_000)).toBeNull();
    // Gast hat Vorrang (nie beide)
    expect(planChoreography(song, 124, { gast: true, fan: { step: 3, buehne: true } }).fan?.buehne).toBeUndefined();
  });

  it("kommt von links an die linke Seite des Leads (der Gast von rechts)", () => {
    const lead: [number, number] = [0, 0];
    const fan = gastSpot({ phase: "kommt", u: 0 }, lead, 0, -1);
    const gast = gastSpot({ phase: "kommt", u: 0 }, lead, 0);
    expect(fan.pos[0]).toBeLessThan(-5);
    expect(gast.pos[0]).toBeGreaterThan(5);
    expect(gastSpot({ phase: "da", u: 1 }, lead, 0, -1).pos[0]).toBeLessThan(0);
  });

  it("Figur in Alltagskleidung, nie doppelt; ?fan=…", () => {
    const ids = new Set(avatars.map((a) => a.id));
    for (const id of FAN_FIGURES) expect(ids).toContain(id);
    expect(fanFigure("x", new Set())).toBe(fanFigure("x", new Set()));
    const taken = new Set(FAN_FIGURES.slice(0, -1));
    expect(fanFigure("x", taken)).toBe(FAN_FIGURES.at(-1));
    expect(FAN_SIGN.length).toBeLessThanOrEqual(22);
    expect(forcedFanStory("?fan=3")).toEqual({ step: 3, buehne: false });
    expect(forcedFanStory("?fan=zugabe")).toEqual({ step: FAN_STEPS, buehne: true });
    expect(forcedFanStory("?fan=0")).toBeNull();
    expect(forcedFanStory("?demo=neonlicht")).toBeNull();
  });
});
