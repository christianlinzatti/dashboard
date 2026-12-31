import { expect, test } from "@playwright/test";
import { seal } from "../../lib/server/crypto";
import type { GastStufe } from "../../lib/remote/stufen";
import { guestTag } from "../../lib/show/gaeste-lichter";

/** gleiches Geheimnis wie der Testserver (playwright.config.ts) */
const SECRET = "e2e-session-secret-mindestens-32-zeichen-lang";
const guestToken = (uid: string, s: GastStufe = "mitsteuern") =>
  seal({ k: "gast", uid, e: 0, exp: Date.now() + 3600_000, s }, SECRET, "gast");

const snapshot = (now: number) => ({
  trackKey: "t1",
  title: "Neonlicht",
  artists: [{ name: "Mira Sol", role: "main" }],
  album: "Demo",
  isPlaying: true,
  positionMs: 60_000,
  durationMs: 200_000,
  section: "chorus",
  activeSinger: null,
  bpm: 124,
  palette: { dominant: "#7b2cff", accent: "#ff4fd8" },
  light: null,
  updatedAt: now,
  stage: { id: "club", effects: ["pyro", "konfetti", "co2"] },
});

test("Fernbedienung: Song, Effekte der Bühne, Befehle und Wiedergabe", async ({ page }) => {
  const sent: unknown[] = [];
  const players: string[] = [];
  let alive = 0;
  await page.route("**/api/remote**", async (r) => {
    if (r.request().method() === "POST") {
      sent.push(r.request().postDataJSON());
      return r.fulfill({ json: { ok: true } });
    }
    if (new URL(r.request().url()).searchParams.get("alive") === "1") alive++;
    return r.fulfill({ json: { snapshot: snapshot(Date.now()) } });
  });
  await page.route("**/api/player/*", async (r) => {
    players.push(new URL(r.request().url()).pathname.split("/").pop()!);
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/fernbedienung");
  await expect(page.getByTestId("remote-connected")).toHaveAttribute("data-connected", "true");
  await expect(page.getByTestId("remote-song")).toContainText("Neonlicht");
  // nur Effekte, die die Bühne hat
  const fx = page.getByTestId("remote-effects");
  await expect(fx.getByRole("button")).toHaveText(["Funkenfontänen", "Konfetti", "CO₂-Nebel"]);
  await fx.getByRole("button", { name: "Konfetti" }).click();
  // sofort sichtbar, dann bestätigt (ohne ID vom Server: gleich als angekommen)
  await expect(page.getByTestId("remote-message")).toHaveText("✓ Konfetti!");
  await page.getByRole("button", { name: "Lyrics später" }).click();
  await page.getByRole("button", { name: "Bildschirm aus" }).click();
  await page.getByRole("button", { name: "Lagerhalle" }).click();
  await page.getByRole("button", { name: "Nächster Song" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await expect.poll(() => sent.length).toBe(4);
  expect(sent).toEqual([
    { command: { type: "effekt", kind: "konfetti" } },
    { command: { type: "versatz", deltaMs: 100 } },
    { command: { type: "bildschirm", on: false } },
    { command: { type: "buehne", value: "lagerhalle" } },
  ]);
  await expect.poll(() => players).toEqual(["next", "pause"]);
  // die Seite meldet sich als offen (schneller Abruf im Kiosk)
  expect(alive).toBeGreaterThanOrEqual(1);
});

test("Fernbedienung ohne Anmeldung: Hinweis; API nur mit Anmeldung", async ({ page, request }) => {
  await page.goto("/fernbedienung");
  await expect(page.getByTestId("remote")).toContainText("mit Spotify anmelden");
  expect((await request.get("/api/remote")).status()).toBe(401);
  expect((await request.post("/api/remote", { data: { command: { type: "effekt", kind: "konfetti" } } })).status()).toBe(401);
  expect((await request.get("/api/commands")).status()).toBe(401);
});

test("Fernbedienung mit Konto: Lautstärke, Springen, Lieblingssong, Warteschlange, Gäste einladen", async ({ page }) => {
  const sent: unknown[] = [];
  const players: Array<[string, unknown]> = [];
  let acks: Array<{ id: string; ok: boolean; detail?: string }> = [];
  await page.route("**/api/remote/stream**", (r) => r.abort());
  await page.route("**/api/remote/guest", (r) =>
    r.fulfill({ json: { url: "http://localhost/fernbedienung?gast=abc", expiresAt: Date.now() + 3600_000 } }),
  );
  await page.route(/\/api\/remote(\?.*)?$/, async (r) => {
    if (r.request().method() === "POST") {
      sent.push(r.request().postDataJSON());
      const id = `id-${sent.length}`;
      // der Bildschirm quittiert kurz darauf (der Lieblingssong scheitert)
      const cmd = (r.request().postDataJSON() as { command: { type: string } }).command;
      setTimeout(
        () => (acks = [...acks, cmd.type === "merken" ? { id, ok: false, detail: "Berechtigung fehlt" } : { id, ok: true }]),
        300,
      );
      return r.fulfill({ json: { ok: true, id } });
    }
    return r.fulfill({
      json: {
        snapshot: { ...snapshot(Date.now()), volume: 40, device: "Wohnzimmer", user: { trackSaved: false, artists: [] }, acks },
        role: "konto",
        remotes: { konto: 2, gast: 1 },
      },
    });
  });
  await page.route("**/api/player/**", async (r) => {
    const path = new URL(r.request().url()).pathname.replace("/api/player/", "");
    if (path === "queue" && r.request().method() === "GET")
      return r.fulfill({
        json: {
          queue: [
            { uri: "spotify:track:aaaaaaaaaa", title: "Nächstes Lied", artist: "X", durationMs: 1000 },
            { uri: "spotify:track:bbbbbbbbbb", title: "Übernächstes", artist: "Y", durationMs: 1000 },
          ],
          recent: [{ uri: "spotify:track:cccccccccc", title: "Vorhin", artist: "Z", durationMs: 1000 }],
        },
      });
    players.push([path, r.request().postDataJSON()]);
    return r.fulfill({ json: { ok: true } });
  });

  await page.goto("/fernbedienung");
  await expect(page.getByTestId("remote-song")).toContainText("Neonlicht");
  await expect(page.getByTestId("remote-devices")).toHaveText("3 Fernbedienungen (1 Gast)");
  await expect(page.getByTestId("remote-song")).toContainText("Spotify-Gerät: Wohnzimmer");
  await expect(page.getByTestId("remote-volume")).toHaveValue("40");

  // Lautstärke: direkt an Spotify, bestätigt
  await page.getByTestId("remote-volume").fill("65");
  await expect.poll(() => players).toContainEqual(["volume", { percent: 65 }]);
  await expect(page.getByTestId("remote-message")).toHaveText("✓ Lautstärke 65 %");

  // Springen
  await page.getByTestId("remote-seek").focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => players.find(([p]) => p === "seek")?.[1]).toMatchObject({ positionMs: expect.any(Number) });

  // Lieblingssong: über den Bildschirm, dessen Fehler kommt als Quittung zurück
  await page.getByTestId("remote-like").click();
  await expect(page.getByTestId("remote-like")).toHaveText("♥"); // sofort
  await expect.poll(() => sent).toContainEqual({ command: { type: "merken", on: true, trackKey: "t1" } });
  await expect(page.getByTestId("remote-message")).toHaveText(/✕ In den Lieblingssongs gespeichert: Berechtigung fehlt/, {
    timeout: 10_000,
  });

  // Warteschlange: bis zum zweiten Titel springen, früheren Titel noch mal anhängen
  await page.getByRole("button", { name: "Warteschlange" }).click();
  await expect(page.getByTestId("queue-list")).toContainText("Übernächstes");
  await page.getByRole("button", { name: "Bis „Übernächstes“ springen" }).click();
  await expect.poll(() => players).toContainEqual(["skip", { count: 2 }]);
  await page.getByRole("button", { name: "↻ noch mal" }).click();
  await expect.poll(() => players).toContainEqual(["queue", { uri: "spotify:track:cccccccccc" }]);

  // Gäste einladen: QR-Code, auf dem Bildschirm zeigen
  await expect(page.getByTestId("guest-stufe-wuenschen")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("guest-stufe-mitfeiern").click();
  await expect(page.getByTestId("guest-darf")).toContainText("Musik und Show bleiben bei dir");
  const erzeugt = page.waitForRequest("**/api/remote/guest");
  await page.getByTestId("guest-create").click();
  expect((await erzeugt).postDataJSON()).toEqual({ stufe: "mitfeiern" });
  await expect(page.getByTestId("guest-link").getByRole("img", { name: /Gäste/ })).toBeVisible();
  await page.getByTestId("guest-on-screen").click();
  await expect.poll(() => sent).toContainEqual({ command: { type: "gaeste-qr", on: true, stufe: "mitfeiern" } });
  await expect(page.getByTestId("remote-message")).toHaveText("✓ Gäste-QR auf dem Bildschirm");
});

test("Gast über QR-Link: ohne Konto, Live-Strom, nur erlaubte Befehle", async ({ page, request }) => {
  const token = guestToken("e2e-gast-konto");
  // API: Gast darf Effekte, nicht die Bühne; ein falscher Token gilt nicht
  const h = { "x-ss-gast": token };
  expect((await request.get("/api/remote", { headers: h })).status()).toBe(200);
  expect((await (await request.get("/api/remote", { headers: h })).json()).role).toBe("gast");
  const fx = await request.post("/api/remote", { headers: h, data: { command: { type: "effekt", kind: "konfetti" } } });
  expect(fx.status()).toBe(200);
  expect((await fx.json()).id).toMatch(/[\w-]{10,}/);
  expect((await request.post("/api/remote", { headers: h, data: { command: { type: "buehne", value: "club" } } })).status()).toBe(
    403,
  );
  expect((await request.get("/api/remote", { headers: { "x-ss-gast": token.slice(0, -3) + "abc" } })).status()).toBe(401);
  // gemerkte Playlists: Gäste sehen und spielen sie (merken nur mit Konto); ohne Link nichts
  expect(await (await request.get("/api/remote/playlists", { headers: h })).json()).toEqual({ playlists: [] });
  expect(
    (
      await request.post("/api/remote", {
        headers: h,
        data: { command: { type: "playlist", playlistId: "deezer:playlist:1282495565" } },
      })
    ).status(),
  ).toBe(200);
  expect((await request.get("/api/remote/playlists")).status()).toBe(401);
  expect((await request.post("/api/remote/guest")).status()).toBe(401); // Links erzeugen nur mit Konto

  await page.goto(`/fernbedienung?gast=${encodeURIComponent(token)}`);
  await expect(page.getByTestId("remote")).toHaveAttribute("data-role", "gast");
  // Link verschwindet aus der Adresszeile (bleibt im Speicher des Handys)
  await expect.poll(() => new URL(page.url()).search).toBe("");
  // Live-Strom steht
  await expect(page.getByTestId("remote-transport")).toHaveAttribute("data-transport", "live", { timeout: 15_000 });
  // nur Gäste-Bedienelemente
  await expect(page.getByRole("button", { name: "Lagerhalle" })).toHaveCount(0);
  await expect(page.getByTestId("remote-guests")).toHaveCount(0);
  await expect(page.getByTestId("remote-zugabe")).toBeVisible();
  // ohne Bildschirm kommt keine Quittung – die Seite sagt es nach 15 s
  await page.getByTestId("remote-zugabe").click();
  await expect(page.getByTestId("remote-message")).toHaveText(/unterwegs zum Bildschirm/);
  await expect(page.getByTestId("remote-message")).toHaveText(/nicht reagiert/, { timeout: 25_000 });

  // nach einem Neuladen ohne Link: weiterhin Gast
  await page.reload();
  await expect(page.getByTestId("remote")).toHaveAttribute("data-role", "gast");
});

test("Gäste-Stufen: mitfeiern zeigt nur Licht und Jubel, der Server lehnt den Rest ab", async ({ page, request }) => {
  const token = guestToken("e2e-gast-stufen", "mitfeiern");
  const h = { "x-ss-gast": token };
  const post = async (command: Record<string, unknown>) =>
    (await request.post("/api/remote", { headers: h, data: { command } })).status();
  expect(await post({ type: "jubeln", geraet: "e2egeraet01" })).toBe(200);
  expect(await post({ type: "wiedergabe", action: "next" })).toBe(403);
  expect(await post({ type: "wunsch", title: "Glut", artist: "Mira Sol", geraet: "e2egeraet01" })).toBe(403);
  expect((await request.get("/api/remote/suche?q=glut", { headers: h })).status()).toBe(403);
  expect((await request.get("/api/remote/playlists", { headers: h })).status()).toBe(403);
  expect((await request.get("/api/remote/suche?q=glut")).status()).toBe(401);

  await page.goto(`/fernbedienung?gast=${encodeURIComponent(token)}`);
  await expect(page.getByTestId("remote")).toHaveAttribute("data-role", "gast");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Gast · Mitfeiern");
  await expect(page.getByTestId("handylicht-start")).toBeVisible();
  await expect(page.getByTestId("remote-wunsch")).toHaveCount(0);
  await expect(page.getByTestId("remote-volume")).toHaveCount(0);
  await expect(page.getByTestId("remote-zugabe")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Effekt jetzt" })).toHaveCount(0);
});

test("Gast wünscht sich einen Song: suchen, antippen, Quittung", async ({ page }) => {
  const sent: { command: Record<string, unknown> }[] = [];
  let acks: Array<{ id: string; ok: boolean; detail?: string }> = [];
  await page.route("**/api/remote/stream**", (r) => r.abort());
  await page.route("**/api/remote/suche**", (r) =>
    r.fulfill({
      json: {
        tracks: [
          { title: "Glut", artist: "Mira Sol", isrc: "ATRA71400030" },
          { title: "Glutnest", artist: "Kai Vento" },
        ],
      },
    }),
  );
  await page.route(/\/api\/remote(\?.*)?$/, async (r) => {
    if (r.request().method() === "POST") {
      sent.push(r.request().postDataJSON());
      const id = `w${sent.length}`;
      acks = [...acks, sent.length === 1 ? { id, ok: true } : { id, ok: false, detail: "Der Song ist schon gewünscht." }];
      return r.fulfill({ json: { ok: true, id } });
    }
    return r.fulfill({ json: { snapshot: { ...snapshot(Date.now()), acks }, role: "gast", stufe: "wuenschen" } });
  });
  await page.goto("/fernbedienung");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Gast · Songs wünschen");
  // Musik steuern darf diese Stufe nicht
  await expect(page.getByTestId("remote-seek")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Nächster Song" })).toHaveCount(0);
  const wuenschen = async () => {
    await page.getByTestId("wunsch-suche").fill("glut");
    await page.getByRole("button", { name: "„Glut“ von Mira Sol wünschen" }).click();
  };
  await page.getByTestId("wunsch-name").fill("Anna");
  // derselbe Name wie fürs Schild des Handylichts
  await expect(page.getByTestId("handylicht-name")).toHaveValue("Anna");
  await wuenschen();
  await expect(page.getByTestId("remote-message")).toHaveText("✓ Wunsch „Glut“", { timeout: 10_000 });
  expect(sent[0]?.command).toMatchObject({
    type: "wunsch",
    title: "Glut",
    artist: "Mira Sol",
    isrc: "ATRA71400030",
    name: "Anna",
  });
  // die Suche ist danach wieder leer
  await expect(page.getByTestId("wunsch-suche")).toHaveValue("");
  await wuenschen();
  await expect(page.getByTestId("remote-message")).toHaveText("✕ Wunsch „Glut“: Der Song ist schon gewünscht.", {
    timeout: 10_000,
  });
});

test("Gastgeber sieht die Wünsche des Abends mit Namen und Stand", async ({ page }) => {
  await page.route("**/api/remote/stream**", (r) => r.abort());
  const at = Date.now();
  const wuensche = [
    { title: "Glut", artist: "Mira Sol", name: "Anna", at, stand: "laeuft" },
    { title: "Sternfall", artist: "Mira Sol", at, stand: "wartet" },
  ];
  await page.route(/\/api\/remote(\?.*)?$/, (r) =>
    r.fulfill({ json: { snapshot: { ...snapshot(Date.now()), wuensche }, role: "konto" } }),
  );
  await page.goto("/fernbedienung");
  const zeilen = page.getByTestId("remote-wunschliste").getByRole("listitem");
  await expect(zeilen).toHaveCount(2);
  await expect(zeilen.nth(0)).toContainText(/Glut.*Anna.*läuft gerade/);
  await expect(zeilen.nth(1)).toContainText(/Sternfall.*Gast.*in der Warteschlange/);
});

test("Bildschirm: Wunsch einreihen, einblenden, dem Gastgeber melden und abhaken, wenn der Song läuft", async ({ page }) => {
  const track = (id: string, name: string) => ({
    id,
    type: "track",
    name,
    duration_ms: 200_040,
    explicit: false,
    artists: [{ id: "4tZwfgrHOc3mvqYlEYSvVi", name: "Mira Sol" }],
    album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  });
  let laeuft = { track: track("0VjIjW4GlUZAMYd2vXMi3e", "Vorher"), progressMs: 60_000 };
  await page.route("**/api/now-playing", (r) => r.fulfill({ json: { state: "playing", fetchedAt: 0, user: "T", ...laeuft } }));
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  const eingereiht: unknown[] = [];
  await page.route("**/api/playlists/abspielen", (r) => {
    eingereiht.push(r.request().postDataJSON());
    return r.fulfill({ json: { ok: true, uri: "spotify:track:0VjIjW4GlUZAMYd2vXMi3f" } });
  });
  let wuensche: Array<{ stand: string }> | undefined;
  let commands: unknown[] = [
    { type: "wunsch", title: "Glut", artist: "Mira Sol", name: "Anna", geraet: "e2egeraet01", id: "w1", createdAt: 0 },
  ];
  await page.route("**/api/song-context", (r) => {
    wuensche = (r.request().postDataJSON() as { wuensche?: typeof wuensche }).wuensche;
    const offen = commands;
    commands = [];
    return r.fulfill({ json: { commands: offen, remote: false } });
  });
  await page.goto("/");
  const karte = page.getByTestId("wunsch-karte");
  await expect(karte).toContainText(/Anna wünscht sich.*Glut/, { timeout: 20_000 });
  expect(eingereiht).toEqual([{ track: { title: "Glut", artist: "Mira Sol" }, queue: true }]);
  await expect.poll(() => wuensche).toMatchObject([{ title: "Glut", name: "Anna", stand: "wartet" }]);
  await expect(karte).toHaveCount(0, { timeout: 15_000 });

  laeuft = { track: track("0VjIjW4GlUZAMYd2vXMi3f", "Glut - Remastered"), progressMs: 3000 };
  await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
  await expect.poll(() => wuensche?.[0]?.stand, { timeout: 15_000 }).toBe("laeuft");
  await expect(karte).toContainText(/Wunsch von Anna.*Glut/, { timeout: 15_000 });
});

test("Bildschirm: im geplanten Konzert wartet der Wunsch auf den Song vor seiner Stelle", async ({ page }) => {
  // nur Abfragen und Meldungen, kein 3D-Bild
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, art: string, ...rest: unknown[]) {
      return art.startsWith("webgl") ? null : (original as (...a: unknown[]) => unknown).call(this, art, ...rest);
    } as typeof original;
  });
  const id = (n: number) => String(n).padStart(22, "0");
  const track = (n: number) => ({
    id: id(n),
    type: "track",
    name: `Lied ${n}`,
    duration_ms: 200_000,
    explicit: false,
    artists: [{ id: "4tZwfgrHOc3mvqYlEYSvVi", name: `Band ${n}` }],
    album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
  });
  let nr = 0;
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "playing", fetchedAt: 0, user: "T", track: track(nr), progressMs: 60_000 } }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
  const songs = [0.7, 0.8, 0.2, 0.3, 0.9].map((energie, i) => ({
    uri: `spotify:track:${id(i)}`,
    title: `Lied ${i}`,
    artist: `Band ${i}`,
    durationMs: 200_000,
    energie,
  }));
  const programm = { id: "spotify:playlist:37i9dQZF1DXcBWIGoYBM5M", art: "konzert", name: "Sommer", total: 5, songs };
  let geladen = false;
  await page.route("**/api/playlists/programm*", async (r) => {
    await r.fulfill({ json: { programm, stil: null, gemischt: null, naechste: [] } });
    geladen = true;
  });
  await page.route("**/api/playlists/wunsch?*", (r) =>
    r.fulfill({ json: { uri: "spotify:track:0VjIjW4GlUZAMYd2vXMi3f", energie: 0.25 } }),
  );
  const angehaengt: unknown[] = [];
  await page.route("**/api/player/queue", (r) => {
    if (r.request().method() === "POST") angehaengt.push(r.request().postDataJSON());
    return r.fulfill({ json: { ok: true, queue: [], recent: [] } });
  });
  type Meldung = { wuensche?: Array<{ nach?: string }>; acks?: Array<{ id: string; ok: boolean; detail?: string }> };
  let meldung: Meldung = {};
  let geschickt = false;
  await page.route("**/api/song-context", (r) => {
    meldung = r.request().postDataJSON() as Meldung;
    // erst wünschen, wenn der Bildschirm das Konzert kennt
    const commands =
      geladen && !geschickt
        ? [{ type: "wunsch", title: "Glut", artist: "Mira Sol", name: "Anna", geraet: "e2egeraet01", id: "w1", createdAt: 0 }]
        : [];
    geschickt ||= commands.length > 0;
    return r.fulfill({ json: { commands, remote: false } });
  });
  await page.goto("/");
  await expect(page.getByTestId("wunsch-karte")).toContainText(/Anna wünscht sich.*Glut/, { timeout: 30_000 });
  // zwischen Lied 2 (0,2) und Lied 3 (0,3)
  await expect.poll(() => meldung.wuensche).toMatchObject([{ title: "Glut", stand: "wartet", nach: "Lied 2" }]);
  expect(meldung.acks?.find((a) => a.id === "w1")).toMatchObject({ ok: true, detail: expect.stringMatching(/^kommt in etwa/) });

  const weiter = async (n: number) => {
    nr = n;
    await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
    await expect.poll(() => page.evaluate(() => document.body.innerText), { timeout: 15_000 }).toContain(`Lied ${n}`);
  };
  await weiter(1);
  expect(angehaengt).toEqual([]);
  await weiter(2);
  await expect.poll(() => angehaengt, { timeout: 15_000 }).toEqual([{ uri: "spotify:track:0VjIjW4GlUZAMYd2vXMi3f" }]);
  await expect.poll(() => meldung.wuensche?.[0]?.nach, { timeout: 15_000 }).toBeUndefined();
});

test("Gast: Handylicht im Publikum – Name, Licht an, Jubeln", async ({ page }) => {
  const token = guestToken("e2e-gast-konto");
  await page.goto(`/fernbedienung?gast=${encodeURIComponent(token)}`);
  await expect(page.getByTestId("remote")).toHaveAttribute("data-role", "gast");
  await page.getByTestId("handylicht-name").fill("Anna");
  const sent = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/remote"));
  await page.getByTestId("handylicht-start").click();
  const body = (await sent).postDataJSON() as { command: { type: string; on: boolean; name?: string; geraet: string } };
  expect(body.command).toMatchObject({ type: "handylicht", on: true, name: "Anna" });
  expect(body.command.geraet).toMatch(/^[a-z0-9]{6,40}$/);
  await expect(page.getByTestId("handylicht-an")).toBeVisible();
  const cheer = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/api/remote"));
  await page.getByRole("button", { name: /Jubeln/ }).click();
  expect((await cheer).status()).toBe(200);
});

test("Gast: der Handy-Bildschirm blitzt mit der Lichtwelle", async ({ page }) => {
  const me = "e2egeraetwelle01";
  await page.addInitScript((id) => localStorage.setItem("ss_geraet", id), me);
  await page.route("**/api/remote/stream**", (r) => r.abort());
  await page.route(/\/api\/remote(\?.*)?$/, async (r) => {
    if (r.request().method() === "POST") return r.fulfill({ json: { ok: true } });
    const wave = { slots: [guestTag("anderesgeraet1"), guestTag(me)], beatMs: 500, anchorMs: 0 };
    return r.fulfill({ json: { snapshot: { ...snapshot(Date.now()), wave }, role: "gast" } });
  });
  await page.goto("/fernbedienung");
  await page.getByTestId("handylicht-start").click();
  const light = page.getByTestId("handylicht-an");
  await expect(light).toHaveAttribute("data-welle", "2/2");
  await expect(light).toContainText("du bist 2 von 2");
  // über zwei Takte: mal hell (die Welle ist da), mal gedimmt
  const levels: number[] = [];
  for (let i = 0; i < 40; i++) {
    levels.push(await light.evaluate((el) => Number(/brightness\(([\d.]+)\)/.exec(el.style.filter)?.[1] ?? 1)));
    await page.waitForTimeout(100);
  }
  expect(Math.max(...levels)).toBeGreaterThan(0.85);
  expect(Math.min(...levels)).toBeLessThan(0.5);
});

test("Gast: stimmt über die Zugabe ab", async ({ page }) => {
  const sent: { command: Record<string, unknown> }[] = [];
  await page.route("**/api/remote/stream**", (r) => r.abort());
  await page.route(/\/api\/remote(\?.*)?$/, async (r) => {
    if (r.request().method() === "POST") {
      sent.push(r.request().postDataJSON());
      return r.fulfill({ json: { ok: true } });
    }
    const vote = {
      id: "abc123",
      endsAt: Date.now() + 20_000,
      options: [
        { title: "Sternfall", artist: "Mira Sol" },
        { title: "Glut", artist: "Mira Sol" },
        { title: "Nordwind", artist: "Mira Sol" },
      ],
      counts: [2, 0, 1],
    };
    return r.fulfill({ json: { snapshot: { ...snapshot(Date.now()), vote }, role: "gast" } });
  });
  await page.goto("/fernbedienung");
  const section = page.getByTestId("remote-vote");
  await expect(section).toContainText("Welcher Song wird die Zugabe?");
  await expect(page.getByTestId("remote-vote-0")).toContainText("Sternfall");
  await page.getByTestId("remote-vote-1").click();
  await expect(page.getByTestId("remote-vote-1")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]?.command).toMatchObject({ type: "stimme", abstimmung: "abc123", wahl: 1 });
  expect(sent[0]?.command.geraet).toMatch(/^[a-z0-9]{6,40}$/);
});

