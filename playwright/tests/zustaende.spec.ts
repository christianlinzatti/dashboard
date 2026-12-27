import { expect, test, type Page, type Route } from "@playwright/test";

/** Route, die sich im Test umschalten lässt: weg (keine Verbindung), ein Statuscode oder eine Antwort */
async function schalter(page: Page, url: string | RegExp, json: unknown) {
  const s: { stand: "ok" | "weg" | "haengt" | number } = { stand: "weg" };
  const offen: Route[] = [];
  await page.route(url, (r) => {
    if (s.stand === "ok") return r.fulfill({ json });
    if (s.stand === "weg") return r.abort("connectionrefused");
    if (s.stand === "haengt") return void offen.push(r);
    return r.fulfill({ status: s.stand, json: {} });
  });
  return s;
}
const area = { name: "Wien", lat: 48.2082, lon: 16.3738, radiusKm: 200, custom: false };
const erneut = (page: Page) => page.getByRole("button", { name: "Erneut versuchen" });
const fehler = (page: Page) => page.getByTestId("zustand-fehler");

test("Unbekannte Adresse: deutsche Seite mit Wegen zurück (404)", async ({ page }) => {
  const res = await page.goto("/gibt-es-nicht");
  expect(res?.status()).toBe(404);
  await expect(page.getByTestId("seite-nicht-gefunden")).toContainText("Diese Seite gibt es nicht");
  await expect(page).toHaveTitle("Nicht gefunden – Sonic Stage");
  await page.getByRole("link", { name: "Einstellungen" }).click();
  await expect(page.getByTestId("settings")).toBeVisible();
});

test("Absturz einer Seite: Hinweis, lädt nach 30 s von selbst neu", async ({ page }) => {
  await page.clock.install();
  let kaputt = true;
  // ein Objekt statt eines Namens bringt das Rendern zum Absturz
  await page.route("**/api/prefs", (r) => r.fulfill({ json: { area: kaputt ? { ...area, name: { x: 1 } } : area } }));
  await page.goto("/einstellungen");
  await page.clock.runFor(1500);
  await expect(page.getByTestId("seite-fehler")).toContainText("Da ist etwas schiefgegangen");
  kaputt = false;
  await page.clock.runFor(31_000);
  await page.clock.resume();
  await expect(page.getByTestId("current-area")).toContainText("Wien");
});

test("Einstellungen: lädt, Serverfehler mit neuem Versuch", async ({ page }) => {
  const prefs = await schalter(page, "**/api/prefs", { area });
  // erscheint erst mit den Einstellungen und meldete sonst ohne Konto einen eigenen Fehler (401)
  await page.route("**/api/geschmack", (r) => r.fulfill({ json: { geschmack: {} } }));
  prefs.stand = "haengt";
  await page.goto("/einstellungen");
  await expect(page.getByTestId("zustand-laedt")).toBeVisible();
  prefs.stand = 502;
  await page.reload();
  await expect(fehler(page)).toContainText("Der Server hat gerade ein Problem (502).");
  // was nur dieses Gerät betrifft, geht trotzdem
  await expect(page.getByTestId("bildmodus-lyrics")).toBeVisible();
  prefs.stand = "ok";
  await erneut(page).click();
  await expect(page.getByTestId("current-area")).toContainText("Wien");
  await expect(page.getByTestId("geschmack-leer")).toBeVisible();
  await expect(fehler(page)).toHaveCount(0);
});

test("Playlists: Bibliothek und Suche melden Fehler, statt ewig zu laden", async ({ page }) => {
  const liste = await schalter(page, "**/api/playlists", { saved: [] });
  const auswahl = await schalter(page, "**/api/playlists/auswahl*", { library: [], needsLogin: false, deezer: [] });
  await page.goto("/playlists");
  await expect(fehler(page)).toContainText("Der Server ist gerade nicht erreichbar.");
  liste.stand = "ok";
  await erneut(page).click();
  // Seite steht, Auswahl gescheitert: Bibliothek und Deezer sagen es
  await expect(fehler(page)).toHaveCount(2);
  await expect(page.getByTestId("zustand-laedt")).toHaveCount(0);
  auswahl.stand = "ok";
  await erneut(page).first().click();
  await expect(fehler(page)).toHaveCount(0);
  await expect(page.getByText("Keine Playlists in deiner Bibliothek.")).toBeVisible();
  await page.getByTestId("playlist-search").fill("Xyzzy");
  await page.getByRole("button", { name: "Suchen" }).click();
  await expect(page.getByText("Nichts gefunden für „Xyzzy“")).toBeVisible();
});

