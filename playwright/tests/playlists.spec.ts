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
  // angemeldet, aber gerade läuft nichts (Tests zum laufenden Song legen ihre eigene Antwort darüber)
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "idle", user: "Test" } }));
  await page.route("**/api/playlists", async (r: Route) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { saved } });
    const b = r.request().postDataJSON() as {
      action: string;
      playlist?: { id: string };
      id?: string;
      url?: string;
      stil?: unknown;
    };
    posts.push(b);
    if (b.action === "merken" && b.playlist) saved = [...saved, b.playlist];
    if (b.action === "entfernen") saved = saved.filter((p) => p.id !== b.id);
    if (b.action === "stil") saved = saved.map((p) => (p.id === b.id ? { ...p, stil: b.stil } : p));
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
              total: 2,
              dauerMs: 494_000,
              tracks: [
                { title: "The Night's Coming (feat. Djo)", artist: "Justice", isrc: "FR6P12602520", durationMs: 258000 },
                { title: "On Me", artist: "USHER", isrc: "QZQAY2668071", durationMs: 236000 },
              ],
            }
          : { readable: false, tracks: [], total: 0, dauerMs: 0 },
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
  await lib.getByRole("button", { name: "Sommer 2026 merken" }).click();
  await expect(lib.getByTestId("playlist-library-merken")).toHaveAttribute("aria-pressed", "true");
  await expect(items).toHaveCount(3);
  await expect(page.getByTestId("playlist-deezer-merken")).toHaveText("✓");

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

  // entfernen: die Knöpfe dafür erst nach „Ordnen“
  await expect(page.getByTestId("playlist-remove")).toHaveCount(0);
  await page.getByTestId("playlists-ordnen").click();
  await items.first().getByTestId("playlist-remove").click();
  await expect(page.getByTestId("playlists-message")).toHaveText("„Radar Weekly“ entfernt.");
  // erwartete Fehlerantwort (404 ohne Gerät) zählt nicht
  expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
});

test("Playlists: Bibliothek zeigt ganze Namen, sucht, trennt eigene von gefolgten und spielt ab", async ({ page }) => {
  const errors = collectErrors(page);
  await page.setViewportSize({ width: 360, height: 800 });
  const { plays } = await mockPlaylists(page, []);
  const key = (n: number) => `spotify:playlist:bbbbbbbbbbbbbbbbbbbb${n + 10}`;
  const tour = { id: key(0), name: "Mehnersmoos Tour de Arsch Setlist (2026)", owner: "Tracy", tracks: 22, readable: false };
  const library = [
    ...Array.from({ length: 9 }, (_, i) => ({ ...MINE, id: key(i + 1), name: `Meine Liste ${i + 1}` })),
    tour,
    { ...tour, id: key(11), name: "Mehnersmoos Tour de Arsch Leipzig", owner: "carolinbudt" },
  ];
  await page.route("**/api/playlists/auswahl*", (r) => r.fulfill({ json: { library, needsLogin: false, deezer: [] } }));
  await page.goto("/playlists");
  const lib = page.getByTestId("playlist-library");

  // zuerst ein paar, auf Wunsch alle
  await expect(lib).toHaveCount(8);
  await page.getByTestId("playlist-library-mehr").click();
  await expect(lib).toHaveCount(11);

  // eigene und gefolgte
  await expect(page.getByTestId("bibliothek-eigene")).toHaveText("Eigene 9");
  await page.getByTestId("bibliothek-gefolgte").click();
  await expect(lib).toHaveCount(2);
  await expect(lib.first()).toContainText("22 Songs · von Tracy");
  // auf dem Handy steht der ganze Name da, nichts ist abgeschnitten
  const name = lib.first().getByText(tour.name);
  expect(await name.evaluate((e) => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth)).toBe(true);

  // Suche findet auch, was in Klammern steht, und wem die Playlist gehört
  await page.getByTestId("bibliothek-suche").fill("2026");
  await expect(lib).toHaveCount(1);
  await page.getByTestId("bibliothek-suche").fill("Carolin");
  await expect(lib).toHaveCount(1);
  await expect(lib).toContainText("Leipzig");

  // Antippen spielt ab, ohne die Playlist zu merken
  await page.getByTestId("playlist-library-play").click();
  await expect.poll(() => plays).toEqual([{ id: key(11) }]);
  await expect(page.getByTestId("playlist-library-merken")).toHaveAttribute("aria-pressed", "false");

  await page.getByTestId("bibliothek-suche").fill("gibt es nicht");
  await expect(page.getByTestId("zustand-leer").first()).toContainText("Keine Playlist passt zu „gibt es nicht“");
  expect(errors).toEqual([]);
});

