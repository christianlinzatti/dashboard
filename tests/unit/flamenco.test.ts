import { describe, expect, it } from "vitest";
import { garderobeText } from "@/lib/avatars/garderobe";
import { moveParts } from "@/lib/dance/bewegung";
import { ENTRANCE_CLIPS, IDLE_CLIP, WAVE_CLIP } from "@/lib/dance/clips";
import { mixamoById, mixamoForEnergy } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { tanzstilOf } from "@/lib/song-context/tanzstil";
import { besetzungOf, planBand } from "@/lib/stage/band";
import { crowdAt, crowdKindsAt } from "@/lib/stage/crowd";
import { themeFor } from "@/lib/stage/themes";
import type { Landung } from "../../scripts/eigene-taenze/hilfen";
import { EIGENE_TAENZE } from "../../scripts/eigene-taenze/taenze";
import { ABSATZ, BRACEO, LLAMADA, MARCAJE, PALMAS, VUELTA_ENDE, ZAPATEADO } from "../../scripts/eigene-taenze/taenze-flamenco";

const lied = (title: string, genres: string[] = [], show?: { genres: string[]; dreiviertel?: boolean }) => ({
  track: { title },
  music: { genres },
  show,
});
const mit = (s: SongStatic, genres: string[], rest: Partial<SongStatic["music"]> = {}): SongStatic => ({
  ...s,
  show: undefined,
  music: { ...s.music, genres, ...rest },
});
const plan = (s: SongStatic, opts = {}) => planChoreography(s, s.music.bpmHint ?? 120, opts);
const CLIPS = EIGENE_TAENZE.map((t) => t.id).filter((id) => id.startsWith("Eigen_Flamenco"));
const pose = (id: string) => EIGENE_TAENZE.find((t) => t.id === id)!.pose;
const ALLE = ["neon-pulse", "luna-luxe", "frost-byte", "figur-anton", "chibi-kai", "atlas-prism"];

describe("Flamenco erkennen (lib/song-context/tanzstil.ts)", () => {
  it("am Genre, am Titel und an seinen Formen", () => {
    expect(tanzstilOf(lied("Entre dos aguas", ["flamenco"]), "")).toBe("flamenco");
    expect(tanzstilOf(lied("Bamboléo", ["rumba catalana", "world"]), "")).toBe("flamenco");
    expect(tanzstilOf(lied("Malamente", ["latin", "flamenco urbano"]), "")).toBe("flamenco");
    expect(tanzstilOf(lied("Bulería de la calle"), "")).toBe("flamenco");
    expect(tanzstilOf(lied("Soleá", ["world"]), "")).toBe("flamenco");
    expect(tanzstilOf(lied("Volare", [], { genres: ["rumba flamenca"] }), "")).toBe("flamenco");
    expect(tanzstilOf(lied("Neonlicht", ["pop"]), "?tanzstil=flamenco")).toBe("flamenco");
  });

  it("auch im Dreiertakt und bei „Tangos flamencos“; nicht bei Remix, Rap und kubanischer Rumba", () => {
    expect(tanzstilOf(lied("Fandango de Huelva", ["flamenco"], { genres: ["flamenco"], dreiviertel: true }), "")).toBe(
      "flamenco",
    );
    expect(tanzstilOf(lied("Tangos de Triana", ["flamenco"]), "")).toBe("flamenco");
    expect(tanzstilOf(lied("Bamboléo (Club Remix)", ["flamenco"]), "")).toBeNull();
    expect(tanzstilOf(lied("Flamenco", ["deutschrap"]), "")).toBeNull();
    expect(tanzstilOf(lied("Chan Chan", ["son cubano", "rumba"]), "")).toBeNull();
    expect(tanzstilOf(lied("Cielo soleado", ["latin"]), "")).toBeNull();
  });
});

