import { expect, test } from "@playwright/test";

test("Live: „Neu für dich“ am Songende – Künstler von /api/neu-fuer-dich, folgen, Profil-Link", async ({ page }) => {
  // Die Karte steht nur gut acht Sekunden im Song. Hält der Aufbau der 3D-Bühne die Seite länger an (CI, 1920×1200),
  // läuft der Song darüber hinaus und sie verschwindet mitten in der Prüfung – hier zählt nur die Karte, also ohne 3D-Bild.
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith("webgl") ? null : Reflect.apply(orig, this, [type, ...args]);
    } as typeof orig;
  });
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
            genres: ["French House"],
            deezerUrl: "https://www.deezer.com/artist/6404",
          },
          { name: "Cassius", fans: 120_000 },
        ],
      },
    });
  });
  const actions: unknown[] = [];
  await page.route("**/api/neu-fuer-dich", (r) => {
    const b = r.request().postDataJSON() as { action: string };
    actions.push(b);
    return r.fulfill({ json: b.action === "anhoeren" ? { ok: true, title: "D.A.N.C.E." } : { ok: true } });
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
  await expect(card).toContainText("French House · 822 Tsd. Fans");
  await expect(card.getByTestId("discover-credit")).toContainText("Deezer");
  await expect(card.getByTestId("discover-profile").first()).toHaveAttribute(
    "href",
    "/kuenstler?name=Justice&id=1gR0gsQYfi6joyO1dlp76N",
  );
  // nur mit Spotify-ID ein Folgen-Knopf
  const follow = card.getByTestId("discover-follow");
  await expect(follow).toHaveCount(1);
  // kleiner Knopf, große Tippfläche (components/ui/buehne.ts): auch knapp daneben trifft
  const daneben = await follow.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const trifft = (y: number) => el.contains(document.elementFromPoint(r.x + r.width / 2, y));
    return [trifft(r.top - 6), trifft(r.bottom + 6), trifft(r.bottom + 14)];
  });
  expect(daneben).toEqual([true, true, false]);
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  expect(followed).toEqual({ artistId: "1gR0gsQYfi6joyO1dlp76N", follow: true });
  await expect.poll(() => actions).toContainEqual({ action: "gefolgt", name: "Justice", spotifyId: "1gR0gsQYfi6joyO1dlp76N" });

  // bekanntesten Song in die Warteschlange
  await card.getByTestId("discover-queue").click();
  await expect(card.getByTestId("discover-note")).toContainText("D.A.N.C.E.");
  expect(actions).toContainEqual({ action: "anhoeren", name: "Justice", spotifyId: "1gR0gsQYfi6joyO1dlp76N" });

  // kein Interesse: Cassius verschwindet sofort
  await card.getByRole("button", { name: "Cassius: kein Interesse" }).click();
  await expect(card.getByTestId("discover-artist")).toHaveCount(1);
  expect(actions).toContainEqual({ action: "ausblenden", name: "Cassius" });
});

test("„Neu für dich“-API nur mit Anmeldung", async ({ request }) => {
  const r = await request.get("/api/neu-fuer-dich?isrc=GBDUW0000059&names=Daft%20Punk");
  expect(r.status()).toBe(401);
});

test("Live: „Neu für dich“ in den Einstellungen abgeschaltet – keine Abfrage, keine Karte", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ discover: false })));
  const track = {
    id: "0VjIjW4GlUZAMYd2vXMi3d",
    type: "track",
    name: "Ohne Tipps",
    duration_ms: 200_040,
    explicit: false,
    external_ids: { isrc: "GBDUW0000059" },
    artists: [{ id: "4tZwfgrHOc3mvqYlEYSvVi", name: "Daft Punk" }],
    album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  };
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "playing", progressMs: 188_000, fetchedAt: 0, track, user: "T" } }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  let asked = false;
  await page.route("**/api/neu-fuer-dich?*", (r) => {
    asked = true;
    return r.fulfill({ json: { artists: [{ name: "Justice" }] } });
  });
  await page.goto("/");
  await expect(page.getByTestId("lyrics-none")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("discover-card")).toHaveCount(0);
  expect(asked).toBe(false);
});
