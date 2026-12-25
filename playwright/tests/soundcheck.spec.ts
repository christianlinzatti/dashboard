import { expect, test, type Page } from "@playwright/test";

// Soundcheck im Leerlauf: die leere Halle in 3D, nur kurz nach der Musik oder einer Berührung

const track = {
  id: "e2e-soundcheck",
  type: "track",
  name: "Testlied",
  duration_ms: 200_000,
  explicit: false,
  artists: [{ id: "a1", name: "Hauptkünstler" }],
  album: { name: "Album", images: [{ url: "/demo/abendrot.svg", width: 300, height: 300 }] },
};

async function mockSpotify(page: Page, start: "idle" | "playing") {
  let state = start;
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({
      json: state === "idle" ? { state, user: "Test" } : { state, progressMs: 30_000, fetchedAt: 0, track, user: "Test" },
    }),
  );
  return async (next: "idle" | "playing") => {
    state = next;
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
  };
}

test("nach dem Song beginnt der Soundcheck, startet Musik, geht das Saallicht aus", async ({ page }) => {
  test.slow();
  const fehler: string[] = [];
  page.on("pageerror", (e) => fehler.push(e.message));
  const wechsle = await mockSpotify(page, "playing");
  await page.goto("/");
  await expect(page.getByTestId("now-playing")).toContainText("Testlied");
  await expect(page.getByTestId("saallicht-aus")).toHaveCount(0);
  await wechsle("idle");
  const check = page.getByTestId("soundcheck");
  await expect(check).toHaveAttribute("data-sichtbar", "true", { timeout: 45_000 });
  // Zierde hinter dem Text: fängt keine Tipps ab
  await expect(check).toHaveCSS("pointer-events", "none");
  await expect(page.getByTestId("idle")).toContainText("Hallo Test");
  await wechsle("playing");
  await expect(page.getByTestId("saallicht-aus")).toHaveCount(1);
  await expect(check).toHaveCount(0);
  // … und wird wieder hell, sobald die Bühne steht
  await expect(page.getByTestId("saallicht-aus")).toHaveCount(0, { timeout: 60_000 });
  expect(fehler).toEqual([]);
});

test("ohne Musik und Berührung bleibt die 3D-Halle aus; ein Tipp startet sie für drei Minuten", async ({ page }) => {
  test.slow();
  await page.clock.install();
  await mockSpotify(page, "idle");
  await page.goto("/");
  const idle = page.getByTestId("idle");
  const check = page.getByTestId("soundcheck");
  await expect(idle).toContainText("Hallo Test");
  await expect(page.getByTestId("leere-halle")).toBeVisible();
  await expect(check).toHaveCount(0);
  await idle.dispatchEvent("pointerdown");
  await expect(check).toHaveAttribute("data-sichtbar", "true", { timeout: 45_000 });
  await page.clock.fastForward("02:30");
  await expect(check).toHaveAttribute("data-sichtbar", "true");
  // noch ein Tipp verlängert
  await idle.dispatchEvent("pointerdown");
  await page.clock.fastForward("02:30");
  await expect(check).toHaveAttribute("data-sichtbar", "true");
  await page.clock.fastForward("00:40");
  await expect(check).toHaveCount(0);
  await expect(page.getByTestId("leere-halle")).toBeVisible();
});

test("wer Bewegung reduziert, behält die einfache Halle", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockSpotify(page, "idle");
  await page.goto("/");
  const idle = page.getByTestId("idle");
  await expect(idle).toContainText("Hallo Test");
  await idle.dispatchEvent("pointerdown");
  await page.waitForTimeout(1000);
  await expect(page.getByTestId("soundcheck")).toHaveCount(0);
  await expect(page.getByTestId("leere-halle")).toBeVisible();
});
