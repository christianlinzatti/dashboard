import { expect, test } from "@playwright/test";
import { debugContext } from "./helpers";

const track = {
  id: "0VjIjW4GlUZAMYd2vXMi3b",
  type: "track",
  name: "Tempolied",
  duration_ms: 200_040,
  explicit: false,
  external_ids: { isrc: "USUG11904206" },
  artists: [{ id: "1Xyo4u8uXC1ZmMpatF05PJ", name: "Band" }],
  album: { name: "A", images: [{ url: "/demo/pulsar.svg", width: 300, height: 300 }] },
};

async function live(page: import("@playwright/test").Page) {
  await page.route("**/api/now-playing", (r) =>
    r.fulfill({ json: { state: "playing", progressMs: 30_000, fetchedAt: 0, track, user: "T" } }),
  );
  await page.route("**/api/lyrics?*", (r) =>
    r.fulfill({ json: { lyrics: null, instrumental: true, cached: false, attempts: [] } }),
  );
}

test("Live: Tempo-Startwert kommt über die ISRC von /api/tempo", async ({ page }) => {
  await live(page);
  let asked: URL | undefined;
  await page.route("**/api/tempo?*", (r) => {
    asked = new URL(r.request().url());
    return r.fulfill({ json: { bpm: 170.8, source: "deezer" } });
  });
  await page.goto("/?debug=1");
  // Panel ist anfangs leer und der Song kommt erst nach dem ersten Abruf – bis dahin weiter abfragen
  const hint = async () =>
    (await debugContext<{ song?: { music?: { bpmHint?: number } } }>(page).catch(() => null))?.song?.music?.bpmHint;
  await expect.poll(hint, { timeout: 20_000 }).toBe(170.8);
  expect(asked?.searchParams.get("isrc")).toBe("USUG11904206");
  expect(asked?.searchParams.get("durationMs")).toBe("200040");
});

for (const zuerst of ["Gedächtnis", "Quelle"]) {
  test(`Live: ein einmal falsch gemessenes Tempo gilt nicht gegen die Quelle (${zuerst} antwortet zuerst)`, async ({ page }) => {
    // ohne 3D-Bild: hier geht es nur um die Daten
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        return type.startsWith("webgl") ? null : Reflect.apply(orig, this, [type, ...args]);
      } as typeof orig;
    });
    await live(page);
    // die zweite Antwort erst, wenn die erste beim Song angekommen ist
    let weiter = () => {};
    const erste = new Promise<void>((r) => (weiter = r));
    await page.route("**/api/song-memory?*", async (r) => {
      if (zuerst === "Quelle") await erste;
      return r.fulfill({ json: { memory: { drops: [], plays: 3, bpm: 119.5 } } });
    });
    await page.route("**/api/tempo?*", async (r) => {
      if (zuerst === "Gedächtnis") await erste;
      return r.fulfill({ json: { bpm: 100, source: "deezer" } });
    });
    await page.goto("/?debug=1");
    type Song = { music?: { bpmHint?: number; bpmNetz?: number }; memory?: { bpm?: number } };
    const song = async () => (await debugContext<{ song?: Song }>(page).catch(() => null))?.song;
    const da = async () => {
      const s = await song();
      return [s?.memory?.bpm, s?.music?.bpmHint];
    };
    await expect.poll(da, { timeout: 20_000 }).toEqual(zuerst === "Quelle" ? [undefined, 100] : [119.5, undefined]);
    weiter();
    await expect.poll(da, { timeout: 20_000 }).toEqual([119.5, 100]);
  });
}

test("Live: ein früher gehörter Dreiertakt gilt von Anfang an, mit seinem Tempo", async ({ page }) => {
  await live(page);
  await page.route("**/api/song-memory?*", (r) =>
    r.fulfill({ json: { memory: { drops: [], plays: 1, bpm: 118.5, dreier: { bpm: 98, seen: 2 } } } }),
  );
  // Quellen nennen im Dreiertakt oft punktierte Schläge
  await page.route("**/api/tempo?*", (r) => r.fulfill({ json: { bpm: 65.3, source: "deezer" } }));
  await page.goto("/?debug=1");
  type Song = { music?: { bpmHint?: number; bpmNetz?: number } };
  const song = async () => (await debugContext<{ song?: Song }>(page).catch(() => null))?.song;
  await expect.poll(async () => (await song())?.music, { timeout: 20_000 }).toMatchObject({ bpmHint: 98, bpmNetz: 65.3 });
  await expect(page.getByTestId("debug-buehne")).toContainText("Walzer (3/4, gehört)", { timeout: 60_000 });
});

test("Tempo-API nur mit Anmeldung", async ({ request }) => {
  expect((await request.get("/api/tempo?isrc=USUG11904206")).status()).toBe(401);
});

test("Demo in anderem Tempo und anderer Richtung (?bpm, ?richtung), Unsinn zählt nicht", async ({ page }) => {
  // nur die Daten zählen: ohne 3D-Bild
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, art: string, ...rest: unknown[]) {
      return art.startsWith("webgl") ? null : (original as (...a: unknown[]) => unknown).call(this, art, ...rest);
    } as typeof original;
  });
  type Stand = { song?: { music?: { bpmHint?: number; genres?: string[] } }; live?: { bpm?: number } };
  const stand = async () => {
    const c = await debugContext<Stand>(page).catch(() => null);
    return [c?.song?.music?.bpmHint, c?.live?.bpm, c?.song?.music?.genres?.[0]];
  };
  await page.goto("/?demo=neonlicht&t=46000&debug=1&bpm=180&richtung=deutschrock");
  await expect.poll(stand, { timeout: 20_000 }).toEqual([180, 180, "deutschrock"]);
  await page.goto("/?demo=neonlicht&t=46000&debug=1&bpm=900&richtung=polka");
  await expect.poll(stand, { timeout: 20_000 }).toEqual([124, 124, "dance pop"]);
});
