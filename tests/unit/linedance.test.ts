import { describe, expect, it } from "vitest";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { planMomente } from "@/lib/show/momente";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { gruppentanzBlick, gruppentanzOf, gruppentanzPlaetze } from "@/lib/stage/gruppentaenze";
import { hoereTanz } from "@/lib/stage/gruppentanz";
import { drehung, LINE_CLIP, lineDanceAt, seitwaerts, WAND } from "@/lib/stage/linedance";
import { EIGENE_TAENZE } from "../../scripts/eigene-taenze/taenze";

const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const mitGenre = (song: SongStatic, genre: string, trackKey = song.trackKey): SongStatic => ({
  ...song,
  trackKey,
  music: { ...song.music, genres: [genre] },
  artists: song.artists.map((a) => ({ ...a, genres: [genre] })),
});
const song = fixtures.funkenflug!;
const c = plan(song, { linedance: true });
const k = c.linedance!;
const beat = (n: number) => k.startMs + n * c.beatMs;
const base: Record<string, Vec2> = Object.fromEntries(c.order.map((id, i) => [id, [i * 5, 9] as Vec2]));
const weit = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const plaetze = (b: number) => gruppentanzPlaetze(c, beat(b), base);
const blick = (b: number) => gruppentanzBlick(c, k.reihe[0]!, beat(b), 0);

describe("Line Dance", () => {
  it("nur in Countrysongen, dort in den meisten – in keiner Demo, nie neben einem anderen Tanz der Crew", () => {
    for (const [name, s] of Object.entries(fixtures)) expect(plan(s).linedance, name).toBeUndefined();
    const plaene = (genre: string) => Array.from({ length: 80 }, (_, i) => plan(mitGenre(song, genre, `t${i}`)));
    for (const genre of ["country", "bluegrass", "modern country pop"]) {
      const a = plaene(genre).filter((p) => p.linedance).length / 80;
      expect(a, genre).toBeGreaterThan(0.6);
      expect(a, genre).toBeLessThan(0.9);
    }
    expect(plaene("indie rock").some((p) => p.linedance)).toBe(false);
    for (const p of plaene("country folk"))
      expect([p.kreistanz, p.polonaise, p.linedance].filter(Boolean).length).toBeLessThan(2);
    expect(plan(mitGenre(song, "country"), { phase: "durchatmen" }).linedance).toBeUndefined();
  });

  it("erzwungen ändert sich sonst nichts am Plan (nur Zuschauergruppen und Pits weichen aus)", () => {
    expect({ ...c, linedance: undefined, gruppen: undefined, pits: undefined }).toEqual({
      ...plan(song),
      linedance: undefined,
      gruppen: undefined,
      pits: undefined,
    });
    expect(gruppentanzOf(c)).toBe(k);
    expect(planMomente(c)).toContainEqual({ art: "linedance", ms: k.startMs });
    expect(mixamoIdsIn(c)).toContain(LINE_CLIP);
    expect(mixamoIdsIn(plan(song))).not.toContain(LINE_CLIP);
  });

  it("alle stehen in einer Reihe, schauen nacheinander zu allen vier Wänden und enden, wo sie begonnen haben", () => {
    for (let b = 0; b <= 4 * WAND; b += 0.25) {
      const p = k.reihe.map((id) => plaetze(b)[id]!);
      p.slice(1).forEach((q, i) => {
        expect(q[1]).toBeCloseTo(p[i]![1]);
        expect(q[0] - p[i]![0]).toBeGreaterThan(1);
      });
      // auf der Bühne: vor dem Podest der Band
      expect(p[0]![1]).toBeGreaterThan(-0.7);
      expect(p[0]![1]).toBeLessThan(1.1);
    }
    [0, 1, 2, 3, 4].forEach((w) => expect(Math.cos(blick(w * WAND) - (w * Math.PI) / 2)).toBeCloseTo(1, 5));
    const id = k.reihe[0]!;
    expect(weit(plaetze(0)[id]!, plaetze(4 * WAND)[id]!)).toBeLessThan(1e-6);
    // erste Wand nach rechts (im Bild nach links), zweite zum Publikum
    expect(plaetze(3)[id]![0]).toBeLessThan(plaetze(0)[id]![0] - 0.6);
    expect(plaetze(WAND + 3)[id]![1]).toBeGreaterThan(plaetze(0)[id]![1] + 0.7);
  });

  it("Aufstellen, Tanzen und Auflösen ohne Sprung", () => {
    expect(gruppentanzPlaetze(c, k.startMs - c.barMs, base)).toEqual(base);
    expect(gruppentanzPlaetze(c, k.endMs + c.barMs, base)).toEqual(base);
    for (let t = k.startMs - c.barMs; t < k.endMs + c.barMs; t += 20) {
      const [a, n] = [gruppentanzPlaetze(c, t, base), gruppentanzPlaetze(c, t + 20, base)];
      for (const id of k.reihe) expect(weit(a[id]!, n[id]!)).toBeLessThan(0.5);
      const d = gruppentanzBlick(c, k.reihe[0]!, t + 20, 0) - gruppentanzBlick(c, k.reihe[0]!, t, 0);
      expect(Math.cos(d)).toBeGreaterThan(0.95);
    }
  });

  it("ein stehender Fuß rutscht nicht – auch nicht in der Drehung und über die Naht zur nächsten Wand", () => {
    const { pose } = EIGENE_TAENZE.find((t) => t.id === LINE_CLIP)!;
    /** Fuß auf der Bühne: aus dem Raum der Figur zurückgedreht, dazu ihr Weg */
    const ort = (s: "Left" | "Right", b: number): [number, number, number] => {
      const wand = Math.floor(b / WAND);
      const r = b - wand * WAND;
      const f = pose(r).fuesse[s];
      const a = (wand * Math.PI) / 2 + drehung(r);
      const p = plaetze(b)[k.reihe[0]!]!;
      return [p[0] + f.x * Math.cos(a) + f.z * Math.sin(a), p[1] - f.x * Math.sin(a) + f.z * Math.cos(a), f.y ?? 0];
    };
    let steht = 0;
    for (const s of ["Left", "Right"] as const)
      for (let i = 0; i < 4 * WAND * 20 - 1; i++) {
        const [a, n] = [ort(s, i / 20), ort(s, (i + 1) / 20)];
        if (a[2] > 1e-6 || n[2] > 1e-6) continue;
        steht++;
        expect(Math.hypot(a[0] - n[0], a[1] - n[1]), `${s} ${i / 20}`).toBeLessThan(1e-6);
      }
    expect(steht).toBeGreaterThan(400);
    expect([seitwaerts(-1), seitwaerts(WAND)]).toEqual([0, 0]);
  });

  it("alle tanzen dieselben Schritte und die Kamera zeigt sie; mit Mikrofon auf dem gehörten Schlag", () => {
    for (const id of c.order)
      expect(layersAt(c, id, beat(10))).toEqual([{ clip: LINE_CLIP, time: expect.closeTo(1) as number, weight: 1 }]);
    expect([4, 12, 20, 28].map((b) => shotAt(c, beat(b)))).toEqual(["halbnah", "seite", "vogel", "totale"]);
    const x = { ...c, linedance: { ...k } };
    for (let t = k.startMs - 3 * c.barMs; t <= beat(4); t += 20) hoereTanz(x.linedance, x, t, k.startMs + 90 - 40 * c.beatMs);
    expect(lineDanceAt(x, beat(4) + 90)!.zeit).toBeCloseTo(2, 5);
  });
});
