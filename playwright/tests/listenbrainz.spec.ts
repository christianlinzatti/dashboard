import { expect, test, type Page } from "@playwright/test";
import { collectErrors } from "./helpers";

/** Dein ListenBrainz-Konto: Der Browser fragt dort selbst (hier nachgestellt), der Name steht in den Einstellungen. */
const KONTO = "Testkonto";
const stunden = (h: number) => Math.floor(Date.now() / 1000 - h * 3600);
const feld = (name: string) => [{ artist_credit_name: name }];
const gehoert = (um: number, titel: string, kuenstler: string) => ({
  listened_at: um,
  track_metadata: { track_name: titel, artist_name: kuenstler, mbid_mapping: { artists: feld(kuenstler) } },
});

/** `langsamMs`: so lange braucht jede Antwort */
async function listenbrainz(page: Page, langsamMs = 0) {
  const gefragt: string[] = [];
  await page.route("https://api.listenbrainz.org/**", async (r) => {
    const { pathname } = new URL(r.request().url());
    gefragt.push(pathname);
    if (langsamMs) await new Promise((fertig) => setTimeout(fertig, langsamMs));
    const json = (body: unknown) => r.fulfill({ json: body, headers: { "access-control-allow-origin": "*" } });
    if (!pathname.includes(`/${KONTO}/`))
      return r.fulfill({ status: 404, json: { code: 404 }, headers: { "access-control-allow-origin": "*" } });
    if (pathname.endsWith("/listen-count")) return json({ payload: { count: 1234 } });
    if (pathname.endsWith("/recordings"))
      return json({
        payload: {
          to_ts: stunden(12),
          total_recording_count: 4,
          recordings: [
            { track_name: "Liebling (Remastered)", artist_name: "Band", artists: feld("Band"), listen_count: 73 },
            { track_name: "Nachtschicht", artist_name: "Zeche", artists: feld("Zeche"), listen_count: 40 },
            { track_name: "Hinterhof", artist_name: "Crew", artists: feld("Crew"), listen_count: 12 },
            { track_name: "Nur einmal", artist_name: "Crew", artists: feld("Crew"), listen_count: 1 },
          ],
        },
      });
    if (pathname.endsWith("/artists"))
      return json({
        payload: {
          to_ts: stunden(12),
          total_artist_count: 3,
          artists: [
            { artist_name: "Band", listen_count: 90 },
            { artist_name: "Schon Bekannt", listen_count: 12 },
            { artist_name: "Einmal Gehört", listen_count: 1 },
          ],
        },
      });
    if (pathname.endsWith("/get-feedback")) return json({ feedback: [gehoert(0, "Liebling", "Band")] });
    return json({
      payload: {
        listens: [gehoert(stunden(0.5), "Unterwegs gehört", "Band"), gehoert(stunden(2), "Liebling", "Band")],
      },
    });
  });
  return gefragt;
}
const verbunden = (page: Page) =>
  page.addInitScript((listenbrainz) => localStorage.setItem("ss_settings", JSON.stringify({ listenbrainz })), KONTO);

/** nur Anzeigen, keine Bühne nötig */
const ohneBuehne = (page: Page) =>
  page.addInitScript(() => {
    const echt = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, art: string, ...rest: unknown[]) {
      return art.startsWith("webgl") ? null : (echt as (...a: unknown[]) => unknown).call(this, art, ...rest);
    } as typeof echt;
  });

test("Einstellungen: ListenBrainz-Konto verbinden und trennen", async ({ page }) => {
  await page.route("**/api/prefs", (r) => r.fulfill({ json: { area: { name: "Wien", lat: 48.2, lon: 16.4, radiusKm: 100 } } }));
  await page.route("**/api/geschmack", (r) => r.fulfill({ json: { geschmack: {} } }));
  const gefragt = await listenbrainz(page);
  await page.goto("/einstellungen");
  const karte = page.getByTestId("listenbrainz-settings");
  const gemerkt = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("ss_settings") ?? "{}").listenbrainz as string | undefined);
  await expect(karte).toBeVisible();
  expect(gefragt).toEqual([]);

  await karte.getByTestId("listenbrainz-input").fill("Tippfehler");
  await karte.getByRole("button", { name: "Verbinden" }).click();
  await expect(karte.getByTestId("listenbrainz-meldung")).toContainText("kennt „Tippfehler“ nicht");
  await expect(karte.getByTestId("listenbrainz-name")).toHaveCount(0);

  await karte.getByTestId("listenbrainz-input").fill(` ${KONTO} `);
  await karte.getByRole("button", { name: "Verbinden" }).click();
  await expect(karte.getByTestId("listenbrainz-meldung")).toHaveText("Verbunden: 1.234 Songs in deinem Verlauf.");
  await expect(karte.getByTestId("listenbrainz-name")).toContainText(KONTO);
  expect(await gemerkt()).toBe(KONTO);

  await karte.getByRole("button", { name: "Trennen" }).click();
  await expect(karte.getByTestId("listenbrainz-name")).toHaveCount(0);
  expect(await gemerkt()).toBe("");
});

