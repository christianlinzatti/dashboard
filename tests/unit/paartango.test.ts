import { readdirSync, readFileSync } from "node:fs";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { buildRig, restFromGltf } from "@/lib/dance/retarget";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import type { Rolle } from "@/lib/stage/paarfigur";
import { TANGO, tangoTief } from "@/lib/stage/paartango";
import { paarAt, paarPlaetze, PAAR_ARTEN, planPaartanz } from "@/lib/stage/paartanz";
import { berechne, BILDER_JE_SCHLAG } from "../../scripts/eigene-taenze/figur";
import { EIGENE_TAENZE } from "../../scripts/eigene-taenze/taenze";
import { imRaum } from "../../scripts/eigene-taenze/paarfuesse";
import { paartango } from "../../scripts/eigene-taenze/taenze-paartango";

const tango = (song: SongStatic, trackKey = song.trackKey): SongStatic => ({
  ...song,
  trackKey,
  music: { ...song.music, genres: ["tango"] },
});
const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const song = tango(fixtures.funkenflug!);
const c = plan(song, { paartanz: true });
const k = c.paartanz!;
const beat = (n: number) => k.startMs + n * c.beatMs;
const [fuehrt, folgt] = k.paare[0]!.ids;
const weit = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ROLLEN = [1, -1] as const;
const { clips } = PAAR_ARTEN.tango;
const fuesse = (b: number, abstand: number, rolle: Rolle) => imRaum(TANGO, paartango(b, abstand, rolle), b, abstand, rolle);

