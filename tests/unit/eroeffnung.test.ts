import { describe, expect, it } from "vitest";
import { cameraAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import type { ProgrammSicht } from "@/lib/playlists/programm";
import type { Richtung } from "@/lib/playlists/richtung";
import type { ThemeId } from "@/lib/show/auswahl";
import { fixtures } from "@/lib/song-context/fixtures";
import { eroeffnungsKey, eroeffnungsText } from "@/lib/stage/eroeffnung";
import { laserSchriftAt } from "@/lib/stage/laser-schrift";
import { lightsAt } from "@/lib/stage/lights";
import { originalFenster } from "@/lib/stage/original";
import { planStaging } from "@/lib/stage/staging";
import { tafelAt } from "@/lib/stage/tafel";
import { THEMES } from "@/lib/stage/themes";
import { roehrenAt } from "@/lib/stage/wand-rufe";

const song = fixtures.neonlicht!;
const roh = planChoreography(song, 124);
const v = roh.vorspann!;
const auf = (theme: ThemeId, abend = "", c: Choreography = roh): Choreography => ({
  ...c,
  staging: planStaging(c, THEMES[theme], "auftakt", undefined, { abend }),
});
const sicht = (richtungen: Richtung[] | undefined, platz = 0, trackKey = "a"): ProgrammSicht =>
  ({
    trackKey,
    platz,
    gemischt: null,
    gehoert: [],
    naechste: [],
    programm: { id: "x", art: "konzert", name: "Abend", total: 2, songs: [{ title: "A" }, { title: "B" }], richtungen },
  }) as unknown as ProgrammSicht;
const cover = { original: { kuenstler: "Erste Band", abMs: 0 } };

describe("Eröffnung des Abends (lib/stage/eroeffnung.ts)", () => {
  it("nur beim ersten Song eines Abends mit ein oder zwei Musikrichtungen", () => {
    expect(eroeffnungsKey(sicht(["techno"]), "a")).toBe("Techno");
    expect(eroeffnungsKey(sicht(["deutschrap", "hiphop"]), "a")).toBe("Deutschrap|Hip-Hop");
    expect(eroeffnungsKey(sicht(["techno", "deutschrap", "hiphop"]), "a")).toBe("");
    expect(eroeffnungsKey(sicht(undefined), "a")).toBe("");
    expect(eroeffnungsKey(sicht(["techno"], 1), "a")).toBe("");
    // das Programm gehört noch zum Song davor
    expect(eroeffnungsKey(sicht(["techno"]), "b")).toBe("");
  });

  it("Name entsteht im dunklen Takt, ist zum Einsatz fertig und steht zwei Takte; ohne Abend ändert sich nichts", () => {
    const c = auf("zeche", "Deutschrock");
    const e = c.staging!.eroeffnung!;
    expect(eroeffnungsText(e)).toBe("DEUTSCHROCK-ABEND");
    expect(eroeffnungsText(auf("hinterhof", "Deutschrap|Hip-Hop").staging!.eroeffnung!)).toBe("DEUTSCHRAP & HIP-HOP");
    expect([e.startMs, e.fertigMs, e.endMs]).toEqual([v.dunkelMs, v.einsatzMs, v.einsatzMs + 2 * roh.barMs]);
    for (const id of ["zeche", "hinterhof", "lagerhalle"] as const) {
      const ohne = auf(id).staging!;
      expect(ohne.eroeffnung).toBeUndefined();
      expect(ohne).toEqual(planStaging(roh, THEMES[id], "auftakt", undefined));
    }
    // weder Laser noch eigene Schrift: die Bühne bleibt, wie sie ist
    expect(auf("jazz", "Techno").staging!.eroeffnung).toBeUndefined();
  });

  it("ohne Vorspann entsteht der Name im ersten Takt, ohne den großen Moment der Bühne", () => {
    const c = auf("zeche", "Deutschrock", { ...roh, vorspann: undefined });
    expect(c.staging!.eroeffnung).toMatchObject({ startMs: 0, fertigMs: roh.barMs, endMs: 3 * roh.barMs });
    expect(c.staging!.signatures!.every((s) => s.startMs >= 3 * roh.barMs)).toBe(true);
  });

  it("Hinterhof: Buchstabe für Buchstabe; der Songtitel (und „Im Original von“) kommen erst danach", () => {
    const c = auf("hinterhof", "Deutschrap");
    const e = c.staging!.eroeffnung!;
    const stand = (u: number) => tafelAt(c, song, e.startMs + u * (e.fertigMs - e.startMs))?.abend?.stand ?? -1;
    expect(stand(0.05)).toBeLessThan(0.15);
    expect(stand(0.5)).toBeGreaterThan(stand(0.2));
    expect(stand(0.99)).toBe(1);
    expect(tafelAt(c, song, e.endMs - 1)?.kind).toBe("abend");
    expect(tafelAt(c, song, e.endMs + 400)?.kind).toBe("titel");
    expect(tafelAt(auf("hinterhof"), song, v.einsatzMs + 400)?.kind).toBe("titel");
    expect(originalFenster(c, cover)!.vonMs - originalFenster(auf("hinterhof"), cover)!.vonMs).toBeCloseTo(2 * roh.barMs);
  });

  it("Hinterhof und Zeche: ihr großer Moment erreicht zum Einsatz seinen Höhepunkt und überschneidet keinen anderen", () => {
    for (const [id, kind] of [
      ["hinterhof", "fensterlicht"],
      ["zeche", "abstich"],
    ] as const) {
      const [erster, ...rest] = auf(id, "Deutschrock").staging!.signatures!;
      expect(erster).toMatchObject({ kind, peakMs: v.einsatzMs });
      for (const s of rest) expect(s.startMs).toBeGreaterThanOrEqual(erster!.endMs);
      // läge der Einsatz genau auf einem anderen Moment der Bühne, müsste der weichen
      const { peakMs } = auf(id).staging!.signatures![0]!;
      const frueh = { ...roh, vorspann: { dunkelMs: peakMs - roh.barMs, einsatzMs: peakMs } };
      const [e, ...andere] = auf(id, "Deutschrock", frueh).staging!.signatures!.filter(
        (s) => s.endMs > peakMs - roh.barMs && s.startMs < peakMs + 3 * roh.barMs,
      );
      expect(e!.peakMs).toBe(peakMs);
      expect(andere).toEqual([]);
    }
  });

  it("Fabrikhalle: die Laser schreiben den Namen, zum Einsatz blitzt der Rahmen, dann fächern sie; die Röhren füllen sich", () => {
    const c = auf("lagerhalle", "Techno");
    const e = c.staging!.eroeffnung!;
    const len = e.fertigMs - e.startMs;
    const frueh = laserSchriftAt(c, e.startMs + 0.2 * len, null)!;
    expect(frueh).toMatchObject({ text: "abend", frame: 0, flash: 0 });
    expect(frueh.draw).toBeLessThan(0.5);
    expect(laserSchriftAt(c, e.fertigMs, null)).toMatchObject({ draw: 1, frame: 1, flash: 1 });
    expect(laserSchriftAt(c, e.fertigMs + 1200, null)!.fan).toBeGreaterThan(0.5);
    expect(laserSchriftAt(c, e.endMs + 1, null)?.text).not.toBe("abend");
    expect(roehrenAt(c, e.startMs + 0.8 * len)).not.toEqual(roehrenAt(auf("lagerhalle"), e.startMs + 0.8 * len));
    expect(tafelAt(c, song, e.fertigMs + 100)?.kind).not.toBe("abend");
  });

  it("Licht: der Schleier wird dünner, die Lampen nehmen die Farbe des Abends an und geben sie im letzten Takt zurück", () => {
    const licht = (c: Choreography, t: number) =>
      lightsAt(song, c, 6, { t, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true });
    const mit = auf("zeche", "Deutschrock");
    const ohne = auf("zeche");
    const dunkel = v.dunkelMs + 0.6 * roh.barMs;
    expect(licht(ohne, dunkel).blackout).toBeGreaterThan(0.5);
    expect(licht(mit, dunkel).blackout).toBeLessThan(0.5 * licht(ohne, dunkel).blackout);
    expect(licht(mit, dunkel).signal.base).toBe("#ff6a1f");
    const t = v.einsatzMs + 0.5 * roh.barMs;
    expect(licht(mit, t).heads[0]!.color).not.toBe(licht(ohne, t).heads[0]!.color);
    // kein Licht mehr als sonst
    expect(licht(mit, t).heads.map((h) => h.intensity)).toEqual(licht(ohne, t).heads.map((h) => h.intensity));
    const danach = v.einsatzMs + 2 * roh.barMs + 1;
    expect(licht(mit, danach).heads).toEqual(licht(ohne, danach).heads);
  });

  it("Kamera: steht zum Einsatz vor der Wand und kommt ohne Sprung hin und wieder weg", () => {
    const mit = auf("zeche", "Deutschrock");
    const e = mit.staging!.eroeffnung!;
    const nah = cameraAt(mit, e.fertigMs);
    expect(Math.abs(nah.pos[0])).toBeLessThan(0.01);
    expect(nah.pos[2]).toBeLessThan(12);
    let vorher = cameraAt(mit, 0);
    for (let t = 33; t < e.endMs + roh.barMs; t += 33) {
      const cam = cameraAt(mit, t);
      const weg = Math.hypot(...cam.pos.map((x, i) => x - vorher.pos[i]!));
      expect(weg, `Sprung bei ${t}`).toBeLessThan(0.6);
      vorher = cam;
    }
  });
});
