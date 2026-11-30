/**
 * Erzeugt `.env.example` und die Konfigurationstabelle der README aus dem Register (lib/setup/registry.ts).
 * Aufruf: npm run docs:setup – ein Unit-Test schlägt fehl, wenn beides nicht zum Register passt.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { envExample, SETUP_BEGIN, SETUP_END, setupTable } from "../lib/setup/registry";

writeFileSync(".env.example", envExample());
const readme = readFileSync("README.md", "utf8");
const start = readme.indexOf(SETUP_BEGIN);
const end = readme.indexOf(SETUP_END);
if (start < 0 || end < 0) throw new Error("README: Markierungen für die Konfigurationstabelle fehlen");
writeFileSync("README.md", readme.slice(0, start) + setupTable() + readme.slice(end + SETUP_END.length));
console.log("✓ .env.example und README (Konfiguration) aktualisiert");