test("Live: Hörzahl und Herz aus ListenBrainz, auch wenn es langsam antwortet", async ({ page }) => {
  await ohneBuehne(page);
  await verbunden(page);
  // länger, als ein Song darauf wartet (4 s) und als sonst eine Quelle Zeit hat: Die Angaben werden nachgetragen
  await listenbrainz(page, 9000);
  const track = {
    id: "e2e-listenbrainz",
    type: "track",
    name: "Liebling - Remastered 2011",
    duration_ms: 200_000,
    explicit: false,
    artists: [{ id: "0OdUWJ0sBjDrqHygGUXeCF", name: "Band" }],
    album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  };
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "playing", progressMs: 30_000, fetchedAt: 0, track, user: "T" } }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  await page.route("**/api/info?*", (r) => r.fulfill({ json: { complete: true, info: { artists: {}, photos: [] } } }));
  await page.route("**/api/personal?*", (r) => r.fulfill({ json: { user: { trackSaved: true, artists: {} } } }));
  await page.goto("/");
  await expect(page.getByTestId("badge-saved")).toBeVisible();
  await expect(page.getByTestId("badge-plays")).toHaveText("74× gehört", { timeout: 45_000 });
  await expect(page.getByTestId("badge-listenbrainz")).toContainText("ListenBrainz");
});

test("Startbildschirm: Woche und zuletzt gehört aus ListenBrainz", async ({ page }) => {
  await verbunden(page);
  await listenbrainz(page);
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "idle", user: "Test" } }));
  const spotify = (vorStunden: number) => ({
    title: "Von Spotify",
    artist: "X",
    playedAt: stunden(vorStunden),
    nowPlaying: false,
  });
  await page.route("**/api/recent", (r) => r.fulfill({ json: { source: "spotify", tracks: [{ ...spotify(1), loved: false }] } }));
  await page.route("**/api/week", (r) =>
    r.fulfill({ json: { source: "spotify", top: [{ name: "X", plays: 1 }], similar: ["Band", "Y"] } }),
  );
  await page.goto("/");
  await expect(page.getByTestId("week-stats")).toContainText("Deine Woche: Band 2×");
  await expect(page.getByTestId("week-stats")).toContainText("Ähnlich wie X: Y");
  const liste = page.getByTestId("recent-list");
  await expect(liste).toContainText("Zuletzt gehört · ListenBrainz");
  await expect(liste).toContainText("Unterwegs gehört");
  await expect(liste).not.toContainText("Von Spotify");
});

/** Vorschläge vom Server: der erste ist dir längst bekannt */
const vorschlaege = ["Schon Bekannt", "Einmal Gehört", "Ganz Neu"].map((name) => ({ name }));

test("„Neu für dich“ lässt weg, wen du laut ListenBrainz schon hörst", async ({ page }) => {
  await ohneBuehne(page);
  await verbunden(page);
  await listenbrainz(page);
  const track = {
    id: "e2e-neu-fuer-dich",
    type: "track",
    name: "Entdeckerlied",
    duration_ms: 200_040,
    explicit: false,
    external_ids: { isrc: "GBDUW0000059" },
    artists: [{ id: "0OdUWJ0sBjDrqHygGUXeCF", name: "Band" }],
    album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  };
  // 12 s vor Songende steht die Karte
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "playing", progressMs: 188_000, fetchedAt: 0, track, user: "T" } }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  await page.route("**/api/neu-fuer-dich?*", (r) => r.fulfill({ json: { artists: vorschlaege } }));
  await page.goto("/");
  const karte = page.getByTestId("discover-card");
  await expect(karte).toBeVisible({ timeout: 20_000 });
  await expect(karte.getByTestId("discover-artist")).toHaveCount(2);
  await expect(karte).toContainText("Einmal Gehört");
  await expect(karte).toContainText("Ganz Neu");
  await expect(karte).not.toContainText("Schon Bekannt");
});

