import { describe, expect, it } from "vitest";
import { ANLAUF_BARS, planChoreography } from "@/lib/dance/plan";
import { CLIP_TRAITS } from "@/lib/dance/traits";
import { fixtures } from "@/lib/song-context/fixtures";
import {
  ANLAUF_CLAP_FROM,
  anlaufClapAt,
  chorusLeapAt,
  CHORUS_LEAP_BEATS,
  CHORUS_LEAP_FROM_BEATS,
  chorusQuakeAt,
  chorusDustAt,
  CHORUS_DUST_MS,
  CHORUS_DUST_TINT,
  CHORUS_DUST_BEAM,
  CHORUS_DUST_RAYS,
  CHORUS_DUST_RAY_FOLLOW,
  dustRayTurn,
  dustRayGain,
  dustRayHue,
  dustRayChase,
  dustRayFinale,
  dustRayReach,
  dustRayLastFlash,
  DUST_LAST_FROM,
  DUST_FADE_SPAN,
  DUST_RAIN_WIDTH,
  DUST_RAIN_SHARE,
  DUST_RAIN_COLOR,
  DUST_EMBER_MS,
  dustEmber,
  dustEmberFrom,
  DUST_FADE_FROM,
  DUST_FINALE_BEATS,
  DUST_FINALE_GAIN,
  DUST_CHASE_GROUP,
  DUST_CHASE_DIM,
  CHORUS_DUST_RAY_FLASH,
  CHORUS_QUAKE_DEPTH,
  CHORUS_LEAP_HEIGHT,
  CLAP_THROW_BEATS,
  clapRateAt,
  clapThrowAt,
  crowdAt,
} from "@/lib/stage/crowd";
import { ANLAUF_SIZE, clipSize, rampFit, sectionFit } from "@/lib/dance/clip-wahl";

const base = fixtures.neonlicht!;
const barMs = planChoreography(base, 124).barMs;
/** Neonlicht hat keinen Vorrefrain: die erste Strophe endet für den Test mit einem (ab preFrom bis zum Refrain) */
const withPrechorus = (preFrom: number) => ({
  ...base,
  lyrics: {
    ...base.lyrics!,
    sections: base.lyrics!.sections.flatMap((s) =>
      s.startMs === 12000
        ? [
            { ...s, endMs: preFrom },
            { ...s, kind: "prechorus" as const, startMs: preFrom },
          ]
        : [s],
    ),
  },
});
const song = withPrechorus(24000);