const SONG = (n: number) => ({
  title: `Lied ${n}`,
  artist: `Band ${n}`,
  uri: `spotify:track:aaaaaaaaaaaaaaaaaaaa${n + 10}`,
  durationMs: 200_000,
});

test("Playlists: läuft gerade, suchen, mischen, weitere Songs", async ({ page }) => {
  const errors = collectErrors(page);
  const { plays } = await mockPlaylists(page, [MINE, RADAR]);
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({
      json: {
        state: "playing",
        progressMs: 60_000,
        fetchedAt: Date.now(),
        kontext: MINE.id,
        user: "Test",
        track: {
          id: "aaaaaaaaaaaaaaaaaaaa12",
          type: "track",
          name: "Lied 2",
          duration_ms: 200_000,
          artists: [{ id: "x", name: "Band 2" }],
          album: { name: "Album", images: [] },
        },
      },
    }),
  );
  await page.route("**/api/playlists/programm*", (r) =>
    r.fulfill({
      json: {
        programm: { id: MINE.id, art: "playlist", name: MINE.name, total: 62, songs: [1, 2, 3].map(SONG) },
        gemischt: false,
        naechste: [3, 4].map(SONG),
      },
    }),
  );
  await page.route("**/api/playlists/titel*", (r) => {
    const ab = Number(new URL(r.request().url()).searchParams.get("ab") ?? 0);
    const tracks = Array.from({ length: ab ? 12 : 50 }, (_, i) => SONG(ab + i + 1));
    return r.fulfill({ json: { readable: true, total: 62, dauerMs: 62 * 200_000, tracks } });
  });
  await page.goto("/playlists");
  const kopf = page.getByTestId("playlists-laeuft");
  await expect(kopf).toContainText("Lied 2");
  await expect(page.getByTestId("playlists-laeuft-programm")).toHaveText("Playlist „Sommer 2026“ · Song 2 von 62");
  await expect(kopf.getByRole("listitem")).toHaveCount(2);
  const items = page.getByTestId("playlist-item");
  await expect(items.first()).toHaveAttribute("data-laeuft", "true");
  await expect(items.nth(1)).not.toHaveAttribute("data-laeuft", "true");

  await items.first().getByTestId("playlist-open").click();
  await expect(page.getByTestId("playlist-umfang")).toHaveText("62 Songs · 3 Std. 27 Min.");
  const songs = page.getByTestId("playlist-track");
  await expect(songs).toHaveCount(50);
  await expect(songs.nth(1)).toHaveAttribute("aria-current", "true");
  await page.getByTestId("playlist-mehr").click();
  await expect(songs).toHaveCount(62);
  await expect(page.getByTestId("playlist-mehr")).toHaveCount(0);
  // suchen, dann ab diesem Song weiter in der Playlist
  await page.getByTestId("playlist-filter").fill("band 61");
  await expect(songs).toHaveCount(1);
  await songs.getByTestId("playlist-track-play").click();
  await expect.poll(() => plays.length).toBe(1);
  expect(plays[0]).toEqual({ id: MINE.id, fromUri: SONG(61).uri });
  await page.getByTestId("playlist-filter").fill("gibt es nicht");
  await expect(items.first()).toContainText("Kein Song passt zu „gibt es nicht“.");

  await items.first().getByTestId("playlist-mischen").click();
  await expect.poll(() => plays.length).toBe(2);
  expect(plays[1]).toEqual({ id: MINE.id, gemischt: true });
  expect(errors).toEqual([]);
});

