import { expect, test } from "@playwright/test";

test("Einstellungen: Heimatort und Umkreis setzen, Fehler anzeigen, zurücksetzen", async ({ page }) => {
  let area = { name: "Wien", lat: 48.2082, lon: 16.3738, radiusKm: 200, custom: false };
  const puts: unknown[] = [];
  await page.route("**/api/prefs", async (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { area } });
    const b = r.request().postDataJSON() as { home?: string | null; radiusKm?: number | null };
    puts.push(b);
    if (b.home === "Atlantis") return r.fulfill({ status: 404, json: { error: "„Atlantis“ wurde nicht gefunden." } });
    if (b.home) area = { ...area, name: b.home, lat: 48.3, lon: 14.29, custom: true };
    if (b.radiusKm) area = { ...area, radiusKm: b.radiusKm, custom: true };
    if (b.home === null) area = { name: "Wien", lat: 48.2082, lon: 16.3738, radiusKm: 200, custom: false };
    return r.fulfill({ json: { area } });
  });
  await page.goto("/einstellungen");
  await expect(page.getByTestId("current-area")).toHaveText("Wien · 200 km (Standard)");

  await page.getByTestId("place-input").fill("Linz");
  await page.getByRole("button", { name: "Übernehmen" }).click();
  await expect(page.getByTestId("current-area")).toHaveText("Linz · 200 km");
  await expect(page.getByTestId("settings-message")).toHaveText("Heimatort gespeichert.");

  await page.getByRole("button", { name: "100 km" }).click();
  await expect(page.getByTestId("current-area")).toHaveText("Linz · 100 km");
  await expect(page.getByRole("button", { name: "100 km" })).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("place-input").fill("Atlantis");
  await page.getByRole("button", { name: "Übernehmen" }).click();
  await expect(page.getByTestId("settings-message")).toHaveText("„Atlantis“ wurde nicht gefunden.");
  await expect(page.getByTestId("current-area")).toHaveText("Linz · 100 km");

  await page.getByRole("button", { name: "Auf Standard zurücksetzen" }).click();
  await expect(page.getByTestId("current-area")).toHaveText("Wien · 200 km (Standard)");
  expect(puts).toEqual([{ home: "Linz" }, { radiusKm: 100 }, { home: "Atlantis" }, { home: null, radiusKm: null }]);
});

test("Einstellungen ohne Anmeldung: Hinweis zum Anmelden", async ({ page }) => {
  await page.goto("/einstellungen");
  await expect(page.getByTestId("settings")).toContainText("mit Spotify anmelden");
});

test("Einstellungs-API nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/prefs")).status()).toBe(401);
  expect((await request.put("/api/prefs", { data: { radiusKm: 100 } })).status()).toBe(401);
});

