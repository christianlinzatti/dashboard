// Importierte Figuren fertig bauen (beim Build, `prebuild`): Körperdatei aus avatars/importiert/<id>.glb (Gitter,
// Farben, Gewichte nach unseren Knochennamen, Gelenkpositionen – erzeugt von scripts/import-fbx-figures.mjs) plus
// Skelett und alle Tänze des Spender-Grundmodells → avatars/generated/<id>.glb.
//
// Warum nicht fertig einchecken: Jede fertige Figur trägt alle Tänze des Spenders (~4 MB, fast nur kopierte
// Animationen). Kommt ein Tanz dazu, müssten sonst alle Figuren neu eingecheckt werden. Die Körperdateien sind klein
// und ändern sich nur bei einem neuen Import.
//
// Version je Figur: Körperdatei, dieses Skript, scripts/avatar-donor.mjs und der Spender (sha256) – nur Geändertes wird
// neu gebaut, die Cache-Adresse im Browser wechselt mit.
//
//   node scripts/build-imported-figures.mjs            → fehlende/veraltete bauen, avatars/manifest.json pflegen
//   node scripts/build-imported-figures.mjs --force    → alle neu
//
// Liegt bewusst außerhalb von scripts/avatars: sonst änderten sich die Versionen aller erzeugten Figuren.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prune } from "@gltf-transform/functions";
import { Vector3 } from "three";
import { DONOR, avatarsDir, io, readDonor, rebindDonor } from "./avatar-donor.mjs";

export const bodiesDir = path.join(avatarsDir, "importiert");
const outDir = path.join(avatarsDir, "generated");

/**
 * Körper auf das Spender-Skelett setzen. `body`: Dokument der Körperdatei (ein Teil mit JOINTS_0 als Index in
 * extras.joints, Gelenkpositionen in extras.target). Liefert das fertige Dokument und Kennzahlen.
 */
export async function assemble(body) {
  const extras = body.getRoot().getExtras();
  const { joints: names, target: targetRaw, title } = extras;
  const donor = await readDonor();
  const { doc, r, buffer, named, index } = donor;
  for (const n of names) if (!index.has(n)) throw new Error(`${title}: Knochen ${n} fehlt im Spender`);
  const target = new Map();
  for (const [ours, p] of Object.entries(targetRaw)) {
    if (!named.has(ours)) throw new Error(`${title}: Zielknochen ${ours} fehlt im Spender`);
    target.set(ours, new Vector3().fromArray(p));
  }
  rebindDonor(donor, target);

  const src = body.getRoot().listMeshes()[0].listPrimitives()[0];
  const acc = (a, arr = a.getArray()) => doc.createAccessor().setType(a.getType()).setArray(arr).setBuffer(buffer);
  // Gelenk-Indizes der Körperdatei → Indizes im Spender-Skelett
  const J = src.getAttribute("JOINTS_0");
  const joints = new Uint8Array(J.getArray().length);
  J.getArray().forEach((j, i) => (joints[i] = index.get(names[j])));
  const material = doc
    .createMaterial("Figur (Werte je Eckpunkt)")
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(0.6)
    .setMetallicFactor(0)
    .setExtras({ vertexPBR: true });
  const prim = doc.createPrimitive().setMaterial(material).setIndices(acc(src.getIndices()));
  for (const s of src.listSemantics())
    prim.setAttribute(
      s,
      s === "JOINTS_0" ? doc.createAccessor().setType("VEC4").setArray(joints).setBuffer(buffer) : acc(src.getAttribute(s)),
    );
  const mesh = doc.createMesh(`${title} Body`).addPrimitive(prim);
  const meshNode = r.listNodes().find((nd) => nd.getMesh() && nd.getSkin());
  const old = meshNode.getMesh();
  meshNode.setMesh(mesh).setName(`${title} Body`);
  old.dispose();
  for (const m of r.listMaterials()) if (m !== material) m.dispose();
  r.listScenes()[0].listChildren()[0]?.setName(`${title} Rig`);
  await doc.transform(prune());
  return { doc, triangles: src.getIndices().getCount() / 3, joints: donor.joints.length };
}

const sha = (...parts) => {
  const h = createHash("sha256");
  for (const p of parts) h.update(p);
  return h.digest("hex");
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const force = process.argv.includes("--force");
  const manifestPath = path.join(avatarsDir, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const donorEntry = manifest.find((m) => m.file === `${DONOR}.glb`);
  const shared = sha(
    await readFile(import.meta.filename),
    await readFile(path.join(import.meta.dirname, "avatar-donor.mjs")),
    donorEntry.sha256,
  );
  await mkdir(outDir, { recursive: true });
  const files = (await readdir(bodiesDir).catch(() => [])).filter((f) => f.endsWith(".glb")).sort();
  const seen = new Set();
  for (const file of files) {
    seen.add(file);
    const bytes = await readFile(path.join(bodiesDir, file));
    const version = sha(shared, bytes).slice(0, 16);
    const at = manifest.findIndex((m) => m.file === file);
    const old = at >= 0 ? manifest[at] : undefined;
    const built = (await readFile(path.join(outDir, `${file}.version`), "utf8").catch(() => "")) === version;
    if (!force && built && old?.version === version) continue;
    const body = await io.readBinary(bytes);
    const { source, fixedOutfit } = body.getRoot().getExtras();
    const { doc, triangles, joints } = await assemble(body);
    const glb = Buffer.from(await io.writeBinary(doc));
    await writeFile(path.join(outDir, file), glb);
    await writeFile(path.join(outDir, `${file}.version`), version);
    const entry = {
      file,
      imported: true,
      version,
      motionVersion: donorEntry.motionVersion,
      triangles,
      joints,
      clips: donorEntry.clips,
      source,
      ...(fixedOutfit ? { fixedOutfit: true } : {}),
    };
    if (at >= 0) manifest[at] = entry;
    else manifest.push(entry);
    console.log(`✓ gebaut ${file}: ${triangles} Dreiecke, ${(glb.length / 1e6).toFixed(1)} MB`);
  }
  // Figuren ohne Körperdatei fliegen aus dem Manifest
  const kept = manifest.filter((m) => !m.imported || seen.has(m.file));
  await writeFile(manifestPath, JSON.stringify(kept, null, 2) + "\n");
}
