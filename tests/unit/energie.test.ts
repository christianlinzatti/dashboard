import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { energieAt, energieWort, sectionEnergy } from "@/lib/show/energie";
import { abendrot } from "@/lib/song-context/fixtures/abendrot";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { SongStatic } from "@/lib/song-context/schema";

const stumm = { micActive: false, energy: 0 };
const sections = neonlicht.lyrics!.sections;
const mitte = (i: number) => (sections[i]!.startMs + sections[i]!.endMs) / 2;

describe("Energie in der Kopfzeile", () => {
  it("folgt ohne Mikrofon dem Aufbau: Intro ruhig, Strophe darunter, Refrain oben", () => {
    const im = (kind: string) => energieAt(neonlicht, stumm, mitte(sections.findIndex((s) => s.kind === kind)));
    expect(energieWort(energieAt(neonlicht, stumm, 0))).toBe("ruhig");
    expect(im("verse")).toBeLessThan(im("chorus"));
    expect(im("chorus")).toBe(1);
  });

  it("zeigt dieselbe Energie, mit der die Bühne plant", () => {
    const c = planChoreography(neonlicht, 124);
    sections.forEach((s, i) => {
      const p = c.phrases.find((x) => x.section === s.kind && x.startMs >= s.startMs - 1 && x.endMs <= s.endMs + 1);
      if (p) expect(p.energy, `${s.kind} bei ${s.startMs}`).toBe(sectionEnergy(sections, i, neonlicht));
    });
  });

  it("ruhige Songs bleiben unten, der letzte Refrain liegt höher als der erste", () => {
    const teile = [{ kind: "chorus" }, { kind: "verse" }, { kind: "chorus" }] as const;
    expect(sectionEnergy(teile, 0, abendrot)).toBe(1);
    expect(sectionEnergy(teile, 2, abendrot)).toBe(2);
  });

  it("Mikrofon geht vor, dann der gemerkte Verlauf, dann der Plan", () => {
    const song = { ...neonlicht, memory: { drops: [], plays: 1, energy: [0, 40, 80] } } as unknown as SongStatic;
    expect(energieAt(song, { micActive: true, energy: 0.3 }, 5000)).toBe(0.3);
    expect(energieAt(song, stumm, 3000)).toBe(0.4);
    expect(energieAt(song, stumm, 4000)).toBe(0.6);
    // über die Messung hinaus: letzter Wert
    expect(energieAt(song, stumm, 99_000)).toBe(0.8);
  });

  it("ohne bekannten Aufbau gleichmäßig statt geraten", () => {
    const werte = new Set([0, 30_000, 90_000].map((t) => energieAt(instrumental, stumm, t)));
    expect(werte.size).toBe(1);
  });

  it("bleibt in 0..1 und in Zehnteln", () => {
    for (const energy of [-1, 0, 0.123, 0.98, 3]) {
      const e = energieAt(neonlicht, { micActive: true, energy }, 0);
      expect(e).toBeGreaterThanOrEqual(0);
      expect(e).toBeLessThanOrEqual(1);
      expect(Math.abs(e * 10 - Math.round(e * 10))).toBeLessThan(1e-9);
    }
  });
});
