import { expect, test, type Page } from "@playwright/test";
import { fixtures } from "../../lib/song-context/fixtures";
import { collectErrors } from "./helpers";

const ID = "ViDeOvIdEoViDeOvIdEo12";
const istMp4 = (b: Buffer) => b.subarray(4, 8).toString("latin1") === "ftyp";

/** Abend mit zwei früheren Songs; der dritte läuft (fast) bis zum Ende, danach ist die Musik aus */
async function abend(page: Page) {
  const now = Date.now();
  await page.addInitScript(
    (log) => {
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig" }));
      localStorage.setItem("ss_abend", JSON.stringify(log));
    },
    ["Bussi Baby", "Amore"].map((title, i) => ({
      trackKey: title,
      title,
      artist: "Wanda",
      durationMs: 200_000,
      at: now - (12 - i * 4) * 60_000,
    })),
  );
  let laeuft = true;
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({
      json: laeuft
        ? {
            state: "playing",
            progressMs: 190_000,
            fetchedAt: 0,
            track: {
              id: "e2e-kurzvideo",
              type: "track",
              name: "Columbo",
              duration_ms: 200_000,
              explicit: false,
              artists: [{ id: "a1", name: "Wanda" }],
              album: { name: "Album", images: [{ url: "/demo/abendrot.svg", width: 300, height: 300 }] },
            },
          }
        : { state: "idle", user: "Test" },
    }),
  );
  await page.route(/\/api\/lyrics\?/, (r) => r.fulfill({ json: { lyrics: fixtures.neonlicht!.lyrics } }));
  return () => {
    laeuft = false;
    return page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
  };
}

test("Kurzvideo: in der Pause gezeichnet, hochgeladen, QR-Code zum Handy", async ({ page }) => {
  test.setTimeout(180_000);
  const fehler = collectErrors(page);
  const aus = await abend(page);
  const teile: Buffer[] = [];
  await page.route("**/api/kurzvideo?*", async (r) => {
    teile.push(r.request().postDataBuffer()!);
    await r.fulfill({ json: { id: ID } });
  });
  // nur 12 statt 450 Bilder
  await page.goto("/?videobilder=12");
  await expect(page.getByTestId("now-playing")).toContainText("Columbo");
  await page.locator("body[data-stage-ready=true]").waitFor({ timeout: 60_000 });
  await aus();
  const start = page.getByTestId("kurzvideo-start");
  await expect(start).toBeVisible({ timeout: 30_000 });
  await start.dispatchEvent("click");
  await expect(page.getByTestId("kurzvideo-entsteht")).toBeVisible();
  await expect(page.getByTestId("kurzvideo")).toHaveAttribute("data-url", new RegExp(`/video/${ID}$`), { timeout: 120_000 });
  expect(istMp4(teile[0]!)).toBe(true);
  // der Browser selbst kann es lesen: Größe und Länge stimmen
  const video = await page.evaluate(async (b64) => {
    const v = document.createElement("video");
    v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "video/mp4" }));
    await new Promise((ok, no) => {
      v.onloadedmetadata = ok;
      v.onerror = () => no(new Error(v.error?.message));
    });
    return { w: v.videoWidth, h: v.videoHeight, s: v.duration };
  }, Buffer.concat(teile).toString("base64"));
  expect(video).toEqual({ w: 1280, h: 720, s: 0.4 });
  // der Rahmen ist wieder weg, die Grafik frei
  await expect(page.locator("iframe")).toHaveCount(0);
  // ohne Anmeldung und Lampen-Bridge gibt es im Live-Betrieb immer diese beiden
  expect(fehler.filter((f) => !/Failed to load resource|WebSocket connection/.test(f))).toEqual([]);
  if (process.env.SHOT_OUT) await page.screenshot({ path: `${process.env.SHOT_OUT}-kurzvideo.png` });
});

test("Kurzvideo: Abbrechen räumt auf, danach geht es von vorn", async ({ page }) => {
  test.setTimeout(120_000);
  const aus = await abend(page);
  await page.goto("/?videobilder=450");
  await page.locator("body[data-stage-ready=true]").waitFor({ timeout: 60_000 });
  await aus();
  await page.getByTestId("kurzvideo-start").dispatchEvent("click", undefined, { timeout: 30_000 });
  await expect(page.locator('iframe[src="/aufnahme"]')).toHaveCount(1);
  if (process.env.SHOT_OUT) {
    await expect(page.getByTestId("kurzvideo-entsteht")).toContainText("%", { timeout: 60_000 });
    await page.screenshot({ path: `${process.env.SHOT_OUT}-entsteht.png` });
  }
  await page.getByTestId("kurzvideo-abbrechen").dispatchEvent("click");
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.getByTestId("kurzvideo-start")).toBeVisible();
});

test("Seite hinter dem QR-Code: abgelaufen, Störung mit neuem Versuch", async ({ page }) => {
  let status = 503;
  await page.route(`**/api/kurzvideo/${ID}`, (r) => r.fulfill({ status, body: "" }));
  await page.goto(`/video/${ID}`);
  await expect(page.getByTestId("zustand-fehler")).toBeVisible();
  status = 404;
  await page.getByRole("button", { name: "Erneut versuchen" }).click();
  await expect(page.getByTestId("foto-weg")).toContainText("Videos bleiben 24 Stunden");
});
