import { describe, expect, it } from "vitest";
import { exitAt } from "@/lib/dance/zeit";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { lightsAt } from "@/lib/stage/lights";
import { forcedMoment, planRuhe, RUHE_AB_MS, ruheMarke, ruhePlanOf, stillerMomentAt, stimmungAt } from "@/lib/stage/ruhelicht";
import type { LightFrame } from "@/lib/stage/typen";

const lied = (name: string) => {
  const song = fixtures[name]!;
  const c = planChoreography(song, song.music.bpmHint ?? 120);
  const licht = (t: number, heads = 6): LightFrame =>
    lightsAt(song, c, heads, { t, anchorMs: 0, dropMs: null, energy: 0.6, micActive: false, strobeAllowed: true });
  return { c, licht };
};
const LANGE = ["neonlicht", "abendrot", "hoshizora"] as const;

describe("Licht in ruhigen Teilen", () => {
  it("in langen ruhigen Teilen steht keine Stimmung länger als gut eine halbe Minute", () => {
    for (const name of LANGE) {
      const { c } = lied(name);
      const { abschnitte } = ruhePlanOf(c);
      expect(abschnitte.some((a) => a.szene === "outro")).toBe(true);
      for (const a of abschnitte) {
        expect(a.endMs - a.startMs).toBeGreaterThan(RUHE_AB_MS);
        const stellen = [a.startMs, ...a.wechsel.map((w) => w.atMs), a.endMs];
        for (let i = 1; i < stellen.length; i++) expect(stellen[i]! - stellen[i - 1]!).toBeLessThanOrEqual(33_000);
        // nie zweimal dieselbe hintereinander
        for (let i = 1; i < a.wechsel.length; i++) expect(a.wechsel[i]!.stimmung).not.toBe(a.wechsel[i - 1]!.stimmung);
      }
    }
  });

  it("wechselt zusammen mit der ruhigen Kamerafahrt", () => {
    const { c } = lied("abendrot");
    const fahrten = c.phrases.flatMap((p) => p.wechsel?.map((w) => w.atMs) ?? []);
    const outro = ruhePlanOf(c).abschnitte.find((a) => a.szene === "outro")!;
    expect(outro.wechsel.filter((w) => fahrten.includes(w.atMs)).length).toBeGreaterThanOrEqual(3);
  });

  it("normale Strophen, Refrains und der Beginn des Ausklangs bleiben, wie sie sind", () => {
    const { c } = lied("neonlicht");
    for (const t of [20_000, 46_000, 70_000, 134_000, 150_000]) {
      expect(stimmungAt(c, t)).toBeNull();
      expect(stillerMomentAt(c, t)).toBeNull();
    }
    expect(ruheMarke(c, 46_000)).toBe("");
  });

  it("keine Sprünge: Farbe und Helligkeit der Lampen ändern sich nur langsam", () => {
    for (const name of LANGE) {
      const { c, licht } = lied(name);
      for (const a of ruhePlanOf(c).abschnitte) {
        let prev = licht(a.startMs + 9000);
        for (let t = a.startMs + 9050; t < a.endMs; t += 50) {
          const jetzt = licht(t);
          jetzt.heads.forEach((h, i) => {
            expect(Math.abs(h.intensity - prev.heads[i]!.intensity), `${name} ${t} Lampe ${i} ${jetzt.scene}`).toBeLessThan(0.12);
            expect(Math.abs(h.tilt - prev.heads[i]!.tilt)).toBeLessThan(0.08);
          });
          prev = jetzt;
        }
      }
    }
  });

  it("das Licht ist in jeder Stimmung wirklich anders", () => {
    const { c, licht } = lied("abendrot");
    const outro = ruhePlanOf(c).abschnitte.find((a) => a.szene === "outro")!;
    const bilder = outro.wechsel
      .slice(0, 3)
      .map((w) => JSON.stringify(licht(w.atMs + 9000).heads.map((h) => [h.color, h.intensity > 0.2])));
    expect(new Set(bilder).size).toBe(3);
  });

  it("stille Momente nur im Ausklang, vor dem Abgang vorbei, in langen Ausklängen verschiedene", () => {
    for (const name of LANGE) {
      const { c } = lied(name);
      const { momente } = ruhePlanOf(c);
      expect(momente.length).toBeGreaterThan(0);
      for (const m of momente) {
        expect(c.phrases.find((p) => p.startMs <= m.startMs && p.endMs > m.startMs)!.section).toBe("outro");
        expect(exitAt(c, m.endMs - 1)).toBeNull();
      }
    }
    const arten = ruhePlanOf(lied("abendrot").c).momente.map((m) => m.art);
    expect(new Set(arten).size).toBe(3);
  });

  it("die wandernde Lampe leuchtet nach vorn über die Menge, auch mit nur zwei Lampen", () => {
    const { c, licht } = lied("hoshizora");
    const m = ruhePlanOf(c).momente.find((x) => x.art === "lampe")!;
    for (const n of [2, 4, 6]) {
      const vorn = licht((m.startMs + m.endMs) / 2, n).heads.filter((h) => h.tilt < -0.9);
      expect(vorn).toHaveLength(1);
      expect(vorn[0]!.intensity).toBeGreaterThan(0.6);
    }
  });

  it("vorgegebener Moment aus der Adresse", () => {
    expect(forcedMoment("?stillermoment=glut")).toBe("glut");
    expect(forcedMoment("?stillermoment=x")).toBeNull();
    const { c } = lied("abendrot");
    expect(new Set(planRuhe(c, "glut").momente.map((m) => m.art))).toEqual(new Set(["glut"]));
  });
});
