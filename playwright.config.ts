import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;

// Referenz-Screenshots liegen versioniert unter playwright/screenshots/<viewport>/<szenario>.png
export default defineConfig({
  testDir: "./playwright/tests",
  snapshotPathTemplate: "playwright/screenshots/{projectName}/{arg}{ext}",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Software-Rendering (SwiftShader) mit Bloom/Lichtkegeln ist auf CI-Runnern langsam
  timeout: process.env.CI ? 90_000 : 30_000,
  workers: process.env.CI ? 2 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  expect: {
    // gilt auch für toHaveScreenshot (bis zwei identische Aufnahmen vorliegen)
    timeout: process.env.CI ? 45_000 : 10_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.004, animations: "disabled", caret: "hide" },
  },
  use: {
    baseURL,
    // Service Worker aus: er würde Antworten zwischenspeichern und am Routen-Mocking der Tests vorbeiführen
    serviceWorkers: "block",
    trace: "off",
    // Bild vom Moment des Fehlers (im Bericht und in test-results/, wird in der CI hochgeladen)
    screenshot: "only-on-failure",
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    colorScheme: "dark",
    launchOptions: {
      // WebGL im Headless-Chromium per Software-Rendering (deterministisch)
      args: [
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
        // Fake-Mikrofon (Testton) ohne Berechtigungsdialog
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--autoplay-policy=no-user-gesture-required",
      ],
    },
  },
  projects: [
    { name: "1280x800", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } },
    { name: "1024x600", use: { ...devices["Desktop Chrome"], viewport: { width: 1024, height: 600 }, deviceScaleFactor: 1 } },
    { name: "1920x1200", use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // Test-Zugangsdaten: Spotify selbst wird in den Tests nie aufgerufen (Routen werden gemockt)
        env: {
          SPOTIFY_CLIENT_ID: "e2e-client-id",
          SPOTIFY_CLIENT_SECRET: "e2e-client-secret",
          SESSION_SECRET: "e2e-session-secret-mindestens-32-zeichen-lang",
          // Produktion ohne Freigabe-Liste sperrt die Anmeldung (lib/server/env.ts, loginLocked)
          ALLOWED_SPOTIFY_USERS: "e2e-nutzer",
        },
      },
});
