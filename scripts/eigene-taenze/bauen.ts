/**
 * Selbst gebaute Tänze (scripts/eigene-taenze/taenze.ts) als Clips schreiben:
 *
 *   npm run taenze && npm run clips:analyze
 *
 * Schreibt public/animations/Eigen_*.json und trägt Datei und Länge in lib/dance/mixamo-clips.json ein. Musikrichtungen,
 * Energie und Ersatz-Clip stehen dort und bleiben unberührt.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { format, resolveConfig } from "prettier";
import { packClip } from "../../lib/dance/clip-pack";
import type { MixamoEntry } from "../../lib/dance/mixamo";
import { restFromGltf } from "../../lib/dance/retarget";
import { berechne } from "./figur";
import { EIGENE_TAENZE } from "./taenze";

const ROOT = process.cwd();
const CATALOG = join(ROOT, "lib/dance/mixamo-clips.json");

async function main() {
  const first = readdirSync(join(ROOT, "avatars")).find((f) => f.endsWith(".glb"))!;
  const b = readFileSync(join(ROOT, "avatars", first));
  const rest = restFromGltf(JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8")));
  const catalog = JSON.parse(readFileSync(CATALOG, "utf8")) as { clips: MixamoEntry[] };
  for (const t of EIGENE_TAENZE) {
    const entry = catalog.clips.find((c) => c.id === t.id);
    if (!entry) throw new Error(`${t.id} fehlt in lib/dance/mixamo-clips.json`);
    const json = JSON.stringify(packClip(t.id, berechne(rest, t.schlaege, t.pose)));
    writeFileSync(join(ROOT, "public/animations", `${t.id}.json`), json);
    entry.file = `/animations/${t.id}.json?v=${createHash("sha256").update(json).digest("hex").slice(0, 12)}`;
    entry.beats = t.schlaege;
    console.log(`✓ ${t.id}: ${t.schlaege} Schläge, ${Math.round(json.length / 1024)} KB`);
  }
  writeFileSync(CATALOG, await format(JSON.stringify(catalog), { ...(await resolveConfig(CATALOG)), filepath: CATALOG }));
}

void main();
