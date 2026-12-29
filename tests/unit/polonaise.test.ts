import { describe, expect, it } from "vitest";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { planMomente } from "@/lib/show/momente";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { hoereTanz } from "@/lib/stage/gruppentanz";
import {
  gang,
  planPolonaise,
  POLONAISE_CLIP,
  POLONAISE_SCHLAEGE,
  polonaiseAt,
  polonaiseBlick,
  polonaisePlaetze,
  vordermann,
} from "@/lib/stage/polonaise";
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
const c = plan(song, { polonaise: true });
const k = c.polonaise!;
const beat = (n: number) => k.startMs + n * c.beatMs;
const base: Record<string, Vec2> = Object.fromEntries(c.order.map((id, i) => [id, [i * 5, 9] as Vec2]));
const weit = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("Polonaise", () => {
  it("nur in Schlagern und Karnevalssongen (auch nach dem Songtyp), dort in gut der Hälfte – in keiner Demo", () => {
    for (const [name, s] of Object.entries(fixtures)) expect(plan(s).polonaise, name).toBeUndefined();
    const anteil = (machen: (i: number) => SongStatic) =>
      Array.from({ length: 80 }, (_, i) => plan(machen(i))).filter((p) => p.polonaise).length / 80;
    for (const genre of ["schlager", "kölsch", "après ski"]) {
      const a = anteil((i) => mitGenre(song, genre, `t${i}`));
      expect(a, genre).toBeGreaterThan(0.45);
      expect(a, genre).toBeLessThan(0.75);
    }
    expect(anteil((i) => ({ ...song, trackKey: `t${i}`, music: { ...song.music, typ: "schlager" } }))).toBeGreaterThan(0.45);
    expect(anteil((i) => mitGenre(song, "indie rock", `t${i}`))).toBe(0);
    // Volksmusik: entweder im Kreis oder als Schlange, nie beides
    for (let i = 0; i < 40; i++) {
      const p = plan(mitGenre(song, "volksmusik", `t${i}`));
      expect(p.kreistanz && p.polonaise).toBeUndefined();
    }
  });

  it("erzwungen ändert sich sonst nichts am Plan (nur Zuschauergruppen und Pits weichen aus)", () => {
    expect({ ...c, polonaise: undefined, gruppen: undefined, pits: undefined }).toEqual({
      ...plan(song),
      polonaise: undefined,
      gruppen: undefined,
      pits: undefined,
    });
    expect(planMomente(c)).toContainEqual({ art: "polonaise", ms: k.startMs });
    expect(mixamoIdsIn(c)).toContain(POLONAISE_CLIP);
    expect(mixamoIdsIn(plan(song))).not.toContain(POLONAISE_CLIP);
    expect(plan(mitGenre(song, "schlager"), { phase: "durchatmen" }).polonaise).toBeUndefined();
  });

  it("alle gehen hintereinander, jeder schaut zum Vordermann, einmal herum bis zum Anfang", () => {
    const vor = vordermann(k);
    expect(Object.keys(vor)).toHaveLength(c.order.length - 1);
    expect(k.reihe[0]).toBe(c.order[0]);
    for (let b = 0; b <= 32; b += 0.25) {
      const p = polonaisePlaetze(c, beat(b), base);
      for (const [id, vorn] of Object.entries(vor)) {
        expect(weit(p[id]!, p[vorn]!)).toBeGreaterThan(0.5);
        expect(weit(p[id]!, p[vorn]!)).toBeLessThan(0.59);
        const zu = Math.atan2(p[vorn]![0] - p[id]![0], p[vorn]![1] - p[id]![1]);
        expect(Math.cos(polonaiseBlick(c, id, beat(b), 0) - zu), `${id} ${b}`).toBeGreaterThan(0.9);
      }
      // auf der Bühne: vor dem Podest der Band
      for (const id of k.reihe) expect(p[id]![1]).toBeGreaterThan(-0.7);
    }
    const lead = (b: number) => polonaisePlaetze(c, beat(b), base)[k.reihe[0]!]!;
    expect(weit(lead(0), lead(32))).toBeLessThan(1e-6);
    expect(weit(lead(0), lead(16))).toBeGreaterThan(1.5);
    // Aufstellen und Auflösen ohne Sprung
    expect(polonaisePlaetze(c, k.startMs - c.barMs, base)).toEqual(base);
    expect(polonaisePlaetze(c, k.endMs + c.barMs, base)).toEqual(base);
    for (let t = k.startMs - c.barMs; t < k.endMs + c.barMs; t += 20)
      for (const id of k.reihe)
        expect(weit(polonaisePlaetze(c, t, base)[id]!, polonaisePlaetze(c, t + 20, base)[id]!)).toBeLessThan(0.5);
  });

  it("geht zu der Seite los, auf der der Lead steht; dahinter, wer am nächsten ist", () => {
    const p = (x: number[]) => ({
      section: "instrumental" as const,
      energy: 2,
      startMs: 20_000,
      endMs: 40_000,
      positions: Object.fromEntries(x.map((v, i) => ["abc"[i]!, [v, 0] as Vec2])),
    });
    const reihe = (x: number[]) => {
      const r = planPolonaise([{ ...p(x), section: "verse", startMs: 0, endMs: 20_000 }, p(x)], 2000, {
        ids: ["a", "b", "c"],
        genres: ["schlager"],
        roll: 0,
      })!;
      return [r.richtung, r.reihe.join("")];
    };
    expect(reihe([2, -2, 0])).toEqual([1, "acb"]);
    expect(reihe([-2, 2, 0])).toEqual([-1, "acb"]);
  });

  it("ein stehender Fuß rutscht nicht, auf jedem vierten Schlag geht abwechselnd ein Bein zur Seite", () => {
    const pose = EIGENE_TAENZE.find((t) => t.id === POLONAISE_CLIP)!.pose;
    const fuss = (s: "Left" | "Right", b: number) => pose(b).fuesse[s];
    let steht = 0;
    for (const s of ["Left", "Right"] as const)
      for (let b = 0; b < POLONAISE_SCHLAEGE - 0.05; b += 0.05) {
        const [a, n] = [fuss(s, b), fuss(s, b + 0.05)];
        if (a.y! > 1e-6 || n.y! > 1e-6) continue;
        steht++;
        expect(a.z + gang(b), `${s} ${b}`).toBeCloseTo(n.z + gang(b + 0.05), 6);
      }
    expect(steht).toBeGreaterThan(100);
    expect(fuss("Right", 3).x).toBeLessThan(-0.4);
    expect(fuss("Left", 7).x).toBeGreaterThan(0.4);
  });

  it("alle tanzen dieselben Schritte und die Kamera zeigt sie; mit Mikrofon auf dem gehörten Schlag", () => {
    for (const id of c.order)
      expect(layersAt(c, id, beat(10))).toEqual([{ clip: POLONAISE_CLIP, time: expect.closeTo(1) as number, weight: 1 }]);
    expect([4, 12, 20, 28].map((b) => shotAt(c, beat(b)))).toEqual(["halbnah", "vogel", "totale", "halbnah"]);
    const x = { ...c, polonaise: { ...k } };
    for (let t = k.startMs - 3 * c.barMs; t <= beat(4); t += 20) hoereTanz(x.polonaise, x, t, k.startMs + 90 - 40 * c.beatMs);
    expect(polonaiseAt(x, beat(4) + 90)!.zeit).toBeCloseTo(2, 5);
  });
});
