import { afterEach, describe, expect, it, vi } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { cameraAt } from "@/lib/dance/evaluate";
import { forcedPause, PAUSE_AB_MS, pauseStore } from "@/lib/show/pause";
import { fixtures } from "@/lib/song-context/fixtures";
import { crowdAt } from "@/lib/stage/crowd";
import { lightsAt } from "@/lib/stage/lights";
import {
  abschnittNr,
  aufgabenAt,
  bandAufgabe,
  kameraMix,
  nebenSetlist,
  schluckAt,
  TAT_MS,
  tanzUndPause,
  UMBAU_CLIPS,
  UMBAU_SCHNITT_MS,
  umbauFigur,
  umbauKamera,
  umbauLicht,
  umbauMenge,
  umbauNach,
} from "@/lib/stage/umbaupause";

const CREW = ["a", "b", "c"];
const X: Record<string, number> = { a: 0, b: -1.5, c: 1.5 };
const xOf = (id: string) => X[id]!;
const alle = () => true;
const summe = (l: { weight: number }[]) => l.reduce((n, x) => n + x.weight, 0);

describe("Umbaupause: wer tut was", () => {
  it("der Lead trinkt zuerst, die anderen plaudern – danach redet immer ein Nachbarpaar", () => {
    const erst = aufgabenAt("song", 0, CREW, xOf);
    expect(erst.a!.tat).toBe("trinken");
    expect(erst.b).toEqual({ tat: "reden", mit: "c" });
    expect(erst.c).toEqual({ tat: "hoeren", mit: "b" });
    for (let nr = 0; nr < 12; nr++) {
      const by = aufgabenAt("song", nr, CREW, xOf);
      const redet = CREW.filter((id) => by[id]!.tat === "reden");
      expect(redet).toHaveLength(1);
      const mit = by[redet[0]!]!.mit!;
      expect(by[mit]!.mit).toBe(redet[0]);
      // ab dem zweiten Gespräch nur direkte Nachbarn (keiner redet über einen Dritten hinweg)
      if (nr >= 2) expect(Math.abs(xOf(mit) - xOf(redet[0]!))).toBeLessThanOrEqual(1.5);
    }
  });

  it("allein und ohne Crew geht es auch; gleiche Zeit, gleiches Bild", () => {
    expect(Object.keys(aufgabenAt("s", 3, ["a"], xOf))).toEqual(["a"]);
    expect(aufgabenAt("s", 3, [], xOf)).toEqual({});
    expect(aufgabenAt("s", 5, CREW, xOf)).toEqual(aufgabenAt("s", 5, CREW, xOf));
    expect(bandAufgabe(1, 4)).toEqual(bandAufgabe(1, 4));
  });
});

describe("Umbaupause: Figuren", () => {
  it("Ebenen ergeben immer 1 und jeder Clip kommt nur einmal vor – über Abschnitte hinweg ohne Sprung", () => {
    const pos = (id: string) => [xOf(id), 0] as [number, number];
    for (const id of CREW)
      for (let ms = 0; ms < PAUSE_AB_MS + 6 * TAT_MS; ms += 200) {
        const nr = Math.max(0, abschnittNr(ms));
        const f = umbauFigur(ms, aufgabenAt("song", nr, CREW, xOf)[id]!, pos(id), pos, alle);
        expect(summe(f.layers)).toBeCloseTo(1, 5);
        expect(new Set(f.layers.map((l) => l.clip)).size).toBe(f.layers.length);
        // an den Grenzen der Abschnitte steht die Figur ruhig und schaut nach vorn
        if (ms >= PAUSE_AB_MS && (ms - PAUSE_AB_MS) % TAT_MS === 0) {
          expect(f.layers).toHaveLength(1);
          expect(f.dreh).toBeCloseTo(0, 5);
        }
      }
  });

  it("ohne geladene Clips ruht sie im eingebauten, statt zu erstarren", () => {
    const f = umbauFigur(
      PAUSE_AB_MS + 3000,
      { tat: "winken" },
      [0, 0],
      () => undefined,
      () => false,
    );
    expect(f.layers).toHaveLength(1);
    expect(UMBAU_CLIPS).not.toContain(f.layers[0]!.clip);
  });

  it("Schluck: Hand hoch, zweimal an den Mund, am Ende wieder unten", () => {
    expect(schluckAt(0)).toEqual({ hand: 0, mund: 0 });
    expect(schluckAt(3000)).toEqual({ hand: 1, mund: 1 });
    expect(schluckAt(6000).mund).toBe(0);
    expect(schluckAt(8500).mund).toBe(1);
    expect(schluckAt(TAT_MS)).toEqual({ hand: 0, mund: 0 });
  });

  it("Tanz und Pause überblenden, gleiche Clips zusammengefasst", () => {
    const l = tanzUndPause(
      [{ clip: "x", time: 1, weight: 1 }],
      [
        { clip: "x", time: 2, weight: 0.5 },
        { clip: "y", time: 0, weight: 0.5 },
      ],
      0.5,
    );
    expect(l.map((x) => [x.clip, x.weight])).toEqual([
      ["x", 0.75],
      ["y", 0.25],
    ]);
  });
});

