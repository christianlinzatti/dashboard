import { describe, expect, it } from "vitest";
import { cameraAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import { phasenFor } from "@/lib/playlists/konzert";
import type { ProgrammSicht } from "@/lib/playlists/programm";
import { halbzeitPlatz } from "@/lib/playlists/schema";
import type { ThemeId } from "@/lib/show/auswahl";
import { fixtures } from "@/lib/song-context/fixtures";
import { crowdAt } from "@/lib/stage/crowd";
import { mitHalbzeit } from "@/lib/stage/effects";
import { halbzeitKey, halbzeitTafelAt, planHalbzeit, roehreHalbzeit } from "@/lib/stage/halbzeit";
import { laserSchriftAt, wandBelegt } from "@/lib/stage/laser-schrift";
import { lightsAt } from "@/lib/stage/lights";
import { signatureAt } from "@/lib/stage/signature";
import { planStaging } from "@/lib/stage/staging";
import { THEMES } from "@/lib/stage/themes";

const song = fixtures.neonlicht!;
const roh = planChoreography(song, 124);
const { barMs: bar, beatMs: beat, durationMs: ende } = roh;
const auf = (theme: ThemeId, halbzeit = "12|24", c: Choreography = roh): Choreography => ({
  ...c,
  staging: planStaging(c, THEMES[theme], "hoehepunkt", undefined, { halbzeit }),
});
const sicht = (platz: number, n = 24, art = "konzert"): ProgrammSicht =>
  ({
    trackKey: "a",
    platz,
    gemischt: false,
    gehoert: [],
    naechste: [],
    programm: {
      id: "x",
      art,
      name: "Abend",
      total: n,
      songs: Array.from({ length: n }, (_, i) => ({ title: `Lied ${i + 1} (feat. Gast)`, artist: `Band ${i + 1}, Gast` })),
    },
  }) as unknown as ProgrammSicht;
// Aufbau 2 Takte, Name 2, Tafel 4, dann der Abgang
const [start, knall, liste, schluss] = [10, 8, 6, 2].map((n) => ende - n * bar) as [number, number, number, number];

describe("Halbzeit eines Konzerts (lib/stage/halbzeit.ts)", () => {
  it("nur beim mittleren Song eines Konzerts ab sechs Songs", () => {
    expect(halbzeitKey(sicht(11), "a")).toBe("12|24");
    expect(halbzeitKey(sicht(4, 9), "a")).toBe("5|9");
    expect(halbzeitKey(sicht(10), "a")).toBe("");
    expect(halbzeitKey(sicht(11), "b")).toBe("");
    expect(halbzeitKey(sicht(2, 5), "a")).toBe("");
    expect(halbzeitKey(sicht(11, 24, "playlist"), "a")).toBe("");
  });

  it("die Setlist hat dort ihren ersten Höhepunkt, danach wird durchgeatmet", () => {
    for (let n = 6; n <= 100; n++) {
      const p = phasenFor(n);
      expect(p.indexOf("hoehepunkt")).toBe(halbzeitPlatz(n) - 1);
      expect(p.indexOf("durchatmen")).toBeGreaterThanOrEqual(halbzeitPlatz(n));
      expect(p.indexOf("durchatmen")).toBeLessThan(n - 2);
    }
  });

  it("ohne Halbzeit bleibt der Song, wie er ist", () => {
    const c = auf("zeche", "");
    expect(c.staging).toEqual(planStaging(roh, THEMES.zeche, "hoehepunkt", undefined));
    expect(mitHalbzeit([], c, THEMES.zeche)).toEqual([]);
  });

  it("vor dem Abgang; mischt der DJ weiter, gehören ihm die letzten vier Takte", () => {
    const h = auf("hinterhof").staging!.halbzeit!;
    expect([h.startMs, h.fertigMs, h.listeMs, h.endMs]).toEqual([start, knall, liste, schluss].map((x) => expect.closeTo(x, 3)));
    expect(auf("lagerhalle", "12|24", { ...roh, nahtlos: true }).staging!.halbzeit!.endMs).toBeCloseTo(ende - 4 * bar, 3);
  });

  it("läuft vorher noch ein großer Moment, bleibt die Tafel – oder nichts, wenn er bis dorthin reicht", () => {
    const plan = (theme: ThemeId, endMs: number) => planHalbzeit(roh, THEMES[theme], "12|24", [{ startMs: start - bar, endMs }]);
    expect(plan("hinterhof", start - 1)).toMatchObject({ art: "graffiti" });
    expect(plan("hinterhof", knall)).toMatchObject({ art: null, startMs: expect.closeTo(liste, 3) });
    expect(plan("hinterhof", liste + bar)).toBeNull();
    // ohne LED-Wand gibt es keine Tafel
    expect(plan("lagerhalle", knall)).toBeNull();
  });

  it("LED-Wand: Schriftzug, dann füllt sich der Balken bis zum Stand und die nächsten drei Songs kommen Schlag für Schlag", () => {
    const c = auf("hinterhof");
    const tafel = (t: number) => halbzeitTafelAt(c, sicht(11), t);
    expect(tafel(start - 1)).toBeNull();
    expect(tafel(knall + 1)?.abend).toMatchObject({ zeilen: ["HALBZEIT", "12 VON 24"], stand: 1 });
    expect(tafel(liste + bar / 2)?.halbzeit).toEqual({ anteil: 0.25, danach: [] });
    expect(tafel(liste + bar + 1.5 * beat)?.halbzeit!.danach).toHaveLength(2);
    expect(tafel(schluss - bar)).toMatchObject({
      text: "12 VON 24",
      halbzeit: {
        anteil: 0.5,
        danach: [
          { titel: "Lied 13", kuenstler: "Band 13" },
          { titel: "Lied 14", kuenstler: "Band 14" },
          { titel: "Lied 15", kuenstler: "Band 15" },
        ],
      },
    });
    expect(tafel(schluss + 1)).toBeNull();
    // die Laser schreiben nichts darüber, zum Abgang wieder den Lead
    expect(wandBelegt(c, liste + bar)).toBe(true);
    expect(laserSchriftAt(c, liste + bar, null)).toBeNull();
    expect(laserSchriftAt(c, ende - bar, null)?.text).toBe("lead");
    // Bühne mit Lasern und LED-Wand: erst schreiben die Laser, dann gehört die Wand der Tafel
    const club = auf("club");
    expect(laserSchriftAt(club, knall + 1, null)?.text).toBe("abend");
    expect(halbzeitTafelAt(club, sicht(11), knall + 1)).toBeNull();
    expect(laserSchriftAt(club, liste + bar, null)).toBeNull();
    expect(halbzeitTafelAt(club, sicht(11), liste + bar)?.kind).toBe("halbzeit");
  });

  it("Fabrikhalle: die Laser schreiben erst den Schriftzug, dann den Stand; die Leuchtröhren sind der Balken", () => {
    const c = auf("lagerhalle");
    expect(halbzeitTafelAt(c, sicht(11), schluss - bar)).toBeNull();
    expect(laserSchriftAt(c, knall + 1, null)).toMatchObject({ text: "abend", draw: 1 });
    expect(laserSchriftAt(c, schluss - bar, null)).toMatchObject({ text: "stand", draw: 1 });
    const hell = Array.from({ length: 10 }, (_, i) => roehreHalbzeit(c, schluss - bar, i, 10));
    expect(hell).toEqual([1, 1, 1, 1, 1, 0.08, 0.08, 0.08, 0.08, 0.08]);
    expect(roehreHalbzeit(c, knall, 0, 10)).toBeNull();
    expect(roehreHalbzeit(auf("hinterhof"), schluss - bar, 0, 10)).toBeNull();
  });

  it("zum Knall: Effekte der Bühne, ihr großer Moment auf dem Höhepunkt, die Menge klatscht vorher und springt dann", () => {
    const c = auf("zeche");
    const h = c.staging!.halbzeit!;
    const neu = mitHalbzeit([], c, THEMES.zeche);
    expect(neu.length).toBeGreaterThan(1);
    for (const q of neu) {
      expect(q.startMs).toBe(h.fertigMs);
      expect(THEMES.zeche.effects).toContain(q.kind);
    }
    expect(signatureAt(c.staging!.signatures, knall + 1, bar)).toMatchObject({ kind: "abstich", level: 1 });
    const ohne = auf("zeche", "");
    expect(crowdAt(c, knall - 1).clap).toBeGreaterThan(crowdAt(ohne, knall - 1).clap + 0.2);
    expect(crowdAt(c, knall + 1).jump).toBeCloseTo(1, 2);
    expect(crowdAt(c, schluss - bar)).toEqual(crowdAt(ohne, schluss - bar));
  });

  it("Licht in der Farbe der Bühne, Kamera vor der Wand und danach weich zurück", () => {
    const licht = (c: Choreography, t: number) =>
      lightsAt(song, c, 6, { t, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true }).heads[0]!.color;
    const [c, ohne] = [auf("zeche"), auf("zeche", "")];
    expect(licht(c, liste)).not.toBe(licht(ohne, liste));
    expect(licht(c, start - 1)).toBe(licht(ohne, start - 1));
    expect(cameraAt(c, liste).pos[0]).toBe(0);
    expect(cameraAt(c, start - 1)).toEqual(cameraAt(ohne, start - 1));
    expect(Math.abs(cameraAt(c, schluss - 1).pos[2] - cameraAt(c, schluss + 20).pos[2])).toBeLessThan(0.1);
    expect(cameraAt(c, schluss + bar + 1)).toEqual(cameraAt(ohne, schluss + bar + 1));
  });
});