test("Fernbedienung: gemerkte Playlists mit einem Tipp über den Bildschirm starten", async ({ page }) => {
  const sent: unknown[] = [];
  await page.route("**/api/remote/stream**", (r) => r.abort());
  await page.route("**/api/remote/playlists", (r) =>
    r.fulfill({
      json: {
        playlists: [
          { id: "deezer:playlist:1282495565", name: "Radar Weekly" },
          { id: "spotify:playlist:37i9dQZEVXcJZyENOWUFo7", name: "Discover Weekly", readable: false },
        ],
      },
    }),
  );
  await page.route(/\/api\/remote(\?.*)?$/, async (r) => {
    if (r.request().method() === "POST") {
      sent.push(r.request().postDataJSON());
      return r.fulfill({ json: { ok: true } });
    }
    const programm = { id: "deezer:playlist:1282495565", art: "playlist", name: "Radar Weekly", nr: 5, von: 24 };
    return r.fulfill({ json: { snapshot: { ...snapshot(Date.now()), programm }, role: "gast", stufe: "mitsteuern" } });
  });
  await page.goto("/fernbedienung");
  await expect(page.getByTestId("remote-programm")).toHaveText("Playlist „Radar Weekly“ · Song 5 von 24");
  const section = page.getByTestId("remote-playlists");
  // als Konzert nur, wenn Spotify die Songs herausgibt; die laufende Playlist ist markiert
  await expect(section.getByRole("listitem").getByRole("button")).toHaveText(["▶Radar Weekly", "🎤", "▶Discover Weekly"]);
  await expect(section.getByRole("button", { name: "Radar Weekly abspielen" })).toHaveAttribute("aria-current", "true");
  // Gäste: kein „verwalten“
  await expect(section.getByRole("link")).toHaveCount(0);
  await section.getByRole("button", { name: "Discover Weekly abspielen" }).click();
  await expect(page.getByTestId("remote-message")).toHaveText("✓ ▶ Discover Weekly");
  await section.getByRole("button", { name: "Radar Weekly als Konzert spielen" }).click();
  await expect(page.getByTestId("remote-message")).toHaveText("✓ 🎤 Radar Weekly als Konzert");
  expect(sent).toEqual([
    { command: { type: "playlist", playlistId: "spotify:playlist:37i9dQZEVXcJZyENOWUFo7" } },
    { command: { type: "playlist", playlistId: "deezer:playlist:1282495565", konzert: true } },
  ]);
  await section.getByTestId("konzert-richtung-techno").click();
  await section.getByRole("button", { name: "Radar Weekly als Konzert spielen" }).click();
  await expect(page.getByTestId("remote-message").last()).toContainText("Radar Weekly: Techno als Konzert");
  expect(sent.at(-1)).toEqual({
    command: { type: "playlist", playlistId: "deezer:playlist:1282495565", konzert: true, richtungen: ["techno"] },
  });
});

