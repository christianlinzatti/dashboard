import { expect, test, type Page, type Route } from "@playwright/test";
import { collectErrors } from "./helpers";

const RADAR = {
  id: "deezer:playlist:1282495565",
  name: "Radar Weekly",
  owner: "Laeti - Deezer Pop Editor",
  tracks: 75,
  readable: true,
  editorial: true,
};
const DISCOVER = { id: "spotify:playlist:37i9dQZEVXcJZyENOWUFo7", name: "Discover Weekly", readable: false };
const MINE = {
  id: "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa1",
  name: "Sommer 2026",
  owner: "Ich",
  tracks: 12,
  readable: true,
};

/** Playlist-Routen mit Speicher im Test: GET/POST /api/playlists, Auswahl, Songs, Abspielen */
async function mockPlaylists(page: Page, start: unknown[]) {
  let saved = [...start] as { id: string; name?: string }[];
  const posts: unknown[] = [];
  const plays: unknown[] = [];
  await page.route("**/api/playlists", async (r: Route) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { saved } });
    const b = r.request().postDataJSON() as { action: string; playlist?: { id: string }; id?: string; url?: string };
    posts.push(b);
    if (b.action === "merken" && b.playlist) saved = [...saved, b.playlist];
    if (b.action === "entfernen") saved = saved.filter((p) => p.id !== b.id);
    if (b.action === "link") saved = [...saved, { ...DISCOVER, name: "Mein Mix der Woche" }];
    return r.fulfill({ json: { saved } });
  });
  await page.route("**/api/playlists/auswahl*", (r) =>
    r.fulfill({ json: { library: [MINE], needsLogin: false, deezer: [RADAR] } }),
  );
  await page.route("**/api/playlists/titel*", (r) => {
    const id = new URL(r.request().url()).searchParams.get("id");
    return r.fulfill({
      json:
        id === RADAR.id
          ? {
              readable: true,
              tracks: [
                { title: "The Night's Coming (feat. Djo)", artist: "Justice", isrc: "FR6P12602520", durationMs: 258000 },
                { title: "On Me", artist: "USHER", isrc: "QZQAY2668071", durationMs: 236000 },
              ],
            }
          : { readable: false, tracks: [] },
    });
  });
  await page.route("**/api/playlists/abspielen", (r) => {
    const b = r.request().postDataJSON() as { queue?: boolean; id?: string };
    plays.push(b);
    if (b.id === DISCOVER.id)
      return r.fulfill({ status: 404, json: { error: "Kein aktives Spotify-Gerät – starte Spotify kurz auf einem Gerät." } });
    return r.fulfill({
      json: { ok: true, detail: b.queue ? "Hängt an der Warteschlange." : "20 Songs von Deezer bei Spotify gefunden, 5 nicht." },
    });
  });
  return { posts, plays };
}