test("Einstellungen: eigener Avatar für einen Künstler", async ({ page }) => {
  const area = { name: "Wien", lat: 48.2082, lon: 16.3738, radiusKm: 200, custom: false };
  let artistAvatars: Record<string, { name: string; avatarId: string; outfit?: string }> = {};
  let avatarStyle = "gemischt";
  const puts: unknown[] = [];
  await page.route("**/api/prefs", async (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { area, artistAvatars, avatarStyle } });
    const b = r.request().postDataJSON() as {
      artistAvatar?: { name: string; avatarId: string | null; outfit?: string };
      avatarStyle?: string;
    };
    puts.push(b);
    if (b.avatarStyle) {
      avatarStyle = b.avatarStyle;
      return r.fulfill({ json: { area, artistAvatars, avatarStyle } });
    }
    if (!b.artistAvatar) return r.fulfill({ status: 400, json: { error: "?" } });
    const key = b.artistAvatar.name.toLowerCase();
    if (b.artistAvatar.avatarId === null)
      artistAvatars = Object.fromEntries(Object.entries(artistAvatars).filter(([k]) => k !== key));
    else artistAvatars = { ...artistAvatars, [key]: { ...b.artistAvatar, avatarId: b.artistAvatar.avatarId } };
    return r.fulfill({ json: { area, artistAvatars, avatarStyle } });
  });
  // Vorschläge aus dem laufenden Song und den letzten Songs
  await page.route("**/api/song-context", (r) =>
    r.fulfill({
      json: {
        snapshot: {
          artists: [
            { name: "Mira Sol", role: "main" },
            { name: "Kai Vento", role: "feature" },
          ],
        },
      },
    }),
  );
  await page.route("**/api/recent", (r) =>
    r.fulfill({ json: { source: "lastfm", tracks: [{ artist: "Mira Sol" }, { artist: "Lena Brandt" }] } }),
  );
  await page.goto("/einstellungen");
  const section = page.getByTestId("artist-avatars");
  await expect(section.getByRole("button", { name: "Lena Brandt" })).toBeVisible();
  await expect(section.getByRole("button", { name: "Mira Sol" })).toHaveCount(1);

  await expect(page.getByTestId("artist-save")).toBeDisabled();
  await section.getByRole("button", { name: "Mira Sol" }).click();
  await expect(page.getByTestId("artist-input")).toHaveValue("Mira Sol");
  await page.getByTestId("avatar-velvet-jazz").click();
  await section.getByRole("radio", { name: "Gold" }).click();
  // Baukasten: Zylinder, Sonnenbrille, groß, pinke Leuchtstreifen
  await page.getByTestId("avatar-kit").locator("summary").click();
  await page.getByTestId("hat-zylinder").click();
  await page.getByTestId("kostuem-federboa").click();
  await section.getByRole("radiogroup", { name: "Sonnenbrille" }).getByRole("radio", { name: "Ja" }).click();
  await section.getByRole("radiogroup", { name: "Größe" }).getByRole("radio", { name: "Groß" }).click();
  await page.getByTestId("trim-ff3d7f").click();
  await page.getByTestId("artist-save").click();
  await expect(page.getByTestId("settings-message")).toContainText("Mira Sol tritt jetzt als Velvet Jazz auf.");
  await expect(page.getByTestId("artist-avatar-list")).toContainText("Velvet Jazz · Gold · Zylinder · Brille · Federboa · Groß");

  // Avatar-Stil: nur Chibis
  await expect(page.getByTestId("avatar-style-gemischt")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("avatar-style-chibi").click();
  await expect(page.getByTestId("settings-message")).toContainText("Chibis");
  await expect(page.getByTestId("avatar-style-chibi")).toHaveAttribute("aria-checked", "true");

  await section.getByRole("button", { name: "Entfernen" }).click();
  await expect(page.getByTestId("artist-avatar-list")).toHaveCount(0);
  expect(puts).toEqual([
    {
      artistAvatar: {
        name: "Mira Sol",
        avatarId: "velvet-jazz",
        outfit: "gold",
        trim: "#ff3d7f",
        look: { hat: "zylinder", kostuem: "federboa", glasses: true, height: 1.1 },
      },
    },
    { avatarStyle: "chibi" },
    { artistAvatar: { name: "Mira Sol", avatarId: null } },
  ]);
});

test("Einstellungen: Bildschirm nachts aus", async ({ page }) => {
  const area = { name: "Wien", lat: 48.2082, lon: 16.3738, radiusKm: 200, custom: false };
  let quietHours: { from: string; to: string } | null = null;
  const puts: unknown[] = [];
  await page.route("**/api/prefs", async (r) => {
    if (r.request().method() === "PUT") {
      const b = r.request().postDataJSON() as { quietHours: { from: string; to: string } | null };
      puts.push(b);
      quietHours = b.quietHours;
    }
    return r.fulfill({ json: { area, artistAvatars: {}, quietHours } });
  });
  await page.goto("/einstellungen");
  await expect(page.getByTestId("quiet-hours-current")).toContainText("Aus");
  await page.getByTestId("quiet-from").fill("22:30");
  await page.getByTestId("quiet-save").click();
  await expect(page.getByTestId("quiet-hours-current")).toHaveText("Ruhezeit 22:30–07:00 Uhr");
  await page.getByTestId("quiet-off").click();
  await expect(page.getByTestId("quiet-hours-current")).toContainText("Aus");
  expect(puts).toEqual([{ quietHours: { from: "22:30", to: "07:00" } }, { quietHours: null }]);
});