describe("Flamenco auf der Bühne", () => {
  it.each(Object.entries(fixtures))("%s: nur Flamenco, auch im Dreiertakt, ohne Gruppentänze", (_, song) => {
    for (const s of [
      mit(song, ["flamenco", "latin"]),
      { ...mit(song, ["flamenco"]), track: { ...song.track, title: "Fandango (Vals)" } },
    ]) {
      const c = plan(s, { kreistanz: true, polonaise: true, linedance: true });
      expect(c.stil).toBe("flamenco");
      const gesten = new Set<string>([IDLE_CLIP, WAVE_CLIP, ...ENTRANCE_CLIPS]);
      const getanzt = c.phrases.flatMap((p) =>
        Object.values(p.moves).flatMap((m) => moveParts(m, p.startMs, p.endMs).map((x) => x.part.clip)),
      );
      for (const clip of getanzt) if (!gesten.has(clip)) expect(CLIPS).toContain(clip);
      expect(new Set(getanzt.filter((x) => CLIPS.includes(x))).size).toBeGreaterThanOrEqual(3);
      expect([c.kreistanz, c.polonaise, c.linedance]).toEqual([undefined, undefined, undefined]);
    }
  });

  it("sonst tanzt ihn niemand", () => {
    expect(CLIPS).toHaveLength(6);
    for (const e of [0, 1, 2, 3] as const) {
      expect(mixamoForEnergy(e, ["flamenco", "latin"]).filter((c) => mixamoById.get(c)!.stil)).toEqual([]);
      expect(mixamoForEnergy(e, [], "flamenco").length).toBeGreaterThanOrEqual(2);
    }
  });

  it("roter Vorhang statt Strand, Kostüm wie im Jazz", () => {
    const latin = mit(fixtures.neonlicht!, ["flamenco", "latin"], { typ: "latin" });
    expect(themeFor(latin)).toBe("jazz");
    expect(themeFor(mit(latin, ["latin"], { typ: "latin" }))).toBe("strand");
    // als „Latin“ trüge der Lead Goldkette oder Glitzerjacke
    expect(garderobeText(latin, "?garderobe=1")).toMatch(/Federboa|Schal/);
    expect(garderobeText(mit(latin, ["latin"]), "?garderobe=1")).not.toMatch(/Federboa|Schal/);
  });

  it("immer mit Gitarre, und die ist aus Holz; andere Songs behalten die E-Gitarre", () => {
    const s = fixtures.neonlicht!;
    expect(besetzungOf(mit(s, ["latin"]))).toEqual([]);
    expect(besetzungOf(mit(s, ["flamenco", "latin"]))).toEqual(["gitarre"]);
    expect(besetzungOf(mit(s, ["flamenco"], { instrumente: { liste: ["klavier"], quelle: "credits" } }))).toEqual([
      "gitarre",
      "keyboard",
    ]);
    expect(besetzungOf(mit(s, ["flamenco"], { instrumente: { liste: ["klavier"], quelle: "titel" } }))).toEqual(["keyboard"]);
    const gitarre = (x: SongStatic) => planBand(x, ALLE)?.members.find((m) => m.role === "gitarre");
    expect(gitarre(mit(s, ["flamenco"]))?.konzertgitarre).toBe(true);
    expect(
      gitarre(mit(s, ["folk"], { typ: "akustik", instrumente: { liste: ["gitarre"], quelle: "credits" } }))?.konzertgitarre,
    ).toBe(true);
    expect(gitarre(mit(s, ["rock"], { instrumente: { liste: ["gitarre"], quelle: "titel" } }))?.konzertgitarre).toBe(true);
    expect(gitarre(mit(s, ["rock"]))).toBeDefined();
    expect(gitarre(mit(s, ["rock"]))?.konzertgitarre).toBeUndefined();
  });

  it("die Menge klatscht Palmas vor der Brust statt die Arme zu heben, niemand hüpft", () => {
    const c = plan(mit(fixtures.funkenflug!, ["flamenco"]));
    const laut = c.phrases.filter((p) => p.energy >= 2 && p.endMs - p.startMs > 4 * c.barMs);
    expect(laut.length).toBeGreaterThan(0);
    for (const p of laut) {
      const t = p.startMs + 3 * c.barMs;
      const ohne = crowdAt({ ...c, stil: undefined }, t);
      expect(crowdKindsAt(c, t)).toMatchObject({ clap: 1, jump: 2 });
      expect(crowdAt(c, t).clap).toBeGreaterThanOrEqual(ohne.clap);
      expect(crowdAt(c, t)).toMatchObject({ mosh: 0, surf: 0 });
    }
    // eine Rockband mit einem Fandango: der Moshpit und die Crowdsurfer bleiben trotzdem weg
    const f = fixtures.funkenflug!;
    const rock = plan({ ...f, track: { ...f.track, title: "Fandango" } });
    expect([rock.stil, rock.crowdStyle]).toEqual(["flamenco", "rock"]);
    const zeiten = rock.phrases.map((p) => p.startMs + 2.5 * rock.barMs);
    expect(Math.max(...zeiten.map((t) => crowdAt({ ...rock, stil: undefined }, t).mosh))).toBeGreaterThan(0.5);
    for (const t of zeiten) expect(crowdAt(rock, t)).toMatchObject({ mosh: 0, surf: 0, circle: 0 });
    const refrain = laut.find((p) => p.section === "chorus")!;
    const da = crowdAt(c, refrain.startMs + 3 * c.barMs);
    expect(da.clap).toBeGreaterThan(0.6);
    expect(da.hands).toBeLessThan(0.35);
  });
});