test("Playlists: abspielen, Songs anhängen, aus Bibliothek und per Link merken", async ({ page }) => {
  const errors = collectErrors(page);
  const { posts, plays } = await mockPlaylists(page, [RADAR, DISCOVER]);
  await page.goto("/playlists");
  const items = page.getByTestId("playlist-item");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("Deezer-Redaktion · 75 Songs");
  await expect(page.getByTestId("playlists-saved")).toContainText("„Spiel meine Playlist Radar Weekly“");

  // Deezer-Playlist abspielen: der Server sucht die Songs bei Spotify
  await items.first().getByTestId("playlist-play").click();
  await expect(page.getByTestId("playlists-message")).toHaveText(
    "„Radar Weekly“: 20 Songs von Deezer bei Spotify gefunden, 5 nicht.",
  );
  expect(plays[0]).toEqual({ id: RADAR.id });

  // Songs aufklappen, einen an die Warteschlange
  await items.first().getByTestId("playlist-open").click();
  await expect(page.getByTestId("playlist-track")).toHaveCount(2);
  await page.getByTestId("playlist-track-queue").first().click();
  await expect(page.getByTestId("playlists-message")).toHaveText("The Night's Coming (feat. Djo): Hängt an der Warteschlange.");
  expect(plays[1]).toEqual({
    track: { title: "The Night's Coming (feat. Djo)", artist: "Justice", isrc: "FR6P12602520" },
    queue: true,
  });

  // Spotify-eigene Playlist: Songs gesperrt, abspielen meldet das fehlende Gerät
  await items.nth(1).getByTestId("playlist-open").click();
  await expect(page.getByTestId("playlist-unreadable")).toContainText("abspielen geht trotzdem");
  await items.nth(1).getByTestId("playlist-play").click();
  await expect(page.getByTestId("playlists-message")).toHaveText(/Kein aktives Spotify-Gerät/);

  // aus der Bibliothek merken; die Deezer-Vorschläge kennen die schon gemerkte
  const lib = page.getByTestId("playlist-library");
  await expect(lib).toContainText("Sommer 2026");
  await lib.getByRole("button", { name: "+ Merken" }).click();
  await expect(lib.getByRole("button", { name: "✓ Gemerkt" })).toBeVisible();
  await expect(items).toHaveCount(3);
  await expect(page.getByTestId("playlist-deezer").getByRole("button")).toHaveText("✓ Gemerkt");

  // per Link mit eigenem Namen
  await page.getByTestId("playlist-link").fill("https://open.spotify.com/playlist/37i9dQZEVXcJZyENOWUFo7?si=x");
  await page.getByTestId("playlist-link-name").fill("Mein Mix der Woche");
  await page.getByTestId("playlist-link-add").click();
  await expect(page.getByTestId("playlists-message")).toHaveText("Playlist gemerkt.");
  expect(posts.at(-1)).toEqual({
    action: "link",
    url: "https://open.spotify.com/playlist/37i9dQZEVXcJZyENOWUFo7?si=x",
    name: "Mein Mix der Woche",
  });
  await expect(page.getByTestId("playlist-link")).toHaveValue("");

  // entfernen
  await items.first().getByTestId("playlist-remove").click();
  await expect(page.getByTestId("playlists-message")).toHaveText("„Radar Weekly“ entfernt.");
  // erwartete Fehlerantwort (404 ohne Gerät) zählt nicht
  expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
});

test("Startbildschirm: gemerkte Playlists als Kacheln, ein Tipp spielt", async ({ page }) => {
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "idle", user: "Test" } }));
  const { plays } = await mockPlaylists(page, [
    RADAR,
    DISCOVER,
    MINE,
    { ...MINE, id: "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa2", name: "Fünfte?" },
    { ...MINE, id: "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa3", name: "Sechste" },
  ]);
  await page.goto("/");
  const tiles = page.getByTestId("playlist-tile");
  await expect(tiles).toHaveCount(4);
  await expect(tiles.first()).toContainText("Radar Weekly");
  await tiles.first().dispatchEvent("click"); // der Startbildschirm driftet (Burn-in-Schutz)
  await expect(page.getByTestId("playlist-tiles-message")).toContainText("„Radar Weekly“: 20 Songs");
  expect(plays).toEqual([{ id: RADAR.id }]);
  await expect(page.getByTestId("playlists-link")).toHaveAttribute("href", "/playlists");
});

test("Playlist-APIs nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/playlists")).status()).toBe(401);
  expect((await request.get("/api/playlists/auswahl")).status()).toBe(401);
  expect((await request.get("/api/playlists/titel?id=deezer:playlist:1")).status()).toBe(401);
  expect((await request.post("/api/playlists/abspielen", { data: { id: "deezer:playlist:1" } })).status()).toBe(401);
  expect((await request.post("/api/playlists", { data: { action: "entfernen", id: "deezer:playlist:1" } })).status()).toBe(401);
  // kaputte Eingaben scheitern schon vor der Anmeldung
  expect((await request.get("/api/playlists/titel?id=spotify:album:1")).status()).toBe(400);
});
