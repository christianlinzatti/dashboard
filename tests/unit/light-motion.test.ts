import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { aimAt, goboAt, temperatureTint, WARM_WHITE } from "@/lib/stage/head-motion";
import { fixtures } from "@/lib/song-context/fixtures";
import type { LightFrame } from "@/lib/stage/typen";

const FRAME = 1000 / 60;
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };
/** Szenen, die absichtlich hart kommen (Einsatz, Aufbau) – dort gelten die Grenzen nicht */
const hard = (f: LightFrame) => f.scene === "drop" || f.scene === "aufbau" || f.blackout > 0;

/** Ganzen Song mit 60 Bildern/s abtasten: größte Änderung je Bild zwischen zwei weichen Bildern */
function sweep(id: string) {
  const song = fixtures[id]!;
  const plan = planChoreography(song, song.music.bpmHint ?? 120);
  const at = (t: number) => lightsAt(song, plan, 6, { ...base, t });
  let prev = at(0);
  const worst = { pan: 0, tilt: 0, intensity: 0, calmPan: 0 };
  let held = 0;
  let positional = 0;
  for (let t = FRAME; t < song.track.durationMs; t += FRAME) {
    const f = at(t);
    if (!hard(f) && !hard(prev)) {
      f.heads.forEach((h, i) => {
        const p = prev.heads[i]!;
        if (h.intensity < 0.02 && p.intensity < 0.02) return; // dunkle Lampe: Bewegung unsichtbar
        const dPan = Math.abs(h.pan - p.pan);
        worst.pan = Math.max(worst.pan, dPan);
        worst.tilt = Math.max(worst.tilt, Math.abs(h.tilt - p.tilt));
        worst.intensity = Math.max(worst.intensity, Math.abs(h.intensity - p.intensity));
        if (f.scene === prev.scene && ["intro", "strophe", "bridge", "outro"].includes(f.scene))
          worst.calmPan = Math.max(worst.calmPan, dPan);
      });
      if (f.scene === "refrain" && prev.scene === "refrain") {
        positional++;
        if (Math.abs(f.heads[0]!.pan - prev.heads[0]!.pan) < 1e-6) held++;
      }
    }
    prev = f;
  }
  return { worst, holdShare: positional ? held / positional : 1 };
}

