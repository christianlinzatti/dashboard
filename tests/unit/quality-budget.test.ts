import { describe, expect, it } from "vitest";
import { PRESETS, qualities, stageBand } from "@/lib/stage/quality";
import { buildCast } from "@/lib/avatars/casting";

const band = (n: number) => ({ kind: "rock", members: Array.from({ length: n }, (_, i) => ({ role: `r${i}` })) });

describe("Leistungsbudget der Qualitätsstufen (lib/stage/quality.ts)", () => {
  it("jede Stufe hat Platz für die größte Besetzung – Künstler eines Feature-Songs fallen nie weg", () => {
    const artists = Array.from({ length: 7 }, (_, i) => ({ spotifyId: `a${i}`, avatarId: `x${i}`, role: "feature" as const }));
    const biggest = buildCast({ trackKey: "t", genres: [], artists }).length;
    for (const q of qualities) expect(PRESETS[q].avatars, q).toBeGreaterThanOrEqual(biggest);
  });

  it("höhere Stufen kosten nie weniger (Figuren, Lichter, Partikel, Publikum)", () => {
    for (let i = 1; i < qualities.length; i++) {
      const [lo, hi] = [PRESETS[qualities[i - 1]!], PRESETS[qualities[i]!]];
      expect(hi.avatars).toBeGreaterThanOrEqual(lo.avatars);
      expect(hi.realLights).toBeGreaterThanOrEqual(lo.realLights);
      expect(hi.particles).toBeGreaterThanOrEqual(lo.particles);
      expect(hi.crowd).toBeGreaterThanOrEqual(lo.crowd);
      expect(Number(hi.blinderLight)).toBeGreaterThanOrEqual(Number(lo.blinderLight));
    }
  });

  it("Band: nur wo die Stufe eine vorsieht und nur bis zur Figurenzahl", () => {
    expect(stageBand(band(3), 3, PRESETS.niedrig)).toBeNull();
    expect(stageBand(band(3), 3, PRESETS.mittel)?.members).toHaveLength(3);
    // volle Besetzung (5) + 3 Musiker = 8 passt genau
    expect(stageBand(band(3), 5, PRESETS.mittel)?.members).toHaveLength(3);
    // wäre die Grenze knapper, rückt nur ein Teil der Band an
    expect(stageBand(band(3), 5, { avatars: 6, band: true })?.members).toHaveLength(1);
    expect(stageBand(band(3), 6, { avatars: 6, band: true })).toBeNull();
    expect(stageBand(null, 0, PRESETS.hoch)).toBeNull();
  });

  it("„niedrig“ spart echte Lichter: keine Moving-Head-Spots und kein Blinder-Frontlicht", () => {
    expect(PRESETS.niedrig.realLights).toBe(0);
    expect(PRESETS.niedrig.blinderLight).toBe(false);
  });
});

describe("Live-Bildschirme filmen nur, wenn die Hauptkamera sie zeigt", () => {
  it("erkennt, ob ein Bildschirm im Bild ist", async () => {
    const { Mesh, PerspectiveCamera, PlaneGeometry, MeshBasicMaterial } = await import("three");
    const { screensInView } = await import("@/components/stage/LiveScreens");
    const panel = new Mesh(new PlaneGeometry(2, 1), new MeshBasicMaterial());
    panel.position.set(0, 2, -5);
    panel.updateMatrixWorld();
    const cam = new PerspectiveCamera(40, 16 / 9, 0.1, 80);
    cam.position.set(0, 2, 5);
    cam.lookAt(0, 2, -5);
    expect(screensInView(cam, [panel])).toBe(true);
    // Nahaufnahme von der Seite / Blick ins Publikum: Bildschirm hinter der Kamera
    cam.lookAt(0, 2, 20);
    expect(screensInView(cam, [panel])).toBe(false);
    expect(screensInView(cam, [null, panel])).toBe(false);
  });
});