test("Konzerte: Favoriten und Termine mit eigenem Fehler; leer erst, wenn wirklich nichts da ist", async ({ page }) => {
  const prefs = await schalter(page, "**/api/prefs", { area, favorites: { artists: [], genres: [], events: [] } });
  const kalender = await schalter(page, "**/api/calendar?**", {
    concerts: [],
    artists: [],
    done: 0,
    total: 0,
    failed: 0,
    complete: true,
  });
  await page.goto("/konzerte");
  await expect(fehler(page)).toContainText("Die Favoriten lassen sich nicht laden. Der Server ist gerade nicht erreichbar.");
  await expect(page.locator("body")).not.toContainText("Failed to fetch");
  prefs.stand = "ok";
  await erneut(page).click();
  await expect(fehler(page)).toContainText("Termine: Der Server ist gerade nicht erreichbar.");
  await expect(page.getByTestId("zustand-leer")).toHaveCount(0);
  kalender.stand = "ok";
  await erneut(page).click();
  await expect(page.getByTestId("calendar-list")).toContainText("Füge Lieblingskünstler hinzu");
  await expect(fehler(page)).toHaveCount(0);
});

test("Künstler: ohne Anmeldung Link zum Anmelden, sonst Fehler mit neuem Versuch", async ({ page }) => {
  await page.goto("/kuenstler?name=Wanda");
  await expect(page.getByTestId("artist-login")).toContainText("mit Spotify anmelden");
  await expect(fehler(page)).toHaveCount(0);
  await schalter(page, "**/api/artist?**", {});
  await page.reload();
  await expect(fehler(page).filter({ hasText: "Profil" })).toContainText("Der Server ist gerade nicht erreichbar.");
});

test("Fernbedienung ohne Server: sagt es, versucht es weiter und erholt sich", async ({ page }) => {
  await page.route("**/api/remote/stream**", (r) => r.abort());
  const remote = await schalter(page, /\/api\/remote\?/, { snapshot: null, role: "konto", remotes: { konto: 1, gast: 0 } });
  await page.goto("/fernbedienung");
  await expect(fehler(page)).toContainText("Keine Verbindung zum Bildschirm.");
  await expect(page.getByTestId("remote-connected")).toHaveCount(0);
  remote.stand = "ok";
  // ohne Antippen: die Abfrage alle 4 s
  await expect(page.getByTestId("remote-song")).toContainText("Gerade läuft nichts.", { timeout: 10_000 });
  await expect(fehler(page)).toHaveCount(0);
});

test("Offline: Leiste am unteren Rand; wieder online lädt die Seite von selbst nach", async ({ page, context }) => {
  const prefs = await schalter(page, "**/api/prefs", { area });
  await page.goto("/einstellungen");
  await expect(fehler(page)).toBeVisible();
  await expect(page.getByTestId("offline-hinweis")).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByTestId("offline-hinweis")).toHaveText("Kein Internet – dieses Gerät ist offline.");
  prefs.stand = "ok";
  await context.setOffline(false);
  await expect(page.getByTestId("offline-hinweis")).toHaveCount(0);
  await expect(page.getByTestId("current-area")).toContainText("Wien");
});

test("Foto: abgelaufen, gestört und wieder da", async ({ page }) => {
  const id = "AbCdEfGhIjKlMnOpQrStUv";
  await page.goto(`/foto/${id}`);
  await expect(page.getByTestId("foto-weg")).toContainText("24 Stunden");
  await expect(page.getByTestId("photo-download")).toHaveCount(0);

  let weg = true;
  const pixel = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  await page.route("**/api/photo/*", (r) => (weg ? r.abort() : r.fulfill({ contentType: "image/gif", body: pixel })));
  await page.reload();
  await expect(fehler(page)).toContainText("Der Server ist gerade nicht erreichbar.");
  weg = false;
  await erneut(page).click();
  await expect(page.getByTestId("photo-download")).toBeVisible();

  // verstümmelter Link bzw. abgelaufene Galerie
  expect((await page.goto("/foto/kurz"))?.status()).toBe(404);
  await expect(page.getByTestId("foto-weg")).toBeVisible();
  await page.goto(`/foto/abend/${id}`);
  await expect(page.getByTestId("foto-weg")).toBeVisible();
});

test.describe("Service Worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("ohne Netz: Seiten ohne gespeicherte Fassung zeigen die eigene Offline-Seite", async ({ page, context }) => {
    await page.goto("/einstellungen");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.goto("/kuenstler?name=Wanda");
    await expect(page.locator("main")).toContainText("Keine Verbindung");
    await context.setOffline(false);
  });
});
