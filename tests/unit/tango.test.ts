import { describe, expect, it } from "vitest";
import { moveParts } from "@/lib/dance/bewegung";
import { ENTRANCE_CLIPS, IDLE_CLIP, WAVE_CLIP } from "@/lib/dance/clips";
import { mixamoById, mixamoForEnergy } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { tanzstilOf } from "@/lib/song-context/tanzstil";
import { bandKindOf } from "@/lib/stage/band";
import { crowdKindsAt } from "@/lib/stage/crowd";
import { themeFor } from "@/lib/stage/themes";
import type { Landung } from "../../scripts/eigene-taenze/hilfen";
import { EIGENE_TAENZE } from "../../scripts/eigene-taenze/taenze";
import { CORTE, OCHO, PROMENADE, TANGO, TANGO_WEG } from "../../scripts/eigene-taenze/taenze-tango";

const lied = (title: string, genres: string[] = [], show?: { genres: string[] }) => ({
  track: { title },
  music: { genres },
  show,
});
const mit = (s: SongStatic, genres: string[]): SongStatic => ({ ...s, music: { ...s.music, genres } });
const plan = (s: SongStatic, opts = {}) => planChoreography(s, s.music.bpmHint ?? 120, opts);
const TANGO_CLIPS = EIGENE_TAENZE.map((t) => t.id).filter((id) => id.startsWith("Eigen_Tango"));
const pose = (id: string) => EIGENE_TAENZE.find((t) => t.id === id)!.pose;

describe("Tanzstil (lib/song-context/tanzstil.ts)", () => {
  it("Tango steht im Titel, im Genre oder in der KI-Regie", () => {
    expect(tanzstilOf(lied("Libertango", ["jazz"]), "")).toBe("tango");
    expect(tanzstilOf(lied("Kriminal-Tango", ["schlager"]), "")).toBe("tango");
    expect(tanzstilOf(lied("Por una cabeza", ["argentina", "Tango"]), "")).toBe("tango");
    expect(tanzstilOf(lied("Santa Maria", ["electronic", "nuevo tango"]), "")).toBe("tango");
    expect(tanzstilOf(lied("Oblivion", [], { genres: ["tango nuevo"] }), "")).toBe("tango");
    expect(tanzstilOf(lied("Neonlicht", ["pop"]), "?tanzstil=tango")).toBe("tango");
  });

  it("nicht bei Rap, Remix oder als Randbemerkung; im Dreivierteltakt ist es ein Walzer", () => {
    expect(tanzstilOf(lied("Tango", ["deutschrap"]), "")).toBeNull();
    expect(tanzstilOf(lied("Libertango (PNAU Remix)", ["tango"]), "")).toBeNull();
    expect(tanzstilOf(lied("Despacito", ["latin", "pop", "reggaeton", "tango"]), "")).toBeNull();
    expect(tanzstilOf(lied("Neonlicht", ["latin"]), "")).toBeNull();
    expect(tanzstilOf(lied("Desde el alma (Vals)", ["tango"]), "")).toBe("walzer");
  });
});

describe("Tango auf der Bühne", () => {
  it.each(Object.entries(fixtures))("%s: nur Tango, in jeder Energie, ohne Gruppentänze", (_, song) => {
    const c = plan(mit(song, ["tango", "latin"]), { kreistanz: true, polonaise: true, linedance: true });
    expect(c.stil).toBe("tango");
    const gesten = new Set<string>([IDLE_CLIP, WAVE_CLIP, ...ENTRANCE_CLIPS]);
    const getanzt = c.phrases.flatMap((p) =>
      Object.values(p.moves).flatMap((m) => moveParts(m, p.startMs, p.endMs).map((x) => x.part.clip)),
    );
    for (const clip of getanzt) if (!gesten.has(clip)) expect(TANGO_CLIPS).toContain(clip);
    expect(new Set(getanzt.filter((x) => TANGO_CLIPS.includes(x))).size).toBeGreaterThanOrEqual(2);
    expect([c.kreistanz, c.polonaise, c.linedance]).toEqual([undefined, undefined, undefined]);
  });

  it("das Publikum wippt, auch wenn eine Rockband den Tango spielt", () => {
    const s = fixtures.funkenflug!;
    const c = plan({ ...s, track: { ...s.track, title: "Kriminal-Tango" } });
    expect([c.stil, c.crowdStyle]).toEqual(["tango", "rock"]);
    for (const p of c.phrases) expect(crowdKindsAt(c, p.startMs + 1).jump).toBe(2);
  });

  it("sonst tanzt ihn niemand", () => {
    expect(TANGO_CLIPS).toHaveLength(5);
    for (const e of [0, 1, 2, 3] as const) {
      expect(mixamoForEnergy(e, ["tango", "latin", "pop"]).filter((c) => mixamoById.get(c)!.stil)).toEqual([]);
      expect(mixamoForEnergy(e, [], "tango").length).toBeGreaterThanOrEqual(2);
    }
    for (const s of Object.values(fixtures)) expect(plan(s).stil).toBeUndefined();
  });

  it("Klavier vor rotem Vorhang statt Strand – auch wenn der Song als Latin gilt", () => {
    const s = mit(fixtures.neonlicht!, ["tango", "latin"]);
    const latin: SongStatic = { ...s, show: undefined, music: { ...s.music, typ: "latin" } };
    expect(themeFor(latin)).toBe("jazz");
    expect(themeFor(mit(latin, ["latin"]))).toBe("strand");
    expect(bandKindOf(mit(latin, ["tango"]))).toBe("keys");
  });
});

