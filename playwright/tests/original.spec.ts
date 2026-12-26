import { expect, test } from "@playwright/test";

test("Live: Coverversion – die Tafel nennt nach dem Titel das Original", async ({ page }) => {
  const track = {
    id: "0VjIjW4GlUZAMYd2vXMi3d",
    type: "track",
    name: "Nachgesungen",
    duration_ms: 240_000,
    explicit: false,
    external_ids: { isrc: "GBCEJ0300082" },
    artists: [{ id: "1Xyo4u8uXC1ZmMpatF05PK", name: "Band" }],
    album: { name: "Das Album", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  };
  // der Song läuft weiter: mit fester Stelle spränge er bei jeder Abfrage zurück und erreichte den Takt der Tafel nie
  const start = Date.now();
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({
      json: { state: "playing", progressMs: 20_000 + Date.now() - start, fetchedAt: 0, track, user: "T" },
    }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  await page.route("**/api/info?*", (r) =>
    r.fulfill({ json: { info: { artists: {}, photos: [] }, complete: true, issues: [] } }),
  );
  let isrc: string | null = null;
  await page.route("**/api/original?*", async (r) => {
    // erst wenn die Bühne läuft – die Tafel steht nur vier Takte und wäre sonst vor dem ersten Bild vorbei
    await page.locator("canvas[data-warmup]").waitFor();
    isrc = new URL(r.request().url()).searchParams.get("isrc");
    return r.fulfill({ json: { original: { kuenstler: "Gloria Jones", jahr: 1965 } } });
  });
  await page.goto("/?buehne=festival");
  await expect(page.locator("canvas[data-camera]")).toHaveAttribute("data-original", "Gloria Jones", { timeout: 40_000 });
  expect(isrc).toBe("GBCEJ0300082");
});

test("Original-API nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/original?isrc=GBCEJ0300082")).status()).toBe(401);
});
