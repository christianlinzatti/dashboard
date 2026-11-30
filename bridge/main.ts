/**
 * Pi-Bridge: verbindet das Dashboard (Browser) mit Geräten im Heimnetz. Läuft auf Raspberry Pi, Linux,
 * macOS und Windows.
 * Start:  node bridge/main.ts [pfad/zur/config.json]   (Node ≥ 22.18, führt TypeScript direkt aus)
 * Einrichten (Lampen suchen, config.json schreiben):  node bridge/setup.ts
 */
import { exec } from "node:child_process";
import dgram from "node:dgram";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { CONCERT_DEFAULTS, loadConfig, parseConfig, resolveLamps } from "./config.ts";
import { LampController } from "./controller.ts";
import { discover } from "./discovery.ts";
import { blinkLamp, CONTROL_PORT, type DiscoveredDevice } from "./govee.ts";
import type { LampAdmin } from "./lamp-admin.ts";
import { createBridgeServer } from "./server.ts";
import { createWatchdog } from "./watchdog.ts";
import { createDisplay } from "./display.ts";
import { BRIDGE_USER_AGENT, createConcertFetcher, politeQueue } from "./concerts.ts";

const configPath = process.argv[2] ?? path.join(import.meta.dirname, "config.json");
if (!existsSync(configPath)) {
  console.error(`Keine Konfiguration unter ${configPath}.\nZuerst einrichten:  node bridge/setup.ts`);
  process.exit(1);
}
let cfg = await loadConfig(configPath);

const udp = dgram.createSocket("udp4");
const controller = new LampController([], (payload, ip, port) => udp.send(Buffer.from(payload), port, ip));

let currentLamps: ReturnType<typeof resolveLamps>["lamps"] = [];
async function refreshLamps() {
  const found = await discover().catch((e: Error) => {
    console.error("Gerätesuche fehlgeschlagen:", e.message);
    return [];
  });
  const { lamps, missing } = resolveLamps(cfg, found);
  currentLamps = lamps;
  controller.setLamps(lamps);
  console.log(`Lampen: ${lamps.map((l) => `${l.name} (${l.ip}, ${l.role})`).join(", ") || "keine"}`);
  if (missing.length)
    console.warn(`Nicht gefunden: ${missing.join(", ")} – LAN-Steuerung in der Govee-App aktiv? Sonst feste IP eintragen.`);
}

await refreshLamps();
setInterval(() => void refreshLamps(), 5 * 60_000);
setInterval(() => controller.flush(), 25);

// über die System-Shell: /bin/sh auf Linux/macOS, cmd.exe unter Windows
const run = (label: string) => (command: string) => {
  console.log(`${label}: ${command}`);
  exec(command, (err) => err && console.error(`${label} fehlgeschlagen:`, err.message));
};

const display = cfg.display ? createDisplay({ ...cfg.display, run: run("Bildschirm") }) : undefined;
// beim Start der Bridge ist der Bildschirm an (falls er beim letzten Beenden aus war)
display?.forceOn("Start der Bridge");
if (display) setInterval(() => display.check(), 5000);

const wd = cfg.watchdog;
const watchdog = wd
  ? createWatchdog({
      timeoutMs: wd.timeoutS * 1000,
      frameStallMs: wd.frameStallS * 1000,
      cooldownMs: wd.cooldownS * 1000,
      onStall: (reason) => {
        console.warn(`Watchdog: ${reason}`);
        // ein hängendes Dashboard soll man sehen: Bildschirm an, dann Kiosk neu starten
        display?.forceOn(`Watchdog: ${reason}`);
        run("Watchdog")(wd.command);
      },
    })
  : undefined;
if (watchdog) setInterval(() => watchdog.check(), 5000);

// Konzerttermine (oeticket, eventim.de): erlaubter Browser-User-Agent, Anfragen einzeln mit zufälliger Pause
const c = cfg.concerts ?? CONCERT_DEFAULTS;
const concerts = c.enabled
  ? createConcertFetcher({
      shops: c.shops,
      maxPages: c.maxPages,
      http: politeQueue(
        (url, init) =>
          fetch(url, {
            ...init,
            headers: { ...(init?.headers as Record<string, string>), "User-Agent": BRIDGE_USER_AGENT },
          }),
        { gapMs: c.gapMs, jitterMs: c.jitterMs },
      ),
    })
  : undefined;

// Lampen im Browser einrichten: http://127.0.0.1:<port>/lampen (nur am Gerät selbst)
let lastFound: DiscoveredDevice[] = [];
const lampAdmin: LampAdmin = {
  async list() {
    lastFound = await discover().catch(() => []);
    return { lamps: cfg.lamps, found: lastFound };
  },
  async blink(id) {
    const d = lastFound.find((f) => f.id.toUpperCase() === id.toUpperCase());
    if (!d) return false;
    await blinkLamp((payload) => udp.send(Buffer.from(payload), CONTROL_PORT, d.ip));
    controller.setLamps(currentLamps); // Zustand beim nächsten Lichtsignal neu senden
    return true;
  },
  async save(lamps) {
    cfg = parseConfig({ ...cfg, lamps });
    await writeFile(configPath, JSON.stringify(cfg, null, 2) + "\n");
    console.log(`Lampen gespeichert: ${lamps.map((l) => `${l.name} (${l.role})`).join(", ")}`);
    await refreshLamps();
  },
};

const server = await createBridgeServer({
  port: cfg.port,
  allowedOrigins: cfg.allowedOrigins,
  controller,
  watchdog,
  display,
  concerts,
  lampAdmin,
});
console.log(`Lampen einrichten: http://127.0.0.1:${cfg.port}/lampen`);
console.log(`Bridge läuft auf ws://127.0.0.1:${server.port} (Status: http://127.0.0.1:${server.port}/status)`);
if (concerts) console.log(`Konzerttermine über die Bridge: ${concerts.shops.join(", ")}`);
console.log(`Erlaubtes Dashboard: ${cfg.allowedOrigins.join(", ")} – beenden mit Strg+C`);

const stop = async () => {
  await server.close();
  udp.close();
  process.exit(0);
};
process.on("SIGINT", () => void stop());
process.on("SIGTERM", () => void stop());