describe("Paartanz im Tango", () => {
  it("in den meisten Tangos, sonst bleibt der Plan gleich", () => {
    const songs = Array.from({ length: 80 }, (_, i) => tango(song, `t${i}`));
    const anteil = songs.filter((s) => plan(s).paartanz).length / 80;
    expect(anteil).toBeGreaterThan(0.65);
    expect(anteil).toBeLessThan(0.95);
    const ohne = (x: typeof c) => ({ ...x, paartanz: undefined, gruppen: undefined, eigenheiten: undefined });
    const t = songs.find((s) => !plan(s).paartanz)!;
    expect(ohne(plan(t, { paartanz: true }))).toEqual(ohne(plan(t)));
    expect(k.art).toBe("tango");
  });

  it("je Rolle ein eigener Clip, beide im selben Augenblick; mit Chibis die Fassung mit Abstand", () => {
    expect([fuehrt, folgt].map((id) => layersAt(c, id, beat(4)).map((l) => l.clip))).toEqual(clips.eng.map((x) => [x]));
    const { figuren } = paarAt(c, beat(5))!;
    expect(figuren[fuehrt]!.zeit).toBe(figuren[folgt]!.zeit);
    expect(mixamoIdsIn(c)).toEqual(expect.arrayContaining([...clips.eng]));
    const mit = planPaartanz(c.phrases, c.barMs, { ids: ["atlas-prism", "chibi-kai", "disco-baer"], roll: 0, art: "tango" })!;
    const s = paarAt({ ...c, paartanz: mit }, beat(5))!.figuren;
    expect([s["chibi-kai"]!.clip, s["disco-baer"]!.clip].sort()).toEqual([...clips.weit].sort());
    expect(weit(s["chibi-kai"]!.ort, s["disco-baer"]!.ort)).toBeCloseTo(TANGO.abstand.weit, 5);
  });

  it("die beiden schauen sich an, bleiben gleich nah und gehen einmal um den Lead herum", () => {
    for (let n = 0; n <= 32; n += 0.25) {
      const { [fuehrt]: a, [folgt]: b } = paarAt(c, beat(n))!.figuren;
      expect(weit(a!.ort, b!.ort)).toBeCloseTo(TANGO.abstand.eng, 5);
      const zum = Math.atan2(b!.ort[0] - a!.ort[0], b!.ort[1] - a!.ort[1]);
      expect(Math.cos(a!.blick - zum)).toBeCloseTo(1, 5);
      expect(Math.cos(b!.blick - zum)).toBeCloseTo(-1, 5);
      const p = paarPlaetze(c, beat(n), Object.fromEntries(c.order.map((id) => [id, [0, 0] as Vec2])));
      for (const id of [fuehrt, folgt]) expect(weit(p[id]!, p[k.mitte!]!)).toBeGreaterThan(0.85);
    }
    const s = (n: number) => paarAt(c, beat(n))!.figuren[fuehrt]!;
    expect(weit(s(0).ort, s(32).ort)).toBeLessThan(1e-6);
    // ohne Ruck, auch wo die Schritte von vorn beginnen
    for (let n = 0; n < 32; n += 0.05) expect(weit(s(n).ort, s(n + 0.05).ort), `Schlag ${n}`).toBeLessThan(0.07);
    for (const was of ["weg", "dreh"] as const)
      expect(TANGO.schritte.reduce((x, y) => x + (y[was] ?? 0), 0)).toBe(was === "weg" ? 180 : 0);
    // nach vier Takten genau gegenüber
    expect(s(3).ort[0] + s(19).ort[0]).toBeCloseTo(0, 5);
  });

  it("die Füße rutschen nicht und sitzen auf dem Schlag, einer steht immer", () => {
    for (const rolle of ROLLEN)
      for (const abstand of Object.values(TANGO.abstand)) {
        for (let b = 0; b < TANGO.schlaege; b += 0.05) {
          const [vor, nach] = [fuesse(b, abstand, rolle), fuesse(b + 0.02, abstand, rolle)];
          expect(Math.min(...vor.map((f) => f.y)), `Schlag ${b}`).toBeLessThan(1e-6);
          vor.forEach((f, i) => {
            if (f.y > 1e-9 || nach[i]!.y > 1e-9) return;
            expect(Math.hypot(f.x - nach[i]!.x, f.z - nach[i]!.z), `Schlag ${b}`).toBeLessThan(1e-6);
          });
        }
        for (const { at, fuss } of TANGO.schritte) {
          const eigener = rolle > 0 ? fuss : fuss === "Left" ? "Right" : "Left";
          expect(paartango(at, abstand, rolle).fuesse[eigener].y!, `${eigener} ${at}`).toBeLessThan(1e-6);
          expect(paartango(at - 0.35, abstand, rolle).fuesse[eigener].y!, `${eigener} ${at}`).toBeGreaterThan(0.01);
        }
      }
  });

  it.each(EIGENE_TAENZE.filter((t) => t.id.startsWith("Eigen_Paar")))(
    "$id: das Bein reicht bis zum Fuß",
    ({ schlaege, pose }) => {
      const datei = readFileSync(`avatars/${readdirSync("avatars").find((f) => f.endsWith(".glb"))!}`);
      const ruhe = restFromGltf(JSON.parse(datei.subarray(20, 20 + datei.readUInt32LE(12)).toString("utf8")));
      const rig = buildRig(ruhe);
      const { rotations, hips, frames } = berechne(ruhe, schlaege, pose);
      for (let f = 0; f < frames; f++) {
        for (const [n, q] of rotations) rig.byName.get(n)!.quaternion.fromArray(q, f * 4);
        rig.byName.get("Hips")!.position.fromArray(hips, f * 3);
        rig.root.updateMatrixWorld(true);
        const b = f / BILDER_JE_SCHLAG;
        for (const s of ["Left", "Right"] as const) {
          const da = rig.byName.get(`${s}Foot`)!.getWorldPosition(new Vector3());
          const soll = pose(b).fuesse[s];
          expect(Math.hypot(da.x - soll.x, da.z - soll.z), `${s}, Schlag ${b}`).toBeLessThan(0.035);
        }
      }
    },
  );

  it("Ausfallschritt: beide tief, wer führt, geht vor, wer folgt, legt sich zurück – seitlich vom Lead, im Profil", () => {
    const [vorne, hinten] = ROLLEN.map((r) => paartango(3, TANGO.abstand.eng, r));
    const [gehtVor, gehtZurueck] = ROLLEN.map((r) => paartango(10, TANGO.abstand.eng, r));
    expect(vorne!.huefte.y).toBeLessThan(gehtVor!.huefte.y - 0.1);
    expect(hinten!.huefte.y).toBeLessThan(gehtZurueck!.huefte.y - 0.1);
    expect(vorne!.fuesse.Left.z).toBeGreaterThan(0.2);
    expect(hinten!.fuesse.Right.z).toBeLessThan(-0.2);
    expect(hinten!.brust[0]).toBeLessThan(vorne!.brust[0] - 0.3);
    for (const n of [3, 19]) {
      expect(tangoTief(n)).toBe(1);
      const { ort, blick } = paarAt(c, beat(n))!.figuren[fuehrt]!;
      expect(Math.abs(ort[0])).toBeGreaterThan(0.8);
      expect(Math.abs(Math.sin(blick))).toBeGreaterThan(0.95);
      expect(shotAt(c, beat(n))).toBe("halbnah");
    }
    // von oben hinge im Tango-Bühnenbild die Spiegelkugel vor dem Paar
    for (let n = -4; n < 32; n++) expect(shotAt(c, beat(n))).not.toBe("vogel");
  });
});
