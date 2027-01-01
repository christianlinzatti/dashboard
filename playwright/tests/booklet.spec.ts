import { expect, test } from "@playwright/test";
import { debugContext } from "./helpers";

test("Live: Booklet-Fotos kommen nach den Band-Infos und stehen im Intro auf der LED-Wand", async ({ page }) => {
  const track = {
    id: "0VjIjW4GlUZAMYd2vXMi3c",
    type: "track",
    name: "Heftlied",
    duration_ms: 240_000,
    explicit: false,
    external_ids: { isrc: "USUG11904207" },
    artists: [{ id: "1Xyo4u8uXC1ZmMpatF05PJ", name: "Band" }],
    album: { name: "Das Album (Deluxe)", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  };
  // zweiter Platz im Wechsel (der erste gehört dem Logo), angehalten: die Stelle bleibt stehen
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "paused", progressMs: 14_000, fetchedAt: 0, track, user: "T" } }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  await page.route("**/api/info?*", (r) =>
    r.fulfill({ json: { info: { artists: {}, photos: [] }, complete: true, issues: [] } }),
  );
  let asked: URL | undefined;
  await page.route("**/api/booklet?*", (r) => {
    asked = new URL(r.request().url());
    const url = "https://coverartarchive.org/release/c7b3585b-43d7-46d6-9d60-aeb74983043a/1-1200.jpg";
    return r.fulfill({ json: { bilder: [{ url, ausschnitt: { x: 0, y: 0.1, b: 1, h: 0.44 } }] } });
  });
  let geladen = "";
  await page.route("**/_next/image?*coverartarchive*", (r) => {
    geladen = new URL(r.request().url()).searchParams.get("url") ?? "";
    return r.fulfill({ path: "public/demo/mira-sol.svg", contentType: "image/svg+xml" });
  });
  await page.goto("/?debug=1&buehne=festival&qualitaet=niedrig");
  const booklet = async () => (await debugContext<{ song?: { booklet?: unknown[] } }>(page).catch(() => null))?.song?.booklet;
  // beim Aufbau der Bühne steht die Seite auf langsamen Rechnern viele Sekunden (CI bei 1920×1200)
  await expect.poll(async () => (await booklet())?.length, { timeout: 60_000 }).toBe(1);
  expect(asked?.searchParams.get("artist")).toBe("Band");
  expect(asked?.searchParams.get("album")).toBe("Das Album (Deluxe)");
  await expect(page.getByText("Bild: Booklet „Das Album (Deluxe)“ · Cover Art Archive")).toBeAttached({ timeout: 20_000 });
  // das Bild kommt über die eigene Adresse, nicht direkt vom Archiv
  await expect.poll(() => geladen, { timeout: 20_000 }).toContain("https://coverartarchive.org/release/");
});

test("Kommt ein Booklet-Foto nicht an, verschwindet nur der Platz dafür", async ({ page }) => {
  let gefragt = 0;
  await page.route("**/demo/{mira-sol,kai-vento}.svg*", (r) => {
    gefragt++;
    return r.fulfill({ status: 404 });
  });
  await page.goto("/?demo=abendrot&booklet=1&buehne=festival&t=75000&debug=1");
  await expect(page.locator("body[data-stage-ready]")).toBeAttached({ timeout: 30_000 });
  await expect.poll(() => gefragt).toBeGreaterThan(0);
  await expect(page.locator("canvas").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Abendrot" })).toBeVisible();
});

test("Booklet-API nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/booklet?artist=Falco&album=Falco%203")).status()).toBe(401);
});