describe("Flamencoschritte", () => {
  it.each([
    ["Eigen_Flamenco", BRACEO],
    ["Eigen_FlamencoPalmas", ABSATZ],
    ["Eigen_FlamencoMarcaje", MARCAJE],
    ["Eigen_FlamencoZapateado", ZAPATEADO],
    ["Eigen_FlamencoLlamada", LLAMADA],
  ] as [string, readonly Landung[]][])("%s: jeder Fuß schlägt genau auf seinen Schlag, einer steht immer", (id, schritte) => {
    const p = pose(id);
    for (const s of schritte) {
      const da = p(s.at).fuesse[s.fuss];
      expect(Math.hypot(da.x - s.x, da.z - s.z), `${s.fuss} ${s.at}`).toBeLessThan(1e-6);
      expect(da.y!).toBeLessThan(1e-6);
      expect(p((s.at + 8 - 0.2) % 8).fuesse[s.fuss].y!, `vor ${s.at}`).toBeGreaterThan(0.01);
    }
    for (let b = 0; b < 8; b += 0.05) {
      const { Left, Right } = p(b).fuesse;
      expect(Math.min(Left.y!, Right.y!), `Schlag ${b}`).toBeLessThan(1e-6);
    }
  });

  it("Palmas: die Hände treffen sich genau auf den Klatschern, dazwischen sind sie auseinander", () => {
    const p = pose("Eigen_FlamencoPalmas");
    const weit = (b: number) => p(b).haende.Left.ort[0] - p(b).haende.Right.ort[0];
    for (const b of PALMAS) expect(weit(b), `Schlag ${b}`).toBeLessThan(0.06);
    for (const b of [0.5, 1.5, 3.5, 7.5]) expect(weit(b), `Schlag ${b}`).toBeGreaterThan(0.25);
  });

  it("Braceo: ein Arm ist oben, wenn der andere unten ist – nach vier Schlägen getauscht", () => {
    const p = pose("Eigen_Flamenco");
    expect([p(2).haende.Left.ort[1] > 0.6, p(2).haende.Right.ort[1] < 0]).toEqual([true, true]);
    expect([p(6).haende.Right.ort[1] > 0.6, p(6).haende.Left.ort[1] < 0]).toEqual([true, true]);
  });

  it("Llamada: nach dem dritten Schlag steht die Pose still, die Brust weit offen", () => {
    const p = pose("Eigen_FlamencoLlamada");
    for (const [b, oben] of [
      [2, "Left"],
      [6, "Right"],
    ] as const) {
      expect(p(b + 0.1).haende[oben]).toEqual(p(b + 1).haende[oben]);
      expect(p(b + 1).haende[oben].ort[1]).toBeGreaterThan(0.6);
      expect(p(b + 1).brust[0]).toBeLessThan(p(b - 1).brust[0] - 0.1);
    }
  });

  it("Drehung: einmal ganz herum, dann schlagen die Füße auf 6 und 7 auf der Stelle", () => {
    const p = pose("Eigen_FlamencoVuelta");
    expect(p(0).huefte.neigung[1]).toBe(0);
    for (const b of [VUELTA_ENDE, 6, 7]) expect(p(b).huefte.neigung[1]).toBeCloseTo(2 * Math.PI, 6);
    expect(p(2.5).haende.Left.ort[1]).toBeGreaterThan(0.6);
    expect(p(5.6).fuesse.Left.y!).toBeGreaterThan(0.05);
    expect(p(6.6).fuesse.Right.y!).toBeGreaterThan(0.05);
  });
});
