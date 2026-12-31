import { describe, expect, it } from "vitest";
import { cameraAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import type { ProgrammSicht } from "@/lib/playlists/programm";
import type { Richtung } from "@/lib/playlists/richtung";
import type { ThemeId } from "@/lib/show/auswahl";
import { fixtures } from "@/lib/song-context/fixtures";
import { finaleKey, nameAufWand, roehreAn } from "@/lib/stage/abendfinale";
import { laserSchriftAt } from "@/lib/stage/laser-schrift";
import { lightsAt } from "@/lib/stage/lights";
import { signatureAt } from "@/lib/stage/signature";
import { planStaging } from "@/lib/stage/staging";
import { tafelAt } from "@/lib/stage/tafel";
import { THEMES } from "@/lib/stage/themes";

const song = fixtures.neonlicht!;
const roh = planChoreography(song, 124);
const { barMs: bar, beatMs: beat, durationMs: ende } = roh;
const auf = (theme: ThemeId, finale = "", c: Choreography = roh): Choreography => ({
  ...c,
  staging: planStaging(c, THEMES[theme], "hoehepunkt", undefined, { finale }),
});
const sicht = (richtungen: Richtung[] | undefined, platz: number): ProgrammSicht =>
  ({
    trackKey: "a",
    platz,
    gemischt: false,
    gehoert: [],
    naechste: [],
    programm: { id: "x", art: "konzert", name: "Abend", total: 3, songs: [{}, {}, {}], richtungen },
  }) as unknown as ProgrammSicht;

describe("Finale des Abends (lib/stage/abendfinale.ts)", () => {
  it("nur beim letzten Song eines Abends mit ein oder zwei Musikrichtungen", () => {
    expect(finaleKey(sicht(["techno"], 2), "a")).toBe("Techno");
    expect(finaleKey(sicht(["deutschrap", "hiphop"], 2), "a")).toBe("Deutschrap|Hip-Hop");
    expect(finaleKey(sicht(["techno"], 1), "a")).toBe("");
    expect(finaleKey(sicht(["techno"], 2), "b")).toBe("");
    expect(finaleKey(sicht(["techno", "deutschrap", "hiphop"], 2), "a")).toBe("");
    expect(finaleKey(sicht(undefined, 2), "a")).toBe("");
  });

  it("ohne Abend bleibt der Schluss, wie er ist; nicht, wenn der DJ in den nächsten Song mischt", () => {
    for (const id of ["zeche", "hinterhof", "lagerhalle"] as const)
      expect(auf(id).staging).toEqual(planStaging(roh, THEMES[id], "hoehepunkt", undefined));
    expect(auf("lagerhalle", "Techno", { ...roh, nahtlos: true }).staging!.finale).toBeUndefined();
    expect(auf("jazz", "Techno").staging!.finale).toBeUndefined();
  });

  it("LED-Wand: Dank und Name vier Takte vor Schluss, einen Takt später fertig, und er bleibt nach dem letzten Ton stehen", () => {
    const c = auf("hinterhof", "Deutschrap");
    expect(c.staging!.finale).toMatchObject({
      art: "graffiti",
      startMs: ende - 4 * bar,
      fertigMs: expect.closeTo(ende - 3 * bar),
      endMs: ende,
    });
    expect(tafelAt(c, song, ende - 4 * bar - 10)?.kind).not.toBe("abend");
    const halb = tafelAt(c, song, ende - 3.5 * bar)!;
    expect(halb.abend).toMatchObject({ kopf: "DANKE FÜR DEN", zeilen: ["DEUTSCHRAP", "ABEND"] });
    expect(halb.abend!.stand).toBeLessThan(0.8);
    for (const t of [ende - 2.9 * bar, ende - 1, ende]) expect(tafelAt(c, song, t)?.abend?.stand).toBe(1);
    expect(tafelAt(auf("hinterhof", "Deutschrap|Hip-Hop"), song, ende - bar)?.abend?.kopf).toBe("DANKE FÜR");
  });

  it("Zeche: der Stahl erkaltet zur letzten Verbeugung", () => {
    const c = auf("zeche", "Deutschrock");
    const stand = (t: number) => tafelAt(c, song, t)!.abend!.stand;
    expect(stand(ende - 1.1 * bar)).toBe(1);
    expect(stand(ende - 1)).toBeLessThan(0.3);
  });

  it("Hinterhof und Zeche: ihr großer Moment läuft noch einmal und klingt im letzten Takt aus, ohne einen anderen zu überschneiden", () => {
    for (const id of ["hinterhof", "zeche"] as const) {
      const list = auf(id, "Deutschrock").staging!.signatures!;
      const letzter = list.at(-1)!;
      expect(letzter).toMatchObject({ peakMs: expect.closeTo(ende - 3 * bar), endMs: ende });
      expect(signatureAt(list, ende - 1.5 * bar, bar)!.level).toBe(1);
      expect(signatureAt(list, ende - 0.1 * bar, bar)!.level).toBeLessThan(0.2);
      for (let i = 1; i < list.length; i++) expect(list[i]!.startMs).toBeGreaterThanOrEqual(list[i - 1]!.endMs);
      // der Moment im letzten Refrain bleibt, nur kürzer
      const spaet = { ...roh, durationMs: auf(id).staging!.signatures![0]!.peakMs + 7 * bar };
      const kurz = auf(id, "Deutschrock", spaet).staging!.signatures!;
      expect(kurz).toHaveLength(2);
      expect(kurz[0]!.endMs).toBe(kurz[1]!.startMs);
    }
  });

  it("Fabrikhalle: die Laser schreiben den Abend statt des Leads; die Röhren erlöschen von außen nach innen", () => {
    const c = auf("lagerhalle", "Techno");
    expect(laserSchriftAt(auf("lagerhalle"), ende - bar, null)?.text).toBe("lead");
    expect(laserSchriftAt(c, ende - bar, null)).toMatchObject({ text: "abend", draw: 1 });
    const an = (t: number) => Array.from({ length: 10 }, (_, i) => roehreAn(c, t, i, 10));
    expect(an(ende - 2 * bar - 1)).toEqual(Array(10).fill(1));
    expect(an(ende - bar)).toEqual([0, 0, 0, 1, 1, 1, 1, 0, 0, 0]);
    expect(an(ende)).toEqual(Array(10).fill(0));
    expect(roehreAn(auf("lagerhalle"), ende - 1, 0, 10)).toBe(1);
  });

  it("Hinterhof: über dem Namen auf der LED-Wand schreibt kein Laser, sie fächern nur noch über die Menge", () => {
    const c = auf("hinterhof", "Deutschrap");
    expect(nameAufWand(c, ende - 3 * bar)).toBe(true);
    expect(nameAufWand(auf("lagerhalle", "Techno"), ende - bar)).toBe(false);
    expect(laserSchriftAt(c, ende - 1.9 * bar, null)).toBeNull();
    expect(laserSchriftAt(c, ende - 4 * beat, null)).toMatchObject({ text: "abend", draw: 0, frame: 0 });
    expect(laserSchriftAt(c, ende - 4 * beat, null)!.fan).toBeGreaterThan(0.5);
  });

  it("Licht in der Farbe des Abends, gleich hell wie sonst; Kamera vor der Wand, zur Verbeugung zurück über die Menge", () => {
    const licht = (c: Choreography, t: number) =>
      lightsAt(song, c, 6, { t, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true });
    const mit = auf("zeche", "Deutschrock");
    const t = ende - 2.5 * bar;
    expect(licht(mit, t).heads[0]!.color).not.toBe(licht(auf("zeche"), t).heads[0]!.color);
    expect(licht(mit, t).heads.map((h) => h.intensity)).toEqual(licht(auf("zeche"), t).heads.map((h) => h.intensity));
    expect(cameraAt(mit, t).pos[2]).toBeLessThan(11);
    expect(cameraAt(mit, ende - 1).pos[2]).toBeGreaterThan(14);
    expect(cameraAt(mit, ende - 4 * bar - 1)).toEqual(cameraAt(auf("zeche"), ende - 4 * bar - 1));
  });
});