test("Playlists: als Konzert planen, Länge und Reihenfolge ändern, starten", async ({ page }) => {
  const errors = collectErrors(page);
  const { plays } = await mockPlaylists(page, [MINE, DISCOVER]);
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "idle", user: "Test" } }));
  const fragen: { minuten: string | null; seed: string | null }[] = [];
  const phasen = ["auftakt", "steigerung", "steigerung", "durchatmen", "hoehepunkt", "zugabe"];
  await page.route("**/api/playlists/konzert*", (r) => {
    const q = new URL(r.request().url()).searchParams;
    fragen.push({ minuten: q.get("minuten"), seed: q.get("seed") });
    const songs = phasen.map((phase, i) => ({ ...SONG(i + 1), phase, energie: 0.3 + i / 10, gemessen: i > 3 }));
    return r.fulfill({
      json: { name: MINE.name, quellen: [{ id: MINE.id, songs: 6 }], songs, dauerMs: 1_200_000, gemessen: 1 / 3 },
    });
  });
  await page.goto("/playlists");
  const items = page.getByTestId("playlist-item");
  // Spotify-eigene Playlist: die Songs sind nicht lesbar, also auch kein Konzert
  await expect(items.nth(1).getByTestId("playlist-konzert")).toHaveCount(0);
  await items.first().getByTestId("playlist-konzert").click();
  await expect(page.getByTestId("konzert-umfang")).toHaveText("6 Songs · 20 Min.");
  await expect(page.getByTestId("konzert-bogen")).toHaveAttribute(
    "aria-label",
    "Spannungsbogen: Auftakt, 1 Song; Steigerung, 2 Songs; Durchatmen, 1 Song; Höhepunkt, 1 Song; Zugabe, 1 Song",
  );
  await expect(page.getByTestId("konzert-song")).toHaveCount(6);
  await expect(page.getByTestId("konzert-geschaetzt")).toContainText("nur geschätzt");
  await page.getByRole("radio", { name: "45 Min." }).click();
  await expect.poll(() => fragen.at(-1)?.minuten).toBe("45");
  const vorher = fragen.at(-1)!.seed;
  await page.getByTestId("konzert-neu").click();
  await expect.poll(() => fragen.at(-1)?.seed).not.toBe(vorher);
  await page.getByTestId("konzert-start").click();
  await expect(page.getByTestId("playlists-message")).toContainText("„Sommer 2026“ als Konzert");
  const konzert = (plays[0] as { konzert: { id: string; songs: { uri: string; phase: string }[] } }).konzert;
  expect(konzert.id).toBe(MINE.id);
  expect(konzert.songs.map((s) => s.phase)).toEqual(phasen);
  expect(errors).toEqual([]);
});

test("Playlists: Konzert nur aus gewählten Musikrichtungen, die Setlist wächst mit", async ({ page }) => {
  const errors = collectErrors(page);
  const { plays } = await mockPlaylists(page, [MINE]);
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "idle", user: "Test" } }));
  const fragen: (string | null)[] = [];
  let techno = 0;
  let weiter = () => {};
  const warten = new Promise<void>((r) => (weiter = r));
  const antwort = (n: number, offen?: number) => ({
    name: `${MINE.name}: Techno`,
    quellen: [{ id: MINE.id, songs: n }],
    songs: Array.from({ length: n }, (_, i) => ({ ...SONG(i + 1), energie: 0.5, gemessen: true })),
    dauerMs: n * 200_000,
    gemessen: 1,
    richtungen: ["techno"],
    ...(offen ? { offen } : {}),
  });
  await page.route("**/api/playlists/konzert*", async (r) => {
    const nur = new URL(r.request().url()).searchParams.get("richtungen");
    fragen.push(nur);
    if (nur === "techno") {
      // erst nichts, dann vier Songs, dann alle – der Server schlägt die Künstler nach und nach nach
      techno++;
      if (techno === 3) await warten;
      return r.fulfill({ json: techno === 1 ? antwort(0, 30) : techno === 2 ? antwort(4, 9) : antwort(6) });
    }
    // Deezer fällt aus: es geht nicht voran
    if (nur) return r.fulfill({ json: antwort(0, 12) });
    return r.fulfill({ json: antwort(6) });
  });
  await page.goto("/playlists");
  await page.getByTestId("playlist-konzert").click();
  await expect(page.getByTestId("konzert-song")).toHaveCount(6);
  await page.getByTestId("konzert-richtung-techno").click();
  await expect(page.getByTestId("konzert-sucht")).toContainText("noch 9 Künstlern");
  await expect(page.getByTestId("konzert-song")).toHaveCount(4);
  weiter();
  await expect(page.getByTestId("konzert-song")).toHaveCount(6);
  await expect(page.getByTestId("konzert-sucht")).toHaveCount(0);
  await expect(page.getByTestId("konzert-buehne")).toContainText("Lagerhalle");
  await page.getByTestId("konzert-start").click();
  await expect.poll(() => plays[0]).toMatchObject({ konzert: { name: "Sommer 2026: Techno", richtungen: ["techno"] } });

  await page.getByTestId("konzert-richtung-hiphop").click();
  await expect(page.getByTestId("konzert-planer")).toContainText("lassen sich gerade nicht nachschlagen");
  // zwei Richtungen mit verschiedenen Bühnen: jeder Song wählt seine
  await expect(page.getByTestId("konzert-buehne")).toHaveCount(0);
  expect(fragen.filter((f) => f === "techno,hiphop")).toHaveLength(2);
  await page.getByRole("button", { name: "Alles", exact: true }).click();
  await expect(page.getByTestId("konzert-song")).toHaveCount(6);
  expect(fragen.at(-1)).toBeNull();
  expect(errors).toEqual([]);
});

