import { describe, expect, it } from "vitest";
import { EXIT_BARS } from "@/lib/dance/evaluate";
import type { Choreography } from "@/lib/dance/plan";
import { leitmotivForm, leitmotivIndex } from "@/lib/stage/leitmotiv";
import type { LightFrame } from "@/lib/stage/lights";
import { setlistBlickAt, VORGRIFF_MAX_BARS, vorgriffAt, vorgriffOf, vorgriffStart, withVorgriff } from "@/lib/stage/vorgriff";

const palette = { dominant: "#0000ff", accent: "#00ff00", dark: "#000011", light: "#eeeeff" };
const next = { trackKey: "b", title: "B", artists: ["X"], palette };
const DAUER = 200_000;
const ab = (bars: number) => DAUER - bars * 2000;
const plan = (outro?: number) =>
  ({
    durationMs: DAUER,
    barMs: 2000,
    beatMs: 500,
    phrases: [{ section: "chorus", startMs: 0 }, ...(outro === undefined ? [] : [{ section: "outro", startMs: outro }])],
  }) as unknown as Choreography;
const licht = (scene: "outro" | "applaus") =>
  ({
    scene,
    heads: Array.from({ length: 6 }, () => ({ pan: 0, tilt: 0, y: 0, intensity: 1, color: "#ff0000", gobo: 0 })),
    lasers: { color: "#ff0000" },
    wall: { colorA: "#ff0000", colorB: "#ff0000", level: 1, mode: 0 },
    signal: { base: "#ff0000", accent: "#ff0000", brightness: 1, pulse: 0, chase: -1 },
  }) as unknown as LightFrame;
const v = { palette, form: 3 };

describe("Vorgriff auf den nächsten Song", () => {
  it("nur mit Farben des nächsten Songs, für den laufenden Song, nicht in Demos und nicht bei Wiederholung", () => {
    expect(vorgriffOf({ forTrack: "a", next }, "a")).toEqual({ palette, form: leitmotivIndex(leitmotivForm("b")) });
    expect(vorgriffOf({ forTrack: "z", next }, "a")).toBeNull();
    expect(vorgriffOf({ forTrack: "a", next: null }, "a")).toBeNull();
    expect(vorgriffOf({ forTrack: "a", next: { ...next, palette: undefined } }, "a")).toBeNull();
    expect(vorgriffOf({ forTrack: "b", next }, "b")).toBeNull();
    expect(vorgriffOf({ forTrack: "demo-a", next }, "demo-a")).toBeNull();
    expect(vorgriffOf({ forTrack: "demo-a", next }, "demo-a", true)).not.toBeNull();
  });

  it("beginnt im Outro, höchstens acht Takte vor Schluss; ohne Outro erst im Abgang", () => {
    expect(vorgriffStart(plan(ab(20)))).toBe(ab(VORGRIFF_MAX_BARS));
    expect(vorgriffStart(plan(ab(6)))).toBe(ab(6));
    expect(vorgriffStart(plan())).toBe(ab(EXIT_BARS));
    expect(vorgriffAt(plan(), ab(EXIT_BARS))).toBe(0);
    expect(vorgriffAt(plan(), DAUER - 500)).toBe(1);
  });

  it("lässt das Licht davor unberührt und wandert von links nach rechts", () => {
    const c = plan(ab(8));
    const lf = licht("outro");
    expect(withVorgriff(lf, v, c, ab(8))).toBe(lf);
    expect(withVorgriff(lf, null, c, DAUER)).toBe(lf);
    const mitte = withVorgriff(lf, v, c, ab(6.5));
    expect(mitte.heads[0]!.color).not.toBe("#ff0000");
    expect(mitte.heads[5]!.color).toBe("#ff0000");
    const fertig = withVorgriff(lf, v, c, ab(3));
    expect(fertig.heads.map((h) => h.gobo)).toEqual([0, 4, 0, 4, 0, 4]);
    expect(fertig.heads[1]!.goboForm).toBe(3);
    expect(fertig.heads[5]!.color).toBe("#1ae600");
    expect(fertig.lasers).toBe(lf.lasers); // der Schriftzug des laufenden Künstlers behält seine Farbe
  });

  it("im Applaus bleibt jede zweite Lampe und der Raum im Danke-Licht", () => {
    const f = withVorgriff(licht("applaus"), v, plan(ab(8)), DAUER - 500);
    expect(f.heads.map((h) => h.color === "#ff0000")).toEqual([true, false, true, false, true, false]);
    expect(f.signal.base).toBe("#ff0000");
    expect(f.signal.accent).not.toBe("#ff0000");
  });

  it("die Band schaut im Outro kurz auf die Setliste, versetzt und nie im Abgang", () => {
    const zeiten = (c: Choreography, seed: number) =>
      Array.from({ length: 200 }, (_, i) => ab(10) + i * 100).filter((t) => setlistBlickAt(c, t, seed) > 0.5);
    const [a, b] = [zeiten(plan(ab(8)), 0), zeiten(plan(ab(8)), 1)];
    expect(a.length).toBeGreaterThan(10);
    expect(b[0]).toBeGreaterThan(a[0]!);
    expect(Math.max(...b)).toBeLessThan(ab(EXIT_BARS));
    expect(zeiten(plan(), 0.5)).toEqual([]);
  });
});