test("Ruhezeit: Bildschirm schwarz ohne Musik, Antippen weckt, mit Musik immer an", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-20T02:00:00"));
  // angehaltene Demo = keine Musik
  await page.goto("/?demo=neonlicht&t=46000&ruhe=23:00-07:00&qualitaet=niedrig");
  const overlay = page.getByTestId("quiet-hours");
  await expect(overlay).toHaveAttribute("data-off", "true");
  await overlay.click();
  await expect(overlay).toHaveAttribute("data-off", "false");
  // laufende Demo = Musik: keine Ruhezeit
  await page.goto("/?demo=neonlicht&ruhe=23:00-07:00&qualitaet=niedrig");
  await expect(overlay).toHaveAttribute("data-off", "false");
  // außerhalb der Ruhezeit
  await page.clock.setFixedTime(new Date("2026-11-20T12:00:00"));
  await page.goto("/?demo=neonlicht&t=46000&ruhe=23:00-07:00&qualitaet=niedrig");
  await expect(overlay).toHaveAttribute("data-off", "false");
});

test("Song-Gedächtnis nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/song-memory?track=x")).status()).toBe(401);
  expect((await request.post("/api/song-memory", { data: { trackKey: "x", drops: [1000] } })).status()).toBe(401);
});

test("Einstellungen: Spotify Canvas wählen (ab Werk aus)", async ({ page }) => {
  await page.route("**/api/prefs", (r) =>
    r.request().method() === "GET"
      ? r.fulfill({ json: { area: { name: "Wien", lat: 48.2, lon: 16.37, radiusKm: 200, custom: false } } })
      : r.fulfill({ json: {} }),
  );
  await page.goto("/einstellungen");
  const section = page.getByTestId("canvas-settings");
  await expect(section.getByTestId("canvas-aus")).toHaveAttribute("aria-pressed", "true");
  await section.getByTestId("canvas-buehne").click();
  await expect(section.getByTestId("canvas-buehne")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ss_settings") ?? "{}").canvas)).toBe("buehne");
});

test("Einstellungen: KI verwenden an/aus (ab Werk an)", async ({ page }) => {
  await page.route("**/api/prefs", (r) =>
    r.request().method() === "GET"
      ? r.fulfill({ json: { area: { name: "Wien", lat: 48.2, lon: 16.37, radiusKm: 200, custom: false } } })
      : r.fulfill({ json: {} }),
  );
  await page.goto("/einstellungen");
  const section = page.getByTestId("ai-settings");
  await expect(section.getByTestId("ai-on")).toHaveAttribute("aria-pressed", "true");
  await section.getByTestId("ai-off").click();
  await expect(section.getByTestId("ai-off")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ss_settings") ?? "{}").ai)).toBe(false);
});

test("KI aus: der Kiosk fragt die Regie ohne KI (ki=0) und keine Übersetzung an", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", ai: false })));
  const track = {
    id: "4uLU6hMCjMI75M1A2tKUQE",
    type: "track",
    name: "Regellied",
    duration_ms: 200_000,
    explicit: false,
    artists: [{ id: "0OdUWJ0sBjDrqHygGUXeCF", name: "Band" }],
    album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  };
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "playing", progressMs: 1000, fetchedAt: 0, track, user: "T" } }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  let translate = 0;
  await page.route("**/api/lyrics/translate?*", (r) => (translate++, r.fulfill({ json: { status: "ok", byText: {} } })));
  const shows: string[] = [];
  await page.route("**/api/show?*", (r) => {
    shows.push(new URL(r.request().url()).searchParams.get("ki") ?? "");
    return r.fulfill({ json: { genres: [], brief: null, source: { tags: "keine", brief: null, reason: "aus" } } });
  });
  await page.goto("/");
  await expect.poll(() => shows.length).toBeGreaterThan(0);
  expect(shows.every((k) => k === "0")).toBe(true);
  expect(translate).toBe(0);
});

test("Einstellungen: Show-Profil und Bildmodus (ab Werk Standard)", async ({ page }) => {
  await page.route("**/api/prefs", (r) =>
    r.request().method() === "GET"
      ? r.fulfill({ json: { area: { name: "Wien", lat: 48.2, lon: 16.37, radiusKm: 200, custom: false } } })
      : r.fulfill({ json: {} }),
  );
  await page.goto("/einstellungen");
  const section = page.getByTestId("profil-settings");
  await expect(section.getByTestId("profil-standard")).toHaveAttribute("aria-pressed", "true");
  await expect(section.getByTestId("bildmodus-standard")).toHaveAttribute("aria-pressed", "true");
  await section.getByTestId("profil-wohnzimmer").click();
  await expect(section).toContainText("Ruhige Hintergrundshow (vom Profil)");
  await section.getByTestId("bildmodus-lyrics").click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ss_settings") ?? "{}")))
    .toMatchObject({ profil: "wohnzimmer", bildmodus: "lyrics" });
});

