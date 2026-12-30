import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { collectErrors } from "./helpers";

/** ein gleichmäßig laufendes Gerät */
const ruhig = (fps: number) => ({
  fps,
  tief: fps,
  p95: Math.round(1000 / fps),
  haenger: 0,
  laengstes: Math.round(1000 / fps),
  sekunden: 8,
});

/** Rahmen, der statt der Bühne sofort Messwerte meldet: je Stufe eine Bildrate für alle Stellen */
const nachgestellt = (page: Page, fps: Record<string, number>, grafik = "ANGLE (Intel, Mesa Graphics)") =>
  page.route("**/messung?*", (r) => {
    const f = fps[new URL(r.request().url()).searchParams.get("stufe")!]!;
    const fertig = { messung: "fertig", werte: [f, f, f, f].map(ruhig), geraet: { grafik, software: false } };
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
    await expect(page.getByTestId("hardware-fazit")).toContainText("schafft „mittel“ stabil: mindestens 41");
    await expect(page.getByTestId("hardware-hoch")).toContainText("grenzwertig");
    await expect(page.getByTestId("hardware-software")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("ein anderes Ziel bewertet neu, ohne noch einmal zu messen", async ({ page }) => {
    let laeufe = 0;
    await nachgestellt(page, { niedrig: 60, mittel: 41, hoch: 32 });
    page.on("request", (r) => r.url().includes("/messung?") && laeufe++);
    await page.goto("/hardware");
    await page.getByTestId("hardware-start").click();
    await expect(page.getByTestId("hardware-fazit")).toContainText("„hoch“ stabil");
    await page.getByRole("button", { name: "60 so weich wie möglich" }).click();
    await expect(page.getByTestId("hardware-fazit")).toContainText(
      "„niedrig“ stabil: mindestens 60 Bilder pro Sekunde (Ziel 60)",
    );
    await expect(page.getByTestId("hardware-hoch")).toContainText("nicht stabil");
    await page.getByText("„mittel“ läuft grenzwertig").click();
    await expect(page.getByTestId("hardware-kriterien-mittel").locator("tr[data-ok=false]").first()).toContainText(
      "mindestens 56",
    );
    expect(laeufe).toBe(3);
  });

  test("Ergebnis als JSON-Datei, ohne etwas zu senden", async ({ page }) => {
    await nachgestellt(page, { niedrig: 60, mittel: 41, hoch: 22 });
    await page.goto("/hardware");
    await page.getByTestId("hardware-start").click();
    await expect(page.getByTestId("hardware-fazit")).toBeVisible();
    const gesendet: string[] = [];
    page.on("request", (r) => r.method() !== "GET" && gesendet.push(r.url()));
    const datei = page.waitForEvent("download");
    await page.getByRole("button", { name: "Als JSON speichern" }).click();
    const d = await datei;
    expect(d.suggestedFilename()).toMatch(/^sonic-stage-hardware-test-1280x800-\d{4}-\d\d-\d\d\.json$/);
    const inhalt = JSON.parse(await readFile(await d.path(), "utf8")) as Record<string, unknown>;
    expect(inhalt).toMatchObject({ aufloesung: { breite: 1280, hoehe: 800 }, pixeldichte: 1, ziel: 30 });
    expect(inhalt.grafik).toContain("Mesa");
    expect(inhalt.browser).toContain("Mozilla");
    expect(inhalt.stufen).toMatchObject([
      { stufe: "niedrig", urteil: "stabil", stellen: [{ stelle: "Strophe", fps: 60 }, {}, {}, { stelle: "Club" }] },
      { urteil: "stabil" },
      { urteil: "grenzwertig" },
    ]);
    expect(gesendet).toEqual([]);
  });

  test("meldet schon vor dem Test, wenn der Prozessor zeichnet; der eigene Bildschirm steht zur Wahl", async ({ page }) => {
    await page.route("**/messung?*", (r) => r.fulfill({ contentType: "text/html", body: "" }));
    await page.goto("/hardware");
    // die CI hat keinen Grafikchip
    await expect(page.getByTestId("hardware-grafik")).toContainText("Die Grafikbeschleunigung ist in diesem Browser aus");
    await page.getByRole("button", { name: "dieser Bildschirm" }).click();
    await page.getByTestId("hardware-start").click();
    const [width, height] = await page.evaluate(() => [screen.width, screen.height]);
    const rahmen = page.getByTitle("Bühne des Hardware-Tests");
    expect(await rahmen.evaluate((f: HTMLIFrameElement) => [f.clientWidth, f.clientHeight])).toEqual([width, height]);
    await expect(rahmen).toHaveAttribute("src", /&dpr=echt$/);
  });

  test("hört auf, sobald eine Stufe ruckelt", async ({ page }) => {
    await nachgestellt(page, { niedrig: 35, mittel: 12, hoch: 60 });
    await page.goto("/hardware");
    await page.getByTestId("hardware-start").click();
    await expect(page.getByTestId("hardware-fazit")).toContainText("„niedrig“ stabil");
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

  test("Dauertest: 20 Minuten, Fazit und Verlauf; vorher abbrechen wertet nichts aus", async ({ page }) => {
    const errors = collectErrors(page);
    // je „Minute“ eine Meldung: am Anfang 50, später 38 Bilder pro Sekunde
    await page.route("**/messung?*dauer=1", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: `<script>
          let n = 0;
          const geraet = { grafik: "Testchip", software: false };
          parent.postMessage({ messung: "stelle", nr: 0 }, location.origin);
          setInterval(() => {
            if (n === 2 && !window.weiter) return;
            const fps = ++n < 8 ? 50 : 38;
            const wert = { fps, tief: fps, p95: 1000 / fps | 0, haenger: n % 5 ? 0 : 2, laengstes: 90, sekunden: 57 };
            parent.postMessage({ messung: "minute", wert, geraet }, location.origin);
          }, 60);
        </script>`,
      }),
    );
    await page.goto("/hardware");
    await page.getByTestId("dauer-start").click();
    await expect(page.getByTestId("dauer-stand")).toHaveText("Minute 3 von 20, „mittel“, zuletzt 50 Bilder pro Sekunde");
    await page.getByRole("button", { name: "Abbrechen" }).click();
    await expect(page.getByTestId("dauer-ergebnis")).toHaveCount(0);
    await page.getByRole("button", { name: "hoch", exact: true }).click();
    await page.getByTestId("dauer-start").click();
    await expect(page.getByTestId("dauer-stand")).toContainText("„hoch“, zuletzt 50");
    await page.frames()[1]!.evaluate(() => ((window as unknown as { weiter: boolean }).weiter = true));
    await expect(page.getByTestId("dauer-fazit")).toContainText("von 50 auf 38 Bilder pro Sekunde in 20 Minuten");
    // läuft am Ende noch schnell genug, wird aber langsamer: das verfehlt genau ein Kriterium
    await expect(page.getByTestId("dauer-fazit")).toContainText("„hoch“ läuft grenzwertig");
    await expect(page.getByTestId("dauer-kriterien").locator("tr[data-ok=false]")).toHaveCount(1);
    for (const id of ["dauer-verlauf", "dauer-verlauf-p95", "dauer-verlauf-haenger"])
      await expect(page.getByTestId(id)).toBeVisible();
    await page.getByText("Alle Minuten").click();
    await expect(page.getByTestId("dauer-ergebnis").locator("details tbody tr")).toHaveCount(20);
    expect(errors).toEqual([]);
  });

  test("Diagnose: jede Funktion einmal aus, das Ergebnis nennt die teuerste", async ({ page }) => {
    const errors = collectErrors(page);
    const laeufe: (string | null)[] = [];
    await page.route("**/messung?*diagnose=1*", (r) => {
      const ohne = new URL(r.request().url()).searchParams.get("ohne");
      laeufe.push(ohne);
      const ms = 30 - (ohne === "spiegelung" ? 9 : ohne === "nachbearbeitung" ? 4 : 0);
      const wert = { fps: Math.round(1000 / ms), ms, p95: ms + 2 };
      const m = { messung: "aufwand", werte: [wert, wert], geraet: { grafik: "Testchip", software: false } };
      return r.fulfill({
        contentType: "text/html",
        body: `<script>parent.postMessage(${JSON.stringify(m)}, location.origin)</script>`,
      });
    });
    await page.goto("/hardware");
    await page.getByTestId("diagnose-start").click();
    await expect(page.getByTestId("diagnose-fazit")).toContainText("Am meisten kosten „Spiegelnder Boden“ (9,0 ms)");
    // drei Läufe mit allem, jeder andere ohne eine Funktion
    expect(laeufe.filter((l) => l === null)).toHaveLength(3);
    expect(new Set(laeufe).size).toBe(laeufe.length - 2);
    await expect(page.getByTestId("diagnose-spiegelung")).toContainText("33 → 48");
    await expect(page.getByTestId("diagnose-laser")).toContainText("nicht messbar");
    expect(errors).toEqual([]);
  });

  test("Diagnose auf der echten Bühne: ohne Grafikchip hört sie nach dem ersten Lauf auf", async ({ page }, info) => {
    test.skip(info.project.name !== "1280x800", "nur einmal je Lauf");
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    await page.goto("/hardware");
    await page.getByRole("button", { name: "1024 × 600" }).click();
    await page.getByTestId("diagnose-start").click();
    await expect(page.getByTestId("diagnose-stand")).toContainText("alles an: Refrain wird gemessen", { timeout: 120_000 });
    await expect(page.getByTestId("diagnose-fazit")).toContainText("Kein gültiges Ergebnis", { timeout: 50_000 });
    expect(errors).toEqual([]);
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
