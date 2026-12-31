import { expect, test, type Page } from "@playwright/test";
import { neonlicht } from "../../lib/song-context/fixtures/neonlicht";
import { tapControl } from "./helpers";

const track = {
  id: "e2e-track",
  type: "track",
  name: "Testlied (feat. Gast)",
  duration_ms: 200_000,
  explicit: false,
  artists: [
    { id: "a1", name: "Hauptkünstler" },
    { id: "a2", name: "Gast" },
  ],
  album: { name: "Album", images: [{ url: "/demo/abendrot.svg", width: 300, height: 300 }] },
};

/** Messgerät am Tonausgang (läuft im Browser): der lauteste Effektivwert der letzten Millisekunden */
function tonMesser() {
  const w = window as unknown as { tonPegel?: () => number };
  const connect = AudioNode.prototype.connect as (...a: unknown[]) => unknown;
  const messer: AnalyserNode[] = [];
  const gesehen = new Map<BaseAudioContext, AnalyserNode>();
  AudioNode.prototype.connect = function (this: AudioNode, ...a: unknown[]) {
    if (a[0] instanceof AudioDestinationNode) {
      let m = gesehen.get(this.context);
      if (!m) {
        m = this.context.createAnalyser();
        m.fftSize = 32768;
        gesehen.set(this.context, m);
        messer.push(m);
      }
      connect.call(this, m);
    }
    return connect.apply(this, a);
  } as typeof AudioNode.prototype.connect;
  w.tonPegel = () =>
    Math.max(
      0,
      ...messer.map((m) => {
        const d = new Float32Array(m.fftSize);
        m.getFloatTimeDomainData(d);
        return Math.sqrt(d.reduce((sum, v) => sum + v * v, 0) / d.length);
      }),
    );
}
const pegelVon = (page: Page) => page.evaluate(() => (window as unknown as { tonPegel: () => number }).tonPegel());