test("Bildmodus: Hintergrundshow ohne Lyrics und Kopfzeile, Lyrics im Vordergrund größer", async ({ page }) => {
  await page.goto("/?demo=neonlicht&t=20000&bildmodus=hintergrund");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByTestId("lyrics")).toHaveCount(0);
  await expect(page.getByTestId("progress")).toHaveCount(0);
  await page.goto("/?demo=neonlicht&t=20000&profil=karaoke");
  await expect(page.getByTestId("bildmodus-lyrics")).toHaveAttribute("data-bildmodus", "lyrics");
  await expect(page.getByTestId("bildmodus-schleier")).toBeVisible();
  await expect(page.getByTestId("lyrics")).toBeVisible();
});

test("Raumklang: Probehören klingt je Bühne anders nach", async ({ page }) => {
  // mitschreiben, welchen Raum der Browser baut
  await page.addInitScript(() => {
    const w = window as unknown as { raeume: Array<{ s: number; normalize: boolean }> };
    w.raeume = [];
    const echt = AudioContext.prototype.createConvolver;
    AudioContext.prototype.createConvolver = function () {
      const c = echt.call(this);
      setTimeout(() => w.raeume.push({ s: c.buffer?.duration ?? 0, normalize: c.normalize }));
      return c;
    };
  });
  const raeume = () => page.evaluate(() => (window as unknown as { raeume: Array<{ s: number; normalize: boolean }> }).raeume);
  await page.goto("/einstellungen");
  const karte = page.getByTestId("crowd-sound-settings");
  await expect(karte.getByTestId("raumklang-text")).toHaveText("kurzes Echo zwischen den Häusern");
  await karte.getByRole("button", { name: "▶ Applaus" }).click();
  await expect.poll(async () => (await raeume()).length).toBe(1);
  // derselbe Raum wird nicht noch einmal gebaut
  await karte.getByTestId("mitruf-probe-rap").click();
  await karte.getByTestId("raumklang-buehne").selectOption("zeche");
  await expect(karte.getByTestId("raumklang-text")).toHaveText("langer Nachhall zwischen den Hallen");
  await karte.getByTestId("mitruf-probe-rap").click();
  await expect.poll(async () => (await raeume()).length).toBe(2);
  const [hof, zeche] = await raeume();
  expect(zeche!.s).toBeGreaterThan(3 * hof!.s);
  // sonst regelte der Browser kurze Räume fast stumm
  expect([hof!.normalize, zeche!.normalize]).toEqual([false, false]);
});

test("Publikum probehören: Rap, Deutschrock und Techno klingen verschieden", async ({ page }) => {
  // mitschreiben, was der Browser an Stimmen und Pfeifen startet
  await page.addInitScript(() => {
    const w = window as unknown as { toene: string[] };
    w.toene = [];
    const echt = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const o = echt.call(this);
      setTimeout(() => w.toene.push(`${o.type}:${o.frequency.value > 2000 ? "pfiff" : "stimme"}`));
      return o;
    };
  });
  const toene = () => page.evaluate(() => (window as unknown as { toene: string[] }).toene.splice(0));
  await page.goto("/einstellungen");
  const karte = page.getByTestId("crowd-sound-settings");
  const hoere = async (ton: string) => {
    await karte.getByTestId(`mitruf-probe-${ton}`).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { toene: string[] }).toene.length)).toBeGreaterThan(0);
    return toene();
  };
  // Rufen und „Ohoho“ sind nur Stimmen, im Techno wird gepfiffen; im Deutschrock singen die meisten
  const rap = await hoere("rap");
  const rock = await hoere("deutschrock");
  expect(new Set([...rap, ...rock])).toEqual(new Set(["sawtooth:stimme"]));
  expect(rock.length).toBeGreaterThan(rap.length);
  // zwei Trillerpfeifen: zum Drop und in zwei Takten danach (geplante Tonhöhen der Pfiffe davor sind hier noch nicht abzulesen)
  expect((await hoere("techno")).filter((t) => t === "sine:pfiff")).toHaveLength(6);
});

