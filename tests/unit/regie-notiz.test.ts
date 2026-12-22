import { afterEach, describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { memoryCache } from "@/lib/lyrics/cache";
import { runCommand } from "@/lib/live/run-command";
import { createNotizStore } from "@/lib/server/notiz-store";
import {
  DUNKEL_BARS,
  forcedNotizen,
  mitNotizCues,
  notizDunkel,
  notizDunkelAt,
  notizenSchema,
  notizStore,
  orteIn,
  ortLabel,
  type RegieNotiz,
} from "@/lib/show/regie-notiz";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { songContext } from "@/lib/song-context/store";
import { planEffects } from "@/lib/stage/effects";
import { lightsAt, NOTIZ_VEIL } from "@/lib/stage/lights";
import { blocksOf } from "@/lib/stage/show-arc";
import { THEMES } from "@/lib/stage/themes";

const c = planChoreography(neonlicht, 124);
const refrains = blocksOf(c).filter((b) => b.section === "chorus");
const bridge = blocksOf(c).find((b) => b.section === "bridge")!;
const cues = planEffects(c, THEMES.festival);

describe("Regie-Notizen", () => {
  it("Orte, die der Song hat", () => {
    expect(orteIn(c)).toEqual(["erster-refrain", "jeder-refrain", "letzter-refrain", "bridge", "ende"]);
    expect(orteIn({ phrases: c.phrases.filter((p) => p.section === "verse") })).toEqual(["ende"]);
  });

  it("Effekt am gewählten Ort – nur dazu, nur was die Bühne hat, nicht doppelt", () => {
    const n: RegieNotiz[] = [{ ort: "erster-refrain", aktion: "co2" }];
    const ohne = cues.filter((q) => q.kind !== "co2");
    const mit = mitNotizCues(ohne, n, c, THEMES.festival.effects);
    expect(mit.filter((q) => !ohne.includes(q)).map((q) => [q.kind, q.startMs])).toEqual([["co2", refrains[0]!.startMs]]);
    expect(mit.map((q) => q.startMs)).toEqual(mit.map((q) => q.startMs).sort((a, b) => a - b));
    // noch einmal dieselbe Notiz: steht schon im Plan
    expect(mitNotizCues(mit, n, c, THEMES.festival.effects)).toBe(mit);
    expect(mitNotizCues(cues, n, c, ["konfetti"])).toBe(cues);
    expect(mitNotizCues(cues, [], c, THEMES.festival.effects)).toBe(cues);
    const jeder = mitNotizCues([], [{ ort: "jeder-refrain", aktion: "co2" }], c, ["co2"]);
    expect(jeder.map((q) => q.startMs)).toEqual(refrains.map((b) => b.startMs));
    const stelle = mitNotizCues([], [{ ort: "stelle", ms: 12_000, aktion: "co2" }], c, ["co2"]);
    expect(stelle.map((q) => q.startMs)).toEqual([12_000]);
    expect(mitNotizCues([], [{ ort: "stelle", ms: 9e6, aktion: "co2" }], c, ["co2"])).toEqual([]);
  });

  it("dunkel: ganze Bridge, im Refrain nur zwei Takte; das Licht folgt", () => {
    expect(notizDunkel([{ ort: "bridge", aktion: "dunkel" }], c)).toEqual([{ startMs: bridge.startMs, endMs: bridge.endMs }]);
    const [r] = notizDunkel([{ ort: "letzter-refrain", aktion: "dunkel" }], c);
    expect(r!.startMs).toBe(refrains.at(-1)!.startMs);
    expect(r!.endMs - r!.startMs).toBeCloseTo(DUNKEL_BARS.refrain * c.barMs);

    const d = { ...c, notizDunkel: notizDunkel([{ ort: "letzter-refrain", aktion: "dunkel" }], c) };
    expect(notizDunkelAt(d, r!.startMs - 1)).toBe(0);
    expect(notizDunkelAt(d, r!.startMs + c.beatMs * 2)).toBe(1);
    expect(notizDunkelAt(d, r!.endMs)).toBe(0);
    expect(notizDunkelAt(c, r!.startMs + c.beatMs * 2)).toBe(0);

    const t = r!.startMs + c.barMs;
    const input = { t, pulse: 0.5, energy: 0.6, theme: THEMES.festival, strobeEnabled: true, dropMs: null };
    const hell = lightsAt(neonlicht, c, 6, input as unknown as Parameters<typeof lightsAt>[3]);
    const dunkel = lightsAt(neonlicht, d, 6, input as unknown as Parameters<typeof lightsAt>[3]);
    expect(dunkel.wall.level).toBeLessThan(hell.wall.level * 0.3);
    expect(dunkel.strobe).toBe(0);
    expect(dunkel.blackout).toBeGreaterThanOrEqual(NOTIZ_VEIL);
  });

  it("Prüfung: Zeit genau bei „stelle“, höchstens acht, nur bekannte Aktionen", () => {
    expect(notizenSchema.safeParse([{ ort: "stelle", ms: 5000, aktion: "dunkel" }]).success).toBe(true);
    expect(notizenSchema.safeParse([{ ort: "stelle", aktion: "dunkel" }]).success).toBe(false);
    expect(notizenSchema.safeParse([{ ort: "bridge", ms: 5000, aktion: "dunkel" }]).success).toBe(false);
    expect(notizenSchema.safeParse([{ ort: "bridge", aktion: "nebel" }]).success).toBe(false);
    expect(notizenSchema.safeParse(Array(9).fill({ ort: "bridge", aktion: "dunkel" })).success).toBe(false);
    expect(ortLabel({ ort: "stelle", ms: 134_900 })).toBe("Bei 2:14");
  });

  it("Demo-Adresse", () => {
    expect(forcedNotizen("?notiz=bridge:dunkel,stelle@12000:co2,quatsch:x")).toEqual([
      { ort: "bridge", aktion: "dunkel" },
      { ort: "stelle", ms: 12_000, aktion: "co2" },
    ]);
    expect(forcedNotizen("?t=1")).toBeNull();
  });

  it("gespeichert je Konto und Song", async () => {
    const store = createNotizStore(memoryCache());
    await store.set("u1", "a", [{ ort: "bridge", aktion: "dunkel" }]);
    expect(await store.get("u1", "a")).toEqual([{ ort: "bridge", aktion: "dunkel" }]);
    expect(await store.get("u2", "a")).toEqual([]);
    expect(await store.get("u1", "b")).toEqual([]);
  });
});

describe("Befehl „regie“", () => {
  afterEach(() => songContext.setState({ song: null }));
  it("gilt nur dem laufenden Song", async () => {
    songContext.setState({ song: neonlicht });
    const cmd = {
      id: "1",
      createdAt: 0,
      type: "regie" as const,
      notizen: [{ ort: "bridge" as const, aktion: "dunkel" as const }],
    };
    await runCommand({ ...cmd, trackKey: "anderer" });
    expect(notizStore.getState().trackKey).toBeNull();
    await runCommand({ ...cmd, trackKey: neonlicht.trackKey });
    expect(notizStore.getState()).toMatchObject({ trackKey: neonlicht.trackKey, notizen: cmd.notizen });
  });
});
