import { describe, expect, it } from "vitest";
import { mengeGeometrie } from "@/components/stage/crowd/geometrie";
import { MOTION } from "@/components/stage/crowd/shared";
import { layersAt, shotAt, stageAngleAt } from "@/lib/dance/evaluate";
import type { Vec2 } from "@/lib/dance/formations";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { planChoreography } from "@/lib/dance/plan";
import { heyZeiten, planMitrufe } from "@/lib/live/mitruf";
import { planMomente } from "@/lib/show/momente";
import { SELTENE } from "@/lib/show/protokoll";
import { planZwischenrufe } from "@/lib/show/zwischenrufe";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { crowdAt } from "@/lib/stage/crowd";
import { gruppentanzBlick, gruppentanzOf, gruppentanzPlaetze } from "@/lib/stage/gruppentaenze";
import { RUNTER_CLIP } from "@/lib/stage/pits";
import { forcedRudern, planRudern, RUDER_CLIP, rudernAt, rudernShotAt, ruderzug, spurtBars } from "@/lib/stage/rudern";
import { B_STAGE_R, B_STAGE_Z, RUNWAY_HALF_W } from "@/lib/stage/staging";
import { mitmachTafelAt } from "@/lib/stage/wand-rufe";

const plan = (song: SongStatic, opts: Parameters<typeof planChoreography>[2] = {}) =>
  planChoreography(song, song.music.bpmHint ?? 120, opts);
const mitGenre = (song: SongStatic, genres: string[], trackKey: string): SongStatic => ({
  ...song,
  trackKey,
  music: { ...song.music, genres },
  artists: song.artists.map((a) => ({ ...a, genres })),
});
const neon = fixtures.neonlicht!;
const funken = fixtures.funkenflug!;
const c = plan(neon, { rudern: true });
const r = c.rudern!;

describe("Rudern: wann", () => {
  it("ein Mal am Abend, nur im Deutschrock und wenn der Abend in Fahrt ist", () => {
    const songs = Array.from({ length: 24 }, (_, i) => mitGenre(funken, ["deutschrock"], `r${i}`));
    const mit = songs.map((s) => plan(s, { phase: "hoehepunkt" }));
    const rudert = mit.filter((p) => p.rudern).length;
    expect(rudert).toBeGreaterThan(8);
    expect(rudert).toBeLessThan(22);
    // nie zusammen mit einem anderen gemeinsamen Tanz
    for (const p of mit) {
      if (!p.rudern) continue;
      expect(p.arminarm).toBeUndefined();
      for (const k of p.pits ?? []) expect(k.startMs).toBeGreaterThanOrEqual(p.rudern.endMs + p.barMs - 1);
    }
    for (const s of songs.slice(0, 8)) {
      expect(plan(s).rudern).toBeUndefined();
      expect(plan(s, { phase: "durchatmen" }).rudern).toBeUndefined();
      expect(plan(s, { phase: "hoehepunkt", gelaufen: SELTENE }).rudern).toBeUndefined();
      expect(plan(mitGenre(s, ["techno"], s.trackKey), { phase: "hoehepunkt" }).rudern).toBeUndefined();
    }
  });

  it("erzwungen ändert sich sonst nichts am Plan; Demos rudern nur mit Schalter", () => {
    const ohne = { rudern: undefined, gruppen: undefined, eigenheiten: undefined, pits: undefined };
    expect({ ...c, ...ohne }).toEqual({ ...plan(neon), ...ohne });
    for (const [name, s] of Object.entries(fixtures)) expect(plan(s).rudern, name).toBeUndefined();
    // geht beides, wird gerudert: je Song nur ein gemeinsamer Tanz
    expect(plan(neon, { deutschrock: true }).arminarm).toBeDefined();
    expect(plan(neon, { deutschrock: true, rudern: true }).arminarm).toBeUndefined();
    expect(forcedRudern("?rudern=1")).toBe(true);
    expect(forcedRudern("?demo=neonlicht")).toBe(false);
    expect(planMomente(c)).toContainEqual({ art: "rudern", ms: r.startMs });
    expect(mixamoIdsIn(c)).toEqual(expect.arrayContaining([RUDER_CLIP, RUNTER_CLIP]));
  });

  const teil = (section: string, startMs: number, endMs: number) => ({ section, startMs, endMs, positions: {} }) as never;
  const phrasen = [teil("chorus", 0, 20_000), teil("instrumental", 20_000, 36_000), teil("verse", 36_000, 60_000)];
  const o = { ids: ["a"], phase: "hoehepunkt" as const, roll: 0 };
  it.each([
    ["passt", {}, 20_000],
    ["Ballade", { ruhig: true }, null],
    ["zum Durchatmen", { phase: "durchatmen" as const }, null],
    ["der Zufall will nicht", { roll: 0.9 }, null],
    ["es wird gesungen", { zeilen: [{ startMs: 20_000, endMs: 30_000 }] }, null],
    ["der Raketenstart läuft noch", { busy: [{ startMs: 18_000, endMs: 19_000 }] }, null],
    ["weiter weg stört nichts", { busy: [{ startMs: 10_000, endMs: 17_900 }] }, 20_000],
  ])("%s", (_, anders, start) => {
    expect(planRudern(phrasen, 2000, { ...o, ...anders })?.startMs ?? null).toBe(start);
  });
  it("braucht Platz: der Teil ist zu kurz", () => {
    expect(planRudern(phrasen, 2700, o)).toBeNull();
  });
});

