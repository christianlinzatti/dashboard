import { expect, test, type Page } from "@playwright/test";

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
    const b = r.request().postDataJSON() as { favorite: { kind: "artist" | "genre" | "event"; item: never; on: boolean } };
    puts.push(b);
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
  await page.route("**/api/following", (r) =>
    r.fulfill({ json: { artists: [{ id: "abcdefghij0123456789", name: "Bilderbuch", genres: ["austrian indie"] }] } }),
  );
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
  expect(puts.map((p) => [p.favorite?.kind, p.favorite?.on])).toEqual([["event", true]]);

  // Künstler hinzufügen
  await page.getByTestId("add-artist").fill("Voodoo Jürgens");
  await page.getByRole("button", { name: "Merken", exact: true }).click();
  await expect(page.getByTestId("favorites")).toContainText("★ Voodoo Jürgens");
});

test("Künstlerprofil: Konzerte, populäre Songs, Releases, Setlist-Zeitleiste, folgen", async ({ page }) => {
  const puts = await mockApis(page);
  await page.route("**/api/artist?**", (r) =>
    r.fulfill({
      json: {
        artist: { id: "0123456789abcdefghij", name: "Wanda", genres: ["austropop"] },
        topTracks: [{ title: "Bologna", album: "Amore" }, { title: "Columbo" }],
        topSource: "spotify",
        releases: [
          { title: "Ganz neu", kind: "single", date: "2099-01-01" },
          { title: "Amore", kind: "album", date: "2014-10-03" },
        ],
        setlists: [
          { date: "2026-11-20", city: "Wien", venue: "Stadthalle", songs: ["Bologna", "Columbo"] },
          { date: "2025-07-02", city: "Graz", songs: ["Bologna"] },
        ],
        issues: [],
      },
    }),
  );
  await page.goto("/kuenstler?name=Wanda");
  await expect(page.getByTestId("artist-name")).toHaveText("Wanda");
  await expect(page.getByTestId("artist-concerts")).toContainText("Graz Arena");
  await expect(page.getByTestId("artist-top")).toContainText("Bologna");
  await expect(page.getByTestId("artist-releases")).toContainText("Ganz neu");
  await expect(page.getByTestId("artist-setlists")).toContainText("2026");
  await expect(page.getByTestId("artist-setlists")).toContainText("2025");
  await expect(page.getByTestId("artist-setlists")).toContainText("Oft gespielt: Bologna (2×)");
  // Wanda ist schon Favorit (ohne ID) – Stern aktiv
  await expect(page.getByTestId("fav-artist")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("fav-artist").click();
  await expect(page.getByTestId("fav-artist")).toHaveAttribute("aria-pressed", "false");
  expect(puts[0]?.favorite).toMatchObject({ kind: "artist", on: false });
});

test("Neue APIs nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/artist?name=Wanda")).status()).toBe(401);
  expect((await request.get("/api/following")).status()).toBe(401);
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
