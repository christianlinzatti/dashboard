import { expect, test } from "@playwright/test";

test("Live: „Neu für dich“ am Songende – Künstler von /api/neu-fuer-dich, folgen, Profil-Link", async ({ page }) => {
  const track = {
    id: "0VjIjW4GlUZAMYd2vXMi3c",
    type: "track",
    name: "Entdeckerlied",
    duration_ms: 200_040,
    explicit: false,
    external_ids: { isrc: "GBDUW0000059" },
    artists: [{ id: "4tZwfgrHOc3mvqYlEYSvVi", name: "Daft Punk" }],
    album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  };
  // 12 s vor Songende: ohne Konzerte steht die Karte im Konzertfenster
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "playing", progressMs: 188_000, fetchedAt: 0, track, user: "T" } }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  let asked: URL | undefined;
  await page.route("**/api/neu-fuer-dich?*", (r) => {
    asked = new URL(r.request().url());
    return r.fulfill({
      json: {
        artists: [
          {
            name: "Justice",
            spotifyId: "1gR0gsQYfi6joyO1dlp76N",
            fans: 821_923,
            deezerUrl: "https://www.deezer.com/artist/6404",
          },
          { name: "Cassius", fans: 120_000 },
        ],
      },
    });
  });
  let followed: unknown;
  await page.route("**/api/follow", (r) => {
    followed = r.request().postDataJSON();
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/");

  const card = page.getByTestId("discover-card");
  await expect(card).toBeVisible({ timeout: 20_000 });
  expect(asked?.searchParams.get("isrc")).toBe("GBDUW0000059");
  await expect(card.getByTestId("discover-artist")).toHaveCount(2);
  await expect(card).toContainText("822 Tsd. Fans");
  await expect(card.getByTestId("discover-credit")).toContainText("Deezer");
  await expect(card.getByTestId("discover-profile").first()).toHaveAttribute(
    "href",
    "/kuenstler?name=Justice&id=1gR0gsQYfi6joyO1dlp76N",
  );
  // nur mit Spotify-ID ein Folgen-Knopf
  const follow = card.getByTestId("discover-follow");
  await expect(follow).toHaveCount(1);
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  expect(followed).toEqual({ artistId: "1gR0gsQYfi6joyO1dlp76N", follow: true });
});

test("„Neu für dich“-API nur mit Anmeldung", async ({ request }) => {
  const r = await request.get("/api/neu-fuer-dich?isrc=GBDUW0000059&names=Daft%20Punk");
  expect(r.status()).toBe(401);
});
