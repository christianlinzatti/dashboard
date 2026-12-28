import { expect, test } from "@playwright/test";
import { collectErrors, ready } from "./helpers";

test.describe("Wandbild zum Songthema", () => {
  test("die LED-Wand zeigt, wovon die Strophe singt; im Refrain nicht", async ({ page }) => {
    // ohne Fehlersammler: das Debug-Panel fragt Serverdaten ab, ohne Konto gibt es dafür 401
    const buehne = page.getByTestId("debug-buehne");
    await page.goto("/?demo=funkenflug&t=20000&debug=1&qualitaet=niedrig");
    await ready(page);
    await expect(buehne).toContainText("Wandbild: strasse-sonne-auto");
    await page.goto("/?demo=funkenflug&t=34000&debug=1&qualitaet=niedrig");
    await ready(page);
    await expect(buehne).toContainText("Refrain, noch");
    await expect(buehne).not.toContainText("Wandbild:");
  });

  for (const [name, bild] of [
    ["strand", "strand,sonne,voegel"],
    ["gewitter", "meer,gewitter,schiff"],
  ] as const)
    test(`Wandbild ${name}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=neonlicht&t=33000&songbild=${bild}&qualitaet=mittel`);
      await ready(page);
      await expect(page).toHaveScreenshot(`wandbild-${name}.png`);
      expect(errors).toEqual([]);
    });
});
