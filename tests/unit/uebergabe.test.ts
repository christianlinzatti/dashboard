import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import { planChoreography } from "@/lib/dance/plan";
import { exitAt } from "@/lib/dance/zeit";
import { mitUebergabe } from "@/lib/show/dj-set";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { crowdAt } from "@/lib/stage/crowd";
import { mitKnall, planEffects } from "@/lib/stage/effects";
import { titelAbMs } from "@/lib/stage/eroeffnung";
import { lightsAt } from "@/lib/stage/lights";
import { drumHits, drumSticks, soloAt } from "@/lib/stage/musiker/schlagzeug";
import { scratchAt } from "@/lib/stage/musiker/tasten";
import { setlistStore } from "@/lib/stage/setlist";
import { tafelAt } from "@/lib/stage/tafel";
import { THEMES } from "@/lib/stage/themes";
import { transitionAt } from "@/lib/stage/transition";
import { bremsZeit, einsatzFuer, einzaehlenAt, haelseAt, stockSchlaege, stoeckeAt, wirbelAt } from "@/lib/stage/uebergabe";
import type { Abgang } from "@/lib/show/auswahl";
import { wechselLine } from "@/lib/show/announce";
import { forcedAbgang } from "@/lib/show/dj-set";
import { deckAngle } from "@/lib/stage/musiker/tasten";
import { spannungAt } from "@/lib/stage/menge-rufe";
import { mitmachTafelAt, roehrenAt } from "@/lib/stage/wand-rufe";

const plan = (art: "cut" | "anzaehler") => {
  const p = planChoreography(neonlicht, 124, { phase: "steigerung", anschluss: art });
  return { p, c: mitUebergabe(p, art, art) };
};
const hell = (c: ReturnType<typeof plan>["c"], t: number) => {
  const lf = lightsAt(neonlicht, c, 8, { t, energy: 0.8, anchorMs: null, dropMs: null, micActive: false, strobeAllowed: true });
  return { heads: Math.max(...lf.heads.map((h) => h.intensity)), schleier: lf.blackout, blitz: lf.surge ?? 0 };
};

const beatHalb = (c: { beatMs: number }) => c.beatMs / 2;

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
    expect(hub(ende - 3 * c.beatMs)).toBeGreaterThan(0.9);
    // dann ein langer Zug zurück, im Dunkeln kommt die Hand zur Ruhe
    const hand = (vorEnde: number) => scratchAt(c, ende - vorEnde * c.beatMs);
    expect([1.84, 1.5, 1.01].map(hand)).toEqual([expect.closeTo(0.876, 1), expect.closeTo(0, 1), expect.closeTo(-1, 1)]);
    expect(hand(0.01)).toBeCloseTo(0, 1);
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

  it("im letzten Takt des alten Songs schlägt er vier Mal im gehörten Raster, der letzte Schlag kommt noch vor dem Ende", () => {
    for (const anker of [0, 137, 400]) {
      const klicks = stockSchlaege(ende, 4, c.beatMs, anker);
      for (const k of klicks) {
        const n = (k - anker) / c.beatMs;
        expect(n).toBeCloseTo(Math.round(n));
        expect(stoeckeAt(c, k, anker)).toBeCloseTo(1);
      }
      expect(stoeckeAt(c, klicks[0]! + c.beatMs / 2, anker)).toBeCloseTo(0.72);
      expect(ende - klicks[3]!).toBeGreaterThanOrEqual(150);
      expect(ende - klicks[3]!).toBeLessThan(150 + c.beatMs);
      // davor spielt er normal
      expect(stoeckeAt(c, klicks[0]! - c.beatMs, anker)).toBe(0);
    }
    expect(stoeckeAt(plan("cut").c, ende - 2 * c.beatMs)).toBe(0);
  });

  it("zum Einsatz sind die Stöcke wieder unten am Schlagzeug, die Bühne ist voll da", () => {
    expect(einzaehlenAt(c, einsatz)).toBeNull();
    expect(stoeckeAt(c, einsatz + c.beatMs / 2)).toBe(0);
    expect(hell(c, einsatz)).toMatchObject({ heads: 1, blitz: 1 });
    expect(crowdAt(c, einsatz + c.beatMs).clap).toBeLessThan(0.3);
  });
});

