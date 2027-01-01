import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { RICHTUNGEN } from "@/lib/playlists/richtung";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import { lightsAt } from "@/lib/stage/lights";

/** Zeiten (ms ab `von`), zu denen Stroboskop oder Blinder neu aufblitzen */
function blitze(bpm: number, richtung: (typeof RICHTUNGEN)[number], o: { anchorMs?: number; drop?: number } = {}) {
  const song = demoAnders(fixtures.neonlicht!, { bpm, richtung });
  const c = planChoreography(song, bpm);
  const einsatz = c.climaxes[0]!.atMs;
  // gehörter Drop mitten in der zweiten Strophe, sonst der geplante Einsatz
  const dropMs = o.drop === undefined ? null : Math.round(70_000 / c.beatMs) * c.beatMs + o.drop * c.beatMs;
  const von = (dropMs ?? einsatz) - 2000;
  const zeiten: number[] = [];
  let vorher = 1;
  for (let t = von; t < von + 7000; t += 5) {
    const lf = lightsAt(song, c, 8, {
      t,
      anchorMs: o.anchorMs === undefined ? null : o.anchorMs * c.beatMs,
      dropMs,
      energy: 1,
      micActive: dropMs !== null,
      strobeAllowed: true,
    });
    const hell = Math.max(lf.strobe, lf.blinders);
    if (hell - vorher > 0.2) zeiten.push(t);
    vorher = hell;
  }
  return zeiten;
}
/** höchste Zahl von Blitzen in einer Sekunde */
const dichte = (zeiten: number[]) => Math.max(0, ...zeiten.map((a) => zeiten.filter((b) => b >= a && b < a + 999).length));

describe("Lichtempfindlichkeit: nie mehr als drei Blitze je Sekunde, auch bei sehr schnellen Songs", () => {
  it.each(RICHTUNGEN)("%s am geplanten Einsatz und an einem gehörten Drop", (richtung) => {
    for (const bpm of [120, 140, 150, 160, 180, 190])
      for (const o of [{}, { anchorMs: 1 }, { drop: 0 }, { drop: 1 }, { drop: 0.1 }, { drop: -0.1 }, { anchorMs: 1, drop: 0 }]) {
        const zeiten = blitze(bpm, richtung, o);
        expect(zeiten.length, `${bpm} ${JSON.stringify(o)}`).toBeGreaterThan(1);
        expect(dichte(zeiten), `${bpm} ${JSON.stringify(o)}`).toBeLessThanOrEqual(3);
      }
  });
});