describe("Moving Heads wie ein Lichtoperator (lib/stage/head-motion.ts)", () => {
  for (const id of ["neonlicht", "abendrot", "funkenflug", "hoshizora"]) {
    it(`${id}: keine Sprünge – Schwenk, Neigung und Helligkeit ändern sich je Bild nur begrenzt`, () => {
      const { worst } = sweep(id);
      // ≈ 6 rad/s: schnelle, aber echte Fahrt eines Moving Heads
      expect(worst.pan, "Schwenk je Bild").toBeLessThan(0.1);
      expect(worst.tilt, "Neigung je Bild").toBeLessThan(0.1);
      // Puls mit kurzem Anstieg, Szenen überblendet: kein Umschalten von 0 auf voll
      expect(worst.intensity, "Helligkeit je Bild").toBeLessThan(0.2);
      // ruhige Teile: langsames Gleiten (≈ 1,2 rad/s)
      expect(worst.calmPan, "Schwenk in ruhigen Teilen").toBeLessThan(0.02);
    });
  }

  it("Refrain: klare Positionen auf dem Schlag – die Lampen stehen die meiste Zeit, statt dauernd zu schwingen", () => {
    expect(sweep("neonlicht").holdShare).toBeGreaterThan(0.5);
  });

  it("Spiegelpaare bewegen sich als Set (links spiegelt rechts)", () => {
    for (const motion of ["gleiten", "positionen"] as const)
      for (const beats of [3.3, 17.8, 42.1]) {
        const l = aimAt(motion, beats, -0.6, 0.7, 8, 0.8);
        const r = aimAt(motion, beats, 0.6, 0.7, 8, 0.8);
        expect(l.pan, motion).toBeCloseTo(-r.pan, 5);
        expect(l.tilt, motion).toBeCloseTo(r.tilt, 5);
      }
  });

  it("ruhige Musik: kleinere Bewegungen als energiereiche", () => {
    const reach = (energy: number) =>
      Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(aimAt("gleiten", i * 0.4, 0, 0.35, 16, energy).pan)));
    expect(reach(0.1)).toBeLessThan(reach(0.9) * 0.7);
  });

  it("Farbtemperatur nach Energie: leise wärmer, elektronisch und laut kühler, Mitte unverändert", () => {
    const warmth = (hex: string) => parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(5, 7), 16);
    expect(warmth(temperatureTint("#6040ff", 0.1, false))).toBeGreaterThan(warmth("#6040ff"));
    expect(warmth(temperatureTint("#ff4060", 0.95, true))).toBeLessThan(warmth("#ff4060"));
    expect(temperatureTint("#ff4060", 0.95, false)).toBe("#ff4060");
    expect(temperatureTint("#ff4060", 0.5, true)).toBe("#ff4060");
    expect(warmth(WARM_WHITE)).toBeGreaterThan(80);
  });

  it("Szenenwechsel wird überblendet: am Abschnittsanfang zwischen alter und neuer Lage", () => {
    const song = fixtures.neonlicht!;
    const plan = planChoreography(song, 124);
    const at = (t: number) => lightsAt(song, plan, 6, { ...base, t });
    // weiche Wechsel (kein geplanter Einsatz/Aufbau): Lage und Helligkeit laufen stetig weiter
    const soft = plan.phrases.filter((p, i) => {
      if (i === 0) return false;
      const [a, b] = [at(p.startMs - FRAME), at(p.startMs + FRAME)];
      return a.scene !== b.scene && !hard(a) && !hard(b);
    });
    expect(soft.length).toBeGreaterThan(2);
    for (const p of soft) {
      const [a, b] = [at(p.startMs - FRAME), at(p.startMs + FRAME)];
      a.heads.forEach((h, i) => {
        expect(Math.abs(b.heads[i]!.pan - h.pan), `${p.section} ${i}`).toBeLessThan(0.05);
        expect(Math.abs(b.heads[i]!.intensity - h.intensity), `${p.section} ${i}`).toBeLessThan(0.1);
      });
    }
  });

  it("Gobos: ruhige Teile offen, Refrain/Drop/Instrumental mit Muster; Spiegelpaare drehen gegenläufig", () => {
    for (const sc of ["intro", "strophe", "outro", "applaus", "aufbau"]) expect(goboAt(sc, 12, 0.5).gobo, sc).toBe(0);
    expect(goboAt("refrain", 12, 0.5).gobo).toBe(1);
    expect(goboAt("drop", 12, 0.5).gobo).toBe(2);
    expect(goboAt("instrumental", 12, 0.5).gobo).toBe(3);
    expect(goboAt("refrain", 12, -0.5).goboSpin).toBeCloseTo(-goboAt("refrain", 12, 0.5).goboSpin);
    // Bridge dreht deutlich langsamer als der Drop
    expect(Math.abs(goboAt("bridge", 16, 1).goboSpin)).toBeLessThan(Math.abs(goboAt("drop", 16, 1).goboSpin) / 4);
    // im Lichtbild: Refrain-Köpfe tragen das Speichen-Gobo
    const song = fixtures.neonlicht!;
    const plan = planChoreography(song, 124);
    let seen = false;
    for (let t = 0; t < song.track.durationMs && !seen; t += 500) {
      const f = lightsAt(song, plan, 6, { ...base, t });
      if (f.scene === "refrain" && f.blackout === 0 && f.heads.every((h) => h.gobo === 1)) seen = true;
    }
    expect(seen).toBe(true);
  });
});
