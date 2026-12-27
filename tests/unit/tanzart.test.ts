import { describe, expect, it } from "vitest";
import katalog from "@/lib/avatars/catalog.json";
import { aufIhreArt, koerperAt, schlagTreffen, tanzAnteil, tanzartOf, type Tanzart } from "@/lib/dance/tanzart";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { WALK_CLIP } from "@/lib/dance/evaluate";
import { KREIS_CLIP } from "@/lib/stage/kreistanz";

const ARTEN: Tanzart[] = ["maschine", "schwer", "huepfend", "klapprig", "geschmeidig", "zackig", "schwerelos"];
const alle = [undefined, ...ARTEN];

describe("Tanzart: Schlag treffen", () => {
  it("auf jedem Schlag stimmt die Pose mit dem Tanzplan überein, die Zeit läuft nie rückwärts", () => {
    for (const art of alle)
      for (const staerke of [0.3, 1]) {
        for (let b = 0; b < 16; b++) expect(schlagTreffen(b, art, staerke)).toBeCloseTo(b, 6);
        let vorher = -1;
        for (let b = 0; b < 8; b += 0.01) {
          const x = schlagTreffen(b, art, staerke);
          expect(x).toBeGreaterThanOrEqual(vorher - 1e-9);
          vorher = x;
        }
      }
  });

  it("kurz vor dem Schlag schneller, danach steht die Pose", () => {
    const tempo = (b: number) => (schlagTreffen(b + 0.01, "zackig", 1) - schlagTreffen(b, "zackig", 1)) / 0.01;
    expect(tempo(0.88)).toBeGreaterThan(1.6);
    expect(tempo(0.38)).toBeLessThan(0.3);
  });

  it("die Maschine hält jede Pose und schnappt in die nächste", () => {
    expect(schlagTreffen(4.2, "maschine", 1)).toBeCloseTo(4, 6);
    expect(schlagTreffen(4.45, "maschine", 1)).toBeGreaterThan(4.4);
  });

  it("nur Tänze: Gehen, Ruhe und die gemeinsamen Tänze der Crew laufen wie geplant", () => {
    const ebenen = [WALK_CLIP, IDLE_CLIP, KREIS_CLIP].map((clip) => ({ clip, time: 1.2, weight: 0.25 }));
    expect(aufIhreArt(ebenen, "zackig", 1)).toEqual(ebenen);
    const mit = [...ebenen, { clip: "Dance_Disco", time: 1.2, weight: 0.25 }];
    expect(tanzAnteil(mit)).toBeCloseTo(0.25);
    expect(aufIhreArt(mit, "zackig", 1)[3]!.time).not.toBeCloseTo(1.2, 3);
    expect(aufIhreArt(mit, "zackig", 0)).toBe(mit);
  });
});

describe("Tanzart: Körper", () => {
  it("ohne Stärke bewegt sich nichts, mit Stärke bleibt alles im Rahmen und ohne Sprung", () => {
    for (const art of ARTEN) {
      const flach = (b: number, s: number) => {
        const k = koerperAt(art, b, s);
        return [k.hub, k.kippen, k.druck, ...k.welle, k.kopf, k.schlackern];
      };
      for (let b = 0; b < 16; b += 0.05) {
        for (const x of flach(b, 0)) expect(Math.abs(x)).toBe(0);
        const k = koerperAt(art, b, 1);
        expect(k.hub).toBeGreaterThanOrEqual(0);
        expect(k.hub).toBeLessThan(0.3);
        expect(Math.abs(k.kippen)).toBeLessThan(0.15);
        // auch über den Schlag hinweg stetig
        const nach = flach(b + 0.001, 1);
        flach(b, 1).forEach((x, i) => expect(Math.abs(nach[i]! - x)).toBeLessThan(0.02));
      }
    }
  });

  it("wer hüpft, landet auf dem Schlag", () => {
    expect(koerperAt("huepfend", 3, 1).hub).toBeCloseTo(0);
    expect(koerperAt("huepfend", 3.5, 1).hub).toBeGreaterThan(0.1);
  });

  it("Nachbarn kippen gegeneinander", () => {
    expect(koerperAt("schwer", 0.5, 1, true).kippen).toBeCloseTo(-koerperAt("schwer", 0.5, 1).kippen);
  });
});

describe("Tanzart: Figuren", () => {
  it("jede Art hat Figuren aus dem Katalog", () => {
    const ids = katalog.avatars.map((a) => a.id);
    expect(new Set(ids.flatMap((id) => tanzartOf(id) ?? [])).size).toBe(ARTEN.length);
    expect(tanzartOf("chibi-pixel")).toBe("maschine");
    expect(tanzartOf("chibi-kai")).toBe("huepfend");
    expect(tanzartOf("figur-anton")).toBeUndefined();
  });
});
