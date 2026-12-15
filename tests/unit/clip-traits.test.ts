import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { mixamoClips } from "@/lib/dance/mixamo";
import { CLIP_TRAITS, clipOk } from "@/lib/dance/traits";
import { fixtures } from "@/lib/song-context/fixtures";

describe("gemessene Clip-Qualität (lib/dance/traits.ts)", () => {
  it("jeder umgewandelte Tanz ist gemessen (nach npm run mixamo auch npm run clips:analyze)", () => {
    const missing = mixamoClips.map((c) => c.id).filter((id) => !CLIP_TRAITS[id]);
    expect(missing).toEqual([]);
  });

  it("die Messung sortiert nur einen kleinen Teil aus – vor allem Bodenakrobatik und schnelle Drehungen", () => {
    const bad = Object.entries(CLIP_TRAITS).filter(([, t]) => t.issues.length);
    expect(bad.length).toBeGreaterThan(0);
    expect(bad.length / Object.keys(CLIP_TRAITS).length).toBeLessThan(0.25);
  });

  it("die Choreografie wählt keinen Clip mit gemessenen Problemen", () => {
    for (const song of Object.values(fixtures)) {
      const plan = planChoreography(song, song.music.bpmHint ?? 120);
      for (const p of plan.phrases)
        for (const [id, m] of Object.entries(p.moves)) expect(clipOk(m.clip), `${song.trackKey} ${id} ${m.clip}`).toBe(true);
    }
  });

  it("Sichtprüfung: sitzende Clips sind aussortiert, Bodenfiguren als Boden markiert", () => {
    expect(CLIP_TRAITS["Mixamo_Clapping"]?.issues).toContain("sitzt");
    expect(clipOk("Mixamo_Clapping")).toBe(false);
    for (const id of ["Mixamo_CrosslegFreeze", "Mixamo_NorthernSoulSpinCombo", "Mixamo_Flair", "Mixamo_BreakdanceFootwork2"])
      expect(CLIP_TRAITS[id]?.tags.floor, id).toBe(true);
  });
});
