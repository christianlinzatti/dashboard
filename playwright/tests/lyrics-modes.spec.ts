import { expect, test } from "@playwright/test";
import { hideStage, ready } from "./helpers";

test.describe("LyricsDirector wählt passend zum Abschnitt", () => {
  for (const [t, section, modes] of [
    [46_000, "Refrain", ["stapel", "wortpop"]],
    [68_500, "Strophe", ["duett"]],
    [112_000, "Bridge", ["schreibmaschine"]],
  ] as const) {
    test(`${section} (${t / 1000} s)`, async ({ page }) => {
      await page.goto(`/?demo=neonlicht&t=${t}`);
      await ready(page);
      await expect(page.getByTestId("section")).toHaveText(section);
      expect(modes).toContain(await page.getByTestId("lyrics").getAttribute("data-mode"));
    });
  }
});

test.describe("Darstellungsmodi", () => {
  test("Refrain zeigt einen Mitsing-Hinweis", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=46000");
    await ready(page);
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-chorus", "true");
    await expect(page.getByTestId("lyrics-singalong")).toHaveText("Mitsingen");
  });

  test("Letzter Refrain bekommt einen eigenen Finale-Hinweis", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=129000");
    await ready(page);
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-final-chorus", "true");
    await expect(page.getByTestId("lyrics-singalong")).toHaveText("Finaler Refrain");
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-mode", "karaoke");
    await expect(page.getByTestId("lyrics-current")).toHaveText("bis der Morgen uns zerbricht");

    await page.goto("/?demo=neonlicht&t=129000&lyrics=wortpop");
    await ready(page);
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-mode", "wortpop");
  });

  test("Bekannter Song: Mitsing-Hinweis auch außerhalb des Refrains, ganze Zeile statt Schreibmaschine", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=112000&bekannt=liebling");
    await ready(page);
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-bekannt", "liebling");
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-chorus", "false");
    await expect(page.getByTestId("lyrics-singalong")).toHaveText("Alle singen mit");
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-mode", "karaoke");
  });

  test("Instrumental-Pause zeigt Countdown zur nächsten Zeile", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=106000");
    await ready(page);
    await expect(page.getByTestId("lyrics-gap")).toBeVisible();
    await expect(page.getByTestId("lyrics-next-preview")).toContainText("Gleich in ");
    await expect(page.getByTestId("lyrics-next-preview")).toContainText("Wenn alles still wird, bleibt der Klang");
  });

  for (const [mode, t] of [
    ["karaoke", 46_000],
    ["wortpop", 46_000],
    ["stapel", 46_000],
    ["schreibmaschine", 46_000],
    ["duett", 68_500],
  ] as const) {
    test(mode, async ({ page }) => {
      await page.goto(`/?demo=neonlicht&t=${t}&lyrics=${mode}`);
      await ready(page);
      await expect(page.getByTestId("lyrics")).toHaveAttribute("data-mode", mode);
      await expect(page.getByTestId("lyrics-current").first()).toBeVisible();
      await hideStage(page);
      await expect(page.getByTestId("lyrics")).toHaveScreenshot(`modus-${mode}.png`);
    });
  }

  test("Duett zeigt beide Sänger, der aktive in seiner Farbe", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=68500&lyrics=duett");
    await ready(page);
    const duet = page.getByTestId("lyrics-duet");
    await expect(duet).toContainText("Mira Sol");
    await expect(duet).toContainText("Kai Vento");
    await expect(duet.getByTestId("lyrics-current")).toHaveText("wir drehen auf, wir geben Gas");
  });
});

test.describe("Text-Hierarchie und Pausen", () => {
  test("Antwort der Menge in Gold, der Hinweis ruft „Jetzt ihr!“", async ({ page }) => {
    await page.goto("/?demo=funkenflug&t=31000&lyrics=karaoke");
    await ready(page);
    await expect(page.getByTestId("lyrics-current").locator("[data-rolle=menge]")).toHaveText("FUNKENFLUG");
    await expect(page.getByTestId("lyrics-singalong")).toHaveText("Jetzt ihr!");
  });

  test("Duett: gemeinsam gesungene Zeile steht in der Mitte, beide Namen leuchten", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=139000&lyrics=duett");
    await ready(page);
    await expect(page.getByTestId("lyrics-together")).toHaveText("heute Nacht sind wir ganz groß");
    await expect(page.getByTestId("lyrics-duet").locator("[data-active=true]")).toHaveCount(2);
  });

  test("Lange Pause: Leitmotiv und Notiz zum Song", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=106000");
    await ready(page);
    await expect(page.getByTestId("pause-motiv")).toBeVisible();
    await expect(page.getByTestId("pause-notiz")).not.toBeEmpty();
  });

  test("Song ohne Lyrics: Notizen im Wechsel mit dem Hinweis", async ({ page }) => {
    await page.goto("/?demo=instrumental&t=38000");
    await ready(page);
    await expect(page.getByTestId("lyrics-none")).toContainText("Aus dem Album „Frequenzen“");
  });
});

test.describe("Schrift-Effekte und Songstruktur", () => {
  test("Refrain bekommt einen auffälligen Effekt, die Strophe glüht nur", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=46000&buehne=festival");
    await ready(page);
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-effect", "feuer");
    await page.goto("/?demo=neonlicht&t=20000&buehne=festival");
    await ready(page);
    await expect(page.getByTestId("lyrics")).toHaveAttribute("data-effect", "gluehen");
  });

  for (const effect of ["neon", "echo", "glitch"] as const) {
    test(`Effekt ${effect}`, async ({ page }) => {
      await page.goto(`/?demo=neonlicht&t=46000&lyrics=karaoke&effekt=${effect}&buehne=synthwave`);
      await ready(page);
      await expect(page.getByTestId("lyrics")).toHaveAttribute("data-effect", effect);
      await expect(page.getByTestId("lyrics-current")).toHaveText("bis der Morgen uns zerbricht");
      await hideStage(page);
      await expect(page.getByTestId("lyrics")).toHaveScreenshot(`effekt-${effect}.png`);
    });
  }

  test("Fortschrittsleiste zeigt die Abschnitte des Songs, Refrains hervorgehoben", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=46000");
    await ready(page);
    const bar = page.getByTestId("structure");
    await expect(bar).toBeVisible();
    await expect(bar.locator("[data-kind=chorus]")).toHaveCount(3);
    await expect(bar.locator("[data-kind=bridge]")).toHaveCount(1);
    // ohne Lyrics keine Struktur
    await page.goto("/?demo=instrumental&t=46000");
    await ready(page);
    await expect(page.getByTestId("structure")).toHaveCount(0);
  });
});
