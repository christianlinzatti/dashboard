import { expect, test } from "@playwright/test";

const track = {
  id: "e2e-track",
  type: "track",
  name: "Testlied",
  duration_ms: 200_000,
  explicit: false,
  artists: [{ id: "a1", name: "Hauptkünstler" }],
  album: { name: "Album", images: [{ url: "/demo/abendrot.svg", width: 300, height: 300 }] },
};

test.describe("Betrieb: Ausfälle sichtbar machen und überbrücken", () => {
  test("Betriebsstatus: welcher Cache läuft – ohne Redis in Produktion eine Warnung, nichts Geheimes", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.headers()["cache-control"]).toContain("no-store");
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, production: true, cache: { backend: "speicher", ok: true } });
    expect(body.warnings.join(" ")).toContain("Upstash");
    // nur Namen fehlender Variablen, nie Werte: die Zugangsdaten des Testservers und Adressen dürfen nicht auftauchen
    const text = JSON.stringify(body);
    expect(text).not.toMatch(/https?:\/\//i);
    for (const secret of ["e2e-client-secret", "e2e-session-secret-mindestens-32-zeichen-lang"])
      expect(text).not.toContain(secret);
    // Einrichtung je Funktion: Spotify ist eingerichtet, Redis fehlt (mit Abschnitt der Anleitung)
    const setup = Object.fromEntries((body.setup as Array<{ id: string }>).map((f) => [f.id, f]));
    expect(setup.spotify).toMatchObject({ state: "aktiv" });
    expect(setup.cache).toMatchObject({
      state: "fehlt",
      missing: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
      docs: expect.stringMatching(/^#cache/),
    });
  });

  test("als App installierbar: Manifest, Symbole und Service Worker werden ausgeliefert", async ({ request }) => {
    const manifest = await (await request.get("/manifest.webmanifest")).json();
    expect(manifest).toMatchObject({ name: "Sonic Stage", start_url: "/", display: "fullscreen" });
    for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
    const sw = await request.get("/sw.js");
    expect(sw.headers()["cache-control"]).toContain("no-cache");
    expect(await sw.text()).toContain("ss-daten-");
  });

  test("Server nicht erreichbar: Hinweis mit Neuversuch, ⚠ im Seitentitel; danach wieder normal", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    let down = false;
    await page.route("**/api/now-playing", (route) =>
      down
        ? route.abort("connectionrefused")
        : route.fulfill({ json: { state: "playing", progressMs: 20_000, fetchedAt: Date.now(), track, user: "Test" } }),
    );
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    await expect(page).toHaveTitle("▶ Testlied – Hauptkünstler · Sonic Stage");

    down = true;
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    const badge = page.getByTestId("connection-badge");
    await expect(badge).toHaveAttribute("data-issues", "server");
    await expect(badge).toContainText("Server nicht erreichbar");
    await expect(page).toHaveTitle(/^⚠ Server nicht erreichbar · ▶ Testlied/);
    // der Song bleibt auf der Bühne stehen
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    const icon = await page.locator("link[data-ss-icon]").getAttribute("href");
    expect(decodeURIComponent(icon ?? "")).toContain("#ef4444");

    down = false;
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await expect(badge).toHaveCount(0, { timeout: 15_000 });
    await expect(page).toHaveTitle("▶ Testlied – Hauptkünstler · Sonic Stage");
  });

  test("eine Abfrage ohne Antwort (WLAN-Abriss) hält den Bildschirm nicht an: der nächste Song kommt trotzdem", async ({
    page,
  }) => {
    await page.clock.install();
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    let stumm = false;
    let name = "Testlied";
    await page.route("**/api/now-playing", (route) => {
      if (stumm) return void (stumm = false); // diese eine Anfrage bleibt für immer offen
      return route.fulfill({
        json: { state: "playing", progressMs: 20_000, fetchedAt: Date.now(), track: { ...track, id: name, name }, user: "Test" },
      });
    });
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");

    stumm = true;
    name = "Danach";
    const offen = page.waitForRequest("**/api/now-playing");
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await page.clock.runFor(100);
    await offen;
    // Frist abgelaufen (lib/net/holen.ts), neuer Versuch nach 5 s
    await page.clock.fastForward(31_000);
    await page.clock.fastForward(6_000);
    await expect(page.getByTestId("now-playing")).toContainText("Danach");
  });

  test("neue Fassung veröffentlicht: die Seite lädt sich in einer langen Pause selbst neu, aber nur einmal", async ({ page }) => {
    await page.clock.install();
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    let spielt = true;
    let geladen = 0;
    /** Abfragen seit dem letzten Laden: läuft die Seite schon? */
    let abfragen = 0;
    page.on("domcontentloaded", () => {
      geladen++;
      abfragen = 0;
    });
    await page.route("**/api/now-playing", (route) => {
      abfragen++;
      return route.fulfill({
        headers: { "x-ss-version": "neuer-commit" },
        json: spielt
          ? { state: "playing", progressMs: 20_000, fetchedAt: Date.now(), track, user: "Test" }
          : { state: "idle", user: "Test" },
      });
    });
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    expect(geladen).toBe(1);

    // solange Musik läuft: nichts
    await page.clock.fastForward(20 * 60_000);
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    expect(geladen).toBe(1);

    // Musik aus, zehn Minuten Ruhe: neu laden
    spielt = false;
    await page.clock.fastForward(5_000);
    await expect(page.getByTestId("now-playing")).toHaveCount(0);
    await page.clock.fastForward(11 * 60_000);
    await expect.poll(() => geladen).toBe(2);

    // der Server nennt weiter dieselbe Fassung: keine Schleife
    await expect.poll(() => abfragen).toBeGreaterThan(0);
    await page.clock.fastForward(11 * 60_000);
    await page.clock.fastForward(60_000);
    expect(geladen).toBe(2);
  });

  test("kaputte Antwort der Lyrics-Route: als ungültig erkannt, Kurzdiagnose zeigt Fehler zuerst", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({ json: { state: "playing", progressMs: 20_000, fetchedAt: Date.now(), track, user: "Test" } }),
    );
    await page.route("**/api/lyrics?*", (route) => route.fulfill({ json: { lyrics: { lines: "kaputt" }, attempts: [] } }));
    await page.goto("/?debug=1");
    const findings = page.getByTestId("debug-findings");
    await expect(findings).toContainText("Lyrics-Dienst: ungültige Antwort – lyrics.");
    await expect(page.getByTestId("debug-summary")).toHaveAttribute("data-level", "fehler");
    // Fehler stehen oben
    await expect(findings.locator("li").first()).toHaveAttribute("data-level", "fehler");
    await expect(findings).toContainText("Server-Cache: nur Arbeitsspeicher – in Produktion Upstash Redis");
  });

  test.describe("Service Worker", () => {
    test.use({ serviceWorkers: "allow" });

    test("ohne Netz: Einstellungen und Startseite kommen aus dem Offline-Speicher", async ({ page, context }) => {
      await page.goto("/einstellungen");
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      // einmal unter Kontrolle des Service Workers laden (er speichert die Seite)
      await page.reload();
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
      const online = await page.locator("main").innerText();

      await context.setOffline(true);
      await page.reload();
      await expect(page.locator("main")).toContainText(online.split("\n")[0]!.trim());

      await page.goto("/?demo=neonlicht");
      await expect(page.locator("body")).not.toContainText("ERR_INTERNET_DISCONNECTED");
      await context.setOffline(false);
    });
  });
});