describe("Tangoschritte", () => {
  it.each([
    ["Eigen_Tango", TANGO, TANGO_WEG],
    ["Eigen_TangoOcho", OCHO, 8],
    ["Eigen_TangoPromenade", PROMENADE, 8],
    ["Eigen_TangoCorte", CORTE, 8],
  ] as [string, readonly Landung[], number][])("%s: jeder Fuß sitzt auf dem Schlag, einer steht immer", (id, schritte, n) => {
    const p = pose(id);
    for (const s of schritte) {
      const da = p(s.at).fuesse[s.fuss];
      expect(Math.hypot(da.x - s.x, da.z - s.z), `${s.fuss} ${s.at}`).toBeLessThan(1e-6);
      expect(da.y!).toBeLessThan(1e-6);
    }
    for (let b = 0; b < n; b += 0.05) {
      const { Left, Right } = p(b).fuesse;
      expect(Math.min(Left.y!, Right.y!), `Schlag ${b}`).toBeLessThan(1e-6);
    }
  });

  it("nichts federt: die Hüfte bleibt beim Gehen auf einer Höhe", () => {
    for (const id of ["Eigen_Tango", "Eigen_TangoPromenade"]) {
      const hoehen = Array.from({ length: 80 }, (_, i) => pose(id)(i / 10).huefte.y);
      expect(Math.max(...hoehen) - Math.min(...hoehen), id).toBeLessThan(1e-6);
    }
  });

  it("Promenade: Arm und Blick zeigen dorthin, wo es hingeht – der Kopf wendet zuerst", () => {
    const p = pose("Eigen_TangoPromenade");
    expect(p(2).haende.Left.ort[0]).toBeGreaterThan(0.6);
    expect(p(6).haende.Right.ort[0]).toBeLessThan(-0.6);
    expect([p(2).kopf[1] > 0.3, p(6).kopf[1] < -0.3]).toEqual([true, true]);
    // mitten in der Wende schaut der Kopf schon weiter herum als der Körper
    expect(p(3.6).kopf[1] / 0.42).toBeLessThan(p(3.6).huefte.neigung[1] / 0.3 - 0.3);
  });

  it("Ausfallschritt: tief über dem vorderen Fuß, die Pose steht einen Schlag lang still", () => {
    const p = pose("Eigen_TangoCorte");
    for (const [b, v] of [
      [0, 1],
      [4, -1],
    ] as const) {
      expect(p(b + 1).huefte.y).toBeLessThan(p(3).huefte.y - 0.08);
      expect(p(b + 1).huefte.x * v).toBeGreaterThan(0.3);
      expect(p(b + 0.1).huefte).toEqual(p(b + 1).huefte);
      expect(p(b + 1).haende[v > 0 ? "Left" : "Right"].ort[1]).toBeGreaterThan(0.6);
    }
  });

  it("Beinschwung: auf 2 rechts, auf 6 links hoch hinter den Körper", () => {
    const p = pose("Eigen_TangoBoleo");
    for (const [b, hoch, steht] of [
      [2, "Right", "Left"],
      [6, "Left", "Right"],
    ] as const) {
      expect(p(b).fuesse[hoch].y!).toBeGreaterThan(0.25);
      expect(p(b).fuesse[hoch].z).toBeLessThan(-0.25);
      expect(p(b).fuesse[steht].y!).toBeLessThan(1e-6);
    }
  });
});
