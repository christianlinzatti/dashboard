import { expect, test, type Page } from "@playwright/test";
import { collectErrors } from "./helpers";

/** Rahmen, der statt der Bühne sofort Messwerte meldet: je Stufe eine Bildrate für alle Stellen */
const nachgestellt = (page: Page, fps: Record<string, number>, grafik = "ANGLE (Intel, Mesa Graphics)") =>
  page.route("**/messung?*", (r) => {
    const f = fps[new URL(r.request().url()).searchParams.get("stufe")!]!;
    const fertig = { messung: "fertig", werte: [f, f, f].map((x) => ({ fps: x, tief: x })), geraet: { grafik, software: false } };
    return r.fulfill({
      contentType: "text/html",
      body: `<script>parent.postMessage(${JSON.stringify(fertig)}, location.origin)</script>`,
    });
  });

test.describe("Hardware-Test", () => {
  test("misst alle Stufen und nennt die beste flüssige", async ({ page }) => {
    const errors = collectErrors(page);
    await nachgestellt(page, { niedrig: 60, mittel: 41, hoch: 22 });
    await page.goto("/hardware");
    await page.getByTestId("hardware-start").click();
    await expect(page.getByTestId("hardware-fazit")).toContainText("schafft „mittel“ flüssig: mindestens 41");
    await expect(page.getByTestId("hardware-hoch")).toContainText("knapp");
    await expect(page.getByTestId("hardware-software")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("hört auf, sobald eine Stufe ruckelt", async ({ page }) => {
    await nachgestellt(page, { niedrig: 35, mittel: 12, hoch: 60 });
    await page.goto("/hardware");
    await page.getByTestId("hardware-start").click();
    await expect(page.getByTestId("hardware-fazit")).toContainText("„niedrig“ flüssig");
    await expect(page.getByTestId("hardware-hoch")).toContainText("nicht gemessen");
  });

  test("lässt sich abbrechen; der Rahmen hat genau die gewählte Auflösung", async ({ page }) => {
    await page.route("**/messung?*", (r) => r.fulfill({ contentType: "text/html", body: "" }));
    await page.goto("/hardware");
    await page.getByRole("button", { name: "1920 × 1080" }).click();
    await page.getByTestId("hardware-start").click();
    await expect(page.getByTestId("hardware-stand")).toContainText("Die Bühne lädt");
    const rahmen = page.getByTitle("Bühne des Hardware-Tests");
    expect(await rahmen.evaluate((f: HTMLIFrameElement) => [f.clientWidth, f.clientHeight])).toEqual([1920, 1080]);
    await page.getByRole("button", { name: "Abbrechen" }).click();
    await expect(page.getByTestId("hardware-lauf")).toHaveCount(0);
    await expect(page.getByTestId("hardware-fehler")).toHaveCount(0);
  });

  // die echte Bühne im Rahmen, bis zur ersten Messung (die CI hat keine Grafikkarte, ein ganzer Lauf dauerte Minuten)
  test("die echte Bühne startet im Rahmen und wird gemessen", async ({ page }, info) => {
    test.skip(info.project.name !== "1280x800", "nur einmal je Lauf");
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await page.goto("/hardware");
    await page.getByTestId("hardware-start").click();
    await expect(page.getByTestId("hardware-stand")).toContainText("Refrain wird gemessen", { timeout: 100_000 });
    const canvas = page.frameLocator("iframe").locator("[data-testid=stage] canvas");
    // ein Pixel je Pixel des Displays
    expect(await canvas.evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([1280, 800]);
    expect(errors).toEqual([]);
  });
});
