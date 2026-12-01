import { existsSync, readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { describe, expect, it } from "vitest";
// @ts-expect-error – Bauskript ohne Typen
import * as importer from "../../scripts/import-fbx-figures.mjs";
import catalog from "@/lib/avatars/catalog.json";

type Rig = { weights: Record<string, string>; positions: Record<string, string>; aims: Array<[string, string, string, string]> };
const { DONOR, FIGURES, rigFor } = importer as {
  DONOR: string;
  FIGURES: Array<{ id: string; file: string }>;
  rigFor: (names: Set<string>) => Rig;
};

const sides = (f: (s: string) => string[]) => [...f("L"), ...f("R")];
/** Skelette der Pakete (aus den FBX-Dateien gelesen, Knochen je Name einmal) */
const RIGS: Record<string, string[]> = {
  // Ultimate Modular Men/Women (Humans_Master.fbx, All_together.fbx)
  modular: [
    ...["Root", "Body", "Hips", "Abdomen", "Torso", "Chest", "Neck", "Head", "Head_end"],
    ...sides((s) => [
      ...[`Shoulder${s}`, `UpperArm${s}`, `LowerArm${s}`, `Wrist${s}`],
      ...["Index", "Middle", "Ring", "Pinky"].flatMap((f) => [1, 2, 3, 4].map((i) => `${f}${i}${s}`)),
      ...[`Thumb1${s}`, `Thumb2${s}`, `Thumb3${s}`, `UpperLeg${s}`, `LowerLeg${s}`, `Foot${s}`, `Foot${s}_end`, `PT${s}`],
    ]),
  ],
  // Ultimate Modular Women, einzelne Dateien (Casual.fbx …): Hand statt Wrist, drei Fingerglieder, ohne „Body“
  modularEinzeln: [
    ...["Root", "Hips", "Abdomen", "Torso", "Chest", "Neck", "Head"],
    ...sides((s) => [
      ...[`Shoulder${s}`, `UpperArm${s}`, `LowerArm${s}`, `Hand${s}`],
      ...["Index", "Middle", "Ring", "Pinky", "Thumb"].flatMap((f) => [1, 2, 3].map((i) => `${f}${i}${s}`)),
      ...[`UpperLeg${s}`, `LowerLeg${s}`, `Foot${s}`],
    ]),
  ],
  // Ultimate Animated Character Pack (Male_*.fbx, Female_*.fbx)
  characterPack: [
    ...["Bone", "Body", "Hips", "Abdomen", "Torso", "Neck", "Head", "Head_end"],
    ...sides((s) => [
      ...[`Shoulder${s}`, `UpperArm${s}`, `LowerArm${s}`, `Palm${s}`, `MiddleHand${s}`, `Fingers${s}`, `Fingers${s}_end`],
      ...[`Thumb1${s}`, `Thumb2${s}`, `Thumb2${s}_end`, `UpperLeg${s}`, `LowerLeg${s}`, `LowerLeg${s}_end`],
      ...[`Foot${s}`, `Foot${s}_end`, `PoleTarget${s}`, `PoleTarget${s}_end`],
    ]),
  ],
  // Animated Robot (Robot.fbx)
  roboter: [
    ...["Bone", "Body", "Hips", "Abdomen", "Torso", "Neck", "Head", "Head_end"],
    ...sides((s) => [
      ...[`Shoulder${s}`, `UpperArm${s}`, `LowerArm${s}`, `Palm1${s}`, `Palm2${s}`, `Palm3${s}`],
      ...[`Index${s}`, `Index2${s}`, `Middle1${s}`, `Middle2${s}`, `Ring1${s}`, `Ring2${s}`, `Thumb${s}`, `Thumb2${s}`],
      ...[`UpperLeg${s}`, `LowerLeg${s}`, `Foot${s}`, `PoleTarget${s}`],
    ]),
  ],
};

describe("Import fremder FBX-Figuren (Quaternius → gemeinsames Skelett)", () => {
  it.each(Object.entries(RIGS))("Skelett %s: jeder Knochen hat ein Ziel im Spender-Skelett", async (_, bones) => {
    const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(`avatars/${DONOR}.glb`);
    const ours = new Set(
      doc
        .getRoot()
        .listSkins()[0]!
        .listJoints()
        .map((j) => j.getName()),
    );
    const names = new Set(bones);
    const rig = rigFor(names);
    for (const b of bones) expect(ours.has(rig.weights[b] ?? ""), `${b} → ${rig.weights[b]}`).toBe(true);
    for (const [src, target] of Object.entries(rig.positions)) {
      expect(names.has(src), src).toBe(true);
      expect(ours.has(target), target).toBe(true);
    }
    // Wirbelsäule, Arme (inkl. Hand) und Beine werden ausgerichtet
    expect(rig.aims.length, "Ausrichtungen").toBeGreaterThanOrEqual(13);
    for (const [src, child, b, c] of rig.aims) {
      expect(names.has(src) && names.has(child), `${src}/${child}`).toBe(true);
      expect(ours.has(b) && ours.has(c), `${b}/${c}`).toBe(true);
    }
    // jede Gelenkposition wird höchstens einmal vergeben
    const targets = Object.values(rig.positions);
    expect(new Set(targets).size).toBe(targets.length);
  });

  it("die Figuren sind gebaut, im Katalog und haben Vorschaubild und Lizenzhinweis", () => {
    const ids = new Set(catalog.avatars.map((a: { id: string }) => a.id));
    const license = readFileSync("avatars/LICENSE.txt", "utf8");
    const manifest = JSON.parse(readFileSync("avatars/manifest.json", "utf8")) as Array<{
      file: string;
      source?: string;
      fixedOutfit?: boolean;
    }>;
    expect(FIGURES).toHaveLength(30);
    for (const f of FIGURES) {
      expect(ids.has(f.id), f.id).toBe(true);
      expect(existsSync(`avatars/${f.id}.glb`), f.id).toBe(true);
      expect(existsSync(`avatars/${f.id}.png`), f.id).toBe(true);
      expect(license).toContain(f.id);
      const entry = manifest.find((m) => m.file === `${f.id}.glb`);
      expect(entry?.source, f.id).toMatch(/Quaternius/);
      expect(entry?.fixedOutfit, f.id).toBe(true);
    }
  });
});
