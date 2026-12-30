import { describe, expect, it } from "vitest";
import { MOTION } from "@/components/stage/crowd/shared";
import { layersAt, shotAt, stageAngleAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { clipOk } from "@/lib/dance/traits";
import { planMomente } from "@/lib/show/momente";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { crowdAt } from "@/lib/stage/crowd";
import { cypherMitteAt, RAND_CLIP } from "@/lib/stage/cypher";
import { forcedRap, geldregenAt, planGeldregen, SCHEIN_MS } from "@/lib/stage/geldregen";
import { gruppentanzBlick, gruppentanzPlaetze } from "@/lib/stage/gruppentaenze";
import { pitAt, RUNTER_CLIP, RUNTER_NACH, RUNTER_VOR, sprungAt } from "@/lib/stage/pits";
import { EIGENE_TAENZE } from "@/scripts/eigene-taenze/taenze";

const song: SongStatic = { ...fixtures.neonlicht!, music: { ...fixtures.neonlicht!.music, typ: "hiphop" } };
const plan = (opts: Parameters<typeof planChoreography>[2] = {}, s = song) => planChoreography(s, 124, opts);
const c = plan({ rap: true });
const { barMs, beatMs } = c;
const viele = Array.from({ length: 60 }, (_, i) => plan({}, { ...song, trackKey: `rap-${i}` }));
const anteil = (hat: (p: (typeof viele)[number]) => unknown) => viele.filter(hat).length / viele.length;

describe("Rap-Momente", () => {
  it("nur im Rap: keine Demo ohne Schalter, nichts zum Durchatmen", () => {
    for (const [name, s] of Object.entries(fixtures)) {
      const p = planChoreography(s, s.music.bpmHint ?? 120);
      expect([p.cypher, p.geldregen, p.pits?.find((k) => k.art === "runter")], name).toEqual([undefined, undefined, undefined]);
    }
    const ruhig = plan({ phase: "durchatmen" });
    expect([ruhig.cypher, ruhig.geldregen, ruhig.pits]).toEqual([undefined, undefined, undefined]);
    expect(forcedRap("?rap=1")).toBe(true);
    expect(forcedRap("?demo=neonlicht")).toBe(false);
  });

  it("jeder in den meisten Songs, nicht in allen, und nie zwei zugleich", () => {
    for (const a of [
      anteil((p) => p.cypher),
      anteil((p) => p.geldregen),
      anteil((p) => p.pits?.some((k) => k.art === "runter")),
    ]) {
      expect(a).toBeGreaterThan(0.3);
      expect(a).toBeLessThan(0.85);
    }
    for (const p of viele) {
      if (!p.cypher) continue;
      for (const k of [p.gruppen, p.geldregen && { ...p.geldregen, endMs: p.geldregen.schussMs }, ...(p.pits ?? [])])
        if (k) expect(k.startMs >= p.cypher.endMs || k.endMs <= p.cypher.startMs).toBe(true);
    }
  });

  it("erzwungen ändert sich sonst nichts am Plan (nur Zuschauergruppen und Eigenheiten weichen aus)", () => {
    const ohne = { cypher: undefined, geldregen: undefined, pits: undefined, gruppen: undefined, eigenheiten: undefined };
    expect({ ...c, ...ohne }).toEqual({ ...plan(), ...ohne });
  });
});

describe("Cypher", () => {
  const k = c.cypher!;
  const beat = (b: number) => k.startMs + b * beatMs;
  const base: Record<string, Vec2> = Object.fromEntries(c.order.map((id, i) => [id, [i * 2 - 2, 1] as Vec2]));
  const ort = (id: string, t: number) => gruppentanzPlaetze(c, t, base)[id]!;
  const weitWeg = (id: string, t: number) => Math.hypot(ort(id, t)[0] - 0, ort(id, t)[1] - 0.35);

  it("in einer Strophe ab der zweiten, acht Takte; jeder zeigt etwas anderes, zuletzt der Lead", () => {
    const strophen = c.phrases.filter((p) => p.section === "verse");
    expect(k.startMs).toBe(strophen.find((p) => p.startMs > strophen[1]!.endMs)!.startMs);
    expect(k.endMs - k.startMs).toBeCloseTo(8 * barMs);
    expect(k.runden.map((r) => r.id)).toEqual([c.order[1], c.order[2], c.order[1], c.order[0]]);
    const clips = k.runden.flatMap((r) => r.clips);
    expect(new Set(clips).size).toBe(clips.length);
    for (const p of [c, ...viele].flatMap((x) => (x.cypher ? [x.cypher] : [])))
      expect(p.runden.flatMap((r) => r.clips).filter((x) => !clipOk(x))).toEqual([]);
    expect(planMomente(c)).toContainEqual({ art: "cypher", ms: k.startMs });
    expect(mixamoIdsIn(c)).toEqual(expect.arrayContaining([RAND_CLIP, ...clips.filter((x) => x.startsWith("Mixamo"))]));
  });

  it("einer steht in der Mitte und schaut zum Publikum, die anderen im Kreis und schauen ihm zu", () => {
    k.runden.forEach((r, i) => {
      const t = beat(8 * i + 4);
      expect(weitWeg(r.id, t), `Runde ${i}`).toBeLessThan(0.01);
      expect(gruppentanzBlick(c, r.id, t, 1)).toBeCloseTo(0);
      expect(layersAt(c, r.id, t).some((l) => l.clip === RAND_CLIP)).toBe(false);
      for (const id of k.kreis.filter((x) => x !== r.id)) {
        expect(weitWeg(id, t), id).toBeCloseTo(1.5);
        // Blickrichtung (sin, cos) zeigt vom eigenen Platz zur Mitte
        const [x, z] = ort(id, t);
        const w = gruppentanzBlick(c, id, t, 1);
        expect(Math.sin(w) * -x + Math.cos(w) * (0.35 - z), id).toBeCloseTo(1.5);
        expect(layersAt(c, id, t).map((l) => l.clip)).toEqual([RAND_CLIP]);
      }
    });
    expect(cypherMitteAt(c, beat(4))).toEqual([0, 0.35]);
    expect(cypherMitteAt(c, beat(40))).toBeNull();
    expect(stageAngleAt(c, beat(4))).toBe(0);
  });

  it("alles blendet: Gewichte zusammen immer 1, niemand springt von Platz zu Platz oder läuft durch einen anderen", () => {
    for (const id of k.kreis)
      for (let b = -5; b < 37; b += 0.1) {
        const summe = layersAt(c, id, beat(b)).reduce((s, l) => s + l.weight, 0);
        expect(summe, `${id} Schlag ${b.toFixed(1)}`).toBeCloseTo(1, 5);
        const [p, q] = [ort(id, beat(b)), ort(id, beat(b + 0.1))];
        expect(Math.hypot(p[0] - q[0], p[1] - q[1]), `${id} Schlag ${b.toFixed(1)}`).toBeLessThan(0.2);
        for (const n of k.kreis)
          if (n !== id && b > 0 && b < 32)
            expect(Math.hypot(p[0] - ort(n, beat(b))[0], p[1] - ort(n, beat(b))[1]), `${id} neben ${n}`).toBeGreaterThan(0.6);
      }
  });

  it("Kamera: ganze Bühne, dann von oben, von unten, von der Seite, zuletzt nah", () => {
    expect([-2, 2, 10, 18, 26].map((b) => shotAt(c, beat(b)))).toEqual(["totale", "vogel", "untersicht", "seite", "halbnah"]);
  });
});

describe("Alle runter!", () => {
  const k = c.pits!.find((x) => x.art === "runter")!;

  it("vor dem letzten Refrain; unten wird gewartet, auf die Eins springen alle zugleich, danach kein Moshpit", () => {
    expect(k.sprungMs).toBe(c.climaxes.find((x) => x.finale)!.atMs);
    expect(crowdAt(c, k.sprungMs - barMs)).toMatchObject({ jump: 0, hands: 0, mosh: 0 });
    expect(crowdAt(c, k.sprungMs + 2 * beatMs)).toMatchObject({ jump: 1, hands: 1, mosh: 0 });
    expect(pitAt(c, k.sprungMs - 1)!.offen).toBe(1);
    expect(pitAt(c, k.sprungMs + beatMs / 2)!.offen).toBe(0);
    expect(sprungAt(c, k.sprungMs - 1)).toBe(0);
    expect(sprungAt(c, k.sprungMs + beatMs / 2)).toBeCloseTo(1);
    expect(sprungAt(c, k.sprungMs + 1.1 * beatMs)).toBe(0);
    expect(shotAt(c, k.sprungMs - barMs)).toBe("pit");
    expect(MOTION).toContain("hocke(r)");
  });

  it("die Crew macht es vor: unten in der Hocke, mit dem ersten Schlag in der Luft", () => {
    for (const id of c.order) {
      expect(layersAt(c, id, k.sprungMs - barMs).map((l) => l.clip)).toEqual([RUNTER_CLIP]);
      expect(layersAt(c, id, k.sprungMs + 4.1 * beatMs).some((l) => l.clip === RUNTER_CLIP)).toBe(false);
    }
    // der Clip läuft mit 120 bpm
    expect(layersAt(c, c.order[0]!, k.sprungMs)[0]!.time).toBeCloseTo(RUNTER_VOR / 2);
    const { pose, schlaege } = EIGENE_TAENZE.find((x) => x.id === RUNTER_CLIP)!;
    expect(schlaege).toBe(RUNTER_VOR + RUNTER_NACH);
    expect(pose(RUNTER_VOR - 2).huefte.y).toBeLessThan(0.6);
    expect(pose(RUNTER_VOR + 0.5).fuesse.Left.y!).toBeGreaterThan(0.2);
    expect(pose(RUNTER_VOR).fuesse.Left.y!).toBeLessThan(0.02);
  });
});

describe("Geldregen", () => {
  const g = c.geldregen!;

  it("im vorletzten Refrain, zwei Takte nach dem Einsatz; alle greifen, bis der letzte Schein liegt", () => {
    const refrain = c.phrases.filter((p) => p.section === "chorus").at(-2)!;
    expect(g.startMs).toBeCloseTo(refrain.startMs + 2 * barMs);
    expect(g.endMs - g.schussMs).toBe(SCHEIN_MS);
    expect(geldregenAt(c, g.startMs)).toBe(0);
    expect(geldregenAt(c, g.schussMs)).toBe(1);
    expect(geldregenAt(c, g.endMs - SCHEIN_MS / 4)).toBe(0);
    expect(crowdAt(c, g.schussMs)).toMatchObject({ mosh: 0, phones: 0.06 });
    expect(shotAt(c, g.startMs + barMs)).toBe("ueberkopf");
    expect(shotAt(c, g.startMs + 3 * barMs)).not.toBe("ueberkopf");
  });

  it("weicht anderen Momenten aus; ein einziger Refrain muss reichen", () => {
    const refrain = { section: "chorus" as const, startMs: 20_000, endMs: 40_000 };
    expect(planGeldregen([refrain], 2000, { roll: 0 })).toEqual({ startMs: 24_000, schussMs: 32_000, endMs: 32_000 + SCHEIN_MS });
    expect(planGeldregen([refrain], 2000, { roll: 0, busy: [{ startMs: 30_000, endMs: 31_000 }] })).toBeNull();
    expect(planGeldregen([refrain], 2000, { roll: 0.99 })).toBeNull();
    expect(planGeldregen([], 2000, { roll: 0 })).toBeNull();
  });
});