test("Fernbedienung mit Konto: Konzert aus den Lieblingssongs, nur gewählte Musikrichtungen", async ({ page }) => {
  const sent: Array<{ command: unknown }> = [];
  await page.route("**/api/remote/stream**", (r) => r.abort());
  await page.route("**/api/remote/playlists", (r) => r.fulfill({ json: { playlists: [], meistgehoert: true } }));
  await page.route(/\/api\/remote(\?.*)?$/, async (r) => {
    if (r.request().method() === "POST") {
      sent.push(r.request().postDataJSON());
      return r.fulfill({ json: { ok: true, id: `b${sent.length}` } });
    }
    return r.fulfill({ json: { snapshot: snapshot(Date.now()), role: "konto" } });
  });
  await page.goto("/fernbedienung");
  const section = page.getByTestId("remote-playlists");
  await section.getByTestId("konzert-richtung-deutschrap").click();
  await section.getByTestId("konzert-richtung-hiphop").click();
  await section.getByRole("button", { name: "Lieblingssongs als Konzert spielen" }).click();
  await expect(page.getByTestId("remote-message")).toContainText("Lieblingssongs: Deutschrap und Hip-Hop – unterwegs");
  await section.getByRole("button", { name: "Alles" }).click();
  await section.getByRole("button", { name: "Meistgehört als Konzert spielen" }).click();
  await expect
    .poll(() => sent.map((s) => s.command))
    .toEqual([
      { type: "konzert", aus: "spotify:collection", richtungen: ["deutschrap", "hiphop"] },
      { type: "konzert", aus: "listenbrainz:top" },
    ]);
  if (process.env.SHOT_OUT) await section.screenshot({ path: `${process.env.SHOT_OUT}-konzert.png` });
});

