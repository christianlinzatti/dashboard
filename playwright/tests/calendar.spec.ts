import { expect, test, type Page } from "@playwright/test";
import { collectErrors } from "./helpers";

const area = { name: "Wien", lat: 48.2082, lon: 16.3738, radiusKm: 200, custom: false };
const concert = (artistName: string, date: string, city: string, lat: number, lon: number, distanceKm: number) => ({
  artistId: "0123456789abcdefghij",
  artistName,
  date,
  time: "20:00",
  venue: `${city} Arena`,
  city,
  lat,
  lon,
  distanceKm,
  ticketUrl: "https://tickets.example/x",
  providers: ["ticketmaster"],
});

async function mockApis(page: Page) {
  type Fav = { artists: Array<{ id?: string; name: string }>; genres: string[]; events: Array<Record<string, unknown>> };
  let favorites: Fav = { artists: [{ name: "Wanda" }], genres: ["indie"], events: [] };
  const puts: Array<{ favorite?: { kind: string; on: boolean } }> = [];
  await page.route("**/api/prefs", async (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { area, favorites } });
    const b = r.request().postDataJSON() as {
      favorite: { kind: "artist" | "genre" | "event"; item: never; on: boolean };
      calendarFeed?: string;
    };
    puts.push(b);
    if (b.calendarFeed)
      return r.fulfill({ json: { area, favorites, calendarToken: b.calendarFeed === "aus" ? null : "t".repeat(32) } });
    const f = b.favorite;
    const list = f.kind === "artist" ? "artists" : f.kind === "genre" ? "genres" : "events";
    const same = (x: unknown) =>
      f.kind === "artist"
        ? (x as { name: string }).name.toLowerCase() === (f.item as { name: string }).name.toLowerCase()
        : JSON.stringify(x) === JSON.stringify(f.item);
    favorites = {
      ...favorites,
      [list]: f.on ? [...favorites[list], f.item] : (favorites[list] as unknown[]).filter((x) => !same(x)),
    };
    return r.fulfill({ json: { area, favorites } });
  });
  // Server-Kalender: erst ein Zwischenstand (Zeitbudget), dann komplett – die Seite fragt selbst nach
  const calendarCalls: string[] = [];
  await page.route("**/api/calendar?**", (r) => {
    calendarCalls.push(r.request().url());
    const first = calendarCalls.length === 1;
    const wanda = favorites.artists.some((a) => a.name === "Wanda");
    return r.fulfill({
      json: {
        concerts: [
          ...(wanda
            ? [
                concert("Wanda", "2099-12-19", "Graz", 47.07, 15.44, 145),
                concert("Wanda", "2100-01-10", "Berlin", 52.52, 13.4, 524),
              ]
            : []),
          ...(first ? [] : [concert("Bilderbuch", "2099-12-05", "Wien", 48.2, 16.37, 1)]),
        ],
        artists: [
          ...favorites.artists.map((a) => ({ ...a, genres: [], source: "favorit" })),
          { id: "abcdefghij0123456789", name: "Bilderbuch", genres: ["austrian indie"], source: "gefolgt" },
        ],
        done: first ? 1 : 2,
        total: 2,
        failed: 0,
        complete: !first,
      },
    });
  });
  await page.route("**/api/concerts?**", (r) => {
    const names = new URL(r.request().url()).searchParams.get("names") ?? "";
    return r.fulfill({
      json: {
        concerts: [
          ...(names.includes("Wanda")
            ? [
                concert("Wanda", "2099-12-19", "Graz", 47.07, 15.44, 145),
                concert("Wanda", "2100-01-10", "Berlin", 52.52, 13.4, 524),
              ]
            : []),
          ...(names.includes("Bilderbuch") ? [concert("Bilderbuch", "2099-12-05", "Wien", 48.2, 16.37, 1)] : []),
        ],
        setlists: {},
        providers: ["ticketmaster"],
        area: { name: "Wien", radiusKm: 200 },
        sources: [],
      },
    });
  });
  return puts;
}