describe("Rudern: wie", () => {
  it("ein Zug je Takt, in den letzten beiden doppelt so schnell – bei krummen Tempi auch", () => {
    for (const bpm of [95, 124, 138]) {
      const p = plan(demoAnders(funken, { bpm }), { rudern: true });
      const k = p.rudern!;
      const takte = Math.round((k.endMs - k.startMs) / p.barMs);
      const wechsel = [];
      for (let t = k.startMs + 5, alt = 0; t < k.endMs - 5; t += 10) {
        const { u } = rudernAt(p, t)!;
        if (u < alt - 0.5) wechsel.push((t - k.startMs) / p.barMs);
        alt = u;
      }
      expect(wechsel, `${bpm} BPM`).toHaveLength(takte + spurtBars(p.barMs) - 1);
      for (const w of wechsel) expect(Math.abs(w * 2 - Math.round(w * 2))).toBeLessThan(0.05);
    }
    // bei schnellen Songs wäre doppelt so schnell gehetzt
    expect(spurtBars(1300)).toBe(0);
  });

  it("der Zug: vorn greifen, zurücklehnen, Hände an den Bauch – ohne Sprung an der Naht", () => {
    expect(ruderzug(0)).toEqual({ lehne: 1, zug: 0 });
    expect(ruderzug(0.47).lehne).toBeCloseTo(-1);
    expect(ruderzug(0.47).zug).toBeCloseTo(1);
    expect(ruderzug(0.9999).lehne).toBeCloseTo(1, 2);
    expect(ruderzug(0.9999).zug).toBeCloseTo(0, 2);
  });

  it("die Crew sitzt hintereinander in einem Boot und zieht gemeinsam, danach springt sie auf", () => {
    const t = r.startMs + 3.3 * c.barMs;
    const base: Record<string, Vec2> = Object.fromEntries(c.order.map((id, i) => [id, [i * 2, 2] as Vec2]));
    const orte = r.boot.map((id) => gruppentanzPlaetze(c, t, base)[id]!);
    orte.slice(1).forEach((q, i) => {
      expect(q[0] - orte[i]![0]).toBeCloseTo(0.82);
      expect(q[1]).toBe(orte[i]![1]);
    });
    for (const id of r.boot) {
      expect(layersAt(c, id, t).map((l) => l.clip)).toEqual([RUDER_CLIP]);
      expect(gruppentanzBlick(c, id, t, -0.3)).toBeCloseTo(Math.PI / 2);
      expect(layersAt(c, id, r.endMs + 0.5 * c.beatMs).map((l) => l.clip)).toEqual([RUNTER_CLIP]);
      expect(gruppentanzBlick(c, id, r.endMs + c.beatMs, 0.2)).toBeCloseTo(0.2);
    }
    expect(new Set(r.boot.map((id) => layersAt(c, id, t)[0]!.time)).size).toBe(1);
    // auch eine Phrase mit Drehbühne dreht sich dann nicht
    const dreht = { ...c, phrases: c.phrases.map((p) => ({ ...p, turn: true })) };
    expect(stageAngleAt(dreht, t)).toBe(0);
    expect(stageAngleAt({ ...dreht, rudern: undefined }, t)).not.toBe(0);
    expect(gruppentanzOf(c)).toBe(r);
    expect(rudernAt(c, r.startMs - 2 * c.barMs)).toBeNull();
  });

  it("die Menge: im Sitzen keine Hände oben, danach springen alle", () => {
    expect(crowdAt(c, r.startMs + 3 * c.barMs)).toMatchObject({ hands: 0, jump: 0, clap: 0, mosh: 0, sway: 0, wave: 0 });
    expect(crowdAt(c, r.endMs + c.beatMs).hands).toBeGreaterThan(0.85);
    expect(crowdAt(c, r.endMs + c.beatMs).jump).toBeGreaterThan(0.85);
    expect(rudernAt(c, r.endMs + 0.5 * c.beatMs)!.sprung).toBeCloseTo(1);
    // ohne Platz in der Reihe (aSitz.z = 0) bleibt jeder, wo er steht – sonst säße er auf dem Laufsteg
    for (const teil of ["uRudern", "s = mix(s, aSitz.xy, reihe)", "attribute vec3 aSitz", "sitzt(r)"])
      expect(MOTION).toContain(teil);
  });

  it("Kamera: zwischen den Köpfen, das Boot, am Ende von oben auf die Reihen", () => {
    expect(rudernShotAt(c, r.startMs)).toBe("ueberkopf");
    expect(shotAt(c, r.endMs - c.barMs)).toBe("reihen");
    expect(shotAt(c, r.endMs + c.beatMs)).toBe("reihen");
    const lang = plan(funken, { rudern: true });
    expect(shotAt(lang, lang.rudern!.startMs + 3 * lang.barMs)).toBe("halbnah");
  });
});

