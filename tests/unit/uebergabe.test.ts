import { beforeEach, describe, expect, it } from "vitest";
import { shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { exitAt } from "@/lib/dance/zeit";
import { mitUebergabe } from "@/lib/show/dj-set";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { crowdAt } from "@/lib/stage/crowd";
import { mitKnall, planEffects } from "@/lib/stage/effects";
import { titelAbMs } from "@/lib/stage/eroeffnung";
import { lightsAt } from "@/lib/stage/lights";
import { soloAt } from "@/lib/stage/musiker/schlagzeug";
import { scratchAt } from "@/lib/stage/musiker/tasten";
import { setlistStore } from "@/lib/stage/setlist";
import { tafelAt } from "@/lib/stage/tafel";
import { THEMES } from "@/lib/stage/themes";
import { transitionAt } from "@/lib/stage/transition";
import { einsatzFuer, einzaehlenAt, haelseAt, stoeckeAt } from "@/lib/stage/uebergabe";
import type { Uebergabe } from "@/lib/show/auswahl";

const plan = (art: Uebergabe) => {
  const p = planChoreography(neonlicht, 124, { phase: "steigerung", anschluss: art });
  return { p, c: mitUebergabe(p, art, art) };
};
const hell = (c: ReturnType<typeof plan>["c"], t: number) => {
  const lf = lightsAt(neonlicht, c, 8, { t, energy: 0.8, anchorMs: null, dropMs: null, micActive: false, strobeAllowed: true });
  return { heads: Math.max(...lf.heads.map((h) => h.intensity)), schleier: lf.blackout, blitz: lf.surge ?? 0 };
};

beforeEach(() => setlistStore.getState().reset());

describe("Einsatz des neuen Songs", () => {
  const mit = (introMs: number) =>
    einsatzFuer({
      barMs: 2000,
      phrases: [
        { section: "intro", startMs: 0 },
        { section: "verse", startMs: introMs },
      ],
    } as Parameters<typeof einsatzFuer>[0]);
  it("am Ende des Intros; bei langen Intros auf einem ganzen Takt, bevor es langweilig wird; ohne Intro sofort", () => {
    expect(mit(6000)).toBe(6000);
    expect(mit(24_000)).toBe(8000);
    expect(mit(800)).toBe(0);
  });
});

describe("Cut (Deutschrap)", () => {
  const { p, c } = plan("cut");
  const ende = c.durationMs;
  const einsatz = c.uebergabe!.rein!.einsatzMs;

  it("am Ende steht der DJ im Bild und scratcht, auf dem letzten Schlag ist das Licht weg – ohne Verbeugung und Konfetti", () => {
    expect(exitAt(c, ende - c.barMs)).toBeNull();
    expect(soloAt(c, ende - 2 * c.barMs)?.role).toBe("dj");
    const hub = (t0: number) => Math.max(...Array.from({ length: 16 }, (_, i) => scratchAt(c, t0 + (i * c.beatMs) / 16)));
    expect(hub(ende - 2 * c.beatMs)).toBeGreaterThan(0.9);
    expect(hell(c, ende - 1.5 * c.beatMs).schleier).toBe(0);
    expect(hell(c, ende - 0.5 * c.beatMs)).toMatchObject({ schleier: expect.closeTo(0.7) });
    const konfetti = (x: typeof c) => planEffects(x, THEMES.hinterhof, {}).some((q) => q.lastBeat);
    expect([konfetti(p), konfetti(c)]).toEqual([true, false]);
  });

  it("der neue Song beginnt fast dunkel am Pult; zum Einsatz blitzt es, zündet alles und die Menge springt", () => {
    expect(einsatz).toBeGreaterThan(c.barMs);
    expect(soloAt(c, 0.5 * einsatz)?.role).toBe("dj");
    expect(hell(c, 0.5 * einsatz).heads).toBeLessThan(0.35);
    expect(hell(c, einsatz - c.beatMs / 2).schleier).toBeGreaterThan(0.6);
    expect(hell(c, einsatz)).toMatchObject({ schleier: 0, heads: 1, blitz: 1 });
    expect(shotAt(c, einsatz + 100)).toBe("totale");
    const cues = mitKnall([], c, THEMES.hinterhof);
    expect(cues.map((q) => q.kind).sort()).toEqual(["co2", "flammen", "funken", "pyro"]);
    expect(cues.every((q) => q.startMs === einsatz)).toBe(true);
    expect(mitKnall([], p, THEMES.hinterhof)).toEqual([]);
    expect(crowdAt(c, einsatz + c.barMs / 2).jump).toBeGreaterThan(0.9);
    expect(crowdAt(c, 0.5 * einsatz)).toMatchObject({ clap: expect.closeTo(0, 0) });
  });

  it("der Titel steht erst zum Einsatz auf der Wand, gezählt wird nicht", () => {
    expect(titelAbMs(c)).toBe(einsatz);
    expect(tafelAt(c, neonlicht, einsatz - c.beatMs / 2)).toBeNull();
    expect(tafelAt(c, neonlicht, einsatz + c.beatMs)?.kind).toBe("titel");
    expect(stoeckeAt(c, einsatz - c.beatMs)).toBe(0);
  });
});

describe("Einzählen (Deutschrock)", () => {
  const { c } = plan("anzaehler");
  const ende = c.durationMs;
  const einsatz = c.uebergabe!.rein!.einsatzMs;
  const schlag = (n: number, seit = 0.05) => einsatz - (5 - n - seit) * c.beatMs;

  it("die Menge klatscht über das Ende hinweg, das Licht bleibt halb an, zum letzten Schlag gehen die Hälse hoch", () => {
    expect(crowdAt(c, ende - 100).clap).toBeGreaterThan(0.9);
    expect(crowdAt(c, 100).clap).toBeGreaterThan(0.9);
    expect(hell(c, ende - 50).schleier).toBe(0);
    expect(hell(c, ende - 50).heads).toBeGreaterThan(0.1);
    expect(haelseAt(c, ende - c.beatMs)).toBe(1);
    expect(haelseAt(c, ende - 2 * c.barMs)).toBe(0);
    expect(soloAt(c, ende - c.barMs)?.role).toBe("schlagzeug");
  });

  it("der Schlagzeuger schlägt vier Mal die Stöcke aneinander, die Wand zählt mit, jeder Schlag wird heller", () => {
    expect([1, 2, 3, 4].map((n) => einzaehlenAt(c, schlag(n))?.zahl)).toEqual([1, 2, 3, 4]);
    expect([1, 2, 3, 4].map((n) => tafelAt(c, neonlicht, schlag(n))?.text)).toEqual(["1", "2", "3", "4"]);
    for (const n of [1, 2, 3, 4]) {
      expect(stoeckeAt(c, schlag(n, 0))).toBeCloseTo(1);
      expect(stoeckeAt(c, schlag(n, 0.5))).toBeCloseTo(0.72);
    }
    const licht = [1, 2, 3, 4].map((n) => hell(c, schlag(n, 0.5)).heads);
    expect(licht).toEqual([...licht].sort((a, b) => a - b));
    expect(licht[3]).toBeGreaterThan(1.4 * licht[0]!);
    expect(soloAt(c, schlag(2))?.role).toBe("schlagzeug");
    expect(shotAt(c, schlag(2))).not.toBe("totale");
  });

  it("zum Einsatz sind die Stöcke wieder unten am Schlagzeug, die Bühne ist voll da", () => {
    expect(einzaehlenAt(c, einsatz)).toBeNull();
    expect(stoeckeAt(c, einsatz + c.beatMs / 2)).toBe(0);
    expect(hell(c, einsatz)).toMatchObject({ heads: 1, blitz: 1 });
    expect(crowdAt(c, einsatz + c.beatMs).clap).toBeLessThan(0.3);
  });
});

it("singt der neue Song gleich los, steht das Licht vom ersten Bild an voll", () => {
  const p = planChoreography(neonlicht, 124, { phase: "steigerung", anschluss: "cut" });
  const phrases = p.phrases.map((x) => (x.section === "intro" ? { ...x, section: "verse" as const } : x));
  const c = mitUebergabe({ ...p, phrases }, "cut", undefined);
  expect(c.uebergabe?.rein?.einsatzMs).toBe(0);
  expect(transitionAt(c, 0)).toMatchObject({ fadeIn: 1 });
  expect(soloAt(c, 1000)?.role).not.toBe("dj");
});

it("ohne Übergabe ändert sich nichts: gleiches Licht, gleiche Menge, keine Zahlen", () => {
  const p = planChoreography(neonlicht, 124, { phase: "steigerung" });
  expect(mitUebergabe(p, undefined, undefined)).toBe(p);
  expect([stoeckeAt(p, 5000), haelseAt(p, p.durationMs - 100), einzaehlenAt(p, 5000)]).toEqual([0, 0, null]);
});
