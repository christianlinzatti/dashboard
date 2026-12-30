import { istDeutschrock } from "@/lib/song-context/genres";
import { describe, expect, it } from "vitest";
import { MOTION } from "@/components/stage/crowd/shared";
import { layersAt, shotAt, stageAngleAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { tanzauswahl } from "@/lib/dance/auswahl";
import { moveClips } from "@/lib/dance/bewegung";
import { ENERGY_CLIPS } from "@/lib/dance/clips";
import { mixamoClips, mixamoForEnergy } from "@/lib/dance/mixamo";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { planMomente } from "@/lib/show/momente";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { ARM_CLIP, armInArmAt } from "@/lib/stage/arminarm";
import { crowdAt } from "@/lib/stage/crowd";
import {
  BENGALO_FARBE,
  bengaloAt,
  bengaloShotAt,
  fahnenAt,
  forcedDeutschrock,
  planFankurve,
  scheinOf,
  withBengalo,
} from "@/lib/stage/fankurve";
import { gruppentanzBlick, gruppentanzPlaetze } from "@/lib/stage/gruppentaenze";
import { lightsAt } from "@/lib/stage/lights";
import { raumSignal } from "@/lib/stage/raumlicht";

const mitGenre = (song: SongStatic, genres: string[], trackKey = song.trackKey): SongStatic => ({
  ...song,
  trackKey,
  music: { ...song.music, genres },
  artists: song.artists.map((a) => ({ ...a, genres })),
});
const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const song = fixtures.neonlicht!;
const c = plan(song, { deutschrock: true });
const arm = c.arminarm!;
const feuer = c.fankurve!.bengalo!;

describe("Deutschrock tanzt Rock (lib/dance/deutschrock.ts)", () => {
  const gezeigt = (s: SongStatic) => new Set(plan(s).phrases.flatMap((p) => Object.values(p.moves).flatMap(moveClips)));
  const fremd =
    /ballet|salsa|samba|swing|charleston|chicken|macarena|ymca|jumpingjacks|jumpingtwists|_twist|gangnam|indian|russian|waltz|jazz|silly|breakdance|hiphop/i;

  it("kein Ballett, keine Salsa, kein Breakdance – dafür kommt jeder eigene Tanz vor", () => {
    const alle = new Set(
      Array.from({ length: 24 }, (_, n) => mitGenre(song, ["deutschrock"], `rock-${n}`)).flatMap((s) => [...gezeigt(s)]),
    );
    expect([...alle].filter((x) => fremd.test(x))).toEqual([]);
    const eigene = mixamoClips.filter((x) => x.nurStil && x.genres.includes("deutschrock")).map((x) => x.id);
    expect(eigene.length).toBeGreaterThanOrEqual(12);
    expect(eigene.filter((x) => !alle.has(x))).toEqual([]);
    expect(alle.size).toBeGreaterThan(40);
  });

  it("in jeder Energie genug Auswahl; anderer Rock und Neonlicht mit Schalter bleiben gemischt", () => {
    const { passt } = tanzauswahl(song, ["german punk"]);
    for (const e of [0, 1, 2, 3] as const)
      expect(
        [...ENERGY_CLIPS[e], ...mixamoForEnergy(e, ["german punk"])].filter(passt).length,
        `Energie ${e}`,
      ).toBeGreaterThanOrEqual(12);
    expect(passt("Mixamo_ChickenDance")).toBe(false);
    for (const g of ["rock", "indie rock"]) expect(tanzauswahl(song, [g]).passt("Mixamo_ChickenDance"), g).toBe(true);
  });
});

describe("Deutschrock: Fahnen, Bengalos, Arm in Arm", () => {
  it("nur im Deutschrock: keine Demo, kein Deutschrap, kein anderer Rock", () => {
    for (const g of [
      "deutschrock",
      "Deutschpunk",
      "german rock",
      "german alternative rock",
      "neue deutsche härte",
      "ndh",
      "böhse onkelz",
    ])
      expect(istDeutschrock([g]), g).toBe(true);
    for (const g of ["rock", "deutschrap", "german hip hop", "german techno", "indie rock", "krautrock", "metal", "ostrock pop"])
      expect(istDeutschrock([g]), g).toBe(false);
    for (const [name, s] of Object.entries(fixtures)) {
      expect(plan(s).fankurve, name).toBeUndefined();
      expect(plan(s).arminarm, name).toBeUndefined();
    }
    expect(forcedDeutschrock("?deutschrock=1")).toBe(true);
    expect(forcedDeutschrock("?demo=neonlicht")).toBe(false);
  });

  it("Fahnen in jedem Song, Bengalos und Arm in Arm in den meisten – nie beides zugleich", () => {
    const plaene = Array.from({ length: 60 }, (_, i) => plan(mitGenre(song, ["deutschrock"], `t${i}`)));
    expect(plaene.every((p) => p.fankurve)).toBe(true);
    const anteil = (hat: (p: (typeof plaene)[number]) => unknown) => plaene.filter(hat).length / plaene.length;
    for (const a of [anteil((p) => p.fankurve!.bengalo), anteil((p) => p.arminarm)]) {
      expect(a).toBeGreaterThan(0.35);
      expect(a).toBeLessThan(0.9);
    }
    for (const p of plaene)
      if (p.arminarm && p.fankurve!.bengalo) expect(p.arminarm.endMs).toBeLessThanOrEqual(p.fankurve!.bengalo.startMs);
    // zum Durchatmen brennt nichts
    expect(plan(mitGenre(song, ["deutschrock"]), { phase: "durchatmen" }).fankurve?.bengalo).toBeUndefined();
  });

  it("erzwungen ändert sich sonst nichts am Plan (nur Zuschauergruppen und Eigenheiten weichen aus)", () => {
    const ohne = { arminarm: undefined, fankurve: undefined, gruppen: undefined, eigenheiten: undefined };
    expect({ ...c, ...ohne }).toEqual({ ...plan(song), ...ohne });
    expect(planMomente(c)).toContainEqual({ art: "arminarm", ms: arm.startMs });
    expect(mixamoIdsIn(c)).toContain(ARM_CLIP);
  });

  it("Arm in Arm: Schulter an Schulter in einer Reihe, alle in denselben Schritten, Blick zum Publikum – ohne Drehbühne", () => {
    const base: Record<string, Vec2> = Object.fromEntries(c.order.map((id, i) => [id, [i * 2, 1] as Vec2]));
    // im Refrain dreht sich sonst die Bühne
    const t = arm.startMs + 4.5 * c.barMs;
    expect(stageAngleAt(plan(song), t)).not.toBe(0);
    expect(stageAngleAt(c, t)).toBe(0);
    const orte = arm.reihe.map((id) => gruppentanzPlaetze(c, t, base)[id]!);
    orte.slice(1).forEach((q, i) => {
      expect(q[0] - orte[i]![0]).toBeCloseTo(0.5);
      expect(q[1]).toBe(orte[i]![1]);
    });
    for (const id of arm.reihe) {
      expect(gruppentanzBlick(c, id, t, 1.2)).toBeCloseTo(0);
      expect(layersAt(c, id, t).map((l) => l.clip)).toEqual([ARM_CLIP]);
    }
    expect(new Set(arm.reihe.map((id) => layersAt(c, id, t)[0]!.time)).size).toBe(1);
    expect(armInArmAt(c, arm.startMs - 2 * c.barMs)).toBeNull();
  });

  it("die Menge schunkelt mit: keine Hände oben, kein Springen", () => {
    expect(crowdAt(c, arm.startMs + 3 * c.barMs)).toMatchObject({ hands: 0, jump: 0, clap: 0, mosh: 0, sway: 1 });
    expect(MOTION).toContain("uArme");
    expect(["ueberkopf", "halbnah", "publikum"]).toContain(shotAt(c, arm.startMs + c.beatMs));
  });

  it("Fahnen: im ersten Refrain die Hälfte, im letzten alle, in der Strophe keine", () => {
    const [erster, zweiter, letzter] = c.fankurve!.fahnen;
    const mitte = (f: { startMs: number; endMs: number }) => fahnenAt(c, (f.startMs + f.endMs) / 2);
    expect(mitte(erster!)).toBe(0.5);
    expect(mitte(letzter!)).toBe(1);
    expect(fahnenAt(c, erster!.endMs + 2 * c.barMs)).toBe(0);
    expect(fahnenAt(c, zweiter!.startMs - 0.5 * c.barMs)).toBeGreaterThan(0.1);
  });

  it("Bengalos: zünden mit dem ersten Schlag des letzten Refrains, brennen höchstens 26 s und flackern nur sanft", () => {
    expect(feuer.startMs).toBe(c.fankurve!.fahnen.at(-1)!.startMs);
    const lang = planFankurve([{ section: "chorus", energy: 3, startMs: 10_000, endMs: 90_000 }], 4000, { roll: 0 });
    expect(lang!.bengalo!.endMs).toBe(36_000);
    expect(bengaloAt(c, feuer.startMs)).toBe(0);
    let davor = bengaloAt(c, feuer.startMs + 2000);
    for (let t = feuer.startMs + 2020; t < feuer.endMs - 2000; t += 20) {
      const hell = bengaloAt(c, t);
      expect(hell).toBeGreaterThan(0.7);
      expect(hell).toBeLessThanOrEqual(1);
      expect(Math.abs(hell - davor)).toBeLessThan(0.03);
      davor = hell;
    }
    expect(bengaloShotAt(c, feuer.startMs + 3 * c.barMs)).toBe(true);
    // im Stromausfall oder beim Kostümwechsel bleibt es dunkel
    const busy = [{ startMs: 12_000, endMs: 14_000 }];
    const belegt = planFankurve([{ section: "chorus", energy: 3, startMs: 10_000, endMs: 90_000 }], 4000, { roll: 0, busy });
    expect(belegt!.bengalo).toBeUndefined();
  });

  it("rotes Licht auf Bühne, Menge und im Raum, solange sie brennen", () => {
    const t = feuer.startMs + 3 * c.barMs;
    const lf = lightsAt(song, c, 4, { t, energy: 0.8, micActive: false, anchorMs: null, dropMs: null, strobeAllowed: false });
    expect(withBengalo(lf, c, feuer.startMs - 1000)).toBe(lf);
    const rot = withBengalo(lf, c, t);
    expect(scheinOf(lf).level).toBe(0);
    expect(scheinOf(rot)).toMatchObject({ farbe: BENGALO_FARBE });
    expect(scheinOf(rot).level).toBeGreaterThan(0.4);
    // ein Blitz auf der Wand ist heller und geht vor
    const blitz = { himmel: "gewitter" as const, farbe: "#cfdcff", level: 2, x: 1, raum: { hell: 1, grund: 1 }, amHimmel: 0 };
    expect(scheinOf({ ...rot, bild: blitz }).farbe).toBe("#cfdcff");
    expect(raumSignal({ ...rot, signal: { ...rot.signal, chase: -1 } }).base).toBe(BENGALO_FARBE);
  });
});