test.describe("Spotify-Anbindung", () => {
  test("ohne Anmeldung: Login-Bildschirm", async ({ page }) => {
    await page.goto("/");
    const idle = page.getByTestId("idle");
    await expect(idle).toHaveAttribute("data-status", "login");
    await expect(page.getByTestId("login")).toHaveAttribute("href", "/api/auth/login");
    await page.evaluate(() => document.fonts.ready);
    // schärfer als sonst: die Halle dahinter ist so dunkel, dass ihr Fehlen sonst nicht auffiele
    await expect(page).toHaveScreenshot("anmeldung.png", { threshold: 0.03 });
  });

  test("Fehlermeldung nach abgebrochener Anmeldung", async ({ page }) => {
    await page.goto("/?fehler=abgebrochen");
    await expect(page.getByTestId("idle").getByRole("alert")).toHaveText("Die Anmeldung wurde abgebrochen.");
  });

  test("Login leitet mit PKCE zu Spotify weiter", async ({ request }) => {
    const res = await request.get("/api/auth/login", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    const url = new URL(res.headers()["location"]!);
    expect(url.origin + url.pathname).toBe("https://accounts.spotify.com/authorize");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("client_id")).toBe("e2e-client-id");
    expect(url.searchParams.get("scope")).toContain("user-read-currently-playing");
    expect(res.headers()["set-cookie"]).toContain("ss_oauth=");
    expect(res.headers()["set-cookie"]).toContain("HttpOnly");
  });

  test("Callback mit falschem state wird abgewiesen", async ({ request }) => {
    const res = await request.get("/api/auth/callback?code=x&state=falsch", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toContain("fehler=ungueltig");
  });

  test("API ohne Anmeldung liefert 401, Alexa ohne Konfiguration 503", async ({ request }) => {
    expect((await request.get("/api/now-playing")).status()).toBe(401);
    expect((await request.post("/api/player/next")).status()).toBe(401);
    expect((await request.post("/api/song-context", { data: {} })).status()).toBe(401);
    expect((await request.post("/api/alexa", { data: {} })).status()).toBe(503);
  });

  test("laufender Song wird angezeigt, Steuerleiste per Berührung", async ({ page }) => {
    // Live-Betrieb rendert dauerhaft – mit niedriger Qualität bleibt der CI-Runner bedienbar
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    let calls = 0;
    await page.route("**/api/now-playing", (route) => {
      calls++;
      return route.fulfill({
        json: { state: "playing", progressMs: 46_000, fetchedAt: Date.now(), device: "Wohnzimmer", track, user: "Test" },
      });
    });
    await page.route("**/api/player/pause", (route) =>
      route.fulfill({ status: 403, json: { error: "Spotify erlaubt diese Steuerung für die App nicht." } }),
    );

    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied (feat. Gast)");
    await expect(page.getByTestId("now-playing")).toContainText("Hauptkünstler feat. Gast");
    await expect(page.getByTestId("progress")).toContainText("0:46");

    // Steuerleiste erscheint nach Berührung; Offset lässt sich ändern
    await tapControl(page, page.locator('[aria-label="Lyrics später"]'));
    await expect(page.getByTestId("offset")).toHaveText("Lyrics +0,1 s");

    // Lampen-Schalter (Pi-Bridge ist im Test nicht vorhanden → Hinweis)
    await expect(page.getByTestId("lamps-toggle")).toContainText("Lampen an");
    await expect(page.getByTestId("lamps-toggle")).toContainText("keine Bridge");
    await tapControl(page, page.getByTestId("lamps-toggle"));
    await expect(page.getByTestId("lamps-toggle")).toContainText("Lampen aus");

    // 403 von Spotify wird verständlich angezeigt
    await tapControl(page, page.locator('[aria-label="Pause"]'));
    await expect(page.getByRole("status")).toHaveText("Spotify erlaubt diese Steuerung für die App nicht.");
    expect(calls).toBeGreaterThan(0);
  });

  test("Songwechsel: Umbau mit dem nächsten Song, nach einem ausgespielten Lieblingssong Zugabe-Rufe", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    let state: "a" | "b" | "c" = "a";
    let progressMs = 1000;
    const names = { a: "Testlied", b: "Zweites Lied", c: "Drittes Lied" };
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({
        json: { state: "playing", progressMs, fetchedAt: 0, track: { ...track, id: state, name: names[state] } },
      }),
    );
    // alle Songs sind Lieblingssongs
    await page.route("**/api/personal?*", (r) => r.fulfill({ json: { user: { trackSaved: true, artists: {} } } }));
    const poll = () => page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    const transition = page.getByTestId("song-transition");
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    // erster Song des Abends: kein Umbau
    await expect(transition).toHaveCount(0);

    // Wechsel mitten im Song (geskippt): normaler Umbau mit dem nächsten Song und seinem Motto
    state = "b";
    await poll();
    await expect(transition).toHaveAttribute("data-visible", "true");
    await expect(transition).toHaveAttribute("data-kind", "umbau");
    await expect(transition).toContainText("Zweites Lied");
    await expect(page.getByTestId("motto")).toContainText("Zweites Lied");
    // sobald die neue Bühne steht, geht das Licht wieder an
    await expect(transition).toHaveAttribute("data-visible", "false", { timeout: 15_000 });

    // Lieblingssong bis zum Ende gespielt → das Publikum ruft nach einer Zugabe
    await expect(page.getByTestId("badge-saved")).toBeVisible();
    progressMs = 195_000;
    await poll();
    // erst wechseln, wenn das Dashboard die neue Position wirklich übernommen hat (langsame CI-Rechner)
    await expect(page.getByTestId("progress")).toContainText("3:1");
    state = "c";
    progressMs = 1000;
    await poll();
    await expect(transition).toHaveAttribute("data-kind", "zugabe");
    await expect(page.getByTestId("zugabe")).toHaveText("Zugabe! Zugabe!");
    await expect(transition).toContainText("Drittes Lied");
    await expect(page.locator("[data-evening=zugabe]")).toHaveCount(1);
  });

  test("Songwechsel ohne Pause nach einem ausgespielten Song: kein Umbau, der Abend läuft weiter", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    let state: "a" | "b" = "a";
    let progressMs = 1000;
    const names = { a: "Testlied", b: "Zweites Lied" };
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({
        json: { state: "playing", progressMs, fetchedAt: 0, track: { ...track, id: state, name: names[state] } },
      }),
    );
    // kein Lieblingssong: keine Zugabe-Rufe
    await page.route("**/api/personal?*", (r) => r.fulfill({ json: { user: { trackSaved: false, artists: {} } } }));
    const poll = () => page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    const transition = page.getByTestId("song-transition");
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    progressMs = 195_000;
    await poll();
    await expect(page.getByTestId("progress")).toContainText("3:1");
    state = "b";
    progressMs = 1000;
    await poll();
    await expect(transition).toHaveAttribute("data-kind", "fliessend");
    await expect(transition).toContainText("Ohne Pause weiter");
    await expect(transition).toContainText("Zweites Lied");
    await expect(transition).toHaveAttribute("data-visible", "false", { timeout: 15_000 });
  });

  const techno = { genre: "techno", buehne: "lagerhalle" };
  const rap = { genre: "german hip hop", buehne: "hinterhof" };
  const rock = { genre: "deutschrock", buehne: "zeche" };
  for (const [von, nach, raus, rein, zeile, geraeusche = true] of [
    [techno, techno, "mix", "mix", "Im Mix"],
    [rap, rap, "cut", "cut", "Cut!"],
    [rock, rock, "anzaehler", "anzaehler", "Gleich weiter"],
    [rap, techno, "aufdrehen", "drop", "Jetzt Techno"],
    [techno, rock, "bremse", "anzaehler", "Jetzt Rock"],
    [rock, techno, "wirbel", "drop", "Jetzt Techno", false],
  ] as const)
    test(`Übergabe (${raus} → ${rein}): ${von.genre} auf ${nach.genre} läuft ohne Abgang durch, trotz Like ohne Zugabe`, async ({
      page,
    }) => {
      // nur DJ-Geräusche, keine Publikumsgeräusche: zu hören ist allein, was zwischen zwei Songs vom Pult kommt
      await page.addInitScript(
        (djSound) => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true, djSound })),
        geraeusche,
      );
      await page.addInitScript(tonMesser);
      let state: "a" | "b" = "a";
      let stelle = { ms: 1000, seit: 0 };
      // die Zeit steht, damit eine langsame Seite nichts verpasst; für den Zug beim Cut in der letzten Sekunde muss sie laufen
      const springe = (ms: number, laeuft = false) => (stelle = { ms, seit: laeuft ? Date.now() : 0 });
      // verschiedene Künstler: sonst hielte schon der Tour-Look die Bühne fest
      const songs = {
        a: { ...track, id: "a", name: "Testlied", artists: [{ id: "ka", name: "Erster DJ" }] },
        b: { ...track, id: "b", name: "Zweites Lied", artists: [{ id: "kb", name: "Zweiter DJ" }] },
      };
      await page.route("**/api/now-playing", (route) =>
        route.fulfill({
          json: {
            state: "playing",
            progressMs: stelle.ms + (stelle.seit && Date.now() - stelle.seit),
            fetchedAt: 0,
            track: songs[state],
          },
        }),
      );
      await page.route("**/api/up-next", (r) => r.fulfill({ json: { track: state === "a" ? songs.b : null } }));
      // instrumental – die Regie des nächsten Songs lädt erst nach dieser Antwort
      await page.route("**/api/lyrics?*", (r) => r.fulfill({ json: { lyrics: null, attempts: [] } }));
      let regie = 0;
      await page.route("**/api/show?*", (r) => {
        const neu = new URL(r.request().url()).searchParams.get("track") === "b";
        if (neu) regie++;
        return r.fulfill({
          json: {
            genres: [(neu ? nach : von).genre],
            mood: "energetisch",
            brief: null,
            source: { tags: "lastfm", brief: null },
          },
        });
      });
      await page.route("**/api/personal?*", (r) => r.fulfill({ json: { user: { trackSaved: true, artists: {} } } }));
      const poll = () => page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
      await page.goto("/");
      await expect(page.getByTestId("now-playing")).toContainText("Testlied");
      const buehne = page.locator("[data-theme]");
      // Ton gibt es im Browser erst nach einer Berührung
      await page.mouse.click(5, 5);
      // die Bühne der Richtung, sobald die Regie das Genre kennt
      await expect(buehne).toHaveAttribute("data-theme", von.buehne, { timeout: 30_000 });
      // 40 s vor Schluss: der nächste Song wird vorgeladen
      springe(track.duration_ms - 40_000);
      await poll();
      await expect(page.locator(`[data-nahtlos='${raus}']`)).toHaveCount(1, { timeout: 30_000 });
      springe(track.duration_ms - 5_000);
      await poll();
      await expect(page.getByTestId("up-next")).toHaveAttribute("data-visible", "true");
      if (geraeusche && raus !== "mix" && raus !== "anzaehler")
        // stand die Seite gerade still, noch einmal von vorn
        await expect(async () => {
          springe(track.duration_ms - 5_000, true);
          await poll();
          await expect.poll(() => pegelVon(page), { timeout: 6_000, intervals: [200] }).toBeGreaterThan(0.002);
        }).toPass({ timeout: 30_000 });
      else {
        // so lange, dass man es längst hörte
        springe(track.duration_ms - 4_000, true);
        await poll();
        for (let i = 0; i < 9; i++) {
          expect(await pegelVon(page)).toBe(0);
          await page.waitForTimeout(400);
        }
      }
      state = "b";
      springe(1000);
      await poll();
      const transition = page.getByTestId("song-transition");
      await expect(transition).toHaveAttribute("data-kind", rein);
      // mit dem neuen Song ist es still
      await expect.poll(() => pegelVon(page)).toBeLessThan(0.0005);
      await expect(transition).toContainText(zeile);
      // erst wenn der neue Song sein Genre kennt (vorgeladen und noch einmal geholt), wechselte die Bühne ohne die Regel
      await expect.poll(() => regie).toBeGreaterThan(1);
      await expect(transition).toHaveAttribute("data-visible", "false", { timeout: 15_000 });
      await expect(buehne).toHaveAttribute("data-theme", nach.buehne);
    });

  test("Umbaupause: angehalten lebt die Bühne weiter, die Setlist hängt aus – mit der Musik ist sie weg", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    const id = "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa1";
    /** Spotify-Kennungen haben 22 Zeichen */
    const nr = (s: string) => s.padStart(22, "x");
    let state = "playing";
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({ json: { state, progressMs: 60_000, fetchedAt: 0, kontext: id, track: { ...track, id: nr("b2") } } }),
    );
    const song = (title: string, uri: string) => ({
      title,
      artist: "Hauptkünstler",
      uri: `spotify:track:${nr(uri)}`,
      durationMs: 200_000,
    });
    await page.route("**/api/playlists/programm*", (r) =>
      r.fulfill({
        json: {
          programm: {
            id,
            art: "playlist",
            name: "Sommer 2026",
            total: 3,
            songs: [song("Eröffnung", "a1"), song(track.name, "b2")],
          },
          gemischt: false,
          naechste: [song("Schlusslied", "c3")],
        },
      }),
    );
    const poll = () => page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    const setlist = page.getByTestId("pausen-setlist");
    await expect(setlist).toHaveCount(0);
    state = "paused";
    await poll();
    await expect(setlist).toBeVisible({ timeout: 15_000 });
    await expect(setlist).toContainText("Sommer 2026");
    await expect(page.getByTestId("pausen-stand")).toHaveText("Kurze Pause · Song 2 von 3");
    // auf niedrigen Bildschirmen (1024×600) fehlen die schon gespielten Songs auf dem Zettel
    const klein = (page.viewportSize()?.height ?? 0) <= 620;
    await expect(setlist.getByRole("listitem")).toHaveText([...(klein ? [] : [/Eröffnung/]), /Testlied/, /Schlusslied/]);
    // die Kamera wandert, sobald das Saallicht an ist
    await expect(page.locator('[data-umbau]:not([data-umbau=""])')).toHaveCount(1, { timeout: 30_000 });
    state = "playing";
    await poll();
    await expect(setlist).toHaveCount(0);
    await expect(page.locator('[data-umbau]:not([data-umbau=""])')).toHaveCount(0, { timeout: 30_000 });
  });

  test("Playlist mit eigener Handschrift: Bühne und Motto gelten, von Hand umstellen geht vor", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true, stage: "jazz" })),
    );
    const mit = "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa1";
    const ohne = "spotify:playlist:aaaaaaaaaaaaaaaaaaaaa2";
    const nr = "b2".padStart(22, "x");
    let kontext = mit;
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({
        json: { state: "playing", progressMs: 1000, fetchedAt: 0, kontext, track: { ...track, id: nr }, user: "Test" },
      }),
    );
    await page.route("**/api/playlists/programm*", (r) => {
      const id = new URL(r.request().url()).searchParams.get("kontext");
      const songs = [{ title: track.name, artist: "Hauptkünstler", uri: `spotify:track:${nr}` }];
      return r.fulfill({
        json: {
          programm: { id, art: "playlist", name: "Sommer 2026", total: 9, songs },
          stil: id === mit ? { buehne: "strand", motto: "Omas 80. Geburtstag" } : null,
          gemischt: false,
          naechste: [],
        },
      });
    });
    await page.goto("/");
    const buehne = page.locator("[data-theme]");
    await expect(buehne).toHaveAttribute("data-theme", "strand", { timeout: 30_000 });
    await expect(page.getByTestId("motto")).toContainText("Omas 80. Geburtstag");
    await expect(page.getByTestId("programm-zeile")).toHaveText("Sommer 2026 · Song 1 von 9");
    // von Hand umgestellt: gilt, obwohl die Playlist weiterläuft
    await expect(page.getByTestId("stage-toggle")).toHaveText("Bühne: Strand");
    await tapControl(page, page.getByTestId("stage-toggle"));
    await expect(buehne).toHaveAttribute("data-theme", "lagerhalle", { timeout: 30_000 });
    // andere Playlist ohne Handschrift: wie eingestellt
    kontext = ohne;
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await expect(page.getByTestId("programm-zeile")).toContainText("Sommer 2026 · Song 1 von 9");
    await expect(buehne).toHaveAttribute("data-theme", "lagerhalle");
  });

  test("Deutschrock-Konzert: die Zeche steht den ganzen Abend, auch beim Techno-Song; von Hand umstellen geht vor", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true, stage: "auto" })),
    );
    const nr = (s: string) => s.padStart(22, "x");
    const songs = [
      { ...track, id: nr("a1"), name: "Testlied", artists: [{ id: "ka", name: "Erste Band" }] },
      { ...track, id: nr("b2"), name: "Zweites Lied", artists: [{ id: "kb", name: "Zweite Band" }] },
    ];
    let platz = 0;
    let regie = "";
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({ json: { state: "playing", progressMs: 1000, fetchedAt: 0, track: songs[platz] } }),
    );
    await page.route("**/api/lyrics?*", (r) => r.fulfill({ json: { lyrics: null, attempts: [] } }));
    // ohne die Regel stünde jeder Techno-Song in der Fabrikhalle
    await page.route("**/api/show?*", (r) => {
      regie += new URL(r.request().url()).searchParams.get("track");
      return r.fulfill({
        json: { genres: ["techno"], mood: "energetisch", brief: null, source: { tags: "lastfm", brief: null } },
      });
    });
    await page.route("**/api/playlists/programm*", (r) =>
      r.fulfill({
        json: {
          programm: {
            id: "spotify:collection",
            art: "konzert",
            name: "Lieblingssongs: Deutschrock",
            richtungen: ["deutschrock"],
            total: 2,
            songs: songs.map((s) => ({ title: s.name, artist: s.artists[0]!.name, uri: `spotify:track:${s.id}` })),
          },
          stil: null,
          gemischt: null,
          naechste: [],
        },
      }),
    );
    await page.goto("/");
    const buehne = page.locator("[data-theme]");
    await expect(buehne).toHaveAttribute("data-theme", "zeche", { timeout: 30_000 });
    // zum ersten Song steht der Name des Abends auf der Wand (lib/stage/eroeffnung.ts), am Ende des letzten noch einmal (abendfinale.ts)
    await expect(buehne).toHaveAttribute("data-abend", "DEUTSCHROCK-ABEND");
    await expect(buehne).not.toHaveAttribute("data-abendfinale");
    platz = 1;
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await expect(page.getByTestId("now-playing")).toContainText("Zweites Lied");
    await expect.poll(() => regie).toContain(songs[1]!.id);
    await expect(buehne).toHaveAttribute("data-theme", "zeche");
    await expect(buehne).toHaveAttribute("data-abendfinale", "1");
    await tapControl(page, page.getByTestId("stage-toggle"));
    await expect(buehne).not.toHaveAttribute("data-theme", "zeche", { timeout: 30_000 });
  });

  test("Albumabend: das Bühnenbild bleibt, und zwischen den Songs gibt es keinen Umbau", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true, stage: "auto" })),
    );
    const kontext = "spotify:album:aaaaaaaaaaaaaaaaaaaaa1";
    const songs = [1, 2, 3, 4].map((n) => ({
      title: `Albumsong ${n}`,
      artist: `Künstler ${n}`,
      uri: `spotify:track:${`al${n}`.padStart(22, "x")}`,
    }));
    let nr = 0;
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({
        json: {
          state: "playing",
          progressMs: 1000,
          fetchedAt: 0,
          kontext,
          track: {
            ...track,
            id: songs[nr]!.uri.slice(14),
            name: songs[nr]!.title,
            artists: [{ id: `k${nr}`, name: songs[nr]!.artist }],
          },
          user: "Test",
        },
      }),
    );
    await page.route("**/api/playlists/programm*", (r) =>
      r.fulfill({
        json: {
          programm: { id: kontext, art: "album", name: "Amore", total: 4, songs },
          stil: null,
          gemischt: false,
          naechste: [],
        },
      }),
    );
    await page.goto("/");
    const buehne = page.locator("[data-theme]");
    await expect(page.getByTestId("programm-zeile")).toContainText("Amore · Song 1 von 4", { timeout: 30_000 });
    const erste = await buehne.getAttribute("data-theme");
    // Sampler: jeder Song von einem anderen Künstler, sonst hielte schon der Tour-Look (`useTourTheme`) die Bühne fest;
    // so wechselte sie ohne Albumabend bei jedem Song, und nach einem nicht ausgespielten Song käme der Umbau
    for (nr = 1; nr < 4; nr++) {
      await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
      await expect(page.getByTestId("programm-zeile")).toContainText(nr === 3 ? "Letzter Song" : `Song ${nr + 1} von 4`, {
        timeout: 30_000,
      });
      await expect(page.getByTestId("song-transition")).toHaveAttribute("data-kind", "fliessend");
      await expect(buehne).toHaveAttribute("data-theme", erste!);
    }
  });

  test("Regie lernt: nach dem Song meldet der Bildschirm, was gefallen hat – Durchblättern nicht", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true })));
    let id = "g1";
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({
        json: { state: "playing", progressMs: 20_000, fetchedAt: 0, track: { ...track, id, name: `Lied ${id}` } },
      }),
    );
    await page.route("**/api/like", (r) => r.fulfill({ json: { ok: true } }));
    const effekt = (n: string, kind: string, from: string) => ({ id: n, createdAt: Date.now(), type: "effekt", kind, from });
    let commands: unknown[] = [effekt("c1", "co2", "konto"), effekt("c2", "konfetti", "gast")];
    let abgeholt = false;
    await page.route("**/api/song-context", (r) => {
      const offen = id === "g1" ? commands : [];
      if (offen.length) abgeholt = true;
      commands = [];
      return r.fulfill({ json: { commands: offen, remote: true, schnell: true } });
    });
    const berichte: Record<string, unknown>[] = [];
    await page.route("**/api/geschmack", (r) => {
      if (r.request().method() === "POST") berichte.push(r.request().postDataJSON() as Record<string, unknown>);
      return r.fulfill({ json: { geschmack: {} } });
    });
    const wechsel = async (neu: string) => {
      id = neu;
      await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
      await expect(page.getByTestId("now-playing")).toContainText(`Lied ${neu}`);
    };
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Lied g1");
    await expect(page.locator("[data-quality]")).toBeAttached({ timeout: 30_000 });
    await expect.poll(() => abgeholt, { timeout: 15_000 }).toBe(true);
    // so lange muss ein Song laufen, damit Überspringen etwas aussagt (MIN_GEHOERT_MS)
    await page.waitForTimeout(11_000);
    await wechsel("g2");
    await expect.poll(() => berichte.length).toBe(1);
    expect(berichte[0]).toMatchObject({ trackKey: expect.stringContaining("g1"), effekte: { co2: 1 }, uebersprungen: true });
    // der Effekt des Gasts fehlt (toMatchObject ließe ihn durchgehen)
    expect(berichte[0]!.effekte).toEqual({ co2: 1 });
    expect(berichte[0]).toHaveProperty("buehne");
    // gleich weitergeblättert: keine Meldung
    await wechsel("g3");
    await page.waitForTimeout(500);
    expect(berichte).toHaveLength(1);
  });

  test("Vorgriff: im Outro kündigt das Licht den nächsten Song der Warteschlange an", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true, stage: "club" })),
    );
    let progressMs = 60_000;
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({ json: { state: "playing", progressMs, fetchedAt: 0, track, user: "Test" } }),
    );
    await page.route("**/api/up-next", (route) =>
      route.fulfill({ json: { track: { ...track, id: "danach", name: "Danach", artists: [{ id: "b1", name: "Andere" }] } } }),
    );
    await page.goto("/");
    const buehne = page.locator("canvas[data-camera]");
    await expect(buehne).toBeAttached({ timeout: 30_000 });
    await expect(buehne).not.toHaveAttribute("data-vorgriff", "1");
    // kurz vor Schluss: der nächste Titel kommt samt Farben aus dem Cover, das Licht wandert
    progressMs = track.duration_ms - 6000;
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await expect(buehne).toHaveAttribute("data-vorgriff", "1", { timeout: 15_000 });
  });

  test("Umbaupause: der Saal plaudert leise (Publikumsgeräusche) und verstummt mit der Musik", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true, crowdSound: true }));
    });
    await page.addInitScript(tonMesser);
    let state = "playing";
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({ json: { state, progressMs: 60_000, fetchedAt: 0, track, user: "Test" } }),
    );
    const poll = () => page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    const pegel = () => pegelVon(page);
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    // Ton gibt es im Browser erst nach einer Berührung
    await page.mouse.click(5, 5);
    expect(await pegel()).toBe(0);
    state = "paused";
    await poll();
    await expect.poll(pegel, { timeout: 30_000 }).toBeGreaterThan(0.002);
    // leise: deutlich unter dem Applaus
    expect(await pegel()).toBeLessThan(0.015);
    state = "playing";
    await poll();
    await expect.poll(pegel, { timeout: 15_000 }).toBeLessThan(0.0005);
  });

  test("Deutschrock: die Menge singt Arm in Arm hörbar mit und verstummt, sobald die Musik anhält", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true, crowdSound: true })),
    );
    await page.addInitScript(tonMesser);
    let state = "playing";
    // die Stelle im Song läuft mit
    let ab = { ms: 60_000, seit: Date.now() };
    const stelle = () => (state === "paused" ? ab.ms : ab.ms + Date.now() - ab.seit);
    const lied = { ...track, id: "e2e-mitsingen", name: "Mitsinglied", duration_ms: neonlicht.track.durationMs };
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({ json: { state, progressMs: stelle(), fetchedAt: 0, track: lied, user: "Test" } }),
    );
    // die erste Zeile dieses Refrains viermal so lang: hielte die Menge nicht mit der Musik an, sänge sie noch gut zehn Sekunden
    const lines = neonlicht.lyrics!.lines.map((l) => {
      if (Math.abs(l.startMs - 88_500) > 1) return l;
      const lang = (ms: number) => l.startMs + 4 * (ms - l.startMs);
      const words = l.words?.map((w) => ({ ...w, syllables: undefined, startMs: lang(w.startMs), endMs: lang(w.endMs) }));
      return { ...l, words, endMs: lang(l.endMs) };
    });
    await page.route("**/api/lyrics?*", (r) => r.fulfill({ json: { lyrics: { ...neonlicht.lyrics, lines }, attempts: [] } }));
    const poll = () => page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await page.goto("/?deutschrock=1");
    await expect(page.locator("canvas[data-camera]")).toBeAttached({ timeout: 40_000 });
    await page.mouse.click(5, 5);
    // der zweite Refrain (88–104 s): alle legen sich die Arme um die Schultern und singen
    ab = { ms: 87_000, seit: Date.now() };
    await poll();
    await expect.poll(() => pegelVon(page), { timeout: 15_000, intervals: [100] }).toBeGreaterThan(0.004);
    ab = { ms: stelle(), seit: Date.now() };
    state = "paused";
    await poll();
    await expect.poll(() => pegelVon(page), { timeout: 8000, intervals: [100] }).toBeLessThan(0.0005);
  });

  test("Songwechsel und Stille werden übernommen", async ({ page }) => {
    let state: "a" | "b" | "idle" = "a";
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({
        json:
          state === "idle"
            ? { state: "idle", user: "Test" }
            : {
                state: "playing",
                progressMs: 1000,
                fetchedAt: 0,
                track: state === "a" ? track : { ...track, id: "b", name: "Zweites Lied" },
              },
      }),
    );
    await page.goto("/");
    await expect(page.getByTestId("now-playing")).toContainText("Testlied");
    state = "b";
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await expect(page.getByTestId("now-playing")).toContainText("Zweites Lied");
    state = "idle";
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await expect(page.getByTestId("idle")).toContainText("Hallo Test");
  });
});