describe("Umbaupause: Ablauf", () => {
  it("kurz angehalten bleibt das Licht der Show, danach geht das Saallicht an; mit der Musik ist alles schnell zurück", () => {
    let u = null as ReturnType<typeof umbauNach>;
    for (let ms = 0; ms < PAUSE_AB_MS; ms += 100) u = umbauNach(u, ms, 0.1);
    expect(u).toMatchObject({ ruhe: 1, w: 0 });
    for (let ms = PAUSE_AB_MS; ms < PAUSE_AB_MS + 4000; ms += 100) u = umbauNach(u, ms, 0.1);
    expect(u!.w).toBe(1);
    let bilder = 0;
    while ((u = umbauNach(u, null, 0.1))) bilder++;
    expect(bilder).toBeLessThanOrEqual(10);
    expect(umbauNach(null, null, 0.1)).toBeNull();
  });

  it("Licht: Saal- und Arbeitslicht an, Laser und Stroboskop aus; ohne Pause unverändert", () => {
    const song = fixtures.neonlicht!;
    const c = planChoreography(song, 120);
    const lf = lightsAt(song, c, 6, { t: 50_000, energy: 0.8, dropMs: null, micActive: false, anchorMs: 0, strobeAllowed: true });
    expect(umbauLicht(lf, null)).toBe(lf);
    const p = umbauLicht(lf, { ms: 20_000, ruhe: 1, w: 1 });
    expect(p.house).toBeCloseTo(0.8);
    expect(p.arbeitslicht).toBe(1);
    expect(p.lasers.on).toBe(false);
    expect(p.strobe).toBe(0);
    // Lichtprobe: nach und nach leuchtet jede Lampe einmal
    const an = new Set<number>();
    for (let ms = PAUSE_AB_MS; ms < PAUSE_AB_MS + 12_000; ms += 250)
      umbauLicht(lf, { ms, ruhe: 1, w: 1 }).heads.forEach((h, i) => h.intensity > 0.3 && an.add(i));
    expect(an.size).toBe(6);
  });

  it("Menge: wiegt sich, macht La-Ola, klatscht erst nach einer Minute ungeduldig", () => {
    const song = fixtures.neonlicht!;
    const basis = crowdAt(planChoreography(song, 120), 50_000);
    const bei = (s: number) => umbauMenge(PAUSE_AB_MS + s * 1000, basis);
    expect(bei(5)).toMatchObject({ wave: 0, clap: 0, jump: 0, hands: 0 });
    expect(bei(22).wave).toBe(1);
    expect(bei(66).clap).toBeGreaterThan(0.5);
  });

  it("Kamera: fünf Einstellungen im Wechsel, ohne Gesprächspaar kein leeres Bild, rechts Platz für die Setlist", () => {
    const paar = [
      [-1, 0],
      [1, 0],
    ] as const;
    const arten = [0, 1, 2, 3, 4, 5].map((n) => umbauKamera(PAUSE_AB_MS + (n + 0.5) * UMBAU_SCHNITT_MS, [0, 0], paar).art);
    expect(arten).toEqual(["weit", "gespraech", "lead", "menge", "seite", "weit"]);
    expect(umbauKamera(PAUSE_AB_MS + 1.5 * UMBAU_SCHNITT_MS, undefined, null).art).toBe("lead");
    // beide passen neben die Setlist (rechts ab gut 60 % der Breite), auch weit auseinander
    for (const x of [0.7, 1.5, 2.5]) {
      const g = nebenSetlist(
        umbauKamera(
          PAUSE_AB_MS + 1.5 * UMBAU_SCHNITT_MS,
          [0, 0],
          [
            [-x, 0],
            [x, 0],
          ],
        ).cam,
        1.6,
      );
      const halb = Math.tan((g.fov * Math.PI) / 360) * 1.6 * g.pos[2];
      const imBild = (px: number) => (px - g.pos[0]) / halb;
      expect(imBild(-x - 0.3)).toBeGreaterThan(-1);
      expect(imBild(x + 0.3)).toBeLessThan(0.35);
    }
    const { cam } = umbauKamera(PAUSE_AB_MS + 0.5 * UMBAU_SCHNITT_MS, [0, 0], null);
    // Blick nach hinten (−z): rechts ist +x – die Bühne rückt nach links
    expect(nebenSetlist(cam, 1.6).target[0]).toBeGreaterThan(cam.target[0] + 0.5);
    expect(nebenSetlist(cam, 0.6)).toBe(cam);
    const show = cameraAt(planChoreography(fixtures.neonlicht!, 120), 50_000);
    expect(kameraMix(show, cam, 0)).toBe(show);
    expect(kameraMix(show, cam, 1)).toBe(cam);
  });
});

describe("Pause merken", () => {
  afterEach(() => {
    pauseStore.getState().vorbei();
    vi.unstubAllGlobals();
  });
  it("beginnt einmal, wird nach der Wartezeit aktiv und endet mit der Musik", () => {
    const s = pauseStore.getState();
    s.laeuft();
    expect(pauseStore.getState().aktiv).toBe(false);
    s.beginnt(100);
    s.beginnt(200);
    expect(pauseStore.getState()).toMatchObject({ seit: 100, aktiv: false });
    s.laeuft();
    expect(pauseStore.getState().aktiv).toBe(true);
    s.vorbei();
    expect(pauseStore.getState()).toMatchObject({ seit: null, aktiv: false });
  });
  it("?pause=<ms> nur mit gültiger Zahl", () => {
    const mit = (search: string) => {
      vi.stubGlobal("window", { location: { search } });
      return forcedPause();
    };
    expect(mit("?pause=20000")).toBe(20_000);
    expect(mit("?pause=0")).toBe(0);
    expect(mit("?pause=-1")).toBeNull();
    expect(mit("?pause=abc")).toBeNull();
    expect(mit("")).toBeNull();
  });
});
