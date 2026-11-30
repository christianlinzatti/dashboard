import { describe, expect, it } from "vitest";
import { fixtures } from "@/lib/song-context/fixtures";
import { planChoreography } from "@/lib/dance/plan";
import { FLIGHT_START, cameraAt, fitAspect } from "@/lib/dance/evaluate";
import { FOH, clearOfFoh, planStaging } from "@/lib/stage/staging";
import { THEMES } from "@/lib/stage/themes";

/** liegt der Punkt im Mischpult-Turm (Dach samt kleinem Sicherheitsabstand, bis zum Boden)? */
const insideTower = ([x, y, z]: readonly number[]) =>
  Math.abs(x! - FOH.x) < FOH.halfX + 0.3 && Math.abs(z! - FOH.z) < FOH.halfZ + 0.3 && y! < FOH.top + 0.3;

describe("Kamera und Mischpult-Turm", () => {
  it("Finale-Flug startet so hoch über dem Turm, dass das Dach unter dem unteren Bildrand bleibt", () => {
    const [, y, z] = FLIGHT_START.pos;
    const [, ty, tz] = FLIGHT_START.target;
    const pitch = Math.atan2(y - ty, z - tz); // Blick nach unten
    const bottom = pitch + (FLIGHT_START.fov / 2) * (Math.PI / 180);
    // Vorderkante des Dachs: muss steiler unten liegen als der untere Bildrand
    const roofEdge = Math.atan2(y - FOH.top, z - (FOH.z - FOH.halfZ));
    expect(roofEdge).toBeGreaterThan(bottom);
  });

  it("keine Kamerafahrt geht durch den Turm – alle Songs, Bühnen mit Turm, Quer- und Hochformat", () => {
    for (const song of Object.values(fixtures)) {
      const base = planChoreography(song!, 124);
      for (const theme of [THEMES.club, THEMES.stadion, THEMES.lagerhalle, THEMES.festival])
        for (const phase of ["auftakt", "zugabe", "steigerung"] as const) {
          const c = { ...base, staging: planStaging(base, theme, phase, undefined) };
          for (let t = 0; t < c.durationMs; t += 100)
            for (const aspect of [1.6, 0.56]) {
              const pos = clearOfFoh(fitAspect(cameraAt(c, t), aspect).cam.pos);
              if (insideTower(pos)) throw new Error(`${song!.trackKey} ${theme.id} ${phase} t=${t} aspect=${aspect}: ${pos}`);
            }
        }
    }
  });

  it("weich: keine Sprünge, weit weg vom Turm unverändert", () => {
    expect(clearOfFoh([0, 2.2, 10.2])).toEqual([0, 2.2, 10.2]);
    expect(clearOfFoh([0, 6, FOH.z])).toEqual([0, 6, FOH.z]);
    for (let z = 9; z < 19; z += 0.01) {
      const a = clearOfFoh([0, 2, z]);
      const b = clearOfFoh([0, 2, z + 0.01]);
      expect(Math.abs(a[1] - b[1])).toBeLessThan(0.05);
    }
  });
});
