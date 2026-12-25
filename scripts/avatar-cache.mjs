// Fertig komprimierte Figuren zwischen Builds aufheben (läuft in scripts/optimize-avatars.mjs). Das Komprimieren dauert
// auf einem Build-Rechner fast zwei Minuten und lief in jedem CI-Teil und bei jedem Vercel-Build von vorn, obwohl sich
// die Figuren selten ändern. `.next/cache` heben GitHub Actions und Vercel ohnehin auf – dort liegt eine Kopie.
//
// Ob eine Figur noch gilt, entscheidet wie bisher ihr Stempel (.sha: Prüfsumme der Quelle und OPTIMIZE_VERSION). Der
// Ordnername enthält zusätzlich das Verfahren (Skripte und Paketversionen): ändert es sich, wird alles neu gebaut.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";

const VERFAHREN = ["optimize-avatars.mjs", "avatar-merge.mjs", "avatar-anim.mjs", "avatar-catalog.mjs"];
const PAKETE = ["@gltf-transform/core", "@gltf-transform/extensions", "@gltf-transform/functions", "meshoptimizer"];

const gibtEs = (f) =>
  stat(f).then(
    () => true,
    () => false,
  );

/** Ordner der Kopien für das aktuelle Verfahren */
export async function cacheOrdner(root) {
  const h = createHash("sha256");
  for (const f of VERFAHREN) h.update(await readFile(path.join(root, "scripts", f)));
  const lock = JSON.parse(await readFile(path.join(root, "package-lock.json"), "utf8"));
  for (const p of PAKETE) h.update(`${p}@${lock.packages[`node_modules/${p}`]?.version}\n`);
  return path.join(root, ".next", "cache", "figuren", h.digest("hex").slice(0, 16));
}

/** Fehlende Dateien aus der Kopie holen (vorhandene bleiben); Rückgabe: Zahl der Dateien */
export async function ausCache(ordner, ziel) {
  let n = 0;
  for (const f of await readdir(ordner).catch(() => [])) {
    if (await gibtEs(path.join(ziel, f))) continue;
    await copyFile(path.join(ordner, f), path.join(ziel, f));
    n++;
  }
  return n;
}

/** Genau diese Dateien aufheben; Kopien anderer Verfahren und nicht mehr gebrauchter Figuren verschwinden */
export async function inCache(ordner, quelle, dateien) {
  const eltern = path.dirname(ordner);
  for (const d of await readdir(eltern).catch(() => []))
    if (d !== path.basename(ordner)) await rm(path.join(eltern, d), { recursive: true, force: true });
  await rm(ordner, { recursive: true, force: true });
  await mkdir(ordner, { recursive: true });
  for (const f of dateien) await copyFile(path.join(quelle, f), path.join(ordner, f));
}
