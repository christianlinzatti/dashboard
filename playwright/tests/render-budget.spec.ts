import { expect, test } from "@playwright/test";
import budget from "./render-budget.json" with { type: "json" };
import { ready } from "./helpers";

/**
 * Leistungswächter: Zeichenaufrufe, Dreiecke, Lichter, Partikel und Figuren je Bild für jede Bühne auf den Stufen „niedrig“ und „mittel“ (die
 * für den Pi in Frage kommen). Anders als die Bildrate sind die Werte auch ohne GPU in der CI stabil – und genau
 * das, was einen Raspberry Pi bremst. Grenzen: playwright/tests/render-budget.json.
 */
type Budget = { drawcalls: number; triangles: number; lights: number; particles: number; avatars: number };
const entries = Object.entries(budget.budgets) as Array<[string, Budget]>;

test.describe("Leistungswächter", () => {
  // die Kosten hängen kaum an der Auflösung – eine reicht
  test.beforeEach(({}, info) => test.skip(info.project.name !== "1280x800", "nur einmal je Lauf"));

  for (const [key, max] of entries) {
    const [theme, quality] = key.split("/");
    test(`Bühne ${theme}, Qualität ${quality}: im Budget`, async ({ page }) => {
      await page.goto(`/?demo=neonlicht&t=46000&buehne=${theme}&qualitaet=${quality}`);
      await ready(page);
      const canvas = page.locator("[data-testid=stage] canvas");
      await expect(canvas).toHaveAttribute("data-drawcalls", /\d+/);
      await expect(canvas).toHaveAttribute("data-lights", /\d+/);
      const [calls, triangles, lights, particles, avatars] = await canvas.evaluate((c: HTMLCanvasElement) =>
        ["drawcalls", "triangles", "lights", "particles", "avatars"].map((k) => Number(c.dataset[k] ?? 0)),
      );
      test.info().annotations.push({
        type: "kosten",
        description: `${calls} Zeichenaufrufe, ${triangles} Dreiecke, ${lights} Lichter, ${particles} Partikel, ${avatars} Figuren`,
      });
      expect(calls, `Zeichenaufrufe ${theme}/${quality} (Budget ${max.drawcalls})`).toBeLessThanOrEqual(max.drawcalls);
      expect(triangles, `Dreiecke ${theme}/${quality} (Budget ${max.triangles})`).toBeLessThanOrEqual(max.triangles);
      expect(lights, `Lichter ${theme}/${quality} (Budget ${max.lights})`).toBeLessThanOrEqual(max.lights);
      expect(particles, `Partikel ${theme}/${quality} (Budget ${max.particles})`).toBeLessThanOrEqual(max.particles);
      expect(avatars, `Figuren ${theme}/${quality} (Budget ${max.avatars})`).toBeLessThanOrEqual(max.avatars);
    });
  }
});