test("Playlists: Künstler von Hand einer Musikrichtung zuordnen", async ({ page }) => {
  const errors = collectErrors(page);
  await mockPlaylists(page, [MINE]);
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "idle", user: "Test" } }));
  let eigen: string | undefined;
  let gestoert = true;
  await page.route("**/api/playlists/richtung", (r) => {
    if (gestoert) return r.fulfill({ status: 502, json: { error: "Speicher nicht erreichbar." } });
    const b = r.request().postDataJSON() as { name: string; richtung: string | null };
    expect(b.name).toBe("Westernhagen");
    eigen = b.richtung ?? undefined;
    return r.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/playlists/konzert*", (r) => {
    const nur = new URL(r.request().url()).searchParams.get("richtungen");
    const n = !nur ? 6 : eigen === "deutschrock" ? 4 : 1;
    return r.fulfill({
      json: {
        name: MINE.name,
        quellen: [{ id: MINE.id, songs: n }],
        songs: Array.from({ length: n }, (_, i) => ({ ...SONG(i + 1), energie: 0.5, gemessen: true })),
        dauerMs: n * 200_000,
        gemessen: 1,
        ...(nur && {
          kuenstler: [
            { name: "Westernhagen", songs: 3, automatisch: null, ...(eigen ? { eigen } : {}) },
            { name: "Broilers", songs: 1, automatisch: "deutschrock" },
          ],
        }),
      },
    });
  });
  await page.goto("/playlists");
  await page.getByTestId("playlist-konzert").click();
  await expect(page.getByTestId("konzert-song")).toHaveCount(6);
  await expect(page.getByTestId("konzert-zuordnen")).toHaveCount(0);
  await page.getByTestId("konzert-richtung-deutschrock").click();
  // zu wenige Songs: sagen, was fehlt, und trotzdem zuordnen lassen
  await expect(page.getByTestId("konzert-planer")).toContainText("Nur 1 Song aus Deutschrock gefunden");
  await page.getByTestId("konzert-zuordnen").click();
  const fehlt = page.getByRole("region", { name: "Nicht dabei" });
  const wahl = page.getByRole("combobox", { name: /Westernhagen/ });
  await expect(fehlt).toContainText("Westernhagen");
  await wahl.selectOption("Deutschrock");
  await expect(page.getByTestId("konzert-planer")).toContainText("Nicht gespeichert: Speicher nicht erreichbar.");
  await expect(wahl).toHaveValue("");
  gestoert = false;
  await wahl.selectOption("Deutschrock");
  await expect(page.getByTestId("konzert-song")).toHaveCount(4);
  await expect(page.getByRole("region", { name: "Dabei", exact: true })).toContainText("Westernhagen");
  await expect(wahl).toHaveValue("deutschrock");
  await wahl.selectOption({ index: 0 });
  await expect(fehlt).toContainText("Westernhagen");
  expect(eigen).toBeUndefined();
  expect(errors.filter((e) => !e.includes("502"))).toEqual([]);
});

test("Playlists: Konzert aus den Lieblingssongs, auch ohne gemerkte Playlist", async ({ page }) => {
  const errors = collectErrors(page);
  const { plays } = await mockPlaylists(page, []);
  const id = "spotify:collection";
  await page.route("**/api/playlists/konzert*", (r) => {
    expect(new URL(r.request().url()).searchParams.get("id")).toBe(id);
    const songs = ["auftakt", "steigerung", "hoehepunkt", "zugabe"].map((phase, i) => ({
      ...SONG(i + 1),
      phase,
      energie: 0.4 + i / 10,
      gemessen: true,
    }));
    return r.fulfill({
      json: { name: "Lieblingssongs", quellen: [{ id, songs: 4 }], songs, dauerMs: 800_000, gemessen: 1 },
    });
  });
  await page.goto("/playlists");
  await page.getByTestId("lieblinge-konzert").click();
  await expect(page.getByTestId("konzert-planer")).toContainText("Aus deinen Lieblingssongs wird ein Konzert");
  await expect(page.getByRole("radio", { name: "Bis 100 Songs" })).toBeVisible();
  await expect(page.getByTestId("konzert-song")).toHaveCount(4);
  await page.getByTestId("konzert-start").click();
  await expect(page.getByTestId("playlists-message")).toContainText("„Lieblingssongs“ als Konzert");
  expect(plays[0]).toMatchObject({ konzert: { id, name: "Lieblingssongs" } });
  expect(errors).toEqual([]);
});

