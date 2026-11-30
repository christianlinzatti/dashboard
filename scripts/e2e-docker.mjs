#!/usr/bin/env node
/**
 * E2E-Tests lokal im selben Container wie in CI (mcr.microsoft.com/playwright, Version aus .github/workflows/e2e.yml).
 * Nur dort stimmen Schriften und Kantenglättung pixelgenau mit den Referenz-Screenshots überein – auf dem eigenen
 * Rechner schlagen die Bildvergleiche sonst wegen der Schriftdarstellung fehl.
 *
 *   npm run e2e:docker                         # alle Tests, alle Auflösungen
 *   npm run e2e:docker -- --project=1280x800   # weitere Playwright-Argumente einfach anhängen
 *
 * node_modules und .next liegen im Container in eigenen Volumes (native Pakete passen sonst nicht zum Host).
 * Referenz-Screenshots werden hier nie geschrieben – die erzeugt der Workflow „Screenshots aktualisieren“.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/e2e.yml", import.meta.url), "utf8");
const image = workflow.match(/image:\s*(mcr\.microsoft\.com\/playwright:\S+)/)?.[1];
if (!image) {
  console.error("Playwright-Image in .github/workflows/e2e.yml nicht gefunden.");
  process.exit(1);
}
const args = process.argv.slice(2);
if (args.some((a) => a.startsWith("--update-snapshots") || a === "-u")) {
  console.error("Referenz-Screenshots bitte über den Workflow „Screenshots aktualisieren“ erzeugen (siehe AGENTS.md).");
  process.exit(1);
}
const quoted = args.map((a) => `'${a.replaceAll("'", "'\\''")}'`).join(" ");
const cmd = `npm ci --no-audit --no-fund && npm run build && CI=true npx playwright test --trace off ${quoted}`;
console.log(`Starte ${image} …`);
const r = spawnSync(
  "docker",
  [
    "run",
    "--rm",
    "--ipc=host",
    "-v",
    `${process.cwd()}:/work`,
    "-v",
    "sonic-stage-e2e-node-modules:/work/node_modules",
    "-v",
    "sonic-stage-e2e-next:/work/.next",
    "-w",
    "/work",
    image,
    "bash",
    "-lc",
    cmd,
  ],
  { stdio: "inherit" },
);
process.exit(r.status ?? 1);
