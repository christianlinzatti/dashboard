import { describe, expect, it } from "vitest";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { planMomente } from "@/lib/show/momente";
import { gruppentanzSchritte } from "@/lib/stage/gruppentaenze";
import { fixtures } from "@/lib/song-context/fixtures";
import { mitDreier } from "@/lib/song-memory/taktwechsel";
import type { SongStatic } from "@/lib/song-context/schema";
import {
  PAAR_ABSTAND,
  PAAR_CLIP,
  PAAR_CLIP_WEIT,
  PAAR_SCHLAEGE,
  paarAt,
  paarBlick,
  paarPartner,
  paarPlaetze,
  planPaartanz,
} from "@/lib/stage/paartanz";
import { fuesseImRaum } from "../../scripts/eigene-taenze/taenze-paar";

const walzer = (song: SongStatic, trackKey = song.trackKey): SongStatic => ({
  ...song,
  trackKey,
  music: { ...song.music, genres: ["walzer"] },
});
const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const song = walzer(fixtures.funkenflug!);
const c = plan(song, { paartanz: true });
const k = c.paartanz!;
const beat = (n: number) => k.startMs + n * c.beatMs;
const base: Record<string, Vec2> = Object.fromEntries(c.order.map((id, i) => [id, [i * 5, 9] as Vec2]));
const weit = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("Paartanz", () => {
  it("nur im Walzer, dort in den meisten Songs – in keiner Demo, auch nicht erzwungen", () => {
    for (const [name, s] of Object.entries(fixtures)) expect(plan(s, { paartanz: true }).paartanz, name).toBeUndefined();
    const anteil = Array.from({ length: 80 }, (_, i) => plan(walzer(song, `t${i}`))).filter((p) => p.paartanz).length / 80;
    expect(anteil).toBeGreaterThan(0.65);
    expect(anteil).toBeLessThan(0.95);
  });

  it("erkennt das Mikrofon den Walzer erst mitten im Song, beginnt der Tanz nicht sofort", () => {
    const gerade = { ...fixtures.neonlicht!, music: { ...fixtures.neonlicht!.music, genres: ["pop"] } };
    const ab = (abMs?: number) => plan(mitDreier(gerade, 124, abMs), { paartanz: true }).paartanz;
    const von = ab()!.startMs;
    expect(ab(von - 20_000)!.startMs).toBe(von);
    const spaeter = ab(von);
    expect(spaeter === undefined || spaeter.startMs > von + c.barMs).toBe(true);
  });

  it("ändert sonst nichts am Plan (nur Zuschauergruppen und Eigenheiten weichen aus)", () => {
    const ohne = (x: typeof c) => ({ ...x, paartanz: undefined, gruppen: undefined, eigenheiten: undefined });
    const t = Array.from({ length: 80 }, (_, i) => walzer(song, `t${i}`)).find((s) => !plan(s).paartanz)!;
    expect(ohne(plan(t, { paartanz: true }))).toEqual(ohne(plan(t)));
    expect(planMomente(c)).toContainEqual({ art: "paartanz", ms: k.startMs });
    expect(mixamoIdsIn(c)).toContain(PAAR_CLIP);
  });

  it("der Lead bleibt in der Mitte; bei gerader Zahl tanzen alle, die Paare stehen sich gegenüber", () => {
    expect(k.mitte).toBe(c.order[0]);
    expect(k.paare.flatMap((p) => p.ids).sort()).toEqual(c.order.slice(1).sort());
    const vier = planPaartanz(c.phrases, c.barMs, { ids: ["a", "b", "c", "d"], roll: 0 })!;
    expect(vier.mitte).toBeUndefined();
    expect(vier.paare.flatMap((p) => p.ids).sort()).toEqual(["a", "b", "c", "d"]);
    const s = paarAt({ ...c, paartanz: { ...vier, startMs: k.startMs, endMs: k.endMs } }, beat(7))!.figuren;
    const mitte = ([x, y]: readonly [string, string]): Vec2 => [
      (s[x]!.ort[0] + s[y]!.ort[0]) / 2,
      (s[x]!.ort[1] + s[y]!.ort[1]) / 2,
    ];
    expect(weit(mitte(vier.paare[0]!.ids), mitte(vier.paare[1]!.ids))).toBeCloseTo(2.4, 5);
  });

  it("mit Chibis und Dino weiter auseinander, mit eigenem Clip – nur wenn sie im Paar tanzen", () => {
    const mit = (...ids: string[]) => planPaartanz(c.phrases, c.barMs, { ids, roll: 0 })!;
    expect(mit("chibi-kai", "atlas-prism", "disco-baer").weit).toBeUndefined();
    for (const id of ["chibi-kai", "dino-rex"]) {
      const paartanz = mit("atlas-prism", id, "disco-baer");
      const s = paarAt({ ...c, paartanz }, beat(5))!.figuren;
      expect(weit(s[id]!.ort, s["disco-baer"]!.ort)).toBeCloseTo(PAAR_ABSTAND.weit, 5);
      expect(gruppentanzSchritte({ ...c, paartanz }, id, beat(5))?.[0]?.clip).toBe(PAAR_CLIP_WEIT);
    }
  });

  it("die beiden schauen sich an, bleiben gleich nah und kommen niemandem in die Quere", () => {
    const [a, b] = k.paare[0]!.ids;
    expect(paarPartner(k)).toEqual({ [a]: { mit: b, fuehrt: true }, [b]: { mit: a, fuehrt: false } });
    for (let n = 0; n <= 24; n += 0.25) {
      const p = paarPlaetze(c, beat(n), base);
      expect(weit(p[a]!, p[b]!)).toBeCloseTo(0.62, 5);
      for (const [ich, du] of [
        [a, b],
        [b, a],
      ] as const) {
        const zum = Math.atan2(p[du]![0] - p[ich]![0], p[du]![1] - p[ich]![1]);
        expect(Math.cos(paarBlick(c, ich, beat(n), 0.3) - zum)).toBeCloseTo(1, 5);
        expect(weit(p[ich]!, p[k.mitte!]!)).toBeGreaterThan(0.85);
      }
    }
  });

  it("einmal um den Lead herum (von oben gegen den Uhrzeigersinn), dabei drei Drehungen rechtsherum", () => {
    const s = (n: number) => paarAt(c, beat(n))!.figuren[k.paare[0]!.ids[0]]!;
    expect(weit(s(0).ort, s(24).ort)).toBeLessThan(1e-6);
    expect(s(0).blick - s(24).blick).toBeCloseTo(6 * Math.PI, 5);
    const winkel = (n: number) => Math.atan2(s(n).ort[0], s(n).ort[1] - 0.25);
    expect(Math.sin(winkel(6) - winkel(0))).toBeGreaterThan(0.9);
    // Aufstellen und Auflösen ohne Sprung
    expect(paarPlaetze(c, k.startMs - c.barMs, base)).toEqual(base);
    expect(paarPlaetze(c, k.endMs + c.barMs, base)).toEqual(base);
  });

  it.each(Object.values(PAAR_ABSTAND))("ein stehender Fuß rutscht nicht (%s m), der Partner ist einen Takt voraus", (abstand) => {
    let steht = 0;
    for (let b = 0; b < PAAR_SCHLAEGE; b += 0.02) {
      const [vor, nach] = [fuesseImRaum(b, abstand), fuesseImRaum(b + 0.02, abstand)];
      const boden = Math.min(...vor.map((f) => f.y));
      vor.forEach((f, i) => {
        // der freie Fuß ist höher als der tragende
        if (f.y > boden + 1e-9 || nach[i]!.y > Math.min(...nach.map((x) => x.y)) + 1e-9) return;
        steht++;
        expect(Math.hypot(f.x - nach[i]!.x, f.z - nach[i]!.z), `Schlag ${b}`).toBeLessThan(1e-6);
      });
    }
    expect(steht).toBeGreaterThan(250);
    const zeiten = Object.values(paarAt(c, beat(4))!.figuren).map((f) => f.zeit);
    expect(Math.abs(zeiten[0]! - zeiten[1]!)).toBeCloseTo(1.5, 5);
  });

  it("die Paare tanzen ihren Clip, der Lead seinen eigenen Tanz; die Kamera zeigt sie", () => {
    for (const id of k.paare[0]!.ids) expect(layersAt(c, id, beat(4)).map((l) => l.clip)).toEqual([PAAR_CLIP]);
    expect(layersAt(c, k.mitte!, beat(4)).map((l) => l.clip)).not.toContain(PAAR_CLIP);
    // zieht das Paar vorn am Lead vorbei, schaut die Kamera von oben – sonst wäre er verdeckt
    const paar = paarAt(c, beat(21))!.figuren[k.paare[0]!.ids[0]]!.ort;
    expect(Math.abs(paar[0])).toBeLessThan(0.5);
    expect(paar[1]).toBeGreaterThan(1);
    expect([0, 21].map((n) => shotAt(c, beat(n)))).toEqual(["halbnah", "vogel"]);
  });
});