test("DJ-Geräusche: erst aus, einschalten bleibt gespeichert, jedes lässt sich probehören", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { tempi: number[]; stimmen: number };
    w.tempi = [];
    w.stimmen = 0;
    const echt = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () {
      const q = echt.call(this);
      // nach zwei Sekunden: läuft es noch so schnell wie am Anfang?
      setTimeout(() => w.tempi.push(q.playbackRate.value), 2000);
      return q;
    };
    // beim Scratch gleitet eine Stimme mit
    const stimme = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      w.stimmen++;
      return stimme.call(this);
    };
  });
  const tempi = () => page.evaluate(() => (window as unknown as { tempi: number[] }).tempi);
  const stimmen = () => page.evaluate(() => (window as unknown as { stimmen: number }).stimmen);
  await page.goto("/einstellungen");
  const karte = page.getByTestId("dj-sound-settings");
  const an = karte.getByTestId("dj-sound-on");
  await expect(an).toHaveAttribute("aria-pressed", "false");
  await an.click();
  await expect(an).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(an).toHaveAttribute("aria-pressed", "true");
  for (const art of ["anstieg", "wirbel", "bremse"]) await karte.getByTestId(`dj-probe-${art}`).click();
  await expect.poll(async () => (await tempi()).length).toBe(3);
  // nur die Platte bremst
  const [anstieg, wirbel, bremse] = await tempi();
  expect([anstieg, wirbel]).toEqual([1, 1]);
  expect(bremse).toBeLessThan(0.8);
  // Cut: Scratch und langer Zug
  expect(await stimmen()).toBe(0);
  await karte.getByTestId("dj-probe-scratch").click();
  await expect.poll(stimmen).toBe(2);
});

