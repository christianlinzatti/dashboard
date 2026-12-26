import { expect, test, type Page } from "@playwright/test";

// Podcast und Hörbuch: Gesprächsbühne statt „Wird nicht unterstützt“

const folge = {
  id: "e2e-folge",
  art: "podcast",
  titel: "Testfolge",
  sendung: "Testpodcast",
  coverUrl: "/demo/abendrot.svg",
  dauerMs: 60 * 60_000,
  kapitel: [
    { ab: 0, titel: "Anfang" },
    { ab: 10 * 60_000, titel: "Mitte" },
    { ab: 50 * 60_000, titel: "Schluss" },
  ],
};
const track = {
  id: "e2e-nach-podcast",
  type: "track",
  name: "Testlied",
  duration_ms: 200_000,
  explicit: false,
  artists: [{ id: "a1", name: "Hauptkünstler" }],
  album: { name: "Album", images: [{ url: "/demo/abendrot.svg", width: 300, height: 300 }] },
};

async function mockSpotify(page: Page) {
  let json: object = { state: "gespraech", laeuft: true, progressMs: 12 * 60_000, folge, user: "Test" };
  await page.route("**/api/now-playing", (r) => r.fulfill({ json }));
  return async (neu: object) => {
    json = neu;
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
  };
}

test("Podcast: Titel, laufendes Kapitel, Steuerung – und zurück zur Musik", async ({ page }) => {
  test.slow();
  const fehler: string[] = [];
  page.on("pageerror", (e) => fehler.push(e.message));
  const wechsle = await mockSpotify(page);
  const befehle: Array<[string, unknown]> = [];
  await page.route("**/api/player/*", (r) => {
    befehle.push([r.request().url().split("/").at(-1)!, r.request().postDataJSON()]);
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/");
  const buehne = page.getByTestId("gespraech");
  await expect(page.getByTestId("gespraech-titel")).toHaveText("Testfolge");
  await expect(page.getByTestId("gespraech-sendung")).toContainText("Testpodcast");
  await expect(page.getByTestId("gespraech-kapitel").locator("[aria-current]")).toContainText("Mitte");
  await expect(buehne).toHaveAttribute("data-szene", "true", { timeout: 45_000 });

  await buehne.dispatchEvent("pointerdown");
  const tasten = page.getByTestId("gespraech-tasten");
  await expect(tasten).toHaveAttribute("aria-hidden", "false");
  await tasten.getByRole("button", { name: "30 Sekunden vor" }).dispatchEvent("click");
  await expect.poll(() => befehle.at(-1)?.[0]).toBe("seek");
  const ziel = (befehle.at(-1)![1] as { positionMs: number }).positionMs;
  expect(ziel).toBeGreaterThanOrEqual(12.5 * 60_000);
  expect(ziel).toBeLessThan(14 * 60_000);

  await wechsle({ state: "gespraech", laeuft: false, progressMs: 55 * 60_000, folge, user: "Test" });
  await expect(buehne).toHaveAttribute("data-laeuft", "false");
  await expect(page.getByTestId("gespraech-stelle")).toHaveText("Pause · 55:00");
  await expect(page.getByTestId("gespraech-kapitel").locator("[aria-current]")).toContainText("Schluss");

  await wechsle({ state: "playing", progressMs: 30_000, fetchedAt: 0, track, user: "Test" });
  await expect(page.getByTestId("now-playing")).toContainText("Testlied");
  await expect(buehne).toHaveCount(0);
  expect(fehler).toEqual([]);
});

test("ein laufender Podcast hält den Bildschirm in der Ruhezeit wach, eine Pause nicht", async ({ page }) => {
  const wechsle = await mockSpotify(page);
  await page.goto("/?ruhe=00:00-23:59");
  await expect(page.getByTestId("gespraech-titel")).toHaveText("Testfolge");
  await expect(page.getByTestId("quiet-hours")).toHaveAttribute("data-off", "false");
  await wechsle({ state: "gespraech", laeuft: false, progressMs: 0, folge, user: "Test" });
  await expect(page.getByTestId("quiet-hours")).toHaveAttribute("data-off", "true");
});

test("Kapitelliste und Titel überdecken sich nicht; ohne Kapitel steht der Begleittext da", async ({ page }) => {
  const wechsle = await mockSpotify(page);
  await page.goto("/");
  const lang = "Ein sehr langer Kapitelname, der ganz sicher über zwei Zeilen läuft und noch weiter";
  const viele = Array.from({ length: 20 }, (_, i) => ({ ab: i * 60_000, titel: `${i} ${lang}` }));
  await wechsle({
    state: "gespraech",
    laeuft: true,
    progressMs: 12 * 60_000,
    folge: { ...folge, id: "lang", titel: `${lang} ${lang}`, kapitel: viele },
    user: "Test",
  });
  const liste = page.getByTestId("gespraech-kapitel");
  await expect(liste.locator("[aria-current]")).toContainText("12 Ein");
  const unten = async (id: string) => (await page.getByTestId(id).boundingBox())!;
  const l = await unten("gespraech-kapitel");
  const t = await unten("gespraech-titel");
  const s = await unten("gespraech-stelle");
  expect(t.x + t.width).toBeLessThanOrEqual(l.x);
  expect(l.y + l.height).toBeLessThan(s.y);
  await wechsle({
    state: "gespraech",
    laeuft: true,
    progressMs: 0,
    folge: { ...folge, id: "ohne", kapitel: [], text: "Worum es geht." },
    user: "Test",
  });
  await expect(page.getByTestId("gespraech-text")).toHaveText("Worum es geht.");
  await expect(liste).toHaveCount(0);
});

test("Bildschirm meldet die Folge an Fernbedienung und Alexa, auch Pause und Spulen", async ({ page }) => {
  type Stand = { title: string; isPlaying: boolean; positionMs: number; gespraech?: { kapitel?: unknown[] } };
  // Ohne 3D-Bild: hier geht es um die Meldungen. Der Aufbau der Bühne per Software-Rendering hält die Seite in der CI bei
  // 1920×1200 so lange auf, dass sie erst nach der Frist hinausgingen.
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith("webgl") ? null : Reflect.apply(orig, this, [type, ...args]);
    } as typeof orig;
  });
  const meldungen: Stand[] = [];
  await page.route("**/api/song-context", (r) => {
    meldungen.push(r.request().postDataJSON() as Stand);
    return r.fulfill({ json: { commands: [], remote: false } });
  });
  const wechsle = await mockSpotify(page);
  await page.goto("/");
  await expect.poll(() => meldungen.at(-1), { timeout: 20_000 }).toMatchObject({ title: "Testfolge", isPlaying: true });
  expect(meldungen.at(-1)!.gespraech?.kapitel).toHaveLength(3);
  // schneller als die regelmäßige Meldung (15 s bzw. 60 s)
  await wechsle({ state: "gespraech", laeuft: true, progressMs: 40 * 60_000, folge, user: "Test" });
  await expect.poll(() => meldungen.at(-1)!.positionMs, { timeout: 8000 }).toBeGreaterThanOrEqual(40 * 60_000);
  await wechsle({ state: "gespraech", laeuft: false, progressMs: 41 * 60_000, folge, user: "Test" });
  await expect.poll(() => meldungen.at(-1)!.isPlaying, { timeout: 8000 }).toBe(false);
  await wechsle({ state: "playing", progressMs: 30_000, fetchedAt: 0, track, user: "Test" });
  await expect.poll(() => meldungen.at(-1)!.title, { timeout: 15_000 }).toBe("Testlied");
  expect(meldungen.at(-1)!.gespraech).toBeUndefined();
  await wechsle({ state: "gespraech", laeuft: true, progressMs: 0, folge, user: "Test" });
  await expect.poll(() => meldungen.at(-1)!.title, { timeout: 15_000 }).toBe("Testfolge");
});
