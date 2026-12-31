import { beforeEach, describe, expect, it } from "vitest";
import { cameraAt, layersAt, positionsAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { exitAt } from "@/lib/dance/zeit";
import { ANSCHLUSS_PAUSE_MS } from "@/lib/show/anschluss";
import { imMix, mischtDurch, mitUebergabe, nahtlosNach, SET_BUEHNE, setVon } from "@/lib/show/dj-set";
import { eveningPhase } from "@/lib/show/evening";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { planBand } from "@/lib/stage/band";
import { crowdAt } from "@/lib/stage/crowd";
import { soloAt } from "@/lib/stage/musiker/schlagzeug";
import { nameCalls, singersOf } from "@/lib/stage/name-calls";
import { setlistStore } from "@/lib/stage/setlist";
import { transitionAt } from "@/lib/stage/transition";

const next = { trackKey: "b", title: "B", artists: ["X"], mix: true };
const store = { forTrack: "a", next };
const prev = { trackKey: "a", finished: true };

describe("DJ-Set: wann gemischt wird", () => {
  it("nur in genau den Song, der vorgeladen wurde, nach einem ausgespielten und ohne lange Pause", () => {
    const geht = (
      s: typeof store | { forTrack: string; next: null },
      p: Parameters<typeof imMix>[1],
      key: string,
      pause: number,
    ) => imMix(s, p, key, pause, ANSCHLUSS_PAUSE_MS);
    expect(geht(store, prev, "b", 0)).toBe(true);
    expect(geht(store, prev, "c", 0)).toBe(false);
    expect(geht(store, { ...prev, finished: false }, "b", 0)).toBe(false);
    expect(geht(store, { ...prev, encoreAsked: true }, "b", 0)).toBe(false);
    expect(geht(store, prev, "b", ANSCHLUSS_PAUSE_MS + 1)).toBe(false);
    expect(geht({ forTrack: "a", next: null }, prev, "b", 0)).toBe(false);
    expect(nahtlosNach(store, "a")).toBe(true);
    expect(nahtlosNach(store, "b")).toBe(false);
    expect(nahtlosNach({ forTrack: "a", next: { ...next, mix: undefined } }, "a")).toBe(false);
  });

  it("Techno auf Techno, außer kurz vor Schluss und am Ende eines Abends", () => {
    expect(mischtDurch("techno", "techno", 30_000, false)).toBe(true);
    expect(mischtDurch("techno", "techno", 30_000, true)).toBe(false);
    expect(mischtDurch("techno", "techno", 5_000, false)).toBe(false);
    expect(mischtDurch("hiphop", "techno", 30_000, false)).toBe(false);
    expect(mischtDurch("techno", "hiphop", 30_000, false)).toBe(false);
  });

  it("die Bühne bleibt drei Songs stehen, der DJ auch danach", () => {
    const s = (theme: "club" | "lagerhalle", mix = true) => ({ theme, mix, dj: "retro-bot" });
    expect(SET_BUEHNE).toBe(3);
    expect(setVon([])).toEqual({});
    expect(setVon([s("club", false)])).toEqual({});
    expect(setVon([s("club")])).toEqual({ theme: "club", dj: "retro-bot" });
    expect(setVon([s("club"), s("club")])).toEqual({ theme: "club", dj: "retro-bot" });
    expect(setVon([s("club"), s("club"), s("club")])).toEqual({ dj: "retro-bot" });
    // nach dem Wechsel zählt es neu
    expect(setVon([s("club"), s("club"), s("club"), s("lagerhalle")])).toEqual({ theme: "lagerhalle", dj: "retro-bot" });
  });

  it("mitten im Set keine Zugabe-Rufe, und nur jeder dritte Song ist ein Höhepunkt", () => {
    const e = { mood: "energetisch" as const, finished: true, liked: true };
    expect(eveningPhase([e], "energetisch")).toBe("zugabe");
    const set = { ...e, mix: true };
    const phasen = [1, 2, 3, 4, 5].map((n) => eveningPhase(Array(n).fill(set), "energetisch"));
    expect(phasen).toEqual(["steigerung", "hoehepunkt", "steigerung", "steigerung", "hoehepunkt"]);
    // ausdrücklich gerufen geht vor
    expect(eveningPhase([{ ...set, encoreAsked: true }], "energetisch")).toBe("zugabe");
  });

  it("derselbe DJ steht im nächsten Song am Pult, außer er tanzt gerade", () => {
    const song = { ...neonlicht, music: { ...neonlicht.music, genres: ["techno"], typ: "techno" as const } };
    const alle = ["retro-bot", "kosmo-alien", "kraken-dj", ...song.cast.map((c) => c.avatarId)];
    const dj = (wunsch?: string) => planBand(song, alle, wunsch)?.members.find((m) => m.role === "dj")?.avatarId;
    expect(dj("kosmo-alien")).toBe("kosmo-alien");
    expect(dj(song.cast[0]!.avatarId)).toBe(dj());
  });
});

describe("DJ-Set: auf der Bühne", () => {
  beforeEach(() => setlistStore.getState().reset());
  const plan = planChoreography(neonlicht, 124, { phase: "steigerung", anschluss: "mix" });
  const c = mitUebergabe(plan, true, true);
  const ende = c.durationMs;

  it("kein Abgang: keine Verbeugung, kein Applaus, das Licht bleibt an, niemand ruft Namen", () => {
    for (let b = 0.1; b < 2; b += 0.3) {
      const t = ende - b * c.barMs;
      expect(exitAt(plan, t)).not.toBeNull();
      expect(exitAt(c, t)).toBeNull();
      expect(transitionAt(c, t)).toMatchObject({ phase: "spiel", fadeOut: 0, exitMs: null, exitStartMs: null });
      expect(crowdAt(c, t).clap).toBeLessThan(crowdAt(plan, t).clap);
      expect(layersAt(c, c.order[1]!, t).map((l) => l.clip)).not.toContain(plan.farewell);
    }
    expect(nameCalls(plan, singersOf(neonlicht)).length).toBeGreaterThan(0);
    expect(nameCalls(c, singersOf(neonlicht))).toEqual([]);
  });

  it("vor und nach dem Übergang ist der DJ dran", () => {
    for (const t of [500, c.barMs, 3.5 * c.barMs, ende - 3.5 * c.barMs, ende - 300]) expect(soloAt(c, t)?.role).toBe("dj");
    expect(shotAt(c, 500)).toBe("solo");
    expect(shotAt(c, ende - 3.5 * c.barMs)).toBe("solo");
    expect(soloAt(c, 4.5 * c.barMs)?.role).not.toBe("dj");
    // bis zum letzten Bild bleibt die Mitte vor dem Pult frei
    const lead = (t: number) => positionsAt(c, t, { timeline: [], avatarOf: () => undefined })[c.order[0]!]![0];
    expect(Math.abs(lead(ende - 50))).toBeGreaterThan(1.5);
  });

  it("der neue Song beginnt hell, ohne Drohnenflug und Aufbau; die Menge tanzt durch", () => {
    expect(transitionAt(c, 0).fadeIn).toBeGreaterThan(0.85);
    expect(c.einrichten).toBeUndefined();
    expect(cameraAt(c, 0, undefined).pos[2]).toBeLessThan(12);
    expect(crowdAt(c, 200)).toMatchObject({ clap: 0 });
    expect(crowdAt(c, 200).jump).toBeGreaterThan(0.25);
  });

  it("ohne Mix bleibt der Plan derselbe; ein Karussell wird an den Rändern gekürzt, nicht überdeckt", () => {
    expect(mitUebergabe(plan, false, false)).toBe(plan);
    const k = { szenen: [{ art: "licht" as const, startMs: 10_000, endMs: ende, laut: false }] };
    const szenen = mitUebergabe({ ...plan, karussell: k }, false, true).karussell!.szenen;
    expect(szenen.map((s) => s.art)).toEqual(["licht", "pult"]);
    expect(szenen[0]!.endMs).toBe(szenen[1]!.startMs);
    // … das Original bleibt unberührt
    expect(k.szenen[0]!.endMs).toBe(ende);
  });
});