test("Konzertseite: ähnliche Künstler ohne die, die du laut ListenBrainz schon hörst", async ({ page }) => {
  await verbunden(page);
  await listenbrainz(page);
  await page.route("**/api/prefs", (r) => r.fulfill({ json: { area: { name: "Wien", lat: 48.2, lon: 16.4, radiusKm: 100 } } }));
  let gefragt = "";
  await page.route("**/api/concerts?**", (r) => {
    gefragt += new URL(r.request().url()).searchParams.get("names") ?? "";
    return r.fulfill({
      json: { concerts: [], setlists: {}, providers: [], area: { name: "Wien", radiusKm: 100 }, sources: [] },
    });
  });
  await page.route("**/api/neu-fuer-dich/aehnlich", (r) =>
    r.fulfill({ json: { seeds: ["Band"], artists: vorschlaege.map((a) => ({ ...a, because: ["Band"] })) } }),
  );
  await page.goto("/konzerte");
  const liste = page.getByTestId("similar").getByTestId("similar-item");
  await expect(liste).toHaveCount(2);
  await expect(liste.first()).toContainText("Einmal Gehört");
  await expect.poll(() => gefragt).toContain("Ganz Neu");
  expect(gefragt).not.toContain("Schon Bekannt");
});

test("Playlists: Konzert aus deinen meistgehörten Songs", async ({ page }) => {
  const errors = collectErrors(page);
  await listenbrainz(page);
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "idle", user: "Test" } }));
  await page.route("**/api/playlists", (r) => r.fulfill({ json: { saved: [] } }));
  await page.route("**/api/playlists/auswahl*", (r) => r.fulfill({ json: { library: [], needsLogin: false, deezer: [] } }));
  const geplant: { meistgehoert: { title: string }[] }[] = [];
  const id = "listenbrainz:top";
  await page.route("**/api/playlists/konzert*", (r) => {
    const b = r.request().postDataJSON() as (typeof geplant)[number];
    geplant.push(b);
    const songs = b.meistgehoert.map((s, i) => ({
      ...s,
      uri: `spotify:track:aaaaaaaaaaaaaaaaaaaa${10 + i}`,
      phase: ["auftakt", "hoehepunkt", "zugabe"][i],
      energie: 0.5,
      gemessen: true,
    }));
    return r.fulfill({ json: { name: "Meistgehört", quellen: [{ id, songs: 3 }], songs, dauerMs: 600_000, gemessen: 1 } });
  });
  let gespielt: unknown;
  await page.route("**/api/playlists/abspielen", (r) => {
    gespielt = r.request().postDataJSON();
    return r.fulfill({ json: { ok: true, detail: "Das Konzert beginnt – 3 Songs." } });
  });

  // ohne Konto gibt es die Karte nicht
  await page.goto("/playlists");
  await expect(page.getByTestId("lieblinge")).toBeVisible();
  await expect(page.getByTestId("meistgehoert")).toHaveCount(0);

  await verbunden(page);
  await page.reload();
  await page.getByTestId("meistgehoert-konzert").click();
  await expect(page.getByTestId("konzert-planer")).toContainText("Aus deinen meistgehörten Songs wird ein Konzert");
  await expect(page.getByTestId("konzert-song")).toHaveCount(3);
  // häufigste zuerst, einmal Gehörtes fehlt; der Benutzername bleibt im Browser
  expect(geplant.at(-1)!.meistgehoert.map((s) => s.title)).toEqual(["Liebling (Remastered)", "Nachtschicht", "Hinterhof"]);
  expect(JSON.stringify(geplant)).not.toContain(KONTO);
  await page.getByTestId("konzert-start").click();
  await expect(page.getByTestId("playlists-message")).toContainText("„Meistgehört“ als Konzert");
  expect(gespielt).toMatchObject({ konzert: { id, name: "Meistgehört" } });
  expect(errors).toEqual([]);
});
