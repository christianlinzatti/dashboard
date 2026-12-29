import { expect, test } from "@playwright/test";
import { collectErrors, ready } from "./helpers";

test.describe("Wandbild zum Songthema", () => {
  test("die LED-Wand zeigt, wovon Strophe und Refrain singen; im Instrumentalteil nicht", async ({ page }) => {
    // ohne Fehlersammler: das Debug-Panel fragt Serverdaten ab, ohne Konto gibt es dafür 401
    const buehne = page.getByTestId("debug-buehne");
    await page.goto("/?demo=funkenflug&t=20000&debug=1&qualitaet=niedrig");
    await ready(page);
    await expect(buehne).toContainText("Wandbild: strasse-sonne-auto");
    await page.goto("/?demo=funkenflug&t=34000&debug=1&qualitaet=niedrig");
    await ready(page);
    await expect(buehne).toContainText("Wandbild: strasse-feuer-auto (Refrain)");
    await page.goto("/?demo=funkenflug&t=58000&debug=1&qualitaet=niedrig");
    await ready(page);
    await expect(buehne).toContainText("noch");
    await expect(buehne).not.toContainText("Wandbild:");
  });

  for (const [name, bild, t] of [
    ["strand", "strand,sonne,voegel", 33_000],
    ["gewitter", "meer,gewitter,schiff", 33_000],
    ["tanzflaeche", "tanzflaeche,nacht,krone", 33_000],
    ["feuerwerk", "strand,feuerwerk,ballons", 33_000],
    // näher, mit Strahlen, davor das Leitmotiv
    ["refrain", "meer,sonne,schiff", 129_000],
  ] as const)
    test(`Wandbild ${name}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=neonlicht&t=${t}&songbild=${bild}&qualitaet=mittel`);
      await ready(page);
      await expect(page).toHaveScreenshot(`wandbild-${name}.png`);
      expect(errors).toEqual([]);
    });

  // die Menge reagiert auf das Bild (lib/stage/bild-publikum.ts)
  for (const [name, bild, t, marke] of [
    ["schirme", "stadt,regen", 47_000, "schirme"],
    ["strand", "strand,sonne", 43_000, "strand"],
    ["feuerwerk", "stadt,feuerwerk,ballons", 43_000, "wunderkerzen ballons"],
  ] as const)
    test(`Publikum zum Wandbild ${name}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=neonlicht&t=${t}&songbild=${bild}&qualitaet=mittel`);
      await ready(page);
      await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-crowd-bild", marke);
      await expect(page).toHaveScreenshot(`publikum-${name}.png`);
      expect(errors).toEqual([]);
    });

  // Einlagen der Crew (lib/stage/bild-crew.ts); die Sonnenbrille bleibt nach ihrer Einlage auf
  for (const [name, demo, bild, t, marke] of [
    ["schirme", "funkenflug", "stadt,regen", 13_000, "schirm"],
    ["brille", "neonlicht", "strand,sonne", 20_000, ""],
    ["feuerwerk", "neonlicht", "stadt,feuerwerk", 33_300, "feuerwerk"],
  ] as const)
    test(`Crew zum Wandbild ${name}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=${demo}&t=${t}&songbild=${bild}&qualitaet=mittel`);
      await ready(page);
      if (marke) await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-crew-bild", marke);
      await expect(page).toHaveScreenshot(`crew-${name}.png`);
      expect(errors).toEqual([]);
    });

  // Licht zum Bild (lib/stage/bild-licht.ts)
  for (const [name, bild, t] of [
    ["gewitter", "stadt,gewitter", 63_900],
    ["sonne", "strand,sonne", 33_300],
    ["feuer", "wald,feuer", 64_000],
  ] as const)
    test(`Licht zum Wandbild ${name}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=neonlicht&t=${t}&songbild=${bild}&qualitaet=mittel`);
      await ready(page);
      await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-bild-licht", name);
      await expect(page).toHaveScreenshot(`licht-${name}.png`);
      expect(errors).toEqual([]);
    });

  // Freiluftbühnen (lib/stage/himmelsbild.ts): auch am Himmel, der Strand hat gar keine LED-Wand
  for (const [name, buehne, bild, t] of [
    ["gewitter", "festival", "stadt,gewitter", 63_900],
    ["feuerwerk", "strand", "stadt,feuerwerk", 65_200],
  ] as const)
    test(`Wandbild am Himmel ${name}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=neonlicht&t=${t}&songbild=${bild}&buehne=${buehne}&qualitaet=mittel`);
      await ready(page);
      await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-bild-licht", name);
      await expect(page).toHaveScreenshot(`himmel-${name}.png`);
      expect(errors).toEqual([]);
    });
});
