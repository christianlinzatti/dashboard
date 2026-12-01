import { existsSync, readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { describe, expect, it } from "vitest";
// @ts-expect-error – Bauskript ohne Typen (scripts/avatars)
import * as importer from "../../scripts/import-quaternius.mjs";
import catalog from "@/lib/avatars/catalog.json";

/** Skelett der Quaternius „Universal Base Characters“ (Unreal-Stil, aus dem Paket gelesen) */
const UE_JOINTS =
  `root,pelvis,spine_01,spine_02,spine_03,neck_01,Head,clavicle_l,upperarm_l,lowerarm_l,hand_l,index_01_l,index_02_l,index_03_l,index_04_leaf_l,middle_01_l,middle_02_l,middle_03_l,middle_04_leaf_l,pinky_01_l,pinky_02_l,pinky_03_l,pinky_04_leaf_l,ring_01_l,ring_02_l,ring_03_l,ring_04_leaf_l,thumb_01_l,thumb_02_l,thumb_03_l,thumb_04_leaf_l,clavicle_r,upperarm_r,lowerarm_r,hand_r,index_01_r,index_02_r,index_03_r,index_04_leaf_r,middle_01_r,middle_02_r,middle_03_r,middle_04_leaf_r,pinky_01_r,pinky_02_r,pinky_03_r,pinky_04_leaf_r,ring_01_r,ring_02_r,ring_03_r,ring_04_leaf_r,thumb_01_r,thumb_02_r,thumb_03_r,thumb_04_leaf_r,thigh_l,calf_l,foot_l,ball_l,ball_leaf_l,thigh_r,calf_r,foot_r,ball_r,ball_leaf_r`.split(
    ",",
  );

const { AIM_PAIRS, DONOR, FIGURES, POSITION_MAP, WEIGHT_MAP } = importer as {
  AIM_PAIRS: Array<[string, string, string, string]>;
  DONOR: string;
  FIGURES: Array<{ id: string }>;
  POSITION_MAP: Record<string, string>;
  WEIGHT_MAP: Record<string, string>;
};

describe("Import fremder Figuren (Quaternius → gemeinsames Skelett)", () => {
  it("jeder Quellknochen hat einen Zielknochen im Spender-Skelett", async () => {
    const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(`avatars/${DONOR}.glb`);
    const ours = new Set(
      doc
        .getRoot()
        .listSkins()[0]!
        .listJoints()
        .map((j) => j.getName()),
    );
    for (const ue of UE_JOINTS) {
      expect(WEIGHT_MAP[ue], ue).toBeDefined();
      expect(ours.has(WEIGHT_MAP[ue]!), `${ue} → ${WEIGHT_MAP[ue]}`).toBe(true);
    }
    for (const [ue, target] of Object.entries(POSITION_MAP)) {
      expect(UE_JOINTS, ue).toContain(ue);
      expect(ours.has(target), target).toBe(true);
    }
    for (const [ue, ueChild, b, child] of AIM_PAIRS) {
      expect(UE_JOINTS).toContain(ue);
      expect(UE_JOINTS).toContain(ueChild);
      expect(ours.has(b) && ours.has(child), `${b}/${child}`).toBe(true);
    }
  });

  it("die Figuren sind gebaut, im Katalog und haben Vorschaubild und Lizenzhinweis", () => {
    const ids = new Set(catalog.avatars.map((a: { id: string }) => a.id));
    const license = readFileSync("avatars/LICENSE.txt", "utf8");
    for (const f of FIGURES) {
      expect(ids.has(f.id), f.id).toBe(true);
      expect(existsSync(`avatars/${f.id}.glb`), f.id).toBe(true);
      expect(existsSync(`avatars/${f.id}.png`), f.id).toBe(true);
      expect(license).toContain(f.id);
    }
    expect(license).toContain("Quaternius");
  });
});