describe("Wechsel der Richtung: das Ende", () => {
  const p = planChoreography(neonlicht, 124, { phase: "steigerung" });
  const mit = (raus: Abgang) => mitUebergabe(p, undefined, raus);
  const ende = p.durationMs;
  const { barMs, beatMs } = p;
  /** Licht genau auf dem Schlag und kurz vor dem nächsten, `n` Schläge vor Schluss */
  const auf = (c: typeof p, n: number, seit = 0.02) => hell(c, ende - (n - seit) * beatMs).heads;

  it("aufdrehen: die Schläge im Licht kommen immer dichter, dazwischen wird es dunkler; der letzte bleibt aus", () => {
    const c = mit("aufdrehen");
    const relativ = (n: number, seit?: number) => auf(c, n, seit) / auf(mit("mix"), n, seit);
    // erster Takt: nur auf die Eins, dann jeder zweite, dann jeder
    expect([16, 15, 14, 13].map((n) => relativ(n) > 0.95)).toEqual([true, false, false, false]);
    expect([12, 11, 10, 9].map((n) => relativ(n) > 0.95)).toEqual([true, false, true, false]);
    expect([8, 7, 6, 5, 4, 3, 2].every((n) => relativ(n) > 0.9)).toBe(true);
    expect(relativ(2, 0.9)).toBeLessThan(relativ(13, 0.9));
    expect(hell(c, ende - 0.5 * beatMs)).toMatchObject({ heads: expect.closeTo(0, 0), schleier: expect.closeTo(0.7) });
    expect(soloAt(c, ende - 2 * barMs)?.role).toBe("dj");
  });

  it("… höchstens drei Blitze je Sekunde: bei schnellen Songs nur jeder zweite Schlag", () => {
    const schnell = { ...mit("aufdrehen"), beatMs: 300, barMs: 1200 };
    const licht = (n: number) => hell(schnell, ende - (n - 0.02) * 300).heads;
    expect(licht(4)).toBeGreaterThan(1.4 * licht(3));
  });

  it("… die Menge schwillt an, auf der Wand wachsen die Balken, die Hände gehen hoch", () => {
    for (const art of ["aufdrehen", "wirbel"] as const) {
      const c = mit(art);
      expect(spannungAt(c, ende - 3 * beatMs)).toBeGreaterThan(0.7);
      expect(spannungAt(c, ende - 0.5 * beatMs)).toBe(0);
      expect(mitmachTafelAt(c, ende - 3 * beatMs)?.kind).toBe("balken");
      expect(crowdAt(c, ende - 2 * beatMs)).toMatchObject({ clap: expect.closeTo(0, 1) });
      expect(crowdAt(c, ende - 2 * beatMs).hands).toBeGreaterThan(0.8);
    }
    // spätere Rufe des Songs fallen weg
    const rufe = [20, 2].map((n) => ({ art: "jubel" as const, startMs: ende - n * barMs }));
    expect(mitUebergabe({ ...p, mitrufe: rufe }, undefined, "wirbel").mitrufe!.map((m) => m.art)).toEqual(["jubel", "spannung"]);
    expect(mit("bremse").mitrufe).toBe(p.mitrufe);
  });

  it("wirbel: der Schlagzeuger steht im Bild und spielt nur die Snare, erst Achtel, dann Sechzehntel", () => {
    const c = mit("wirbel");
    expect(soloAt(c, ende - 2 * barMs)?.role).toBe("schlagzeug");
    expect([ende - 4.5 * barMs, ende - 3 * barMs, ende - barMs].map((t) => wirbelAt(c, t))).toEqual([null, 4, 2]);
    expect(wirbelAt(mit("aufdrehen"), ende - barMs)).toBeNull();
    // das Mikrofon hört gleichzeitig etwas anderes
    const gehoert = { kick: null, snare: ende - 1.6 * barMs, hat: ende - 1.6 * barMs };
    for (const heard of [null, gehoert]) {
      // so oft springt das Fell im Takt an, und so oft trifft jede Hand die Snare
      const zaehle = (takt: number, wert: (t: number) => number) => {
        const w = Array.from({ length: 161 }, (_, i) => wert(ende - takt * barMs + ((i - 0.5) * barMs) / 160));
        return w.filter((x, i) => i > 0 && x > w[i - 1]! + 0.1).length;
      };
      expect([3.9, 1.5].map((takt) => zaehle(takt, (t) => drumHits(c, t, null, heard).snare))).toEqual([8, 16]);
      const unten = (takt: number, hand: "links" | "rechts") =>
        Array.from({ length: 64 }, (_, i) => drumSticks(c, ende - takt * barMs + (i * barMs) / 64, null, heard)[hand]).filter(
          (s, i, a) => i > 0 && i < 63 && s.lift < a[i - 1]!.lift && s.lift <= a[i + 1]!.lift,
        ).length;
      for (const hand of ["links", "rechts"] as const) expect(unten(1.5, hand)).toBeGreaterThanOrEqual(6);
    }
  });

  it("bremse: Platte und Tanz werden langsamer und stehen am Ende, das Licht geht mit, niemand springt mehr", () => {
    const c = mit("bremse");
    const tempo = (t: number) => (bremsZeit(c, t + 10) - bremsZeit(c, t)) / 10;
    expect(tempo(ende - 2.5 * barMs)).toBe(1);
    expect(tempo(ende - barMs)).toBeCloseTo(0.5, 1);
    expect(tempo(ende - 15)).toBeLessThan(0.02);
    expect(bremsZeit(mit("mix"), ende - 100)).toBe(ende - 100);
    expect(deckAngle(bremsZeit(c, ende - 60))).toBeCloseTo(deckAngle(bremsZeit(c, ende)), 2);
    // … die Figuren auch
    const zeit = (x: typeof p, t: number) => layersAt(x, x.order[0]!, t).at(-1)!.time;
    const weg = (x: typeof p) => Math.abs(zeit(x, ende - 20) - zeit(x, ende - 220));
    expect(weg(c)).toBeLessThan(0.2 * weg(mit("mix")));
    expect(hell(c, ende - barMs).heads).toBeLessThan(0.75);
    expect(hell(c, ende - 50).heads).toBeLessThan(0.2);
    // … auch wenn der Song laut aufhört
    const laut = p.phrases.map((x, i, a) => (i === a.length - 1 ? { ...x, section: "chorus" as const, energy: 3 as const } : x));
    const springt = (raus: Abgang) => crowdAt(mitUebergabe({ ...p, phrases: laut }, undefined, raus), ende - 50).jump;
    expect(springt("mix")).toBeGreaterThan(0.3);
    expect(springt("bremse")).toBeLessThan(0.05);
    expect(crowdAt(c, ende - 50)).toMatchObject({ jump: expect.closeTo(0, 1), clap: expect.closeTo(0, 1) });
    expect(crowdAt(c, ende - 50).hands).toBeLessThan(0.3);
  });
});

