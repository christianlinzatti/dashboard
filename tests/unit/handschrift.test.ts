import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { chooseHandschrift } from "@/lib/stage/handschrift";
import { goboAt } from "@/lib/stage/head-motion";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { recentGesturesKey } from "@/lib/stage/setlist";
import { HANDSCHRIFTEN, type Handschrift, type Choreography } from "@/lib/dance/typen";

/**
 * Handschrift je Song für Kamera und Licht (KONZEPT Stufe 19): ruhig, dokumentarisch, wild – stimmig im Song, der
 * nächste Song meidet die der letzten.
 */
const songs = Object.values(fixtures).flatMap((song) =>
  Array.from({ length: 10 }, (_, k) => ({ ...song!, trackKey: `handschrift-${k}-${song!.trackKey}` })),
);
const later = (song: (typeof songs)[number], avoid: string[] = []) =>
  planChoreography(song, 124, { phase: "steigerung", avoidHandschriften: new Set(avoid) });
const byStyle = (h: Handschrift) =>
  songs.map((s) =>
    later(
      s,
      HANDSCHRIFTEN.filter((x) => x !== h),
    ),
  );
const share = (plans: Choreography[], test: (p: Choreography["phrases"][number]) => boolean) => {
  const all = plans.flatMap((c) => c.phrases.filter((p) => p.section !== "outro" && p.camera !== "solo"));
  return all.filter(test).length / all.length;
};

describe("Handschrift je Song", () => {
  it("der erste Song ohne Gedächtnis (auch Demos und Screenshots) filmt und leuchtet wie bisher", () => {
    for (const song of Object.values(fixtures)) expect(planChoreography(song!, 124).handschrift).toBeUndefined();
    expect(chooseHandschrift(true, new Set(), { weighted: (xs) => xs[0]![0] })).toBeUndefined();
    expect(chooseHandschrift(true, new Set(["wild"]), { weighted: (xs) => xs[0]![0] })).toBe("ruhig");
  });

  it("danach hat jeder Song eine, alle drei kommen vor, und die der letzten Songs werden gemieden", () => {
    const seen = new Set(songs.map((s) => later(s).handschrift));
    expect([...seen].sort()).toEqual([...HANDSCHRIFTEN].sort());
    for (const s of songs.slice(0, 20)) {
      expect(["ruhig", "dokumentarisch"]).not.toContain(later(s, ["ruhig", "dokumentarisch"]).handschrift);
      // sind alle schon gelaufen, gibt es trotzdem eine
      expect(later(s, [...HANDSCHRIFTEN]).handschrift).toBeDefined();
    }
  });

  it("das Gedächtnis des Abends merkt sich die Handschrift der letzten zwei Songs", () => {
    const played = [
      { trackKey: "a", handschrift: "wild" },
      { trackKey: "b", handschrift: "ruhig" },
      { trackKey: "c", handschrift: "dokumentarisch" },
    ];
    expect(recentGesturesKey(played, "d", "handschrift")).toBe("dokumentarisch,ruhig");
  });

  it("nur Kamera und Licht ändern sich – Tänze, Aufstellung und Momente bleiben", () => {
    for (const s of songs.slice(0, 15)) {
      const [a, b] = [planChoreography(s, 124, { phase: "steigerung", avoidHandschriften: new Set(["x"]) }), later(s)];
      expect(b.handschrift).toBeDefined();
      expect(b.phrases.map((p) => [p.moves, p.positions, p.moment, p.formation])).toEqual(
        a.phrases.map((p) => [p.moves, p.positions, p.moment, p.formation]),
      );
    }
  });

  it("ruhig: mehr Kran, Totale und Zoom, kaum Schnitte; wild: Untersicht und Kreisfahrt, mehr Schnitte", () => {
    const [ruhig, doku, wild] = (["ruhig", "dokumentarisch", "wild"] as const).map(byStyle);
    const calm = (p: { camera: string }) => ["kran", "totale", "zoom"].includes(p.camera);
    const fast = (p: { camera: string }) => ["untersicht", "kreisfahrt"].includes(p.camera);
    expect(share(ruhig!, calm)).toBeGreaterThan(share(wild!, calm) + 0.15);
    expect(share(wild!, fast)).toBeGreaterThan(share(ruhig!, fast) + 0.15);
    // Schnitte zwischen stehenden Einstellungen (ohne Winkel aus der Menge und La-Ola-Totale): ruhig keine
    const cut = (p: { cut?: string }) => !!p.cut && !["fan", "handy", "rand", "totale", "ueberkopf"].includes(p.cut);
    expect(share(ruhig!, cut)).toBe(0);
    expect(share(wild!, cut)).toBeGreaterThan(share(doku!, cut));
    // dokumentarisch: Handkamera aus der ersten Reihe und über die Köpfe
    const close = (p: { cut?: string; camera: string }) =>
      ["fan", "handy", "rand"].includes(p.cut ?? "") || p.camera === "ueberkopf";
    expect(share(doku!, close)).toBeGreaterThan(share(ruhig!, close) * 2);
  });

  it("Licht: eigenes Gobo-Set; ruhig leuchtet in einer Farbe", () => {
    expect(goboAt("refrain", 4, 0.5)).toEqual({ gobo: 1, goboSpin: 4 * 0.22 });
    expect(goboAt("refrain", 4, 0.5, { refrain: { gobo: 2, spin: 0.4 } })).toEqual({ gobo: 2, goboSpin: 1.6 });
    expect(goboAt("strophe", 4, 0.5, { refrain: { gobo: 2, spin: 0.4 } }).gobo).toBe(0);
    const base: LightInput = { t: 46_000, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };
    const plan = planChoreography(neonlicht, 124);
    const colors = (c: Choreography) => new Set(lightsAt(neonlicht, c, 6, base).heads.map((h) => h.color));
    // jede zweite Lampe trägt im Refrain das Leitmotiv (lib/stage/leitmotiv.ts) – die übrigen zeigen das Gobo-Set
    const gobos = (c: Choreography) =>
      new Set(
        lightsAt(neonlicht, c, 6, base)
          .heads.filter((_, i) => i % 2 === 1)
          .map((h) => h.gobo),
      );
    // im ersten Refrain (t = 46 s) leuchten alle in einer Farbe (lib/stage/refrain-gesicht.ts), im zweiten im Wechsel
    expect(colors(plan).size).toBe(1);
    const later = (c: Choreography) => new Set(lightsAt(neonlicht, c, 6, { ...base, t: 96_000 }).heads.map((h) => h.color));
    expect(later(plan).size).toBeGreaterThan(1);
    expect(later({ ...plan, handschrift: "ruhig" }).size).toBe(1);
    expect(gobos(plan)).toEqual(new Set([1]));
    expect(gobos({ ...plan, handschrift: "wild" })).toEqual(new Set([2]));
    expect(gobos({ ...plan, handschrift: "dokumentarisch" })).toEqual(new Set([3]));
  });
});
