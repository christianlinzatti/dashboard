import { beforeEach, describe, expect, it } from "vitest";
import { cameraAt, layersAt, positionsAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { exitAt } from "@/lib/dance/zeit";
import { ANSCHLUSS_PAUSE_MS } from "@/lib/show/anschluss";
import { kommtMit, mitUebergabe, nahtlosNach, richtungWechselt, SET_BUEHNE, setVon, uebergabeFuer } from "@/lib/show/dj-set";
import { eveningPhase } from "@/lib/show/evening";
import type { Uebergang } from "@/lib/show/auswahl";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { planBand } from "@/lib/stage/band";
import { crowdAt } from "@/lib/stage/crowd";
import { soloAt } from "@/lib/stage/musiker/schlagzeug";
import { nameCalls, singersOf } from "@/lib/stage/name-calls";
import { setlistStore } from "@/lib/stage/setlist";
import { transitionAt } from "@/lib/stage/transition";

const CUT: Uebergang = { raus: "cut", rein: "cut" };
const MIX: Uebergang = { raus: "mix", rein: "mix" };
const next = { trackKey: "b", title: "B", artists: ["X"], uebergabe: CUT };
const store = { forTrack: "a", next };
const prev = { trackKey: "a", finished: true };

describe("Übergabe: wann der Abend durchläuft", () => {
  it("nur in genau den Song, der vorgeladen wurde, nach einem ausgespielten und ohne lange Pause", () => {
    const geht = (
      s: typeof store | { forTrack: string; next: null },
      p: Parameters<typeof kommtMit>[1],
      key: string,
      pause: number,
    ) => kommtMit(s, p, key, pause, ANSCHLUSS_PAUSE_MS);
    expect(geht(store, prev, "b", 0)).toEqual(CUT);
    expect(geht(store, prev, "c", 0)).toBeUndefined();
    expect(geht(store, { ...prev, finished: false }, "b", 0)).toBeUndefined();
    expect(geht(store, { ...prev, encoreAsked: true }, "b", 0)).toBeUndefined();
    expect(geht(store, prev, "b", ANSCHLUSS_PAUSE_MS + 1)).toBeUndefined();
    expect(geht({ forTrack: "a", next: null }, prev, "b", 0)).toBeUndefined();
    expect(nahtlosNach(store, "a")).toEqual(CUT);
    expect(nahtlosNach(store, "b")).toBeUndefined();
  });

  const song = (genres: string[], mood: "energetisch" | "ruhig" = "energetisch") => ({
    ...neonlicht,
    music: { ...neonlicht.music, genres, mood },
  });
  const techno = song(["techno"]);
  const rap = song(["german hip hop"]);
  const rock = song(["deutschrock"]);
  type Lage = Parameters<typeof uebergabeFuer>[2];
  const wie = (a: typeof rap, b: typeof rap, lage: Partial<Lage> = {}) =>
    uebergabeFuer(a, b, { restMs: 30_000, abendEndet: false, davor: [], ...lage });

  it("jede der drei Richtungen auf ihre Art, sonst gar nicht; nicht kurz vor Schluss und nicht am Ende eines Abends", () => {
    expect([wie(techno, techno), wie(rap, rap), wie(rock, rock)]).toEqual([MIX, CUT, { raus: "anzaehler", rein: "anzaehler" }]);
    const schlager = song(["schlager"]);
    expect([wie(schlager, schlager), wie(rap, schlager), wie(schlager, techno)]).toEqual([null, null, null]);
    for (const s of [techno, rap, rock]) {
      expect(wie(s, s, { restMs: 5_000 })).toBeNull();
      expect(wie(s, s, { abendEndet: true })).toBeNull();
    }
  });

  it("Deutschrap und Deutschrock: nach zwei Übergaben, dem Höhepunkt und um ruhige Songs herum gibt es Applaus; Techno läuft durch", () => {
    const an = { uebergabe: CUT };
    expect(wie(rap, rap, { davor: [an] })).toEqual(CUT);
    expect(wie(rap, rap, { davor: [an, an] })).toBeNull();
    expect(wie(rap, rap, { davor: [an, an, {}] })).toEqual(CUT);
    expect(wie(techno, techno, { davor: [an, an, an] })).toEqual(MIX);
    for (const phase of ["hoehepunkt", "zugabe"] as const) {
      expect(wie(rock, rock, { phase })).toBeNull();
      expect(wie(techno, techno, { phase })).toEqual(MIX);
    }
    const leise = song(["deutschrock"], "ruhig");
    expect(wie(rock, leise)).toBeNull();
    expect(wie(leise, rock)).toBeNull();
  });

  it("wechselt die Richtung, hört der alte Song auf seine Art auf und der neue fängt auf seine an", () => {
    expect(wie(rap, techno)).toEqual({ raus: "aufdrehen", rein: "drop" });
    expect(wie(rock, techno)).toEqual({ raus: "wirbel", rein: "drop" });
    expect(wie(techno, rap)).toEqual({ raus: "bremse", rein: "cut" });
    expect(wie(techno, rock)).toEqual({ raus: "bremse", rein: "anzaehler" });
    expect(wie(rap, rock)).toEqual({ raus: "cut", rein: "anzaehler" });
    expect(wie(rock, rap)).toEqual({ raus: "anzaehler", rein: "cut" });
    // Höhepunkt, ruhige Songs und das Ende des Abends behalten ihren eigenen Schluss
    expect(wie(rap, techno, { phase: "hoehepunkt" })).toBeNull();
    expect(wie(techno, song(["deutschrock"], "ruhig"))).toBeNull();
    expect(wie(rap, techno, { abendEndet: true })).toBeNull();
    // ein langes Set im Mix zählt nicht als „schon zwei Übergaben“
    expect(wie(techno, rap, { davor: [{ uebergabe: MIX }, { uebergabe: MIX }] })).toEqual({ raus: "bremse", rein: "cut" });
    expect(wie(rap, techno, { davor: [{ uebergabe: CUT }, { uebergabe: CUT }] })).toBeNull();
  });

  it("neue Richtung, neue Bühne; der DJ bleibt", () => {
    const wechsel = { theme: "hinterhof" as const, dj: "retro-bot", uebergabe: { raus: "aufdrehen", rein: "drop" } as const };
    expect(setVon([wechsel])).toEqual({ dj: "retro-bot" });
    expect([MIX, CUT, wechsel.uebergabe, { raus: "cut", rein: "anzaehler" } as const, undefined].map(richtungWechselt)).toEqual([
      false,
      false,
      true,
      true,
      false,
    ]);
    // auch von Rap zu Rock: beide Arten gibt es innerhalb einer Richtung
    expect(setVon([{ ...wechsel, uebergabe: { raus: "cut", rein: "anzaehler" } }])).toEqual({ dj: "retro-bot" });
  });

  it("die Bühne bleibt drei Songs stehen, der DJ auch danach", () => {
    const s = (theme: "club" | "lagerhalle", an = true) => ({
      theme,
      uebergabe: an ? MIX : undefined,
      dj: "retro-bot",
    });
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
    const set = { ...e, uebergabe: MIX };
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
  const c = mitUebergabe(plan, "mix", "mix");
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
    expect(mitUebergabe(plan, "fliessend", undefined)).toBe(plan);
    const k = { szenen: [{ art: "licht" as const, startMs: 10_000, endMs: ende, laut: false }] };
    const szenen = mitUebergabe({ ...plan, karussell: k }, undefined, "mix").karussell!.szenen;
    expect(szenen.map((s) => s.art)).toEqual(["licht", "pult"]);
    expect(szenen[0]!.endMs).toBe(szenen[1]!.startMs);
    // … das Original bleibt unberührt
    expect(k.szenen[0]!.endMs).toBe(ende);
  });
});
