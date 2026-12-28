import { describe, expect, it } from "vitest";
import { layersAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import type { Rolle } from "@/lib/stage/paarfigur";
import { DISCOFOX, foxBogen } from "@/lib/stage/paarfox";
import { PAAR_ARTEN, paarArtOf, paarAt } from "@/lib/stage/paartanz";
import { imRaum } from "../../scripts/eigene-taenze/paarfuesse";
import { paarfox } from "../../scripts/eigene-taenze/taenze-paarfox";

const schlager = (trackKey: string, genres = ["schlager"]): SongStatic => ({
  ...fixtures.funkenflug!,
  trackKey,
  music: { ...fixtures.funkenflug!.music, genres },
});
const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const c = plan(schlager("s"), { paartanz: true });
const k = c.paartanz!;
const beat = (n: number) => k.startMs + n * c.beatMs;
const [fuehrt, folgt] = k.paare[0]!.ids;
const weit = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ROLLEN: Rolle[] = [1, -1];

describe("Discofox zu zweit", () => {
  it("in Schlagern mit passendem Tempo – die Polonaise behält ihre Songs, mehr als ein Gruppentanz ist nie dabei", () => {
    const songs = Array.from({ length: 80 }, (_, i) => plan(schlager(`s${i}`)));
    const [fox, zug] = [songs.filter((x) => x.paartanz), songs.filter((x) => x.polonaise)];
    expect(fox.length / 80).toBeGreaterThan(0.2);
    expect(zug.length).toBeGreaterThan(fox.length);
    expect(fox.every((x) => x.paartanz!.art === "discofox" && !x.polonaise && !x.kreistanz && !x.linedance)).toBe(true);
    for (const [bpm, passt] of [
      [84, false],
      [128, true],
      [170, false],
    ] as const)
      expect(paarArtOf(["deutscher schlager"], 240_000 / bpm, false), `${bpm}`).toBe(passt ? "discofox" : undefined);
    expect(paarArtOf(["schlager"], 2000, true)).toBeUndefined();
    expect(paarArtOf(["disco", "foxtrot", "pop"], 2000, false)).toBeUndefined();
    // Demos zeigen den Normalfall
    for (const s of Object.values(fixtures)) expect(plan(s, { paartanz: true }).paartanz).toBeUndefined();
  });

  it("ändert sonst nichts am Plan", () => {
    const ohne = (x: typeof c) => ({ ...x, paartanz: undefined, gruppen: undefined, eigenheiten: undefined });
    const s = Array.from({ length: 80 }, (_, i) => schlager(`s${i}`)).find((x) => !plan(x).paartanz && !plan(x).polonaise)!;
    expect(ohne(plan(s, { paartanz: true }))).toEqual(ohne(plan(s)));
  });

  it("je Rolle ein Clip, beide werden geladen", () => {
    const { eng } = PAAR_ARTEN.discofox.clips;
    expect([fuehrt, folgt].map((id) => layersAt(c, id, beat(4)).map((l) => l.clip))).toEqual(eng.map((x) => [x]));
    expect(mixamoIdsIn(c)).toEqual(expect.arrayContaining([...eng]));
  });

  it("der Partner dreht sich einmal rechtsherum, die Hände sind so lange oben – sonst schauen sich beide an", () => {
    const daneben = (n: number) => {
      const { [fuehrt]: a, [folgt]: b } = paarAt(c, beat(n))!.figuren;
      expect(weit(a!.ort, b!.ort)).toBeLessThan(0.76);
      expect(weit(a!.ort, b!.ort)).toBeGreaterThan(0.6);
      const zu = (von: Vec2, nach: Vec2) => Math.atan2(nach[0] - von[0], nach[1] - von[1]);
      expect(Math.cos(a!.blick - zu(a!.ort, b!.ort)), `führt, Schlag ${n}`).toBeCloseTo(1, 5);
      return Math.cos(b!.blick - zu(b!.ort, a!.ort));
    };
    for (let n = 0; n <= 32; n += 0.25) {
      const b = n % DISCOFOX.schlaege;
      if (b <= 2.25 || b >= 5.5) expect(daneben(n), `Schlag ${n}`).toBeCloseTo(1, 5);
      if (b >= 2.5 && b <= 5.25) expect(foxBogen(n), `Schlag ${n}`).toBeGreaterThan(0.95);
    }
    expect(Math.min(...[3.4, 3.6, 3.8, 4].map(daneben))).toBeLessThan(-0.9);
    const blick = (n: number) => paarAt(c, beat(n))!.figuren[folgt]!.blick - paarAt(c, beat(n))!.figuren[fuehrt]!.blick;
    expect(blick(2) - blick(6)).toBeCloseTo(2 * Math.PI, 5);
    expect(paarAt(c, beat(4))!.bogen).toBe(1);
    expect(paarAt(c, beat(10))!.bogen).toBe(0);
  });

  it("einmal um den Lead herum, ohne Ruck an der Naht", () => {
    for (const id of [fuehrt, folgt]) {
      const s = (n: number) => paarAt(c, beat(n))!.figuren[id]!;
      expect(weit(s(0).ort, s(32).ort)).toBeLessThan(1e-6);
      for (let n = 0; n < 32; n += 0.05) expect(weit(s(n).ort, s(n + 0.05).ort), `Schlag ${n}`).toBeLessThan(0.09);
    }
    for (const [was, soll] of [
      ["weg", 180],
      ["dreh", 0],
      ["solo", 360],
      ["auf", 0],
    ] as const)
      expect(
        DISCOFOX.schritte.reduce((x, y) => x + (y[was] ?? 0), 0),
        was,
      ).toBeCloseTo(soll, 9);
  });

  it("Schritt, Schritt, Tipp: der Fuß sitzt auf dem Schlag, beim Tipp nur die Spitze; nichts rutscht, einer steht immer", () => {
    expect(DISCOFOX.schritte.slice(0, 12).map((s) => !!s.tipp)).toEqual([0, 1, 2, 3].flatMap(() => [false, false, true]));
    for (const rolle of ROLLEN)
      for (const abstand of Object.values(DISCOFOX.abstand)) {
        const pose = (b: number) => paarfox(b, abstand, rolle);
        const fuesse = (b: number) => imRaum(DISCOFOX, pose(b), b, abstand, rolle);
        for (let b = 0; b < DISCOFOX.schlaege; b += 0.05) {
          const [vor, nach] = [fuesse(b), fuesse(b + 0.02)];
          expect(Math.min(...vor.map((f) => f.y)), `Schlag ${b}`).toBeLessThan(1e-6);
          vor.forEach((f, i) => {
            if (f.y > 1e-9 || nach[i]!.y > 1e-9) return;
            expect(Math.hypot(f.x - nach[i]!.x, f.z - nach[i]!.z), `Schlag ${b}`).toBeLessThan(1e-6);
          });
        }
        for (const { at, fuss, tipp } of DISCOFOX.schritte) {
          const eigener = rolle > 0 ? fuss : fuss === "Left" ? "Right" : "Left";
          expect(pose(at).fuesse[eigener].y!, `${eigener} ${at}`).toBeCloseTo(tipp ? 0.05 : 0, 6);
          expect(pose(at).fuesse[eigener].spitze! > 0.3, `${eigener} ${at}`).toBe(!!tipp);
        }
      }
  });
});