describe("Drop: Techno nach etwas anderem", () => {
  const p = planChoreography(neonlicht, 124, { phase: "steigerung", anschluss: "drop" });
  const c = mitUebergabe(p, "drop", undefined);
  const einsatz = c.uebergabe!.rein!.einsatzMs;

  it("beginnt dunkel, die Menge stampft schon; einen Schlag vorher ist alles aus, dann fällt der Drop", () => {
    expect(soloAt(c, 0.5 * einsatz)?.role).toBe("dj");
    expect(hell(c, 0.5 * einsatz).heads).toBeLessThan(0.45);
    expect(crowdAt(c, 0.5 * einsatz)).toMatchObject({ clap: 0 });
    expect(crowdAt(c, 0.5 * einsatz).jump).toBeGreaterThan(0.45);
    expect(hell(c, einsatz - beatHalb(c)).schleier).toBeGreaterThan(0.6);
    expect(hell(c, einsatz)).toMatchObject({ schleier: 0, heads: 1, blitz: 1 });
    expect(crowdAt(c, einsatz + c.barMs / 2).jump).toBeGreaterThan(0.9);
    expect(titelAbMs(c)).toBe(einsatz);
  });

  it("die Leuchtröhren der Halle füllen sich bis zum Drop und sind davor kurz aus; beim Bremsen laufen sie leer", () => {
    expect([0.25, 0.75].map((u) => roehrenAt(c, u * einsatz)?.hoehe)).toEqual([0.25, 0.75]);
    expect(roehrenAt(c, einsatz - beatHalb(c))?.hell).toBe(0);
    expect(roehrenAt(c, einsatz)).toBeNull();
    const ende = mitUebergabe(p, undefined, "bremse");
    expect(roehrenAt(ende, ende.durationMs - 3 * c.barMs)).toBeNull();
    expect(roehrenAt(ende, ende.durationMs - c.barMs)).toEqual({ hoehe: expect.closeTo(0.5), hell: expect.closeTo(0.5) });
  });
});

it("die Ansage nennt den neuen Song und passt zur Richtung; im Mix sagt niemand etwas an", () => {
  for (const rein of ["drop", "cut", "anzaehler"] as const)
    expect(wechselLine(rein, "x", "Hallo Welt")).toContain("„Hallo Welt“");
  expect(wechselLine("mix", "x", "Hallo Welt")).toBe("");
});

describe("Schalter in der Adresse", () => {
  afterEach(() => vi.unstubAllGlobals());
  const bei = (search: string) => {
    vi.stubGlobal("window", { location: { search } });
    return forcedAbgang();
  };
  it("?abgang= gilt für das Ende, sonst passt es zum Anfang", () => {
    expect(bei("?abgang=bremse&anschluss=cut")).toBe("bremse");
    expect(bei("?anschluss=cut")).toBe("cut");
    expect(bei("?anschluss=drop")).toBe("aufdrehen");
    expect(bei("?anschluss=hoch")).toBeUndefined();
    expect(bei("")).toBeUndefined();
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
