import { describe, expect, it } from "vitest";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import type { Rolle } from "@/lib/stage/paarfigur";
import { ROCKNROLL, rockBogen } from "@/lib/stage/paarrock";
import { forcedPaartanz, PAAR_ARTEN, paarArtOf, paarAt, paarPlaetze } from "@/lib/stage/paartanz";
import { imRaum } from "../../scripts/eigene-taenze/paarfuesse";
import { paarrock } from "../../scripts/eigene-taenze/taenze-paarrock";

const mit = (trackKey: string, genres: string[], bpmHint = 160): SongStatic => ({
  ...fixtures.funkenflug!,
  trackKey,
  music: { ...fixtures.funkenflug!.music, genres, bpmHint },
});
const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const c = plan(mit("s", ["rock-and-roll"]), { paartanz: true });
const k = c.paartanz!;
const beat = (n: number) => k.startMs + n * c.beatMs;
const [fuehrt, folgt] = k.paare[0]!.ids;
const weit = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ROLLEN: Rolle[] = [1, -1];
const eigen = (rolle: Rolle, fuss: "Left" | "Right") => (rolle > 0 ? fuss : fuss === "Left" ? "Right" : "Left");

describe("Rock’n’Roll zu zweit", () => {
  it("in vier von fünf Songs dieser Musik, in jeder Schreibweise – nicht in hartem Rock, nicht in ruhigen", () => {
    const songs = Array.from({ length: 80 }, (_, i) => plan(mit(`s${i}`, ["rockabilly"])));
    const paare = songs.filter((x) => x.paartanz);
    expect(paare.length / 80).toBeGreaterThan(0.65);
    expect(paare.length / 80).toBeLessThan(0.95);
    expect(paare.every((x) => x.paartanz!.art === "rocknroll" && !x.polonaise && !x.kreistanz && !x.linedance)).toBe(true);
    for (const g of "rock'n'roll|Rock ’n’ Roll|rock-n-roll|Rock & Roll|rock and roll|boogie-woogie|doo-wop|swing|electro swing|lindy hop".split(
      "|",
    ))
      expect(paarArtOf([g], 1500, false), g).toBe("rocknroll");
    for (const g of ["rock", "indie rock", "new jack swing", "boogie", "disco", "country", "jazz"])
      expect(paarArtOf([g], 1500, false), g).toBeUndefined();
    expect(paarArtOf(["rock n roll", "hard rock"], 1500, false)).toBeUndefined();
    expect(paarArtOf(["rockabilly"], 1500, true)).toBeUndefined();
    expect(paarArtOf(["rockabilly"], 240_000 / 90, false)).toBeUndefined();
    // Schlager bleibt beim Discofox, außer er ist selbst Rock’n’Roll
    expect(paarArtOf(["schlager"], 2000, false)).toBe("discofox");
    expect(paarArtOf(["schlager", "rock and roll"], 2000, false)).toBe("rocknroll");
  });

  it("ändert sonst nichts am Plan; Demos zeigen ihn nur auf Wunsch", () => {
    const ohne = (x: typeof c) => ({ ...x, paartanz: undefined, gruppen: undefined, pits: undefined, eigenheiten: undefined });
    for (const s of Object.values(fixtures)) {
      expect(plan(s).paartanz).toBeUndefined();
      const gewollt = plan(s, { paartanz: "rocknroll" });
      expect(ohne(gewollt)).toEqual(ohne(plan(s)));
    }
    expect(plan(fixtures.funkenflug!, { paartanz: "rocknroll" }).paartanz?.art).toBe("rocknroll");
    expect(forcedPaartanz("?paartanz=rocknroll")).toBe("rocknroll");
    expect(forcedPaartanz("?paartanz=1")).toBe(true);
    expect(forcedPaartanz("?paartanz=constructor")).toBe(false);
    expect(forcedPaartanz("")).toBe(false);
  });

  it("je Rolle ein Clip, beide werden geladen; nur eine Hand ist gefasst", () => {
    const { eng } = PAAR_ARTEN.rocknroll.clips;
    expect([fuehrt, folgt].map((id) => layersAt(c, id, beat(4)).map((l) => l.clip))).toEqual(eng.map((x) => [x]));
    expect(mixamoIdsIn(c)).toEqual(expect.arrayContaining([...eng]));
    expect(paarAt(c, beat(4))!.offen).toBe(true);
  });

  it("Platzwechsel: beide tauschen die Seiten und zurück, der Partner dreht sich erst rechts-, dann linksherum unter dem Arm", () => {
    // wie weit das Paar gedreht steht (0 = der Führende innen, beim Lead)
    const innen = (n: number) => {
      const p = paarPlaetze(c, beat(n), Object.fromEntries(c.order.map((id) => [id, [0, 0] as Vec2])));
      for (const id of [fuehrt, folgt]) expect(weit(p[id]!, p[k.mitte!]!), `Schlag ${n}`).toBeGreaterThan(0.85);
      return weit(p[fuehrt]!, p[k.mitte!]!) < weit(p[folgt]!, p[k.mitte!]!);
    };
    const blick = (n: number) => paarAt(c, beat(n))!.figuren[folgt]!.blick - paarAt(c, beat(n))!.figuren[fuehrt]!.blick;
    for (const runde of [0, 16]) {
      expect([2, 4, 10, 15.9].map((n) => innen(runde + n))).toEqual([true, true, false, true]);
      expect(blick(runde + 4) - blick(runde + 10)).toBeCloseTo(2 * Math.PI, 5);
      expect(blick(runde + 10) - blick(runde + 15.9)).toBeCloseTo(-2 * Math.PI, 5);
    }
    for (let n = 0; n <= 32; n += 0.25) {
      const { [fuehrt]: a, [folgt]: b } = paarAt(c, beat(n))!.figuren;
      expect(weit(a!.ort, b!.ort)).toBeGreaterThan(0.7);
      expect(weit(a!.ort, b!.ort)).toBeLessThan(0.86);
      const zu = Math.atan2(a!.ort[0] - b!.ort[0], a!.ort[1] - b!.ort[1]);
      const dabei = Math.cos(b!.blick - zu);
      const u = n % ROCKNROLL.schlaege;
      // solange er sich abwendet, sind die Hände über ihm – sonst schauen sich beide an
      if (dabei < 0.5) expect(rockBogen(n), `Schlag ${n}`).toBeGreaterThan(0.95);
      if (u < 5.25 || (u > 9.5 && u < 11.25) || u > 15.5) expect(dabei, `Schlag ${n}`).toBeCloseTo(1, 5);
      if (u < 5 || (u > 9.5 && u < 11) || u > 15.5) expect(rockBogen(n), `Schlag ${n}`).toBeLessThan(1e-9);
    }
  });

  it("einmal um den Lead herum, ohne Ruck an der Naht", () => {
    for (const id of [fuehrt, folgt]) {
      const s = (n: number) => paarAt(c, beat(n))!.figuren[id]!;
      expect(weit(s(0).ort, s(32).ort)).toBeLessThan(1e-6);
      for (let n = 0; n < 32; n += 0.05) expect(weit(s(n).ort, s(n + 0.05).ort), `Schlag ${n}`).toBeLessThan(0.1);
    }
    for (const [was, soll] of [
      ["weg", 180],
      ["dreh", 0],
      ["solo", 0],
      ["auf", 0],
    ] as const)
      expect(
        ROCKNROLL.schritte.reduce((x, y) => x + (y[was] ?? 0), 0),
        was,
      ).toBeCloseTo(soll, 9);
    // am Schluss zieht das Paar vorn vorbei: von oben fiele es unten aus dem Bild
    expect([25, 29, 31].map((n) => shotAt(c, beat(n)))).toEqual(["totale", "seite", "seite"]);
  });

  it("Kick auf der Eins und der Drei, beide zur selben Seite; die Füße wechseln sich ab, nichts rutscht, einer steht immer", () => {
    ROCKNROLL.schritte.forEach((s, i) => expect(s.fuss).toBe(i % 2 ? "Right" : "Left"));
    expect(ROCKNROLL.schritte.filter((s) => s.kick).map((s) => s.at - 1)).toEqual([0, 2]);
    for (const rolle of ROLLEN)
      for (const abstand of Object.values(ROCKNROLL.abstand)) {
        const pose = (b: number) => paarrock(b, abstand, rolle);
        const fuesse = (b: number) => imRaum(ROCKNROLL, pose(b), b, abstand, rolle);
        for (let b = 0; b < ROCKNROLL.schlaege; b += 0.05) {
          const [vor, nach] = [fuesse(b), fuesse(b + 0.02)];
          expect(Math.min(...vor.map((f) => f.y)), `Schlag ${b}`).toBeLessThan(1e-6);
          vor.forEach((f, i) => {
            if (f.y > 1e-9 || nach[i]!.y > 1e-9) return;
            expect(Math.hypot(f.x - nach[i]!.x, f.z - nach[i]!.z), `Schlag ${b}`).toBeLessThan(1e-6);
          });
        }
        for (const { at, fuss } of ROCKNROLL.schritte)
          expect(pose(at).fuesse[eigen(rolle, fuss)].y!, `${fuss} ${at}`).toBeLessThan(1e-6);
        for (const [at, fuss] of [
          [0, "Left"],
          [2, "Right"],
        ] as const) {
          const f = pose(at).fuesse[eigen(rolle, fuss)];
          expect(f.y!, `Kick ${at}`).toBeGreaterThan(0.25);
          // nach außen am Partner vorbei: die Füße treffen sich nicht
          expect(Math.abs(f.x), `Kick ${at}`).toBeGreaterThan(0.5);
          expect(f.z, `Kick ${at}`).toBeGreaterThan(0.25);
          expect(f.z, `Kick ${at}`).toBeLessThan(abstand / 2 - 0.04);
        }
      }
  });
});