test("Fernbedienung als App: eigenes Manifest", async ({ page, request }) => {
  await page.goto("/fernbedienung");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/fernbedienung.webmanifest");
  const m = await (await request.get(href!)).json();
  expect(m).toMatchObject({ start_url: "/fernbedienung", display: "standalone", orientation: "portrait" });
});

test("Fernbedienung mit Konto: Regie-Notizen setzen und entfernen, Moment markieren", async ({ page }) => {
  const sent: Array<Record<string, unknown>> = [];
  const saved: unknown[] = [];
  await page.route("**/api/remote/stream**", (r) => r.abort());
  await page.route(/\/api\/remote(\?.*)?$/, async (r) => {
    if (r.request().method() === "POST") {
      sent.push((r.request().postDataJSON() as { command: Record<string, unknown> }).command);
      return r.fulfill({ json: { ok: true } });
    }
    const s = snapshot(Date.now());
    const stage = { ...s.stage, orte: ["erster-refrain", "bridge", "ende"] };
    return r.fulfill({ json: { snapshot: { ...s, isPlaying: false, stage }, role: "konto" } });
  });
  await page.route("**/api/regie-notizen**", async (r) => {
    if (r.request().method() === "POST") {
      saved.push(r.request().postDataJSON());
      return r.fulfill({ json: { notizen: [] } });
    }
    return r.fulfill({ json: { notizen: [{ ort: "bridge", aktion: "dunkel" }] } });
  });
  await page.goto("/fernbedienung");
  const box = page.getByTestId("remote-notizen");
  await expect(box.locator("li")).toHaveText([/Bridge: Dunkel/]);
  // nur Stellen, die der Song hat
  await expect(box.getByRole("group", { name: "Wo im Song?" }).getByRole("button")).toHaveText([
    "Erster Refrain",
    "Bridge",
    "Zum Schluss",
    "Genau hier",
  ]);
  await box.getByRole("button", { name: "Genau hier" }).click();
  await box.getByRole("button", { name: "Konfetti", exact: true }).click();
  await expect(box.locator("li")).toHaveText([/Bridge: Dunkel/, /Bei 1:00: Konfetti/]);
  if (process.env.SHOT_OUT) await box.screenshot({ path: `${process.env.SHOT_OUT}-notizen.png` });
  await box.getByRole("button", { name: "Notiz entfernen: Bridge, Dunkel" }).click();
  await expect(box.locator("li")).toHaveText([/Bei 1:00: Konfetti/]);
  const konfetti = { ort: "stelle", ms: 60_000, aktion: "konfetti" };
  expect(saved).toEqual([
    { track: "t1", notizen: [{ ort: "bridge", aktion: "dunkel" }, konfetti] },
    { track: "t1", notizen: [konfetti] },
  ]);
  await page.getByTestId("remote-moment").click();
  await expect.poll(() => sent.map((c) => c.type)).toEqual(["regie", "regie", "moment"]);
  expect(sent[1]).toEqual({ type: "regie", trackKey: "t1", notizen: [konfetti] });
});