test("Konzertkalender: Monate, Karte, Filter und Konzert merken", async ({ page }) => {
  const puts = await mockApis(page);
  await page.goto("/konzerte");
  const items = page.getByTestId("calendar-item");
  // erst der Zwischenstand, dann (nachgefragt) alle drei
  await expect(items).toHaveCount(3);
  await expect(page.getByTestId("calendar-list")).toContainText("Dezember 2099");
  await expect(page.getByTestId("calendar-list")).toContainText("Jänner 2100");
  await expect(page.getByTestId("map-point")).toHaveCount(3);

  await page.getByTestId("view-naehe").click();
  await expect(items).toHaveCount(2); // Berlin liegt außerhalb von 200 km

  await page.getByTestId("view-alle").click();
  // Genre-Filter: „indie“ passt zu Bilderbuch (austrian indie), nicht zu Wanda
  await page.getByRole("button", { name: "indie", exact: true }).click();
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText("Bilderbuch");
  await page.getByRole("button", { name: "Genre: indie ×" }).click();

  // Punkt auf der Karte wählt den Termin
  await page.getByRole("button", { name: /Wanda, Graz/ }).click();
  await expect(items.filter({ hasText: "Graz" })).toHaveClass(/ring-2/);

  await items.filter({ hasText: "Graz" }).getByTestId("fav-event").click();
  await expect(items.filter({ hasText: "Graz" }).getByTestId("fav-event")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("view-gemerkt").click();
  await expect(items).toHaveCount(1);
  await expect.poll(() => puts.map((p) => [p.favorite?.kind, p.favorite?.on])).toEqual([["event", true]]);

  // Kalender-Abo: Link erzeugen, anzeigen, wieder ausschalten
  await page.getByTestId("feed-on").click();
  await expect(page.getByTestId("feed-url")).toHaveText(/\/api\/kalender\/t{32}\.ics$/);
  await expect(page.getByTestId("feed-subscribe")).toHaveAttribute("href", /^webcal:/);
  await page.getByTestId("feed-off").click();
  await expect(page.getByTestId("feed-on")).toBeVisible();

  // Künstler hinzufügen
  await page.getByTestId("add-artist").fill("Voodoo Jürgens");
  await page.getByRole("button", { name: "Merken", exact: true }).click();
  await expect(page.getByTestId("favorites")).toContainText("★ Voodoo Jürgens");
});

test("Konzertseite: ähnlich wie deine Lieblingskünstler, mit nächstem Konzert und „+ Kalender“", async ({ page }) => {
  const puts = await mockApis(page);
  await page.route("**/api/neu-fuer-dich/aehnlich", (r) =>
    r.fulfill({
      json: {
        seeds: ["Wanda", "Bilderbuch"],
        artists: [
          {
            name: "Voodoo Jürgens",
            spotifyId: "1234567890abcdefghij",
            genres: ["austropop"],
            fans: 52_000,
            because: ["Wanda", "Bilderbuch"],
          },
          { name: "Ankathie Koi", because: ["Bilderbuch"] },
        ],
      },
    }),
  );
  let asked = "";
  await page.route("**/api/concerts?**", (r) => {
    const names = new URL(r.request().url()).searchParams.get("names") ?? "";
    if (!names.includes("Voodoo")) return r.fallback();
    asked = names;
    return r.fulfill({
      json: {
        concerts: [{ ...concert("Voodoo Jürgens", "2099-11-02", "Linz", 48.3, 14.29, 160), artistId: "1234567890abcdefghij" }],
        setlists: {},
        providers: ["ticketmaster"],
        area: { name: "Wien", radiusKm: 200 },
        sources: [],
      },
    });
  });
  await page.goto("/konzerte");
  const section = page.getByTestId("similar");
  await expect(section).toContainText("Klingt wie Wanda, Bilderbuch");
  const items = section.getByTestId("similar-item");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("austropop · 52 Tsd. Fans · ähnlich wie Wanda, Bilderbuch");
  await expect(items.first().getByTestId("similar-concert")).toContainText("Linz · 160 km");
  expect(asked).toContain("Ankathie Koi");
  await expect(items.nth(1).getByTestId("similar-concert")).toHaveCount(0);
  await items.first().getByTestId("similar-calendar").click();
  await expect(items.first().getByTestId("similar-calendar")).toHaveText("★ Im Kalender");
  await expect.poll(() => puts.some((p) => p.favorite?.kind === "artist" && p.favorite.on)).toBe(true);
  await expect(items.first().getByRole("link", { name: "Voodoo Jürgens" })).toHaveAttribute(
    "href",
    "/kuenstler?name=Voodoo+J%C3%BCrgens&id=1234567890abcdefghij",
  );
});

test("Künstlerprofil: Konzerte, populäre Songs, Releases, Setlist-Zeitleiste, folgen", async ({ page }) => {
  const puts = await mockApis(page);
  await page.route("**/api/artist?**", (r) =>
    r.fulfill({
      json: {
        artist: { id: "0123456789abcdefghij", name: "Wanda", genres: ["austropop"] },
        topTracks: [{ title: "Bologna", album: "Amore", uri: "spotify:track:0123456789abcdefghij" }, { title: "Columbo" }],
        following: false,
        topSource: "spotify",
        releases: [
          { title: "Ganz neu", kind: "single", date: "2099-01-01" },
          { title: "Amore", kind: "album", date: "2014-10-03" },
        ],
        setlists: [
          { date: "2026-11-20", city: "Wien", venue: "Stadthalle", tour: "Amore-Tour", songs: ["Bologna", "Columbo"] },
          { date: "2026-11-18", city: "Linz", tour: "Amore-Tour", songs: ["Bologna", "Lieber Gott"] },
          { date: "2025-07-02", city: "Graz", songs: ["Bologna"] },
        ],
        issues: [],
      },
    }),
  );
  const spotifyCalls: Array<{ url: string; body: unknown }> = [];
  for (const path of ["**/api/player/track", "**/api/player/queue", "**/api/follow"])
    await page.route(path, (r) => {
      spotifyCalls.push({ url: new URL(r.request().url()).pathname, body: r.request().postDataJSON() });
      return r.fulfill({ json: { ok: true } });
    });
  await page.clock.setFixedTime(new Date("2026-11-30T12:00:00"));
  await page.goto("/kuenstler?name=Wanda");
  await expect(page.getByTestId("artist-name")).toHaveText("Wanda");
  await expect(page.getByTestId("artist-concerts")).toContainText("Graz Arena");
  await expect(page.getByTestId("artist-top")).toContainText("Bologna");
  await expect(page.getByTestId("artist-releases")).toContainText("Ganz neu");
  await expect(page.getByTestId("artist-setlists")).toContainText("2026");
  await expect(page.getByTestId("artist-setlists")).toContainText("2025");
  await expect(page.getByTestId("artist-setlists")).toContainText("Oft gespielt: Bologna (3×)");
  // erwartete Setlist aus den beiden Konzerten der aktuellen Tour
  await expect(page.getByTestId("artist-expected")).toContainText("der „Amore-Tour“");
  await expect(page.getByTestId("artist-expected")).toContainText("jedes Mal");
  // abspielen, Warteschlange, folgen
  await page.getByTestId("play-track").click();
  await expect(page.getByTestId("artist-notice")).toHaveText("„Bologna“ läuft.");
  await page.getByTestId("queue-track").click();
  await page.getByTestId("follow-artist").click();
  await expect(page.getByTestId("follow-artist")).toHaveText("Folgst du ✓");
  expect(spotifyCalls).toEqual([
    { url: "/api/player/track", body: { uri: "spotify:track:0123456789abcdefghij" } },
    { url: "/api/player/queue", body: { uri: "spotify:track:0123456789abcdefghij" } },
    { url: "/api/follow", body: { artistId: "0123456789abcdefghij", follow: true } },
  ]);
  // Wanda ist schon Favorit (ohne ID) – Stern aktiv
  await expect(page.getByTestId("fav-artist")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("fav-artist").click();
  await expect(page.getByTestId("fav-artist")).toHaveAttribute("aria-pressed", "false");
  // der Stern zeigt den neuen Stand sofort, die Anfrage kommt kurz danach an
  await expect.poll(() => puts[0]?.favorite).toMatchObject({ kind: "artist", on: false });
});

test("Lieblingskünstler-Moment am Songanfang", async ({ page }) => {
  // Demo ohne Anmeldung: Favoriten aus der Kopie im Browser, keine Anfrage ans Konto
  await page.addInitScript(() =>
    localStorage.setItem("ss_favoriten", JSON.stringify({ artists: [{ name: "Mira Sol" }], genres: [], events: [] })),
  );
  const errors = collectErrors(page);
  const prefs: string[] = [];
  page.on("request", (r) => r.url().includes("/api/prefs") && prefs.push(r.url()));
  await page.goto("/?demo=neonlicht&t=3000&qualitaet=niedrig");
  await expect(page.getByTestId("favorite-moment")).toHaveAttribute("data-visible", "true");
  await expect(page.getByTestId("favorite-moment")).toContainText("★ Lieblingskünstler · Mira Sol");
  expect(prefs).toEqual([]);
  expect(errors).toEqual([]);
});

test("Push, Kalender-Abo und geplanter Lauf: geschützt", async ({ request }) => {
  const push = await (await request.get("/api/push")).json();
  expect(push).toEqual({ enabled: false, publicKey: null, devices: 0 }); // ohne VAPID-Schlüssel aus
  expect((await request.post("/api/push", { data: {} })).status()).toBe(401);
  expect((await request.post("/api/push/test")).status()).toBe(401);
  expect((await request.get(`/api/kalender/${"x".repeat(32)}.ics`)).status()).toBe(404);
  expect((await request.get("/api/kalender/..%2F..%2Fetc.ics")).status()).toBe(404);
  // ohne CRON_SECRET kein Lauf
  expect((await request.get("/api/cron/konzerte")).status()).toBe(503);
});

test("Einstellungen: Push ohne Server-Einrichtung erklärt, was fehlt", async ({ page }) => {
  await page.route("**/api/prefs", (r) => r.fulfill({ json: { area } }));
  await page.goto("/einstellungen");
  await expect(page.getByTestId("push-state")).toContainText("Auf dem Server nicht eingerichtet");
});

test("Neue APIs nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/artist?name=Wanda")).status()).toBe(401);
  expect((await request.get("/api/neu-fuer-dich/aehnlich")).status()).toBe(401);
  expect((await request.get("/api/calendar")).status()).toBe(401);
});

test("Einstellungen: Fakten-Ticker-Kategorien und Bühne nach Tageszeit", async ({ page }) => {
  await page.route("**/api/prefs", (r) => r.fulfill({ json: { area } }));
  await page.goto("/einstellungen");
  const samples = page.getByTestId("ticker-samples");
  await expect(samples).toHaveAttribute("aria-pressed", "true");
  await samples.click();
  await expect(samples).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("daytime-toggle")).toBeChecked();
  await page.getByTestId("daytime-toggle").uncheck();
  await page.reload();
  await expect(page.getByTestId("ticker-samples")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("daytime-toggle")).not.toBeChecked();
});