test("Echtes Wetter: schneit es am Heimatort, schneit es auf der Freiluftbühne; abschaltbar", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("ss_settings"))
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", ai: false, stage: "festival" }));
  });
  const track = {
    id: "4uLU6hMCjMI75M1A2tKUQE",
    type: "track",
    name: "Regellied",
    duration_ms: 200_000,
    explicit: false,
    artists: [{ id: "0OdUWJ0sBjDrqHygGUXeCF", name: "Band" }],
    album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  };
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "playing", progressMs: 1000, fetchedAt: 0, track, user: "T" } }),
  );
  await page.route("**/api/prefs", (r) => r.fulfill({ json: { area: { name: "Wien", lat: 48.2082, lon: 16.3738 } } }));
  const fragen: string[] = [];
  await page.route("https://api.open-meteo.com/**", (r) => {
    fragen.push(new URL(r.request().url()).search);
    return r.fulfill({ json: { current: { weather_code: 71 } }, headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto("/");
  await expect(page.locator("[data-weather=schnee]")).toHaveCount(1);
  expect(fragen).toEqual(["?latitude=48.2&longitude=16.4&current=weather_code"]);

  await page.goto("/einstellungen");
  await expect(page.getByTestId("wetter-toggle")).toBeChecked();
  await page.getByTestId("wetter-toggle").uncheck();
  await page.goto("/");
  await expect(page.locator("[data-weather]")).toHaveCount(1);
  await expect(page.getByTestId("now-playing")).toBeVisible();
  expect(fragen).toEqual(["?latitude=48.2&longitude=16.4&current=weather_code"]);
});

test("Vorschau: Änderungen sind sofort in der Bühne im Rahmen zu sehen", async ({ page }) => {
  const area = { name: "Wien", lat: 48.2082, lon: 16.3738, radiusKm: 200, custom: false };
  await page.route("**/api/prefs", (r) => r.fulfill({ json: { area } }));
  await page.goto("/einstellungen");
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByTestId("vorschau-start").click();
  const buehne = page.frameLocator("iframe");
  await expect(buehne.getByTestId("dashboard")).toBeVisible({ timeout: 20_000 });

  // Geräte-Einstellung über den gemeinsamen Speicher
  await expect(buehne.getByTestId("bildmodus-schleier")).toHaveCount(0);
  await page.getByTestId("bildmodus-lyrics").click();
  await expect(buehne.getByTestId("bildmodus-schleier")).toHaveCount(1);
  await page.getByTestId("canvas-vollbild").click();
  await expect(buehne.getByTestId("canvas-background")).toBeVisible();

  // „Neu für dich“ springt zum Songende, die Fakten zur Einblendung der eingeschalteten Kategorie
  await page.getByTestId("discover-toggle").uncheck();
  await expect(page.getByTestId("vorschau-ende")).toHaveAttribute("aria-pressed", "true");
  await expect(buehne.getByTestId("discover-card")).toHaveCount(0);
  await page.getByTestId("discover-toggle").check();
  await expect(buehne.getByTestId("discover-card")).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("ticker-charts").click();
  await page.getByTestId("ticker-charts").click();
  await expect(buehne.getByTestId("fact-ticker")).toContainText("Aufrufe", { timeout: 10_000 });

  await page.getByTestId("vorschau-zu").click();
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("Nur die Vorschau darf in einem Rahmen stehen, und nur in dem der eigenen Adresse", async ({ request }) => {
  const kopf = async (pfad: string) => (await request.get(pfad)).headers();
  const vorschau = await kopf("/vorschau");
  expect(vorschau["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(vorschau["x-frame-options"]).toBe("SAMEORIGIN");
  for (const pfad of ["/", "/einstellungen", "/fernbedienung"]) {
    expect((await kopf(pfad))["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect((await kopf(pfad))["x-frame-options"]).toBe("DENY");
  }
});

test("Bildschirm holt den Stand neu, sobald auf der Einstellungsseite etwas geändert wurde", async ({ page }) => {
  const shared = {
    strobe: true,
    lamps: true,
    secondLine: "auto",
    stage: "auto",
    canvas: "aus",
    crowdSound: false,
  };
  let bildmodus = "standard";
  await page.route("**/api/prefs", (r) =>
    r.fulfill({
      json: { device: { settings: { ...shared, bildmodus }, at: bildmodus === "standard" ? 1 : Date.now() } },
    }),
  );
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "idle", user: "T" } }));
  let commands: unknown[] = [];
  let schnell = false;
  await page.route("**/api/commands", (r) => {
    const offen = commands;
    commands = [];
    return r.fulfill({ json: { commands: offen, remote: false, schnell } });
  });
  schnell = true;
  await page.goto("/");
  const gespeichert = () => page.evaluate(() => JSON.parse(localStorage.getItem("ss_settings") ?? "{}").bildmodus as string);
  await expect.poll(gespeichert, { timeout: 15_000 }).toBe("standard");
  bildmodus = "buehne";
  commands = [{ type: "einstellungen", id: "e1", createdAt: 0 }];
  await expect.poll(gespeichert, { timeout: 15_000 }).toBe("buehne");
});

test("Regie lernt deinen Geschmack: zeigen, vergessen, ausschalten", async ({ page }) => {
  await page.route("**/api/prefs", (r) => r.fulfill({ json: { area: { name: "Wien", lat: 48.2, lon: 16.4, radiusKm: 100 } } }));
  let kaputt = true;
  let geschmack: unknown = {
    buehnen: { strand: 6, club: -4 },
    buehnenGezeigt: { strand: 8, club: 12 },
    effekte: { feuerwerk: 5 },
    songs: 20,
  };
  await page.route("**/api/geschmack", (r) => {
    if (kaputt) return r.fulfill({ status: 500, json: {} });
    if (r.request().method() === "DELETE") geschmack = {};
    return r.fulfill({ json: { geschmack } });
  });
  await page.goto("/einstellungen");
  const karte = page.getByTestId("geschmack-settings");
  await expect(karte.getByTestId("zustand-fehler")).toBeVisible();
  kaputt = false;
  await karte.getByRole("button", { name: "Erneut versuchen" }).click();
  const worte = karte.getByTestId("geschmack-worte");
  await expect(worte).toContainText("Feuerwerk");
  await expect(worte).toContainText("Kommt seltener");
  await expect(karte).toContainText("Aus 20 Songs.");
  await karte.getByTestId("geschmack-vergessen").click();
  await expect(karte.getByTestId("geschmack-leer")).toContainText("Noch nichts gelernt");
  await karte.getByTestId("geschmack-aus").click();
  await expect(karte.getByTestId("geschmack-aus")).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ss_settings") ?? "{}").lernen as boolean)).toBe(false);
});

test("Gelernter Geschmack nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/geschmack")).status()).toBe(401);
  expect((await request.post("/api/geschmack", { data: { trackKey: "x" } })).status()).toBe(401);
  expect((await request.delete("/api/geschmack")).status()).toBe(401);
});