test("Regie-Notizen: API nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/regie-notizen?track=t1")).status()).toBe(401);
  expect((await request.post("/api/regie-notizen", { data: { track: "t1", notizen: [] } })).status()).toBe(401);
});

test("Podcast auf der Fernbedienung: Folge, Kapitel und Spulen statt Songknöpfen", async ({ page }) => {
  const MIN = 60_000;
  const podcast = (now: number) => ({
    ...snapshot(now),
    trackKey: "folge:f1",
    title: "Testfolge",
    artists: [{ name: "Testpodcast", role: "main" }],
    isPlaying: false,
    positionMs: 12 * MIN,
    durationMs: 90 * MIN,
    stage: undefined,
    gespraech: {
      art: "podcast",
      kapitel: [
        { ab: 0, titel: "Anfang" },
        { ab: 10 * MIN, titel: "Mitte" },
        { ab: 65 * MIN, titel: "Schluss" },
      ],
    },
  });
  let stand: (now: number) => object = podcast;
  let role = "konto";
  const sent: unknown[] = [];
  const spruenge: number[] = [];
  await page.route("**/api/remote**", async (r) => {
    if (r.request().method() === "POST") {
      sent.push(r.request().postDataJSON());
      return r.fulfill({ json: { ok: true } });
    }
    return r.fulfill({ json: { snapshot: stand(Date.now()), role, stufe: "mitsteuern" } });
  });
  // Spotify nennt dieselbe Folge: die Stelle kommt dann direkt von dort
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "gespraech", laeuft: false, progressMs: 20 * MIN, volume: 35, folge: { id: "f1" } } }),
  );
  await page.route("**/api/player/seek", (r) => {
    spruenge.push((r.request().postDataJSON() as { positionMs: number }).positionMs);
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/fernbedienung");
  const karte = page.getByTestId("remote-song");
  await expect(karte).toContainText("Testfolge");
  await expect(karte).toContainText("Testpodcast");
  await expect(karte).toContainText("1:30:00");
  await expect(karte).toContainText("20:00");
  await expect(page.getByTestId("remote-volume")).toHaveValue("35");
  const kapitel = page.getByTestId("remote-kapitel");
  await expect(kapitel.locator("[aria-current]")).toContainText("Mitte");
  // nichts, was einen Song braucht
  for (const id of ["remote-like", "remote-effects", "remote-moment", "remote-artist-link"])
    await expect(page.getByTestId(id)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Nächster Song" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bildschirm aus" })).toBeVisible();

  await karte.getByRole("button", { name: "30 Sekunden vor" }).click();
  await expect.poll(() => spruenge).toEqual([20.5 * MIN]);
  await kapitel.getByRole("button", { name: /Schluss/ }).click();
  await expect.poll(() => spruenge).toEqual([20.5 * MIN, 65 * MIN]);
  await expect(kapitel.locator("[aria-current]")).toContainText("Schluss");

  // wieder Musik: alles wie gewohnt
  stand = snapshot;
  await expect(karte).toContainText("Neonlicht", { timeout: 15_000 });
  await expect(kapitel).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Nächster Song" })).toBeVisible();

  // Gast: springt über den Bildschirm
  stand = podcast;
  role = "gast";
  await page.reload();
  await kapitel.getByRole("button", { name: /Schluss/ }).click();
  await expect.poll(() => sent).toEqual([{ command: { type: "springen", positionMs: 65 * MIN } }]);
});