describe("Anlauf am Ende des Vorrefrains (lib/dance/plan.ts)", () => {
  const c = planChoreography(song, 124);
  const pre = c.phrases.filter((p) => p.section === "prechorus");

  it("die letzten Takte des Vorrefrains werden zur eigenen Phrase, Aufstellung und Kamera bleiben", () => {
    expect(song.lyrics.sections.some((s) => s.kind === "prechorus")).toBe(true);
    const ramp = pre.at(-1)!;
    const before = pre.at(-2)!;
    expect(ramp.anlauf).toBe(true);
    expect(ramp.endMs - ramp.startMs).toBeCloseTo(ANLAUF_BARS * c.barMs, 0);
    expect(before.endMs).toBe(ramp.startMs);
    expect(ramp.formation).toBe(before.formation);
    expect(ramp.camera).toBe(before.camera);
    expect(ramp.positions).toEqual(before.positions);
    // nach einem Kontrast (Crew auf halber Geschwindigkeit) zieht die Crew im Anlauf mit
    expect(ramp.moment).toBe(before.moment === "kontrast" ? "frei" : before.moment);
    for (const m of Object.values(ramp.moves)) expect(m.half).toBeUndefined();
    expect(ramp.turn).toBe(false);
    expect(ramp.energy).toBeGreaterThanOrEqual(before.energy);
  });

  it("Anlauf tanzt größer als der Vorrefrain davor", () => {
    const ramp = pre.at(-1)!;
    const before = pre.at(-2)!;
    const size = (p: typeof ramp) => Object.values(p.moves).reduce((a, m) => a + clipSize(m.clip), 0) / c.order.length;
    expect(size(ramp)).toBeGreaterThan(size(before));
  });

  it("niemand tanzt im Anlauf kleiner als davor, auch wer schon ganz groß tanzt", () => {
    for (const k of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
      const phrasen = planChoreography({ ...song, trackKey: k }, 124).phrases;
      const i = phrasen.findIndex((p) => p.anlauf);
      for (const id of c.order) {
        const [vor, jetzt] = [phrasen[i - 1]!.moves[id]!, phrasen[i]!.moves[id]!];
        expect(clipSize(jetzt.clip), `${k} ${id}: ${vor.clip} → ${jetzt.clip}`).toBeGreaterThanOrEqual(clipSize(vor.clip));
      }
    }
  });

  it("neue Clips im Anlauf setzen an seinem Beginn ein", () => {
    const ramp = pre.at(-1)!;
    const before = pre.at(-2)!;
    for (const id of c.order) {
      const m = ramp.moves[id]!;
      // derselbe Tanz läuft ohne neuen Einsatz weiter (nach langer Zeit darf ihn eine Abwechslung ablösen: `then`)
      if (m.clip === before.moves[id]!.clip) expect(m).toMatchObject(before.moves[id]!);
      else expect(m.clipStartMs).toBe(ramp.startMs);
    }
  });

  it("zu kurzer Vorrefrain: kein Anlauf", () => {
    const k = planChoreography(withPrechorus(40000 - 7 * barMs), 124);
    expect(k.phrases.some((p) => p.section === "prechorus")).toBe(true);
    expect(k.phrases.some((p) => p.anlauf)).toBe(false);
  });

  it("rampFit bevorzugt Clips nahe der Anlauf-Größe, mehr als der Vorrefrain", () => {
    const measured = Object.keys(CLIP_TRAITS);
    const near = measured.reduce((a, b) => (Math.abs(clipSize(a) - ANLAUF_SIZE) <= Math.abs(clipSize(b) - ANLAUF_SIZE) ? a : b));
    const small = measured.reduce((a, b) => (clipSize(a) <= clipSize(b) ? a : b));
    expect(rampFit(near)).toBeGreaterThan(rampFit(small));
    // gegenüber dem Vorrefrain verschiebt sich die Vorliebe zu großen Clips
    expect(rampFit(near) / rampFit(small)).toBeGreaterThan(sectionFit(near, "prechorus") / sectionFit(small, "prechorus"));
    expect(rampFit("gibt-es-nicht")).toBe(1);
  });
  it("im Anlauf klatscht das Publikum im Takt mit – immer mehr, bis zum Refrain alle", () => {
    const ramp = pre.at(-1)!;
    const before = pre.at(-2)!;
    expect(anlaufClapAt(c, before.startMs + c.barMs)).toBeNull();
    expect(anlaufClapAt(c, ramp.endMs)).toBeNull();
    const start = anlaufClapAt(c, ramp.startMs)!;
    expect(start.weight).toBe(0);
    expect(start.clap).toBeCloseTo(ANLAUF_CLAP_FROM);
    const late = anlaufClapAt(c, ramp.endMs - 1)!;
    expect(late.weight).toBe(1);
    expect(late.clap).toBeGreaterThan(0.99);
    // im Publikum: nach dem Einsetzen klatschen mindestens so viele, kurz vor dem Refrain fast alle, niemand springt
    const mid = crowdAt(c, ramp.startMs + 2 * c.barMs);
    expect(mid.clap).toBeGreaterThanOrEqual(anlaufClapAt(c, ramp.startMs + 2 * c.barMs)!.clap - 1e-9);
    expect(mid.jump).toBe(0);
    expect(crowdAt(c, ramp.endMs - 1).clap).toBeGreaterThan(0.95);
    // ohne Vorrefrain (Neonlicht wie geliefert) nirgends
    const plain = planChoreography(base, 124);
    for (let t = 0; t < plain.durationMs; t += 500) expect(anlaufClapAt(plain, t)).toBeNull();
  });
  it("im letzten Anlauf-Takt klatscht das Publikum doppelt so schnell, sonst im Schlag", () => {
    const ramp = pre.at(-1)!;
    expect(clapRateAt(c, ramp.startMs)).toBe(1);
    expect(clapRateAt(c, ramp.endMs - c.barMs - 1)).toBe(1);
    expect(clapRateAt(c, ramp.endMs - c.barMs)).toBe(2);
    expect(clapRateAt(c, ramp.endMs - 1)).toBe(2);
    // im Refrain wieder im Schlag
    expect(clapRateAt(c, ramp.endMs)).toBe(1);
    const plain = planChoreography(base, 124);
    // (im Vorspann klatscht die ungeduldige Menge zuletzt doppelt so schnell – eigener Test)
    for (let t = plain.vorspann?.einsatzMs ?? 0; t < plain.durationMs; t += 500) expect(clapRateAt(plain, t)).toBe(1);
  });
  it("zum Refrain-Einsatz nach dem Anlauf reißen die Klatscher die Arme hoch, kurz, dann wieder herunter", () => {
    const ramp = pre.at(-1)!;
    // im Anlauf selbst noch nicht
    expect(clapThrowAt(c, ramp.endMs - 1)).toBe(0);
    let top = 0;
    for (let t = ramp.endMs; t < ramp.endMs + CLAP_THROW_BEATS * c.beatMs; t += 5) {
      const v = clapThrowAt(c, t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > 0.999 && !top) top = t;
    }
    // rasch oben (im ersten Schlag), danach wieder unten
    expect(top).toBeGreaterThan(0);
    expect(top - ramp.endMs).toBeLessThan(c.beatMs);
    expect(clapThrowAt(c, ramp.endMs + CLAP_THROW_BEATS * c.beatMs)).toBe(0);
    // ohne Anlauf kein Hochreißen
    const plain = planChoreography(base, 124);
    for (let t = 0; t < plain.durationMs; t += 100) expect(clapThrowAt(plain, t)).toBe(0);
  });
  it("zum Refrain-Einsatz springen die vorderen Reihen einmal hoch, solange die Arme oben sind", () => {
    const ramp = pre.at(-1)!;
    expect(chorusLeapAt(c, ramp.endMs - 1)).toBe(0);
    const jump = ramp.endMs + CHORUS_LEAP_FROM_BEATS * c.beatMs;
    expect(chorusLeapAt(c, jump - 1)).toBe(0);
    expect(chorusLeapAt(c, jump + (CHORUS_LEAP_BEATS * c.beatMs) / 2)).toBeCloseTo(1);
    expect(chorusLeapAt(c, jump + CHORUS_LEAP_BEATS * c.beatMs)).toBeCloseTo(0, 6);
    // in der Luft sind die Arme oben (Hochreißen)
    for (let t = ramp.endMs; t < jump + CHORUS_LEAP_BEATS * c.beatMs; t += 5)
      if (chorusLeapAt(c, t) > 0.5) expect(clapThrowAt(c, t)).toBeGreaterThan(0.9);
    expect(CHORUS_LEAP_HEIGHT).toBeGreaterThan(0.15);
    expect(CHORUS_LEAP_HEIGHT).toBeLessThan(0.5);
    const plain = planChoreography(base, 124);
    for (let t = 0; t < plain.durationMs; t += 100) expect(chorusLeapAt(plain, t)).toBe(0);
  });
  it("beim Landen nach dem Refrain-Sprung bebt der Boden: die Kamera wackelt kurz und klingt ab", () => {
    const ramp = pre.at(-1)!;
    const land = ramp.endMs + (CHORUS_LEAP_FROM_BEATS + CHORUS_LEAP_BEATS) * c.beatMs;
    // in der Luft noch ruhig
    expect(chorusQuakeAt(c, land - 5)).toBe(0);
    // beim Aufsetzen nach unten gestaucht, danach hin und her
    expect(chorusQuakeAt(c, land + 1)).toBeLessThan(-0.9 * CHORUS_QUAKE_DEPTH);
    let flips = 0;
    let prev = chorusQuakeAt(c, land + 1);
    let late = 0;
    for (let t = land + 1; t < land + 2000; t += 2) {
      const v = chorusQuakeAt(c, t);
      expect(Math.abs(v)).toBeLessThanOrEqual(CHORUS_QUAKE_DEPTH + 1e-9);
      if (v !== 0 && Math.sign(v) !== Math.sign(prev)) flips += 1;
      if (v !== 0) prev = v;
      if (t > land + 1000) late = Math.max(late, Math.abs(v));
    }
    expect(flips).toBeGreaterThanOrEqual(2);
    expect(late).toBe(0);
    // ein Beben, kein Erdbeben
    expect(CHORUS_QUAKE_DEPTH).toBeLessThan(0.1);
    const plain = planChoreography(base, 124);
    for (let t = 0; t < plain.durationMs; t += 50) expect(chorusQuakeAt(plain, t)).toBe(0);
  });
  it("beim Landen staubt es kurz über der Menge: rasch dicht, steigt auf und verweht", () => {
    const ramp = pre.at(-1)!;
    const land = ramp.endMs + (CHORUS_LEAP_FROM_BEATS + CHORUS_LEAP_BEATS) * c.beatMs;
    expect(chorusDustAt(c, land - 5)).toBeNull();
    let top = 0;
    let topAt = 0;
    let prevAge = -1;
    for (let t = land + 1; t < land + CHORUS_DUST_MS + 200; t += 5) {
      const d = chorusDustAt(c, t);
      if (!d) continue;
      expect(d.amount).toBeGreaterThanOrEqual(0);
      expect(d.amount).toBeLessThanOrEqual(1);
      // zur selben Landung wie das Beben
      expect(d.ageMs).toBeGreaterThan(prevAge);
      prevAge = d.ageMs;
      if (d.amount > top) [top, topAt] = [d.amount, t];
    }
    expect(top).toBeGreaterThan(0.99);
    // rasch dicht (beim Aufsetzen), danach lange verweht
    expect(topAt - land).toBeLessThan(0.3 * CHORUS_DUST_MS);
    expect(chorusQuakeAt(c, land + 1)).not.toBe(0);
    expect(chorusDustAt(c, land + CHORUS_DUST_MS + 1)).toBeNull();
    const plain = planChoreography(base, 124);
    for (let t = 0; t < plain.durationMs; t += 50) expect(chorusDustAt(plain, t)).toBeNull();
  });
  it("der Staub fängt die Farbe des Refrain-Lichts – stärker als der übrige Nebel, aber nie ganz ohne Grau", () => {
    expect(CHORUS_DUST_TINT).toBeGreaterThan(0.7);
    expect(CHORUS_DUST_TINT).toBeLessThan(1);
  });
  it("im Staub zeichnen sich die Strahlen der Scheinwerfer ab – einige Bahnen, nicht überstrahlt", () => {
    expect(CHORUS_DUST_BEAM).toBeGreaterThan(0.3);
    expect(CHORUS_DUST_BEAM).toBeLessThanOrEqual(3);
    // mehrere Bahnen im Staub sichtbar (er spannt von der Traverse aus gesehen gut 0,5 rad), aber keine Streifen
    expect((0.5 * CHORUS_DUST_RAYS) / (2 * Math.PI)).toBeGreaterThan(1);
    expect(CHORUS_DUST_RAYS).toBeLessThan(40);
  });
  it("die Bahnen im Staub schwenken mit den Köpfen der Scheinwerfer", () => {
    expect(dustRayTurn([])).toBe(0);
    expect(dustRayTurn([0.2, -0.2])).toBeCloseTo(0);
    expect(dustRayTurn([0.3, 0.3, 0.3])).toBeCloseTo(0.3 * CHORUS_DUST_RAY_FOLLOW);
    // gleiche Richtung wie die Köpfe, aber nicht mehr als sie
    expect(CHORUS_DUST_RAY_FOLLOW).toBeGreaterThan(0);
    expect(CHORUS_DUST_RAY_FOLLOW).toBeLessThanOrEqual(1);
  });
  it("im Drop färben sich die Bahnen abwechselnd in den beiden Lichtfarben und tauschen sie auf jedem Schlag", () => {
    // Nachbarbahnen verschieden
    for (let r = -3; r < 3; r++) expect(dustRayHue(r, 0)).not.toBe(dustRayHue(r + 1, 0));
    // auf dem nächsten Schlag getauscht, innerhalb eines Schlags gleich
    expect(dustRayHue(0, 4.1)).not.toBe(dustRayHue(0, 5.1));
    expect(dustRayHue(2, 4.1)).toBe(dustRayHue(2, 4.9));
    expect(dustRayHue(0, -1.5)).toBe(dustRayHue(0, 0.5));
  });
  it("im Drop laufen die Bahnen nacheinander an wie ein Lauflicht", () => {
    // je Schritt leuchtet genau eine von DUST_CHASE_GROUP Nachbarbahnen
    const lit = (beats: number) =>
      Array.from({ length: DUST_CHASE_GROUP }, (_, r) => dustRayChase(r, beats)).filter((g) => g === 1).length;
    for (const b of [0, 0.3, 1.7, 9.2, -2.4]) expect(lit(b)).toBe(1);
    // die leuchtende wandert mit der Zeit zur nächsten Bahn weiter
    const which = (beats: number) =>
      Array.from({ length: DUST_CHASE_GROUP }, (_, r) => r).find((r) => dustRayChase(r, beats) === 1);
    expect(which(0.6)).toBe((which(0.1)! + 1) % DUST_CHASE_GROUP);
    expect(dustRayChase(1, 0)).toBe(DUST_CHASE_DIM);
    expect(DUST_CHASE_DIM).toBeGreaterThan(0);
    expect(DUST_CHASE_DIM).toBeLessThan(1);
  });
  it("danach verlöschen die Bahnen von außen nach innen", () => {
    const beat = 480;
    const len = DUST_FINALE_BEATS * beat;
    // sonst reichen die Bahnen ganz hinaus – auch im ersten Teil des Schlussakzents
    expect(dustRayReach(undefined, beat)).toBe(1);
    expect(dustRayReach(2 * len, beat)).toBe(1);
    expect(dustRayReach(0.9 * len, beat)).toBe(1);
    expect(dustRayReach(DUST_FADE_FROM * len, beat)).toBe(1);
    // … dann schließt sich der Fächer zur Mitte, bis zum Ende ganz
    expect(dustRayReach(0.5 * DUST_FADE_FROM * len, beat)).toBeCloseTo(0.5);
    expect(dustRayReach(0.2 * DUST_FADE_FROM * len, beat)).toBeLessThan(dustRayReach(0.6 * DUST_FADE_FROM * len, beat));
    expect(dustRayReach(1, beat)).toBeLessThan(0.01);
    expect(dustRayReach(0, beat)).toBe(1);
  });
  it("die letzte Bahn in der Mitte blitzt noch einmal auf, bevor sie verlischt", () => {
    // solange der Fächer weit offen ist (und sonst) nicht
    expect(dustRayLastFlash(1)).toBe(0);
    expect(dustRayLastFlash(DUST_LAST_FROM)).toBe(0);
    // … erst wenn nur noch die Mitte leuchtet, am hellsten dazwischen, aus, wenn der Fächer zu ist
    expect(dustRayLastFlash(DUST_LAST_FROM / 2)).toBeCloseTo(1);
    expect(dustRayLastFlash(0.9 * DUST_LAST_FROM)).toBeGreaterThan(0);
    expect(dustRayLastFlash(0)).toBe(0);
    expect(DUST_LAST_FROM).toBeLessThan(0.5);
  });
  it("durch die letzte Bahn fällt ein Funkenregen – nur in der noch leuchtenden Mitte, warm, nicht dicht", () => {
    // der Regen liegt in dem Teil des Fächers, der beim Aufblitzen noch leuchtet
    expect(DUST_RAIN_WIDTH).toBeLessThan(DUST_LAST_FROM * DUST_FADE_SPAN);
    expect(DUST_RAIN_SHARE).toBeGreaterThan(0);
    expect(DUST_RAIN_SHARE).toBeLessThan(0.5);
    // warmer Funke (nicht weiß – Bloom)
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(DUST_RAIN_COLOR.slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(b!);
    expect(g).toBeGreaterThan(b!);
  });
  it("nach dem Drop glühen die Funken unten im Staub kurz nach – solange noch Staub da ist", () => {
    // voll beim Ende des Regens, verlischt danach, nicht lange
    expect(dustEmber(0)).toBe(1);
    expect(dustEmber(DUST_EMBER_MS / 2)).toBeLessThan(0.5);
    expect(dustEmber(DUST_EMBER_MS)).toBe(0);
    expect(dustEmber(-1)).toBe(0);
    expect(DUST_EMBER_MS).toBeLessThan(1000);
    // nach dem Einsatz eines Höhepunkts (ein Takt) und nach einem Mikrofon-Drop (zwei Takte)
    const hit = c.climaxes[0]!;
    const end = hit.atMs + c.barMs;
    expect(dustEmberFrom(c, end - 1, null)).toBeNull();
    expect(dustEmberFrom(c, end, null)).toBe(end);
    expect(dustEmberFrom(c, end + DUST_EMBER_MS, null)).toBeNull();
    expect(dustEmberFrom({ ...c, climaxes: [] }, 5000 + 2 * c.barMs + 10, 5000)).toBe(5000 + 2 * c.barMs);
    // der Staub nach dem Refrain-Sprung (in dem die Glut gezeichnet wird) liegt noch in der Luft
    const ramp = pre.at(-1)!;
    const atChorus = c.climaxes.find((x) => Math.abs(x.atMs - ramp.endMs) < 1)!;
    expect(atChorus).toBeDefined();
    const dropEnd = atChorus.atMs + c.barMs;
    // … schon beim Funkenregen (im letzten halben Schlag) und bis die Glut verloschen ist, nicht nur ein Hauch
    for (const t of [dropEnd - 0.25 * c.beatMs, dropEnd, dropEnd + DUST_EMBER_MS - 1])
      expect(chorusDustAt(c, t)?.amount ?? 0).toBeGreaterThan(0.15);
  });
  it("zum Ende des Drops leuchten alle Bahnen zugleich auf", () => {
    const beat = 480;
    // nur im letzten Schlag vor dem Ende, sonst läuft das Lauflicht
    expect(dustRayFinale(undefined, beat)).toBe(0);
    expect(dustRayFinale(2 * DUST_FINALE_BEATS * beat, beat)).toBe(0);
    expect(dustRayFinale(DUST_FINALE_BEATS * beat + 1, beat)).toBe(0);
    expect(dustRayFinale(0, beat)).toBe(0);
    // setzt schlagartig voll ein und klingt zum Ende hin ab
    expect(dustRayFinale(DUST_FINALE_BEATS * beat - 1, beat)).toBeGreaterThan(0.99);
    expect(dustRayFinale(0.5 * DUST_FINALE_BEATS * beat, beat)).toBeLessThan(dustRayFinale(0.9 * DUST_FINALE_BEATS * beat, beat));
    expect(dustRayFinale(0.05 * DUST_FINALE_BEATS * beat, beat)).toBeGreaterThan(0);
    expect(DUST_FINALE_GAIN).toBeGreaterThan(0);
    expect(DUST_FINALE_GAIN).toBeLessThanOrEqual(1);
  });
  it("die Bahnen im Staub blitzen auf den Schlag kurz heller", () => {
    expect(dustRayGain(0)).toBe(1);
    expect(dustRayGain(1)).toBeCloseTo(1 + CHORUS_DUST_RAY_FLASH);
    expect(dustRayGain(0.5)).toBeGreaterThan(1);
    // nie dunkler als ohne Schlag und nicht grell
    expect(dustRayGain(-1)).toBe(1);
    expect(dustRayGain(5)).toBeCloseTo(1 + CHORUS_DUST_RAY_FLASH);
    expect(CHORUS_DUST_RAY_FLASH).toBeLessThanOrEqual(1);
  });
});