describe("Rudern: Sitzplätze", () => {
  const werte = (name: string, depth: number, steg: boolean) =>
    Float32Array.from(mengeGeometrie(depth, steg).bodies.getAttribute(name).array);
  it.each([
    [1, true],
    [1, false],
    [0.6, true],
  ])("jeder hat einen eigenen Platz, keiner sitzt auf dem Steg (Tiefe %s, Laufsteg %s)", (tiefe, steg) => {
    const [spot, s] = [werte("aSpot", tiefe, steg), werte("aSitz", tiefe, steg)];
    const reihe: [number, number][] = [];
    for (let i = 0; i < s.length; i += 3)
      if (s[i + 2]) reihe.push([s[i]!, s[i + 1]!]);
      // wer an der Seite steht, setzt sich dort hin
      else expect([s[i], s[i + 1]]).toEqual([spot[i], spot[i + 1]]);
    expect(reihe.length).toBeGreaterThan(0.4 * (s.length / 3));
    const eng = reihe.filter(([x, z], i) => reihe.slice(0, i).some(([a, b]) => Math.hypot(a - x, b - z) < 0.5));
    expect(eng).toEqual([]);
    const aufSteg = reihe.filter(
      ([x, z]) => (z < B_STAGE_Z && Math.abs(x) < RUNWAY_HALF_W) || Math.hypot(x, z - B_STAGE_Z) < B_STAGE_R,
    );
    expect(aufSteg.length > 0).toBe(!steg);
  });
});

describe("Rudern: Rufe", () => {
  const rock = mitGenre(funken, ["deutschrock"], funken.trackKey);
  const p = plan(rock, { rudern: true });
  const k = p.rudern!;

  it("der Sänger sagt es an, treibt an und holt alle hoch", () => {
    const rufe = planZwischenrufe(p, "deutschrock");
    const um = (ms: number) => rufe.find((x) => Math.abs(x.startMs - ms) < 20)?.text;
    expect(um(k.startMs - p.barMs)).toMatch(/hin/);
    expect(um(k.endMs - 2 * p.barMs)).toBe("Schneller!");
    expect(um(k.endMs)).toBe("Und hoch!");
  });

  it("„Hey!“ zu jedem Zug, im Spurt auf jeden Schlag – auch auf der LED-Wand", () => {
    const mitrufe = planMitrufe(p, rock, "deutschrock");
    const hey = mitrufe.flatMap((m) => (m.art === "hey" && m.startMs >= k.startMs && m.startMs < k.endMs ? [m] : []));
    const spurt = k.endMs - 2 * p.barMs;
    expect(hey[0]!.startMs).toBeCloseTo(k.startMs + p.barMs);
    expect(hey.at(-1)!.endMs).toBeCloseTo(k.endMs);
    for (const m of hey) expect(m.jeden).toBe(m.startMs < spurt - 1 ? 4 : 1);
    expect(mitrufe.some((m) => m.art === "jubel" && Math.abs(m.startMs - k.endMs) < 400)).toBe(true);
    expect(mitrufe.some((m) => m.art === "oho" && m.startMs < k.endMs && m.endMs > k.startMs)).toBe(false);
    expect(heyZeiten({ startMs: 0, endMs: 4000, jeden: 4 }, 500, 0)).toEqual([0, 2000]);
    expect(mitmachTafelAt({ ...p, mitrufe }, k.startMs + 2 * p.barMs + 20)).toMatchObject({
      kind: "ohoho",
      text: "HEY!",
      lit: 1,
    });
  });
});
