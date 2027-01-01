import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import type { Choreography } from "@/lib/dance/typen";
import { RICHTUNGEN } from "@/lib/playlists/richtung";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { lightsAt } from "@/lib/stage/lights";

/** Zeiten (ms ab `von`), zu denen Stroboskop oder Blinder neu aufblitzen */
function blitze(song: SongStatic, c: Choreography, o: { anchorMs?: number; drop?: number }) {
  const einsatz = c.climaxes[0]!.atMs;
  // gehörter Drop mitten in der zweiten Strophe, sonst der geplante Einsatz
  const dropMs = o.drop === undefined ? null : Math.round(70_000 / c.beatMs) * c.beatMs + o.drop * c.beatMs;
  const von = (dropMs ?? einsatz) - 1000;
  const zeiten: number[] = [];
  let vorher = 1;
  for (let t = von; t < von + 5000; t += 10) {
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
  // je Tempo und Richtung ein eigener Fall: zusammen dauerte es in der CI länger als das Zeitlimit
  const faelle = [120, 140, 150, 160, 180, 190].flatMap((bpm) => RICHTUNGEN.map((richtung) => ({ bpm, richtung })));
  it.each(faelle)("$richtung bei $bpm BPM: am geplanten Einsatz und an einem gehörten Drop", ({ bpm, richtung }) => {
    const song = demoAnders(fixtures.neonlicht!, { bpm, richtung });
    const c = planChoreography(song, bpm);
    for (const o of [{}, { anchorMs: 1 }, { drop: 0 }, { drop: 1 }, { drop: 0.1 }, { drop: -0.1 }, { anchorMs: 1, drop: 0 }]) {
      const zeiten = blitze(song, c, o);
      expect(zeiten.length, JSON.stringify(o)).toBeGreaterThan(1);
      expect(dichte(zeiten), JSON.stringify(o)).toBeLessThanOrEqual(3);
    }
  });
});