test("Playlists: ein Konzert aus mehreren Playlists", async ({ page }) => {
  const errors = collectErrors(page);
  const { plays } = await mockPlaylists(page, [MINE, DISCOVER, { ...RADAR, stil: { buehne: "festival" } }]);
  const fragen: string[] = [];
  await page.route("**/api/playlists/konzert*", (r) => {
    const q = new URL(r.request().url()).searchParams;
    const ids = [q.get("id")!, ...(q.get("mit")?.split(",") ?? [])];
    fragen.push(ids.join(","));
    const songs = ["auftakt", "steigerung", "hoehepunkt", "zugabe"].map((phase, i) => ({
      ...SONG(i + 1),
      phase,
      energie: 0.3 + i / 10,
      gemessen: true,
    }));
    const quellen = ids.map((id) => ({ id, songs: 2 }));
    return r.fulfill({ json: { name: "Radar Weekly und Sommer 2026", quellen, songs, dauerMs: 800_000, gemessen: 1 } });
  });
  await page.goto("/playlists");
  await page.getByTestId("playlists-gemeinsam").click();
  const wahl = page.getByTestId("gemeinsam-wahl");
  // Discover Weekly fehlt: nicht lesbar
  await expect(wahl).toHaveText([MINE.name, RADAR.name, "♥ Lieblingssongs"]);
  await wahl.nth(1).click();
  await expect(page.getByTestId("gemeinsam-stil")).toContainText("Festival");
  await expect(page.getByTestId("konzert-planer")).toHaveCount(0);
  await wahl.nth(0).click();
  await expect(page.getByTestId("konzert-quellen")).toHaveText("2 aus „Radar Weekly“ · 2 aus „Sommer 2026“");
  // Reihenfolge wie angetippt
  expect(fragen.at(-1)).toBe(`${RADAR.id},${MINE.id}`);
  await page.getByTestId("konzert-start").click();
  await expect(page.getByTestId("playlists-message")).toContainText("„Radar Weekly und Sommer 2026“ als Konzert");
  expect(plays[0]).toMatchObject({ konzert: { id: RADAR.id, aus: [RADAR.id, MINE.id] } });
  expect(errors).toEqual([]);
});

test("Playlists: eigene Handschrift festlegen und entfernen", async ({ page }) => {
  const errors = collectErrors(page);
  const { posts } = await mockPlaylists(page, [MINE]);
  await page.goto("/playlists");
  const item = page.getByTestId("playlist-item").first();
  await expect(item.getByTestId("playlist-stil")).toHaveCount(0);
  await item.getByTestId("playlist-handschrift").click();
  await expect(item.getByTestId("stil-buehne-auto")).toHaveAttribute("aria-pressed", "true");
  await item.getByTestId("stil-buehne-festival").click();
  await expect(item.getByTestId("stil-buehne-festival")).toHaveAttribute("aria-pressed", "true");
  await expect(item.getByTestId("stil-profil-hochzeit")).toBeEnabled();
  await item.getByTestId("stil-profil-hochzeit").click();
  await expect(item.getByTestId("playlist-stil")).toContainText("Festival · Profil Hochzeit");
  await item.getByTestId("stil-motto").fill("Omas 80. Geburtstag");
  await item.getByTestId("stil-motto-ok").click();
  await expect(item.getByTestId("playlist-stil")).toContainText("Festival · Profil Hochzeit · „Omas 80. Geburtstag“");
  expect(posts.at(-1)).toEqual({
    action: "stil",
    id: MINE.id,
    stil: { buehne: "festival", profil: "hochzeit", motto: "Omas 80. Geburtstag" },
  });
  await item.getByTestId("stil-weg").click();
  await expect(item.getByTestId("playlist-stil")).toHaveCount(0);
  await expect(item.getByTestId("stil-motto")).toHaveValue("");
  expect(errors).toEqual([]);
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
  // die Halle vor dem Konzert statt einer schwarzen Seite; sie fängt keine Tipps ab
  await expect(page.getByTestId("leere-halle")).toBeVisible();
  await expect(page.getByTestId("leere-halle")).toHaveCSS("pointer-events", "none");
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
  expect((await request.get("/api/playlists/konzert?id=deezer:playlist:1&seed=a")).status()).toBe(401);
  expect((await request.get("/api/playlists/programm")).status()).toBe(401);
  expect((await request.post("/api/playlists/abspielen", { data: { id: "deezer:playlist:1" } })).status()).toBe(401);
  expect((await request.post("/api/playlists", { data: { action: "entfernen", id: "deezer:playlist:1" } })).status()).toBe(401);
  // kaputte Eingaben scheitern schon vor der Anmeldung
  expect((await request.get("/api/playlists/titel?id=spotify:album:1")).status()).toBe(400);
});
