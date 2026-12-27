import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { backingClapAt, crewClapAt } from "@/lib/dance/reactions";
import { BACKING_PHONES, CHEER, crowdAt, SING_PHONES } from "@/lib/stage/crowd";
import { CROWD_BACKING, crowdBackingAt } from "@/lib/dance/lipsync";
import {
  brushAngle,
  BRUSH_SWEEP,
  brushesFor,
  drumHits,
  drumSticks,
  HEARD_FRESH_BARS,
  HEARD_READY,
  hihatPedal,
  kickPedal,
  PEDAL,
  pedalAngle,
  tomHits,
} from "@/lib/stage/musiker/schlagzeug";
import type { Choreography } from "@/lib/dance/typen";
import { KIT, strikePoint } from "@/lib/stage/musiker/schlagzeug-teile";

const c = planChoreography(fixtures.neonlicht!, 124);
const beat = c.beatMs;
// Refrain-Phrase mit Energie, ein Takt nach Beginn (kein Crash, kein Fill)
const p = c.phrases.find((x) => x.section === "chorus" && x.energy >= 1 && x.endMs - x.startMs >= 4 * c.barMs)!;
const bar = Math.ceil(p.startMs / c.barMs) * c.barMs + c.barMs;

describe("Schlagzeug: Stöcke treffen die Felle", () => {
  it("linke Hand: auf 2 und 4 liegt die Spitze auf der Snare – genau wenn die Snare aufleuchtet", () => {
    for (const b of [1, 3]) {
      const t = bar + b * beat;
      const s = drumSticks(c, t).links;
      expect(s.lift).toBeCloseTo(0, 6);
      expect(s.at).toEqual(strikePoint("snare"));
      expect(drumHits(c, t).snare).toBeCloseTo(1, 6);
    }
    // dazwischen ausgeholt
    expect(drumSticks(c, bar + 2 * beat).links.lift).toBeGreaterThan(0.5);
  });

  it("rechte Hand: Achtel auf dem Ride, dazwischen kurz ausgeholt", () => {
    for (const k of [0, 1, 2, 3]) {
      const s = drumSticks(c, bar + (k * beat) / 2).rechts;
      expect(s.lift).toBeCloseTo(0, 6);
      expect(s.at).toEqual(strikePoint("ride"));
    }
    const mid = drumSticks(c, bar + beat / 4).rechts.lift;
    expect(mid).toBeGreaterThan(0.2);
    // Achtel holen weniger weit aus als die Viertelpausen der linken Hand
    expect(mid).toBeLessThan(drumSticks(c, bar + 2 * beat).links.lift);
  });

  it("Crash zu Beginn der Phrase, Fill über die Toms in den letzten zwei Schlägen", () => {
    const n16 = beat / 4;
    const first = Math.ceil(p.startMs / n16) * n16;
    expect(drumSticks(c, first).links).toEqual({ at: strikePoint("crash"), lift: 0 });
    const pieces = new Set<string>();
    for (let t = Math.ceil((p.endMs - 2 * beat) / n16) * n16; t < p.endMs; t += n16) {
      const s = drumSticks(c, t);
      for (const hand of [s.links, s.rechts])
        if (hand.lift < 1e-6)
          for (const piece of ["tom1", "tom2", "floor", "snare"] as const)
            if (hand.at.every((v, i) => Math.abs(v - strikePoint(piece)[i]!) < 1e-9)) pieces.add(piece);
    }
    expect(pieces.has("tom1")).toBe(true);
    expect(pieces.has("floor")).toBe(true);
  });

  it("Schlagpunkte liegen auf den Fellen des Kits, gleich gerechnet bei gleicher Zeit", () => {
    const [x, y, z] = strikePoint("snare");
    expect(y).toBeCloseTo(KIT.snare.y + KIT.snare.h / 2, 9);
    expect(Math.hypot(x - KIT.snare.x, z - KIT.snare.z)).toBeLessThan(KIT.snare.r);
    expect(drumSticks(c, bar + 123)).toEqual(drumSticks(c, bar + 123));
  });
});

describe("Schlagzeug: Bassdrum-Fuß", () => {
  it("Schlägel am Fell genau beim Bassdrum-Schlag, dazwischen zurück und kurz davor durchgetreten", () => {
    // ruhige Teile (Energie 1): Bassdrum auf 1 und 3 – Neonlicht ist durchweg laut, daher heruntergesetzt
    const calm: Choreography = { ...c, phrases: c.phrases.map((x) => ({ ...x, energy: x.energy > 1 ? 1 : x.energy })) };
    const b0 = bar;
    for (const k of [0, 2]) {
      expect(kickPedal(calm, b0 + k * beat)).toBeCloseTo(1, 6);
      expect(drumHits(calm, b0 + k * beat).kick).toBeCloseTo(1, 6);
    }
    // auf der 2 keine Bassdrum: Schlägel in Ruhe
    expect(kickPedal(calm, b0 + beat)).toBeLessThan(0.05);
    expect(drumHits(calm, b0 + beat).kick).toBe(0);
    // laut: auf jedem Schlag, dazwischen zurückgefedert
    expect(kickPedal(c, b0 + beat)).toBeCloseTo(1, 6);
    expect(kickPedal(c, b0 + beat / 2)).toBeLessThan(0.1);
    // kurz vor der 3 tritt der Fuß schon durch
    const before = kickPedal(calm, b0 + 2 * beat - 40);
    expect(before).toBeGreaterThan(0.3);
    expect(before).toBeLessThan(1);
  });

  it("mit Mikrofon: nur der gehörte Schlag, ohne Vorausahnen", () => {
    expect(kickPedal(c, 10_000, null, 10_000)).toBe(1);
    expect(kickPedal(c, 10_300, null, 10_000)).toBeLessThan(0.05);
    expect(kickPedal(c, 10_000, null, null)).toBe(0);
  });

  it("der Schlägel erreicht am Fell die Rückseite der Bassdrum", () => {
    const a = pedalAngle(1);
    const z = PEDAL.z + PEDAL.len * Math.sin(a);
    const y = PEDAL.y + PEDAL.len * Math.cos(a);
    // Bassdrum: Mitte z 0,62, 0,36 tief, Radius 0,3 auf Höhe 0,3 (Band.tsx); Kopf des Schlägels 3,5 cm
    expect(0.62 - 0.18 - z).toBeLessThan(0.04);
    expect(0.62 - 0.18 - z).toBeGreaterThan(0);
    expect(Math.abs(y - 0.3)).toBeLessThan(0.2);
    expect(pedalAngle(0)).toBe(PEDAL.rest);
  });
});

describe("Schlagzeug: mit Mikrofon die gehörten Schläge", () => {
  const t0 = bar + 37; // bewusst neben dem Raster
  const heard = { kick: null, snare: t0, hat: t0 + 60 };

  it("Spitze auf dem Fell im Moment des gehörten Schlags, danach ausgeholt bereit", () => {
    expect(drumSticks(c, t0, null, heard).links).toEqual({ at: strikePoint("snare"), lift: 0 });
    expect(drumSticks(c, t0 + 60, null, heard).rechts).toEqual({ at: strikePoint("hihat"), lift: 0 });
    // gehörtes Ride: die rechte Hand wechselt aufs Ride
    const ride = { ...heard, ride: t0 + 90 };
    expect(drumSticks(c, t0 + 90, null, ride).rechts).toEqual({ at: strikePoint("ride"), lift: 0 });
    expect(drumHits(c, t0 + 90, null, ride).ride).toBe(1);
    expect(drumHits(c, t0 + 60, null, heard).hat).toBe(1);
    // offene Hi-Hat: steht offen und schließt langsamer als ein geschlossener Schlag verklingt
    const open = { ...heard, hatOpen: t0 + 60 };
    expect(drumHits(c, t0 + 60, null, open).hatOpen).toBe(1);
    expect(drumHits(c, t0 + 260, null, open).hatOpen).toBeGreaterThan(drumHits(c, t0 + 260, null, open).hat);
    expect(drumHits(c, t0 + 60, null, heard).hatOpen).toBe(0);
    // nach einem Viertelschlag oben und wartet dort
    expect(drumSticks(c, t0 + beat / 2, null, heard).links.lift).toBeCloseTo(HEARD_READY, 9);
    expect(drumSticks(c, t0 + 3 * beat, null, heard).links.lift).toBeCloseTo(HEARD_READY, 9);
    // dazwischen auf dem Weg hoch
    const mid = drumSticks(c, t0 + beat / 8, null, heard).links.lift;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(HEARD_READY);
  });

  it("nichts gehört oder zu lange her: die Hand spielt wieder das Raster", () => {
    const later = t0 + 60 + HEARD_FRESH_BARS * c.barMs + 1;
    expect(drumSticks(c, later, null, heard)).toEqual(drumSticks(c, later));
    const none = { kick: null, snare: null, hat: null };
    expect(drumSticks(c, t0 + 200, null, none)).toEqual(drumSticks(c, t0 + 200));
    // nur Snare gehört: die rechte Hand bleibt beim Raster
    const onlySnare = { kick: null, snare: t0, hat: null };
    expect(drumSticks(c, t0 + 200, null, onlySnare).rechts).toEqual(drumSticks(c, t0 + 200).rechts);
  });

  it("gehörte Toms im Wechsel beider Hände, gehörtes Becken mit der linken", () => {
    const s16 = beat / 4;
    // Tom auf einer geraden Sechzehntel: rechte Hand auf Tom 2, auf einer ungeraden: linke auf Tom 1
    const even = 8 * s16;
    expect(drumSticks(c, even, null, { kick: null, snare: null, hat: null, tom: even }).rechts).toEqual({
      at: strikePoint("tom2"),
      lift: 0,
    });
    const odd = 9 * s16;
    const both = { kick: null, snare: even - s16, hat: even - s16, tom: odd };
    expect(drumSticks(c, odd, null, both).links).toEqual({ at: strikePoint("tom1"), lift: 0 });
    // die rechte Hand bleibt beim jüngeren eigenen Schlag (Hi-Hat)
    expect(drumSticks(c, odd, null, both).rechts.at).toEqual(strikePoint("hihat"));
    // Becken: jünger als die Snare → linke Hand am Crash
    const crash = { kick: null, snare: t0, hat: null, crash: t0 + 30 };
    expect(drumSticks(c, t0 + 30, null, crash).links).toEqual({ at: strikePoint("crash"), lift: 0 });
  });

  it("gehörtes Becken schwingt statt des Strukturbeckens, bis acht Takte nichts mehr kommt", () => {
    const quiet = { kick: null, snare: null, hat: null, crash: t0 };
    expect(drumHits(c, t0, null, quiet).crash).toBeCloseTo(1, 9);
    expect(drumHits(c, t0 + 300, null, quiet).crash).toBeLessThan(1);
    // auf der Eins einer Phrase schwingt ohne gehörtes Becken das Strukturbecken, mit gehörtem (lange her) nicht
    const p = c.phrases.find((x) => x.startMs > t0 + 2 * c.barMs && x.startMs < t0 + 7 * c.barMs);
    if (p) {
      expect(drumHits(c, p.startMs + 10, null, { kick: null, snare: null, hat: null }).crash).toBeGreaterThan(0.9);
      expect(drumHits(c, p.startMs + 10, null, quiet).crash).toBeLessThan(0.1);
    }
    const late = t0 + 8 * c.barMs + 1;
    expect(drumHits(c, late, null, quiet).crash).toBe(drumHits(c, late, null, { kick: null, snare: null, hat: null }).crash);
  });
});

describe("Schlagzeug: Tom-Felle leuchten", () => {
  it("ohne Mikrofon beim Fill am Phrasenende, sonst dunkel", () => {
    const p = c.phrases.find((x) => x.energy >= 1 && x.endMs - x.startMs >= 2 * c.barMs)!;
    const fill = p.endMs - 2 * c.beatMs;
    // vor dem Fill: kein Tom
    const before = tomHits(c, fill - c.beatMs);
    expect(Math.max(before.tom1, before.tom2, before.floor)).toBe(0);
    // im Fill leuchtet jeder Tom einmal auf, im Moment des Stockschlags voll
    const peaks = { tom1: 0, tom2: 0, floor: 0 };
    for (let t = fill; t < p.endMs; t += 5) {
      const h = tomHits(c, t);
      for (const k of ["tom1", "tom2", "floor"] as const) peaks[k] = Math.max(peaks[k], h[k]);
    }
    expect(peaks.tom1).toBeGreaterThan(0.95);
    expect(peaks.tom2).toBeGreaterThan(0.95);
    expect(peaks.floor).toBeGreaterThan(0.95);
    // die Stöcke liegen genau dann auf demselben Fell
    const s16 = c.beatMs / 4;
    const first = Math.ceil(fill / s16) * s16;
    const sticks = drumSticks(c, first);
    const lit = tomHits(c, first);
    const hit = (["tom1", "tom2", "floor"] as const).find((k) => lit[k] > 0.99)!;
    expect([sticks.links, sticks.rechts].some((h) => h.lift < 0.01 && h.at.join() === strikePoint(hit).join())).toBe(true);
  });

  it("mit Mikrofon der gehörte Tom, je nach Hand Tom 1 oder Tom 2", () => {
    const s16 = c.beatMs / 4;
    expect(tomHits(c, 8 * s16, null, { kick: null, snare: null, hat: null, tom: 8 * s16 }).tom2).toBe(1);
    expect(tomHits(c, 9 * s16, null, { kick: null, snare: null, hat: null, tom: 9 * s16 }).tom1).toBe(1);
    expect(tomHits(c, 9 * s16, null, { kick: null, snare: null, hat: null })).toEqual({ tom1: 0, tom2: 0, floor: 0 });
    // gehörtes Standtom: Fell leuchtet, die rechte Hand liegt im Moment der Erkennung darauf
    const floor = { kick: null, snare: null, hat: 9 * s16 - 200, floor: 9 * s16 };
    expect(tomHits(c, 9 * s16, null, floor).floor).toBe(1);
    expect(drumSticks(c, 9 * s16, null, floor).rechts).toEqual({ at: strikePoint("floor"), lift: 0 });
  });
});

describe("Schlagzeug: Hi-Hat-Fuß", () => {
  it("hält das Pedal unten und chickt auf 2 und 4 – eine Achtel vorher hoch, im Schlag wieder unten", () => {
    // Eins und Drei: getreten; Zwei und Vier: im Schlagmoment unten, eine Sechzehntel vorher ganz oben
    expect(hihatPedal(c, bar)).toBe(1);
    expect(hihatPedal(c, bar + 2 * beat + 5)).toBe(1);
    for (const b of [1, 3]) {
      expect(hihatPedal(c, bar + b * beat)).toBeCloseTo(1, 6);
      expect(hihatPedal(c, bar + b * beat - beat / 4)).toBeCloseTo(0, 6);
    }
    // mit Mikrofon: oben, solange die gehörte Hi-Hat offen klingt, sonst unten
    expect(hihatPedal(c, bar + 10, null, bar)).toBeLessThan(0.1);
    expect(hihatPedal(c, bar + 2000, null, bar)).toBeGreaterThan(0.9);
    expect(hihatPedal(c, bar, null, null)).toBe(1);
  });
});

describe("Schlagzeug: Besen bei ruhigen Balladen", () => {
  const slow: Choreography = {
    ...c,
    bpm: 80,
    beatMs: 750,
    barMs: 3000,
    phrases: c.phrases.map((x) => ({ ...x, energy: Math.min(x.energy, 2) as typeof x.energy })),
  };
  it("nur langsam und ohne vollen Höhepunkt", () => {
    expect(brushesFor(c)).toBe(false);
    expect(brushesFor(slow)).toBe(true);
    expect(brushesFor({ ...slow, phrases: c.phrases })).toBe(c.phrases.every((x) => x.energy < 3));
    expect(brushesFor({ ...slow, bpm: 120 })).toBe(false);
  });
  it("links kreist der Besen flach über die Snare, einmal je Takt", () => {
    const [x, y, z] = strikePoint("snare");
    for (const k of [0, 0.25, 0.5, 0.8]) {
      const s = drumSticks(slow, bar + k * slow.barMs).links;
      expect(s.lift).toBeLessThan(0.1);
      expect(s.at[1]).toBe(y);
      expect(Math.hypot(s.at[0] - x, s.at[2] - z)).toBeCloseTo(BRUSH_SWEEP, 6);
    }
    const a = drumSticks(slow, bar).links.at;
    const b = drumSticks(slow, bar + slow.barMs).links.at;
    expect(b[0]).toBeCloseTo(a[0], 6);
    expect(b[2]).toBeCloseTo(a[2], 6);
  });
  it("rechts tippt nur halb so hoch aus", () => {
    const t = bar + beat / 4;
    expect(drumSticks(slow, t).rechts.lift).toBeLessThanOrEqual(drumSticks({ ...slow, bpm: 120 }, t).rechts.lift);
  });
});

describe("Hintergrundstimme im Refrain: die Crew klatscht auf 2 und 4", () => {
  it("Hände zusammen auf 2 und 4, dazwischen auseinander; außerhalb des Refrains nicht", () => {
    expect(backingClapAt(c, bar + beat)).toBeCloseTo(0, 9);
    expect(backingClapAt(c, bar + 3 * beat)).toBeCloseTo(0, 9);
    expect(backingClapAt(c, bar)).toBe(1);
    expect(backingClapAt(c, bar + 2 * beat)).toBe(1);
    const verse = c.phrases.find((x) => x.section === "verse")!;
    expect(backingClapAt(c, verse.startMs + beat)).toBeNull();
  });
});

describe("Publikum klatscht mit, wenn die Crew klatscht", () => {
  const chorus = c.phrases.find((x) => x.section === "chorus")!;
  const verse = c.phrases.find((x) => x.section === "verse")!;
  const backing = (id: string) => (id === "crew" ? 1 : 0);
  it("nur im Refrain, einen Schlag versetzt, nur wer nicht selbst singt", () => {
    expect(crewClapAt(c, chorus.startMs + 4 * beat, ["crew"], backing)).toBe(1);
    expect(crewClapAt(c, chorus.startMs + 4 * beat, ["saenger"], (id) => (id === "crew" ? 1 : 0))).toBe(0);
    expect(crewClapAt(c, verse.startMs + 4 * beat, ["crew"], backing)).toBe(0);
    // gemessen einen Schlag zurück
    const seen: number[] = [];
    crewClapAt(c, chorus.startMs + 4 * beat, ["crew"], (_, at) => (seen.push(at), 0));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBeCloseTo(chorus.startMs + 3 * beat, 6);
  });
  it("das Publikum klatscht dann mit", () => {
    const t = chorus.startMs + 4 * beat;
    expect(crowdAt(c, t, { crewClap: 1 }).clap).toBeGreaterThanOrEqual(0.9);
    expect(crowdAt(c, t, { crewClap: 0 })).toEqual(crowdAt(c, t));
  });
});

describe("Publikum hebt beim Mitsingen die Handys", () => {
  const chorus = c.phrases.find((x) => x.section === "chorus")!;
  const t = chorus.startMs + 4 * beat;
  it("im Mitsing-Moment filmt jeder Zweite – knapp unter der Schwelle „handys“", () => {
    const sing: Choreography = { ...c, singAlong: { startMs: chorus.startMs, endMs: chorus.startMs + 8 * c.barMs } };
    const f = crowdAt(sing, t);
    expect(f.phones).toBeCloseTo(SING_PHONES);
    expect(f.phones).toBeLessThanOrEqual(0.5);
  });
  it("singt die Menge eine Hintergrundstimme mit, heben einige die Handys und schwenken", () => {
    const f = crowdAt(c, t, { backing: 1 });
    expect(f.phones).toBeGreaterThanOrEqual(BACKING_PHONES);
    expect(f.sway).toBeGreaterThanOrEqual(0.6);
    expect(crowdAt(c, t, { backing: 0 })).toEqual(crowdAt(c, t));
  });
});

describe("Besen-Spur auf dem Snare-Fell", () => {
  it("der Besen sitzt auf seinem Kreis bei brushAngle – dort beginnt die Spur", () => {
    const slow: Choreography = {
      ...c,
      bpm: 80,
      beatMs: 750,
      barMs: 3000,
      phrases: c.phrases.map((x) => ({ ...x, energy: 0 as const })),
    };
    const t = 4321;
    const a = brushAngle(slow, t);
    const [x, , z] = strikePoint("snare");
    const at = drumSticks(slow, t).links.at;
    expect(at[0]).toBeCloseTo(x + BRUSH_SWEEP * Math.cos(a), 9);
    expect(at[2]).toBeCloseTo(z + BRUSH_SWEEP * Math.sin(a), 9);
    expect(brushAngle(slow, t + slow.barMs) - a).toBeCloseTo(2 * Math.PI, 9);
  });
});

describe("Publikum zum Schluss und bei Hintergrundstimmen", () => {
  it("zum letzten Schlag schwillt der Applaus zum Jubel an", () => {
    const end = c.durationMs;
    expect(crowdAt(c, end - 0.1 * beat)).toEqual(CHEER);
    expect(crowdAt(c, end - beat).jump).toBeLessThan(CHEER.jump);
  });
  it("singt Hintergrundstimmen mit, etwas leiser als im Mitsing-Moment", () => {
    const w = new Map<string, Array<[number, number]>>([
      ["a", [[10_000, 12_000]]],
      ["b", [[20_000, 21_000]]],
    ]);
    expect(crowdBackingAt(w, 11_000)).toBe(CROWD_BACKING);
    expect(crowdBackingAt(w, 20_500)).toBe(CROWD_BACKING);
    expect(crowdBackingAt(w, 15_000)).toBe(0);
    expect(CROWD_BACKING).toBeLessThan(1);
  });
});

describe("Schlagzeug-Aufbau: die Snare steht nicht hinter Tom 1", () => {
  it("von vorn nebeneinander (x-Bereiche überlappen nicht)", () => {
    expect(KIT.snare.x + KIT.snare.r).toBeLessThanOrEqual(KIT.tom1.x - KIT.tom1.r);
  });
  it("die Kessel berühren sich nicht, und über der Snare bleibt Platz bis zum Crash", () => {
    const drums = ["snare", "tom1", "tom2", "floor"] as const;
    for (const a of drums)
      for (const b of drums) {
        if (a >= b) continue;
        const [p, q] = [KIT[a], KIT[b]];
        // 1,5 cm Spiel: die Hängetoms sitzen wie an echten Sets fast aneinander
        const apart = Math.hypot(p.x - q.x, p.z - q.z) >= p.r + q.r - 0.015;
        // übereinander dürfen sie stehen, wenn sie sich in der Höhe nicht überschneiden
        const stacked = p.y + p.h / 2 <= q.y - q.h / 2 || q.y + q.h / 2 <= p.y - p.h / 2;
        expect(apart || stacked, `${a} und ${b}`).toBe(true);
      }
    expect(KIT.crash.y - (KIT.snare.y + KIT.snare.h / 2)).toBeGreaterThan(0.25);
  });
});

describe("Snare-Wirbel aus dem Mikrofon", () => {
  it("vier dichte Schläge zählen als Wirbel, eine Lücke beginnt neu", async () => {
    const { NO_ROLL, ROLL_GAP_MS, rollStartOf, snareRollStep } = await import("@/lib/audio/drums");
    const { snareRollAt, ROLL_HOLD_MS } = await import("@/lib/dance/evaluate");
    let r = NO_ROLL;
    for (const at of [1000, 1120, 1240]) r = snareRollStep(r, at);
    expect(rollStartOf(r)).toBeNull(); // drei Schläge: noch kein Wirbel
    r = snareRollStep(r, 1360);
    expect(rollStartOf(r)).toBe(1000);
    r = snareRollStep(r, 1360 + ROLL_GAP_MS + 1);
    expect(rollStartOf(r)).toBeNull();
    expect(r).toMatchObject({ start: 1360 + ROLL_GAP_MS + 1, hits: 1 });
    // läuft, solange der letzte Schlag nah ist
    expect(snareRollAt({ snareRollMs: 1000, snareHeardMs: 1360 }, 1400)).toBe(true);
    expect(snareRollAt({ snareRollMs: 1000, snareHeardMs: 1360 }, 1360 + ROLL_HOLD_MS)).toBe(false);
    expect(snareRollAt({ snareRollMs: 1000, snareHeardMs: 900 }, 950)).toBe(false); // alter Schlag vor dem Wirbel
    expect(snareRollAt({ snareRollMs: null, snareHeardMs: 1360 }, 1400)).toBe(false);
  });
});

describe("Stöcke im Snare-Wirbel", () => {
  it("beide Stöcke auf der Snare, im Wechsel aus dem Handgelenk – nur solange der Wirbel läuft", async () => {
    const { rollSticks, ROLL_LIFT, ROLL_STROKE_MS } = await import("@/lib/stage/musiker/schlagzeug");
    const heard = { kick: null, snare: 5360, hat: null, snareRoll: 5000 };
    const s = drumSticks(c, 5400, null, heard);
    const [x, , z] = strikePoint("snare");
    for (const h of [s.links, s.rechts]) {
      expect(Math.abs(h.at[0] - x)).toBeLessThan(0.05);
      expect(h.at[2]).toBeCloseTo(z);
      expect(h.lift).toBeLessThanOrEqual(ROLL_LIFT + 1e-9);
    }
    // im Wechsel: trifft links, ist rechts ausgeholt (und umgekehrt)
    const on = rollSticks(2 * ROLL_STROKE_MS);
    expect(on.links.lift).toBeCloseTo(0);
    expect(on.rechts.lift).toBeCloseTo(ROLL_LIFT);
    const off = rollSticks(2.5 * ROLL_STROKE_MS);
    expect(off.rechts.lift).toBeCloseTo(0);
    // verklungen: wieder die gehörten Einzelschläge
    expect(drumSticks(c, 6000, null, heard)).toEqual(drumSticks(c, 6000, null, { ...heard, snareRoll: null }));
  });
});

describe("Snare-Fell im Wirbel", () => {
  it("flackert mit jedem Stockschlag (beide Hände) und bleibt dazwischen halb hell – nur solange der Wirbel läuft", async () => {
    const { rollGlow, rollSince, ROLL_STROKE_MS } = await import("@/lib/stage/musiker/schlagzeug");
    const hit = ROLL_STROKE_MS / 2;
    expect(rollGlow(0)).toBeCloseTo(1);
    // der Schlag der anderen Hand: wieder voll
    expect(rollGlow(hit)).toBeCloseTo(1);
    const between = rollGlow(hit * 1.9);
    expect(between).toBeGreaterThanOrEqual(0.45);
    expect(between).toBeLessThan(0.7);
    expect(rollGlow(-10)).toBe(0);
    const heard = { kick: null, snare: 5360, hat: null, snareRoll: 5000 };
    expect(rollSince(heard, 5400)).toBe(400);
    expect(rollSince(heard, 6000)).toBeNull();
    expect(rollSince({ ...heard, snareRoll: null }, 5400)).toBeNull();
    expect(rollSince(null, 5400)).toBeNull();
  });
});

describe("Wirbel endet auf dem Becken", () => {
  it("ein Crash direkt nach dem Wirbel: beide Hände schlagen zusammen das Crash, danach wieder Einzelschläge", async () => {
    const { rollCrashSince, rollSince, ROLL_CRASH_HOLD_MS } = await import("@/lib/stage/musiker/schlagzeug");
    const { ROLL_CRASH_MS } = await import("@/lib/dance/evaluate");
    const heard = { kick: null, snare: 5360, hat: null, snareRoll: 5000, crash: 5500 };
    // noch im Wirbel (letzter Schlag gerade gehört) – der Crash kommt erst
    expect(rollCrashSince(heard, 5450)).toBeNull();
    expect(rollCrashSince(heard, 5500)).toBe(0);
    // der Wirbel ist damit vorbei (das Fell flackert nicht weiter)
    expect(rollSince(heard, 5450)).not.toBeNull();
    expect(rollSince(heard, 5500)).toBeNull();
    const s = drumSticks(c, 5500, null, heard);
    const [x, y, z] = strikePoint("crash");
    for (const h of [s.links, s.rechts]) {
      expect(Math.abs(h.at[0] - x)).toBeLessThan(0.05);
      expect(h.at[1]).toBeCloseTo(y);
      expect(h.at[2]).toBeCloseTo(z);
      expect(h.lift).toBeCloseTo(0);
    }
    // danach holen beide aus
    expect(drumSticks(c, 5500 + beat / 4, null, heard).rechts.lift).toBeCloseTo(HEARD_READY);
    // vorbei bzw. Crash zu spät oder ohne Wirbel: kein gemeinsamer Schlag
    expect(rollCrashSince(heard, 5500 + ROLL_CRASH_HOLD_MS)).toBeNull();
    expect(rollCrashSince({ ...heard, crash: 5360 + ROLL_CRASH_MS + 1 }, 5700)).toBeNull();
    expect(rollCrashSince({ ...heard, snareRoll: null }, 5500)).toBeNull();
    expect(rollCrashSince({ ...heard, crash: 5300 }, 5500)).toBeNull();
  });
});

describe("Schluss-Crash schwingt aus", () => {
  it("ein Crash, mit dem ein Wirbel endet, schwingt zwei Takte lang – ein einzelner nur kurz", async () => {
    const { ROLL_CRASH_RING_BARS } = await import("@/lib/stage/musiker/schlagzeug");
    const t0 = bar + 100;
    const single = { kick: null, snare: null, hat: null, crash: t0 };
    const ended = { kick: null, snare: t0 - 80, hat: null, snareRoll: t0 - 600, crash: t0 };
    const ring = (heard: typeof ended | typeof single, after: number) => drumHits(c, t0 + after, null, heard).crash;
    expect(ring(ended, 0)).toBeCloseTo(1);
    // nach einem Takt: der Schluss-Crash schwingt noch deutlich, der einzelne ist verklungen
    expect(ring(ended, c.barMs)).toBeGreaterThan(0.15);
    expect(ring(single, c.barMs)).toBeLessThan(0.1);
    // nach zwei Takten auf ein Zwanzigstel abgeklungen
    expect(ring(ended, ROLL_CRASH_RING_BARS * c.barMs)).toBeCloseTo(Math.exp(-3), 3);
  });
});

describe("Becken abstoppen", () => {
  it("Break höchstens einen Schlag nach dem Crash: die linke Hand greift das Becken, es verstummt", async () => {
    const { chokeAt, lastCrashMs, CHOKE_BEATS } = await import("@/lib/stage/musiker/schlussakkord");
    // Raster: Crash auf dem Phrasenbeginn
    expect(lastCrashMs(c, p.startMs + 100)).toBe(p.startMs);
    const from = p.startMs + 0.5 * beat;
    expect(chokeAt(c, from + 200, null, from)).toBe(true);
    expect(chokeAt(c, from - 10, null, from)).toBe(false); // vor dem Break
    expect(chokeAt(c, from + 200, null, null)).toBe(false); // kein Break
    // Break zu lange nach dem Crash: das Becken klingt einfach aus
    const late = p.startMs + (CHOKE_BEATS + 0.5) * beat;
    expect(chokeAt(c, late + 200, null, late)).toBe(false);
    // Hände: links am Crash, Spitze unten (hält fest), rechts bereit
    const s = drumSticks(c, from + 200, null, null, from);
    const [x, y, z] = strikePoint("crash");
    expect(s.links.lift).toBe(0);
    expect(s.links.at[0]).toBeCloseTo(x);
    expect(s.links.at[1]).toBeCloseTo(y);
    expect(Math.abs(s.links.at[2] - z)).toBeLessThan(0.1);
    expect(s.rechts.lift).toBeCloseTo(HEARD_READY);
    // mit Mikrofon zählt der gehörte Crash
    const heard = { kick: null, snare: null, hat: null, crash: 20_000 };
    expect(lastCrashMs(c, 20_100, heard)).toBe(20_000);
    expect(chokeAt(c, 20_400, heard, 20_000 + 0.5 * beat)).toBe(true);
    expect(chokeAt(c, 20_400, { ...heard, crash: null }, 20_000 + 0.5 * beat)).toBe(false);
  });
});

describe("Crash zum Einsatz nach dem Break", () => {
  it("bekannter Break: auf den Einsatz schlagen beide Hände das Crash, einen Schlag lang – das Becken schwingt", async () => {
    const { entryCrashSince, ENTRY_CRASH_BEATS } = await import("@/lib/stage/musiker/schlagzeug");
    const end = bar + 2 * c.barMs;
    const k = { ...c, knownPauses: [{ startMs: bar, endMs: end }] };
    expect(entryCrashSince(k, end - 10)).toBeNull();
    expect(entryCrashSince(k, end)).toBe(0);
    expect(entryCrashSince(k, end + ENTRY_CRASH_BEATS * beat + 1)).toBeNull();
    expect(entryCrashSince(c, end)).toBeNull(); // ohne bekannten Break
    const s = drumSticks(k, end, null, null);
    const [x, y, z] = strikePoint("crash");
    for (const h of [s.links, s.rechts]) {
      expect(Math.abs(h.at[0] - x)).toBeLessThan(0.05);
      expect(h.at[1]).toBeCloseTo(y);
      expect(h.at[2]).toBeCloseTo(z);
      expect(h.lift).toBeCloseTo(0);
    }
    expect(drumSticks(k, end + beat / 4, null, null).links.lift).toBeCloseTo(HEARD_READY);
    // das Becken schwingt ab dem Einsatz (ohne Break an dieser Stelle nicht)
    expect(drumHits(k, end + 20).crash).toBeGreaterThan(0.9);
    expect(drumHits(c, end + 20).crash).toBeLessThan(0.5);
  });
});

describe("Sprung zum Einsatz nach dem Break", () => {
  it("Gitarre und Bass springen einen halben Schlag vor dem Einsatz ab und landen auf der Eins", async () => {
    const { entryJumpAt, ENTRY_JUMP_BEATS, ENTRY_JUMP_HEIGHT } = await import("@/lib/stage/musiker/schlagzeug");
    const end = bar + 2 * c.barMs;
    const k = { ...c, knownPauses: [{ startMs: bar, endMs: end }] };
    const off = end - ENTRY_JUMP_BEATS * beat;
    for (const role of ["gitarre", "bass"]) {
      expect(entryJumpAt(k, off - 1, role)).toBe(0); // steht noch
      expect(entryJumpAt(k, off + (ENTRY_JUMP_BEATS * beat) / 2, role)).toBeCloseTo(ENTRY_JUMP_HEIGHT); // höchster Punkt
      expect(entryJumpAt(k, off + 10, role)).toBeGreaterThan(0);
      expect(entryJumpAt(k, end - 1, role)).toBeLessThan(0.01); // landet auf dem Einsatz
      expect(entryJumpAt(k, end, role)).toBe(0);
    }
    // der Schlagzeuger bleibt sitzen, ohne bekannten Break springt niemand
    expect(entryJumpAt(k, end - beat / 4, "schlagzeug")).toBe(0);
    expect(entryJumpAt(k, end - beat / 4, "keys")).toBe(0);
    expect(entryJumpAt(c, end - beat / 4, "gitarre")).toBe(0);
    // zu kurzer Break (unter einem Schlag): kein Sprung
    const tiny = { ...c, knownPauses: [{ startMs: end - beat / 2, endMs: end }] };
    expect(entryJumpAt(tiny, end - beat / 4, "bass")).toBe(0);
  });
});

describe("Keyboarder zum Einsatz nach dem Break", () => {
  it("reißt im letzten Schlag die Hände hoch und ist auf der Eins zurück in den Tasten", async () => {
    const { entryHandsUpAt } = await import("@/lib/stage/musiker/schlagzeug");
    const end = bar + 2 * c.barMs;
    const k = { ...c, knownPauses: [{ startMs: bar, endMs: end }] };
    expect(entryHandsUpAt(k, end - beat - 1, "keyboard")).toBe(0);
    expect(entryHandsUpAt(k, end - beat / 4, "keyboard")).toBeGreaterThan(0.6);
    expect(entryHandsUpAt(k, end - beat / 2, "keyboard")).toBeCloseTo(1);
    expect(entryHandsUpAt(k, end - 1, "keyboard")).toBeLessThan(0.02);
    expect(entryHandsUpAt(k, end, "keyboard")).toBe(0);
    for (const role of ["gitarre", "bass", "schlagzeug", "dj"]) expect(entryHandsUpAt(k, end - beat / 2, role)).toBe(0);
    expect(entryHandsUpAt(c, end - beat / 2, "keyboard")).toBe(0);
  });
});

describe("DJ zählt im Break mit", () => {
  it("hebt die Hand zu „3, 2, 1“ jedes Mal höher und liegt auf der Eins wieder auf der Platte", async () => {
    const { djCountAt } = await import("@/lib/stage/musiker/tasten");
    const end = bar + 2 * c.barMs;
    const k = { ...c, knownPauses: [{ startMs: bar, endMs: end }] };
    expect(djCountAt(k, end - 3 * beat - 1)).toBeNull();
    const three = djCountAt(k, end - 3 * beat + 1)!;
    expect(three.amount).toBeLessThan(0.1); // hebt gerade erst ab
    expect(three.punch).toBeCloseTo(1, 1);
    const [a, b, d] = [2.5, 1.5, 0.5].map((x) => djCountAt(k, end - x * beat)!) as [
      NonNullable<ReturnType<typeof djCountAt>>,
      NonNullable<ReturnType<typeof djCountAt>>,
      NonNullable<ReturnType<typeof djCountAt>>,
    ];
    expect(a.amount).toBeCloseTo(1);
    expect([a.level, b.level, d.level]).toEqual([0, 0.5, 1]);
    expect(a.punch).toBeLessThan(0.2); // zwischen den Zahlen abgeklungen
    expect(djCountAt(k, end - 1)!.amount).toBeLessThan(0.02);
    expect(djCountAt(k, end)).toBeNull();
    expect(djCountAt(c, end - beat / 2)).toBeNull(); // ohne bekannten Break
    // die Zahl zeigt er mit den Fingern
    expect([a.count, b.count, d.count]).toEqual([3, 2, 1]);
  });
  it("Finger zählen: Zeigefinger, dann Mittel- und Ringfinger dazu, der Rest zur Faust", async () => {
    const { countFingers } = await import("@/lib/stage/musiker/saiten");
    const up = (n: 1 | 2 | 3) =>
      Object.entries(countFingers(n))
        .filter(([, v]) => v === 0)
        .map(([k]) => k);
    expect(up(1)).toEqual(["Index"]);
    expect(up(2)).toEqual(["Index", "Middle"]);
    expect(up(3)).toEqual(["Index", "Middle", "Ring"]);
    expect(countFingers(3).Thumb).toBe(1);
    expect(countFingers(3).Little).toBe(1);
  });
  it("„Alle zusammen!“: der Sänger zeigt mit dem Zeigefinger, die übrigen Finger zur Faust", async () => {
    const { POINT_FINGERS } = await import("@/lib/stage/musiker/saiten");
    expect(Object.entries(POINT_FINGERS).filter(([, v]) => v === 0)).toEqual([["Index", 0]]);
  });
  it("Stock wirbeln: im Takt vor dem Finale-Einsatz zwei Umdrehungen, zum Einsatz wieder gefangen", async () => {
    const { stickTwirlAt, TWIRL_FROM_BEATS, TWIRL_RAMP_BEATS, TWIRL_TURNS } = await import("@/lib/stage/musiker/kunststuecke");
    const c = planChoreography(fixtures.funkenflug!, 132);
    const fin = c.climaxes.find((x) => x.finale)!;
    const { beatMs } = c;
    const start = fin.atMs - TWIRL_FROM_BEATS * beatMs;
    const end = fin.atMs - TWIRL_RAMP_BEATS * beatMs;
    expect(stickTwirlAt(c, start)).toBeNull();
    expect(stickTwirlAt(c, start + TWIRL_RAMP_BEATS * beatMs + 1)!.amount).toBeCloseTo(1);
    expect(stickTwirlAt(c, (start + end) / 2)!.angle).toBeCloseTo(TWIRL_TURNS * Math.PI);
    expect(stickTwirlAt(c, end - 1)!.angle).toBeCloseTo(TWIRL_TURNS * 2 * Math.PI, 1);
    expect(stickTwirlAt(c, end)).toBeNull();
    expect(stickTwirlAt(c, fin.atMs)).toBeNull();
    // nicht vor früheren Refrains
    for (const x of c.climaxes.filter((y) => !y.finale)) expect(stickTwirlAt(c, x.atMs - beatMs)).toBeNull();
  });
  it("Stockwurf: zum Schlussakkord aus dem Gruß ins Publikum, im Bogen, gefangen weg bis zum Songende", async () => {
    const { stickFlight, stickThrowAt, THROW_BEFORE_BEATS, THROW_FLIGHT_BEATS, THROW_SPINS } =
      await import("@/lib/stage/musiker/kunststuecke");
    const { bandSaluteAt, bandSaluteWindow } = await import("@/lib/dance/gestures");
    const c = planChoreography(fixtures.funkenflug!, 132);
    const { beatMs } = c;
    for (const joins of [false, true]) {
      const [, to] = bandSaluteWindow(c, joins)!;
      const from = to - THROW_BEFORE_BEATS * beatMs;
      // losgelassen, solange die Stöcke noch gekreuzt oben sind
      expect(bandSaluteAt(c, from, joins)).toBeCloseTo(1);
      expect(stickThrowAt(c, from - 1, joins)).toBeNull();
      expect(stickThrowAt(c, from, joins)).toEqual({ u: 0, angle: 0, landed: false, heldMs: 0 });
      const mid = stickThrowAt(c, from + (THROW_FLIGHT_BEATS / 2) * beatMs, joins)!;
      expect(mid.u).toBeCloseTo(0.5);
      expect(mid.angle).toBeCloseTo(THROW_SPINS * Math.PI);
      expect(stickThrowAt(c, from + THROW_FLIGHT_BEATS * beatMs, joins)!.landed).toBe(true);
      expect(stickThrowAt(c, from + THROW_FLIGHT_BEATS * beatMs + 250, joins)!.heldMs).toBeCloseTo(250);
      expect(stickThrowAt(c, c.durationMs - 1, joins)!.landed).toBe(true);
      expect(stickThrowAt(c, c.durationMs, joins)).toBeNull();
      // vor dem Songende gefangen
      expect(from + THROW_FLIGHT_BEATS * beatMs).toBeLessThan(c.durationMs);
    }
    expect(stickThrowAt({ ...c, durationMs: 0 }, 1000, false)).toBeNull();
    // Bogen: Anfang und Ende auf den Punkten, in der Mitte um `apex` über der Geraden
    expect(stickFlight([0, 2, -2], [1, 2, 6], 2, 0)).toEqual([0, 2, -2]);
    expect(stickFlight([0, 2, -2], [1, 2, 6], 2, 1)).toEqual([1, 2, 6]);
    expect(stickFlight([0, 2, -2], [1, 2, 6], 2, 0.5)).toEqual([0.5, 4, 2]);
  });
  it("Gefangener Stock: ein Fan reckt ihn hoch und schwenkt ihn im Takt, aufrecht wie gefangen", async () => {
    const { fanStickAt, FAN_LIFT, FAN_RISE_MS, FAN_SWAY, THROW_SPINS } = await import("@/lib/stage/musiker/kunststuecke");
    // gelandet nach ganzen Überschlägen: aufrecht, ohne Sprung in die Hand des Fans
    expect((THROW_SPINS * 2 * Math.PI) % (2 * Math.PI)).toBeCloseTo(0);
    expect(fanStickAt(0, 500)).toEqual({ lift: 0, sway: 0 });
    expect(fanStickAt(FAN_RISE_MS, 500).lift).toBeCloseTo(FAN_LIFT);
    // ein Hin und Her über zwei Schläge: nach einem halben Schlag ganz zur Seite, nach einem Schlag mittig
    expect(fanStickAt(750, 500).sway).toBeCloseTo(-FAN_SWAY);
    expect(fanStickAt(1000, 500).sway).toBeCloseTo(0);
    expect(fanStickAt(1250, 500).sway).toBeCloseTo(FAN_SWAY);
  });
  it("Plektrum: zum Abschiedsgruß mit hochgereckter Gitarre ins Publikum, nur im Flug zu sehen", async () => {
    const { pickThrowAt, PICK_AFTER_BEATS, PICK_FLIGHT_BEATS, PICK_SPINS, PICK_TARGET } =
      await import("@/lib/stage/musiker/kunststuecke");
    const { bandSaluteAt, bandSaluteWindow } = await import("@/lib/dance/gestures");
    const c = planChoreography(fixtures.funkenflug!, 132);
    const { beatMs } = c;
    for (const joins of [false, true]) {
      const [start] = bandSaluteWindow(c, joins)!;
      const from = start + PICK_AFTER_BEATS * beatMs;
      // die Gitarre ist dann ganz oben
      expect(bandSaluteAt(c, from, joins)).toBeCloseTo(1);
      expect(pickThrowAt(c, from - 1, joins)).toBeNull();
      expect(pickThrowAt(c, from + 1e-6, joins)!.u).toBeCloseTo(0);
      const mid = pickThrowAt(c, from + (PICK_FLIGHT_BEATS / 2) * beatMs, joins)!;
      expect(mid.u).toBeCloseTo(0.5);
      expect(mid.angle).toBeCloseTo(PICK_SPINS * Math.PI);
      expect(pickThrowAt(c, from + PICK_FLIGHT_BEATS * beatMs + 1, joins)).toBeNull();
      expect(from + PICK_FLIGHT_BEATS * beatMs).toBeLessThan(c.durationMs);
    }
    // in die vorderen Reihen
    expect(Math.hypot(PICK_TARGET[0], PICK_TARGET[2])).toBeGreaterThan(5.4);
  });
  it("Plektrum des Bassisten: einen Schlag nach dem des Gitarristen, auf die andere Seite", async () => {
    const { BASS_PICK_LATER_BEATS, BASS_PICK_TARGET, PICK_FLIGHT_BEATS, PICK_TARGET, pickThrowAt } =
      await import("@/lib/stage/musiker/kunststuecke");
    const { bandSaluteWindow } = await import("@/lib/dance/gestures");
    const c = planChoreography(fixtures.funkenflug!, 132);
    for (const joins of [false, true]) {
      const [from] = bandSaluteWindow(c, joins)!;
      for (const k of [0.1, 0.5, 0.9]) {
        const t = from + (1 + k * PICK_FLIGHT_BEATS) * c.beatMs;
        expect(pickThrowAt(c, t, joins)!.u).toBeCloseTo(k);
        // der Bassist ist zur selben Zeit erst einen Schlag weniger weit
        expect(pickThrowAt(c, t + BASS_PICK_LATER_BEATS * c.beatMs, joins, true)!.u).toBeCloseTo(k);
      }
      expect(pickThrowAt(c, from + 1.01 * c.beatMs, joins, true)).toBeNull();
    }
    // beide Würfe vor Songende gelandet
    const [start] = bandSaluteWindow(c, false)!;
    expect(start + (2 + BASS_PICK_LATER_BEATS + PICK_FLIGHT_BEATS) * c.beatMs).toBeLessThan(c.durationMs);
    expect(Math.sign(BASS_PICK_TARGET[0])).not.toBe(Math.sign(PICK_TARGET[0]));
    expect(Math.hypot(BASS_PICK_TARGET[0], BASS_PICK_TARGET[2])).toBeGreaterThan(5.4);
  });
  it("Bass: zum Schluss dreht der Bassist den Lautstärkeregler langsam auf null, die Saiten verklingen", async () => {
    const { bassStringsAt, bassVolumeAt } = await import("@/lib/stage/musiker/saiten");
    const { BASS_PICK_LATER_BEATS, PICK_AFTER_BEATS } = await import("@/lib/stage/musiker/kunststuecke");
    const { bandSaluteWindow, curtainRaiseAt } = await import("@/lib/dance/gestures");
    for (const fixture of [fixtures.abendrot!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        const [w0, w1] = bandSaluteWindow(c, joins)!;
        const until = joins ? w0 : c.durationMs - 0.75 * c.beatMs;
        const from = until - 2.5 * c.beatMs;
        expect(bassVolumeAt(c, from - 1, joins)).toEqual({ reach: 0, turn: 0 });
        // Hand am Regler, dreht langsam (über mehr als einen Schlag) zu, Hand wieder weg
        expect(bassVolumeAt(c, from + 0.5 * c.beatMs, joins).reach).toBe(1);
        const mid = bassVolumeAt(c, (from + until) / 2, joins).turn;
        expect(mid).toBeGreaterThan(0.2);
        expect(mid).toBeLessThan(0.8);
        expect(bassVolumeAt(c, until, joins)).toEqual({ reach: 0, turn: 1 });
        expect(bassVolumeAt(c, c.durationMs - 1, joins).turn).toBe(1);
        expect(bassVolumeAt(c, c.durationMs, joins).turn).toBe(0);
        // nicht während des Abschiedsgrußes (Bass in der Luft) oder des Hochreißens zum letzten Schlag
        if (!joins) {
          expect(from).toBeGreaterThanOrEqual(w1);
          expect(curtainRaiseAt(c, until - 1)).toBe(0);
        } else expect(until).toBeLessThanOrEqual(w0 + (PICK_AFTER_BEATS + BASS_PICK_LATER_BEATS) * c.beatMs);
      }
    }
    expect(bassStringsAt(0)).toBe(1);
    expect(bassStringsAt(1)).toBe(0);
  });
  it("Gitarre: zum Schluss klingt die letzte Saite mit einem langen Vibrato aus, die Gitarre bebt", async () => {
    const { guitarVibratoAt, VIBRATO_BEATS, VIBRATO_HZ } = await import("@/lib/stage/musiker/saiten");
    const { bandSaluteAt, bandSaluteWindow, curtainRaiseAt } = await import("@/lib/dance/gestures");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        const [w0, w1] = bandSaluteWindow(c, joins)!;
        const until = joins ? w0 : c.durationMs - 0.75 * c.beatMs;
        const from = until - VIBRATO_BEATS * c.beatMs;
        expect(guitarVibratoAt(c, from - 1, joins)).toEqual({ hold: 0, wobble: 0, ring: 0 });
        expect(guitarVibratoAt(c, until, joins)).toEqual({ hold: 0, wobble: 0, ring: 0 });
        // lang: über drei Schläge; die Hand bebt mehrmals hin und her, das Beben wird leiser
        const ts = Array.from({ length: 400 }, (_, i) => from + ((i + 0.5) / 400) * (until - from));
        const ws = ts.map((t) => guitarVibratoAt(c, t, joins).wobble);
        let flips = 0;
        for (let i = 1; i < ws.length; i++) if (Math.sign(ws[i]!) !== Math.sign(ws[i - 1]!)) flips++;
        expect(flips).toBeGreaterThan(2 * VIBRATO_HZ * ((until - from) / 1000) - 3);
        const mid = guitarVibratoAt(c, from + 0.5 * c.beatMs, joins);
        const late = guitarVibratoAt(c, until - 0.5 * c.beatMs, joins);
        expect(mid.hold).toBe(1);
        expect(late.ring).toBeLessThan(mid.ring);
        expect(Math.abs(mid.wobble)).toBeLessThanOrEqual(mid.ring);
        // nicht während des Abschiedsgrußes (Gitarre in der Luft) oder des Hochreißens zum letzten Schlag
        for (const t of ts) {
          expect(bandSaluteAt(c, t, joins)).toBe(0);
          if (!joins) expect(curtainRaiseAt(c, t)).toBe(0);
        }
        if (!joins) expect(from).toBeGreaterThanOrEqual(w1);
        expect(guitarVibratoAt(c, c.durationMs, joins).hold).toBe(0);
      }
    }
  });
  it("Rücken an Rücken: Gitarrist und Bassist treffen sich zum letzten Ton vor dem Schlagzeug", async () => {
    const { backToBackAt, backToBackSpot, BACK_TO_BACK_WALK_BEATS } = await import("@/lib/stage/musiker/zusammenspiel");
    const { guitarVibratoAt, bassVolumeAt } = await import("@/lib/stage/musiker/saiten");
    const { bandSaluteAt, bandSaluteWindow } = await import("@/lib/dance/gestures");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      const walk = BACK_TO_BACK_WALK_BEATS * c.beatMs;
      for (const joins of [false, true]) {
        const [w0, w1] = bandSaluteWindow(c, joins)!;
        const from = joins ? w0 - 3 * walk : w1;
        expect(backToBackAt(c, from, joins)).toBe(0);
        expect(backToBackAt(c, from + walk, joins)).toBe(1);
        expect(backToBackAt(c, from + 0.5 * walk, joins)).toBeCloseTo(0.5);
        // zusammen, während die Gitarre im Vibrato und der Bass mit dem Regler ausklingt
        const vib = from + walk + 0.3 * c.beatMs;
        if (!joins) {
          expect(guitarVibratoAt(c, vib, joins).hold).toBe(1);
          expect(bassVolumeAt(c, vib, joins).reach).toBeGreaterThan(0);
          expect(backToBackAt(c, c.durationMs - 1, joins)).toBe(1);
        } else {
          expect(guitarVibratoAt(c, w0 - 2.5 * c.beatMs, joins).hold).toBe(1);
          expect(backToBackAt(c, w0 - 2.5 * c.beatMs, joins)).toBeGreaterThan(0.5);
          // zum Abschiedsgruß wieder am eigenen Platz
          expect(backToBackAt(c, w0, joins)).toBe(0);
        }
        // nie während der hochgereckten Instrumente beim Gruß
        for (let t = from; t < from + 3 * walk; t += 50)
          if (backToBackAt(c, t, joins) > 0) expect(bandSaluteAt(c, t, joins)).toBe(0);
        expect(backToBackAt(c, c.durationMs, joins)).toBe(0);
      }
    }
    // Rücken an Rücken: links der Gitarrist nach links gedreht, rechts der Bassist nach rechts, dicht beieinander
    const g = backToBackSpot("gitarre");
    const b = backToBackSpot("bass");
    expect(g.x).toBeLessThan(b.x);
    expect(b.x - g.x).toBeLessThan(0.7);
    expect(g.turn).toBeLessThan(-0.8);
    expect(b.turn).toBeGreaterThan(0.8);
    expect(g.z).toBe(b.z);
  });
  it("Schlussbecken: ein letzter Crash, kurz schwingen lassen, dann mit der Hand abgestoppt", async () => {
    const { finalChokeAt, FINAL_CRASH_SWING_BEATS, FINAL_CRASH_RING_BEATS } = await import("@/lib/stage/musiker/schlussakkord");
    const { guitarVibratoAt, bassVolumeAt, VIBRATO_BEATS } = await import("@/lib/stage/musiker/saiten");
    const { bandSaluteAt, bandSaluteWindow, curtainRaiseAt } = await import("@/lib/dance/gestures");
    const crash = strikePoint("crash");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      const b = c.beatMs;
      for (const joins of [false, true]) {
        const [w0, w1] = bandSaluteWindow(c, joins)!;
        const from = joins ? w0 - VIBRATO_BEATS * b : w1;
        const until = joins ? w0 : c.durationMs - 0.75 * b;
        expect(finalChokeAt(c, from - 1, joins)).toBeNull();
        expect(finalChokeAt(c, until, joins)).toBeNull();
        const hitAt = from + FINAL_CRASH_SWING_BEATS * b;
        // ausholen, treffen, schwingen lassen, festhalten
        expect(finalChokeAt(c, from, joins)!.lift).toBe(1);
        const hit = finalChokeAt(c, hitAt, joins)!;
        expect(hit.lift).toBe(0);
        expect(hit.ring).toBe(1);
        expect(finalChokeAt(c, hitAt + 0.5 * FINAL_CRASH_RING_BEATS * b, joins)!.ring).toBeLessThan(1);
        const held = finalChokeAt(c, hitAt + FINAL_CRASH_RING_BEATS * b + 1, joins)!;
        expect(held).toMatchObject({ held: true, ring: 0 });
        expect(hitAt + FINAL_CRASH_RING_BEATS * b).toBeLessThan(until);
        // die linke Hand hält den Rand, die Spitze liegt am Becken
        const plan = drumSticks(c, hitAt + FINAL_CRASH_RING_BEATS * b + 1, null, null, null, joins);
        expect(plan.links.lift).toBe(0);
        expect(Math.hypot(plan.links.at[0] - crash[0], plan.links.at[2] - crash[2])).toBeLessThan(0.1);
        expect(drumSticks(c, hitAt, null, null, null, joins).links.at).toEqual(crash);
        // ohne Schluss-Angabe spielt er wie immer
        expect(drumSticks(c, hitAt + FINAL_CRASH_RING_BEATS * b + 1, null, null, null, null)).not.toEqual(plan);
        // während Gitarre und Bass verklingen, nie beim Gruß oder Hochreißen
        expect(guitarVibratoAt(c, hitAt + b, joins).hold).toBe(1);
        if (!joins) expect(bassVolumeAt(c, hitAt + b, joins).turn).toBeGreaterThan(0);
        for (let t = from; t < until; t += 50) {
          expect(bandSaluteAt(c, t, joins)).toBe(0);
          expect(curtainRaiseAt(c, t)).toBe(0);
        }
      }
    }
  });
  it("Schlussbecken: Gitarrist und Bassist treten einen halben Schritt zur Seite, damit man den Schlagzeuger sieht", async () => {
    const { backToBackAsideAt, backToBackAt, backToBackSpot, BACK_TO_BACK_ASIDE } =
      await import("@/lib/stage/musiker/zusammenspiel");
    const { finalChokeAt, FINAL_CRASH_RING_BEATS, FINAL_CRASH_SWING_BEATS } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      const b = c.beatMs;
      for (const joins of [false, true]) {
        let hit: number | undefined;
        for (let t = c.durationMs - 40 * b; hit === undefined && t < c.durationMs; t += 50)
          hit = finalChokeAt(c, t, joins)?.hitAt;
        expect(hit).toBeDefined();
        const h = hit!;
        // zur Seite, solange er ausholt, trifft und das Becken schwingt – dann zurück Rücken an Rücken
        expect(backToBackAsideAt(c, h - FINAL_CRASH_SWING_BEATS * b - 1, joins)).toBe(0);
        expect(backToBackAsideAt(c, h, joins)).toBe(1);
        expect(backToBackAsideAt(c, h + FINAL_CRASH_RING_BEATS * b, joins)).toBe(1);
        // zurück erst nach dem Zurücknicken – und Rücken an Rücken, bevor das Becken endet
        let back = h;
        while (finalChokeAt(c, back, joins) && backToBackAsideAt(c, back, joins) === 1) back += 5;
        expect(back).toBeGreaterThan(h + FINAL_CRASH_RING_BEATS * b);
        let again = back;
        while (finalChokeAt(c, again, joins) && backToBackAsideAt(c, again, joins) > 0) again += 5;
        expect(finalChokeAt(c, again, joins)).not.toBeNull();
        // geht die Band in die Reihe, stehen sie dabei Rücken an Rücken; sonst sind sie noch auf dem Weg dorthin (sie
        // kommen versetzt an und rücken nach dem Becken zusammen)
        if (joins) expect(backToBackAt(c, h, joins)).toBeGreaterThan(0.5);
        else expect(backToBackAt(c, h, joins)).toBeLessThan(0.5);
      }
    }
    // auseinander, am Schlagzeuger (x = 0,75) vorbei
    const g = backToBackSpot("gitarre").x + BACK_TO_BACK_ASIDE.gitarre;
    const bs = backToBackSpot("bass").x + BACK_TO_BACK_ASIDE.bass;
    expect(g).toBeLessThan(0.75 - 0.5);
    expect(bs).toBeGreaterThan(0.75 + 0.3);
  });
  it("nach dem Abstoppen nickt der Schlagzeuger erst dem Gitarristen, dann dem Bassisten zu", async () => {
    const { drummerNodAt, finalChokeAt, FINAL_CRASH_RING_BEATS } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      const b = c.beatMs;
      for (const joins of [false, true]) {
        let hit: number | undefined;
        for (let t = c.durationMs - 40 * b; hit === undefined && t < c.durationMs; t += 50)
          hit = finalChokeAt(c, t, joins)?.hitAt;
        const held = hit! + FINAL_CRASH_RING_BEATS * b;
        // solange das Becken schwingt: noch nicht
        expect(drummerNodAt(c, held - 1, joins)).toEqual({ look: 0, nod: 0 });
        // Zeitraum mit gehaltener Hand absuchen: erst links (Gitarre), dann rechts (Bass), jeweils mit Nicken
        let leftAt = -1;
        let rightAt = -1;
        let nodLeft = 0;
        let nodRight = 0;
        for (let t = held; t < c.durationMs; t += 5) {
          const n = drummerNodAt(c, t, joins);
          if (n.look < -0.9 && leftAt < 0) leftAt = t;
          if (n.look > 0.9 && rightAt < 0) rightAt = t;
          if (n.look < 0) nodLeft = Math.max(nodLeft, n.nod);
          if (n.look > 0) nodRight = Math.max(nodRight, n.nod);
          // nur während die Hand den Rand hält
          if (!finalChokeAt(c, t, joins)?.held) expect(drummerNodAt(c, t, joins)).toEqual({ look: 0, nod: 0 });
        }
        expect(leftAt).toBeGreaterThan(0);
        expect(rightAt).toBeGreaterThan(leftAt);
        expect(nodLeft).toBeGreaterThan(0.95);
        expect(nodRight).toBeGreaterThan(0.95);
      }
    }
  });
  it("Gitarrist und Bassist nicken dem Schlagzeuger zurück, bevor sie wieder Rücken an Rücken stehen", async () => {
    const { backToBackAsideAt } = await import("@/lib/stage/musiker/zusammenspiel");
    const { drummerNodAt, finalChokeAt, nodBackAt } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      const b = c.beatMs;
      for (const joins of [false, true]) {
        const peak = { drumL: -1, drumR: -1, gitarre: -1, bass: -1 };
        const best = { drumL: 0, drumR: 0, gitarre: 0, bass: 0 };
        let lastNod = -1;
        for (let t = c.durationMs - 40 * b; t < c.durationMs; t += 2) {
          const d = drummerNodAt(c, t, joins);
          const g = nodBackAt(c, t, joins, "gitarre");
          const s = nodBackAt(c, t, joins, "bass");
          const track = (k: keyof typeof peak, v: number) => {
            if (v > best[k]) [best[k], peak[k]] = [v, t];
          };
          track(d.look < 0 ? "drumL" : "drumR", d.nod);
          track("gitarre", g.nod);
          track("bass", s.nod);
          // Blick über die Schulter: Gitarrist nach rechts hinten (−), Bassist nach links hinten (+)
          expect(g.look).toBeLessThanOrEqual(0);
          expect(s.look).toBeGreaterThanOrEqual(0);
          if (g.nod > 0 || s.nod > 0) {
            lastNod = t;
            expect(finalChokeAt(c, t, joins)?.held).toBe(true);
            // solange sie zurücknicken, stehen sie noch auseinander
            expect(backToBackAsideAt(c, t, joins)).toBe(1);
          }
        }
        for (const k of Object.keys(best) as (keyof typeof best)[]) expect(best[k]).toBeGreaterThan(0.95);
        // jeder nickt kurz nach dem Schlagzeuger zurück, erst der Gitarrist, dann der Bassist
        expect(peak.gitarre).toBeGreaterThan(peak.drumL);
        expect(peak.gitarre).toBeLessThan(peak.drumR);
        expect(peak.bass).toBeGreaterThan(peak.drumR);
        expect(lastNod).toBeGreaterThan(0);
      }
    }
  });
  it("zum Abschluss des Zurücknickens heben Gitarrist und Bassist kurz den Hals ihres Instruments", async () => {
    const { backToBackAsideAt } = await import("@/lib/stage/musiker/zusammenspiel");
    const { finalChokeAt, neckLiftAt, nodBackAt } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      const b = c.beatMs;
      for (const joins of [false, true]) {
        for (const role of ["gitarre", "bass"] as const) {
          let nodPeak = -1;
          let nod = 0;
          let liftPeak = -1;
          let lift = 0;
          for (let t = c.durationMs - 40 * b; t < c.durationMs; t += 2) {
            const n = nodBackAt(c, t, joins, role).nod;
            const l = neckLiftAt(c, t, joins, role);
            if (n > nod) [nod, nodPeak] = [n, t];
            if (l > lift) [lift, liftPeak] = [l, t];
            if (l > 0) {
              expect(finalChokeAt(c, t, joins)?.held).toBe(true);
              // noch auseinander, nicht schon auf dem Rückweg Rücken an Rücken
              expect(backToBackAsideAt(c, t, joins)).toBe(1);
            }
          }
          expect(lift).toBeGreaterThan(0.95);
          // nach dem Nicken
          expect(liftPeak).toBeGreaterThan(nodPeak);
        }
      }
    }
  });
  it("der Schlagzeuger antwortet auf den gehobenen Bass mit gekreuzten Stöcken über dem Kopf", async () => {
    const { finalChokeAt, neckLiftAt, sticksCrossAt } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      const b = c.beatMs;
      for (const joins of [false, true]) {
        let liftPeak = -1;
        let lift = 0;
        let crossPeak = -1;
        let cross = 0;
        for (let t = c.durationMs - 40 * b; t < c.durationMs; t += 2) {
          const l = neckLiftAt(c, t, joins, "bass");
          const x = sticksCrossAt(c, t, joins);
          if (l > lift) [lift, liftPeak] = [l, t];
          if (x > cross) [cross, crossPeak] = [x, t];
          if (x > 0) expect(finalChokeAt(c, t, joins)?.held).toBe(true);
        }
        expect(cross).toBeGreaterThan(0.95);
        expect(crossPeak).toBeGreaterThan(liftPeak);
      }
    }
  });
  it("beim Kreuzen der Stöcke glimmen die Tom-Ringe nacheinander mit – nur solange gekreuzt", async () => {
    const { CROSS_TOM_GLOW, crossTomsAt, sticksCrossAt } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        const peaks = [-1, -1, -1];
        const best = [0, 0, 0];
        for (let t = c.durationMs - 40 * c.beatMs; t < c.durationMs; t += 1) {
          const g = crossTomsAt(c, t, joins);
          if (g.some((v) => v > 0)) expect(sticksCrossAt(c, t, joins)).toBeGreaterThan(0);
          g.forEach((v, k) => {
            expect(v).toBeLessThanOrEqual(CROSS_TOM_GLOW + 1e-9);
            if (v > best[k]!) [best[k], peaks[k]] = [v, t];
          });
        }
        for (const v of best) expect(v).toBeGreaterThan(CROSS_TOM_GLOW * 0.95);
        // Hängetom 1, dann Hängetom 2, dann Standtom
        expect(peaks[0]).toBeLessThan(peaks[1]!);
        expect(peaks[1]).toBeLessThan(peaks[2]!);
      }
    }
    // ohne Schluss-Choke: nichts
    const c = planChoreography(fixtures.neonlicht!, 120);
    expect(crossTomsAt(c, 1000, false)).toEqual([0, 0, 0]);
  });
  it("zum Abschluss tritt der Schlagzeuger ein letztes Mal leise die Bassdrum – wenn die Stöcke ganz gekreuzt sind", async () => {
    const { FINAL_KICK, finalKickAt, finalChokeAt, sticksCrossAt } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        let first = 0;
        let peak = 0;
        for (let t = c.durationMs - 40 * c.beatMs; t < c.durationMs; t += 1) {
          const k = finalKickAt(c, t, joins);
          if (k > 0 && !first) first = t;
          peak = Math.max(peak, k);
          if (k > 0) expect(finalChokeAt(c, t, joins)?.held).toBe(true);
        }
        // leise (unter einem vollen Schlag), im Moment der ganz gekreuzten Stöcke
        expect(peak).toBeGreaterThan(FINAL_KICK * 0.95);
        expect(peak).toBeLessThan(1);
        expect(sticksCrossAt(c, first, joins)).toBeGreaterThan(0.99);
        // verklingt
        expect(finalKickAt(c, first + 400, joins)).toBeLessThan(FINAL_KICK * 0.1);
      }
    }
    expect(finalKickAt(planChoreography(fixtures.neonlicht!, 120), 1000, false)).toBe(0);
  });
  it("nach dem Kreuzen legt der Schlagzeuger die Stöcke als flaches X quer über die Snare und nimmt die Hände zurück", async () => {
    const { finalChokeAt, snareRestPose, sticksCrossAt, sticksRestAt } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        let crossPeak = 0;
        let cross = 0;
        let firstLay = 0;
        let laidAt = 0;
        let releaseMax = 0;
        for (let t = c.durationMs - 40 * c.beatMs; t < c.durationMs; t += 1) {
          const x = sticksCrossAt(c, t, joins);
          if (x > cross) [cross, crossPeak] = [x, t];
          const r = sticksRestAt(c, t, joins);
          if (!r) continue;
          expect(finalChokeAt(c, t, joins)?.held).toBe(true);
          if (r.lay > 0 && !firstLay) firstLay = t;
          if (r.lay > 0.999 && !laidAt) laidAt = t;
          // erst ganz abgelegt, dann lässt die Hand los
          if (r.release > 0) expect(r.lay).toBeCloseTo(1);
          releaseMax = Math.max(releaseMax, r.release);
        }
        // aus dem ganz gekreuzten Moment heraus, abgelegt, wenn das Kreuzen vorbei ist
        expect(firstLay).toBeGreaterThan(crossPeak - 2);
        expect(laidAt).toBeGreaterThan(0);
        expect(sticksCrossAt(c, laidAt, joins)).toBeLessThan(0.05);
        expect(releaseMax).toBeGreaterThan(0);
      }
    }
    // flaches X auf dem Fell: beide Stöcke über der Snare, so lang wie ein Stock, über Kreuz
    const a = snareRestPose(-1);
    const b = snareRestPose(1);
    const top = KIT.snare.y + KIT.snare.h / 2;
    for (const p of [a.butt, a.tip, b.butt, b.tip]) {
      expect(Math.hypot(p[0] - KIT.snare.x, p[2] - KIT.snare.z)).toBeLessThan(KIT.snare.r + 0.02);
      expect(p[1]).toBeGreaterThan(top);
      expect(p[1]).toBeLessThan(top + 0.05);
    }
    const len = (s: typeof a) => Math.hypot(s.tip[0] - s.butt[0], s.tip[2] - s.butt[2]);
    expect(len(a)).toBeGreaterThan(0.3);
    expect(len(a)).toBeLessThan(0.4);
    // Griffe zum Schlagzeuger hin, je auf der Seite der Hand; die Spitzen schräg gegenüber
    expect(a.butt[0]).toBeLessThan(KIT.snare.x);
    expect(b.butt[0]).toBeGreaterThan(KIT.snare.x);
    expect(a.butt[2]).toBeLessThan(a.tip[2]);
    expect(a.tip[0]).toBeGreaterThan(KIT.snare.x);
    // der eine liegt auf dem anderen
    expect(b.butt[1]).not.toBe(a.butt[1]);
    expect(sticksRestAt(planChoreography(fixtures.neonlicht!, 120), 1000, false)).toBeNull();
  });
  it("liegen die Stöcke ganz auf der Snare, glimmt das Fell kurz auf und verklingt", async () => {
    const { SNARE_REST_GLOW, snareRestGlowAt, sticksRestAt } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        let first = 0;
        for (let t = c.durationMs - 40 * c.beatMs; t < c.durationMs; t += 1) {
          const g = snareRestGlowAt(c, t, joins);
          expect(g).toBeLessThanOrEqual(SNARE_REST_GLOW + 1e-9);
          if (g > 0 && !first) first = t;
        }
        expect(first).toBeGreaterThan(0);
        // erst, wenn sie ganz liegen
        expect(sticksRestAt(c, first, joins)!.lay).toBeGreaterThan(0.99);
        expect(snareRestGlowAt(c, first, joins)).toBeGreaterThan(SNARE_REST_GLOW * 0.95);
        expect(snareRestGlowAt(c, first + 600, joins)).toBeLessThan(SNARE_REST_GLOW * 0.1);
      }
    }
    expect(snareRestGlowAt(planChoreography(fixtures.neonlicht!, 120), 1000, false)).toBe(0);
  });
  it("nach dem Ablegen klopft der Schlagzeuger einmal flach auf die liegenden Stöcke", async () => {
    const { finalChokeAt, sticksRestAt } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        let taps = 0;
        let down = false;
        for (let t = c.durationMs - 40 * c.beatMs; t < c.durationMs; t += 1) {
          const r = sticksRestAt(c, t, joins);
          if (!r) continue;
          expect(r.tap).toBeGreaterThanOrEqual(0);
          expect(r.tap).toBeLessThanOrEqual(1);
          // erst, wenn die Stöcke ganz liegen, auf dem Rückweg der Hand, solange das Schlussbecken klingt
          if (r.tap > 0) {
            expect(r.lay).toBeGreaterThan(0.99);
            expect(r.release).toBeGreaterThan(0);
            expect(finalChokeAt(c, t, joins)?.held).toBe(true);
          }
          const now = r.tap > 0.99;
          if (now && !down) taps += 1;
          down = now;
        }
        expect(taps).toBe(1);
      }
    }
  });
  it("im Refrain treten Gitarrist und Bassist zusammen ans gemeinsame Mikrofon – nicht im Finale, nicht beim Solo", async () => {
    const { sharedMicAt, sharedMicSpot, SHARED_MIC_AT } = await import("@/lib/stage/musiker/zusammenspiel");
    const { soloAt } = await import("@/lib/stage/musiker/schlagzeug");
    const { bandForwardAt } = await import("@/lib/stage/zones");
    const { blocksOf, finaleBlock } = await import("@/lib/stage/show-arc");
    const c = planChoreography(fixtures.funkenflug!, 132);
    const choruses = blocksOf(c).filter((b) => b.section === "chorus");
    const fin = finaleBlock(c);
    let atMic = 0;
    for (let t = 0; t < c.durationMs; t += 50) {
      const m = sharedMicAt(c, t);
      expect(m).toBeGreaterThanOrEqual(0);
      expect(m).toBeLessThanOrEqual(1);
      if (m <= 0) continue;
      // nur im Refrain, nie zugleich mit Finale oder Solo
      expect(choruses.some((b) => t >= b.startMs && t < b.endMs)).toBe(true);
      expect(bandForwardAt(c, t, "gitarre")).toBe(0);
      expect(soloAt(c, t)).toBeNull();
      if (fin) expect(t < fin.startMs || t >= fin.endMs).toBe(true);
      if (m > 0.999) atMic += 50;
    }
    // mehrere Takte am Mikrofon; zu Beginn jedes Refrains noch am Platz (der Weg braucht seine Zeit)
    expect(atMic).toBeGreaterThan(2 * c.barMs);
    for (const b of choruses) expect(sharedMicAt(c, b.startMs)).toBe(0);
    // einander zugewandt, links und rechts vom Ständer
    const g = sharedMicSpot("gitarre");
    const b = sharedMicSpot("bass");
    expect(g.x).toBeLessThan(SHARED_MIC_AT[0]);
    expect(b.x).toBeGreaterThan(SHARED_MIC_AT[0]);
    expect(Math.sin(g.turn)).toBeGreaterThan(0.5);
    expect(Math.sin(b.turn)).toBeLessThan(-0.5);
    // ohne Refrain-Block: nie
    expect(sharedMicAt(c, 1)).toBe(0);
  });
  it("am gemeinsamen Mikrofon stoßen Gitarre und Bass einmal je Refrain kurz die Hälse aneinander", async () => {
    const { neckBumpAt, sharedMicAt, NECK_BUMP_BEATS } = await import("@/lib/stage/musiker/zusammenspiel");
    const { blocksOf } = await import("@/lib/stage/show-arc");
    const c = planChoreography(fixtures.funkenflug!, 132);
    const peaks: number[] = [];
    let prev = 0;
    let len = 0;
    for (let t = 0; t < c.durationMs; t += 5) {
      const v = neckBumpAt(c, t);
      if (v > 0) {
        expect(sharedMicAt(c, t)).toBeGreaterThan(0.999);
        len += 5;
      }
      if (v > 0 && prev === 0) peaks.push(t);
      prev = v;
    }
    const micChoruses = blocksOf(c).filter((b) => b.section === "chorus" && sharedMicAt(c, (b.startMs + b.endMs) / 2) > 0.99);
    expect(micChoruses.length).toBeGreaterThan(0);
    expect(peaks.length).toBe(micChoruses.length);
    expect(len).toBeLessThanOrEqual(micChoruses.length * NECK_BUMP_BEATS * c.beatMs + 10);
  });
  it("Deckel: der Keyboarder klappt nach dem Glitzer den Deckel über die Tasten und legt die Hände darauf", async () => {
    const { GLITTER_AFTER_BEATS, keyboardLidAt, keyboardTapAt, keyboardTapMs, lidAngle, LID_OPEN, LID_TAP_FLASH_BEATS } =
      await import("@/lib/stage/musiker/tasten");
    const { bandSaluteWindow } = await import("@/lib/dance/gestures");
    const c = planChoreography(fixtures.abendrot!, 84);
    for (const joins of [false, true]) {
      const [start] = bandSaluteWindow(c, joins)!;
      const from = start + 2 * c.beatMs;
      // erst nachdem die Wurfhand wieder unten ist
      expect(from).toBeGreaterThanOrEqual(start + (GLITTER_AFTER_BEATS + 1) * c.beatMs);
      expect(keyboardLidAt(c, start, joins)).toEqual({ close: 0, pull: 0, rest: 0 });
      expect(keyboardLidAt(c, from, joins).pull).toBe(1);
      expect(keyboardLidAt(c, from + 0.5 * c.beatMs, joins).close).toBeCloseTo(0.5);
      const shut = keyboardLidAt(c, from + 1.5 * c.beatMs, joins);
      expect(shut).toEqual({ close: 1, pull: 0, rest: 1 });
      // bleibt zu bis zum Songende
      expect(keyboardLidAt(c, c.durationMs - 1, joins).close).toBe(1);
      expect(keyboardLidAt(c, c.durationMs, joins).close).toBe(0);
    }
    const start2 = (joins: boolean) => bandSaluteWindow(c, joins)![0];
    // zum letzten Ton tippt ein Finger auf den geschlossenen Deckel, die Leuchtkante blitzt
    for (const joins of [false, true]) {
      const at = keyboardTapMs(c, joins)!;
      // ohne Gang in die Reihe zum letzten Ton, sonst kurz bevor er losgeht (dann ist er nicht mehr am Keyboard)
      if (joins) {
        expect(at).toBeLessThan(bandSaluteWindow(c, true)![1]);
        expect(at).toBeGreaterThan(start2(joins) + 3 * c.beatMs);
      } else expect(at).toBe(c.durationMs - 0.5 * c.beatMs);
      expect(keyboardTapAt(c, at - 0.6 * c.beatMs, joins)).toEqual({ lift: 0, flash: 0 });
      expect(keyboardTapAt(c, at - 0.25 * c.beatMs, joins).lift).toBeCloseTo(1);
      expect(keyboardTapAt(c, at, joins)).toEqual({ lift: 0, flash: 1 });
      expect(keyboardTapAt(c, at + 0.5 * LID_TAP_FLASH_BEATS * c.beatMs, joins).flash).toBeCloseTo(0.5);
      expect(keyboardTapAt(c, at + LID_TAP_FLASH_BEATS * c.beatMs + 1, joins).flash).toBe(0);
      expect(keyboardTapAt(c, c.durationMs, joins).flash).toBe(0);
    }
    expect(LID_TAP_FLASH_BEATS).toBeLessThan(0.5);
    expect(lidAngle(0)).toBe(LID_OPEN);
    expect(lidAngle(1)).toBeCloseTo(0);
    expect(LID_OPEN).toBeLessThan(-Math.PI / 2);
  });
  it("Glitzer: der Keyboarder wirft zum Abschiedsgruß eine Handvoll in die Luft, die langsam sinkt", async () => {
    const { GLITTER_AFTER_BEATS, GLITTER_COUNT, glitterFlake, glitterHandAt, glitterThrowAt } =
      await import("@/lib/stage/musiker/tasten");
    const { bandSaluteWindow } = await import("@/lib/dance/gestures");
    const c = planChoreography(fixtures.abendrot!, 84);
    for (const joins of [false, true]) {
      const [start] = bandSaluteWindow(c, joins)!;
      const at = start + GLITTER_AFTER_BEATS * c.beatMs;
      expect(glitterThrowAt(c, at - 1, joins)).toBeNull();
      expect(glitterThrowAt(c, at + 300, joins)).toBeCloseTo(300);
      expect(glitterThrowAt(c, c.durationMs, joins)).toBeNull();
      // die Hand holt aus, ist zum Wurf oben und sinkt im nächsten Schlag zurück
      expect(glitterHandAt(c, start, joins)).toBe(0);
      expect(glitterHandAt(c, start + 0.5 * GLITTER_AFTER_BEATS * c.beatMs, joins)).toBeCloseTo(0.5);
      expect(glitterHandAt(c, at, joins)).toBe(1);
      expect(glitterHandAt(c, at + c.beatMs, joins)).toBeCloseTo(0);
    }
    // jeder Flitter startet an der Hand, fliegt nach oben auseinander und sinkt später langsam
    const ys = (ms: number) => Array.from({ length: GLITTER_COUNT }, (_, i) => glitterFlake(i, ms).y);
    for (let i = 0; i < GLITTER_COUNT; i++) {
      const f0 = glitterFlake(i, 0);
      expect(Math.hypot(f0.x, f0.y, f0.z)).toBeLessThan(0.1);
      expect(glitterFlake(i, 400).y).toBeGreaterThan(0.15);
      expect(glitterFlake(i, 3000).y).toBeLessThan(glitterFlake(i, 600).y);
      // zum Publikum hin, nicht in die Rückwand
      expect(glitterFlake(i, 1000).z).toBeGreaterThan(0);
      const s = glitterFlake(i, 1234).sparkle;
      expect(s).toBeGreaterThanOrEqual(0.35);
      expect(s).toBeLessThanOrEqual(1);
    }
    // auseinander: mal links, mal rechts
    const xs = Array.from({ length: GLITTER_COUNT }, (_, i) => glitterFlake(i, 800).x);
    expect(Math.min(...xs)).toBeLessThan(-0.2);
    expect(Math.max(...xs)).toBeGreaterThan(0.2);
    // schwebt: nach 2 s im Mittel noch etwa auf Höhe der Hand (ein Stein wäre schon 19 m gefallen)
    const avg = ys(2000).reduce((a, b) => a + b, 0) / GLITTER_COUNT;
    expect(avg).toBeGreaterThan(-0.5);
  });
  it("DJ zum Schlussakkord: beide Arme hoch, dann dreht er den Regler zu – der bleibt bis zum Songende zu", async () => {
    const { DJ_ARMS_BEATS, DJ_KNOB, djFinaleAt } = await import("@/lib/stage/musiker/tasten");
    const { bandSaluteWindow } = await import("@/lib/dance/gestures");
    const c = planChoreography(fixtures.instrumental!, 132);
    const b = c.beatMs;
    for (const joins of [false, true]) {
      const [from, to] = bandSaluteWindow(c, joins)!;
      expect(djFinaleAt(c, from, joins)).toEqual({ arms: 0, reach: 0, turn: 0 });
      // in einem halben Schlag oben, bis die Hand zum Regler geht
      expect(djFinaleAt(c, from + 0.5 * b, joins).arms).toBe(1);
      expect(djFinaleAt(c, from + 1.5 * b, joins)).toMatchObject({ arms: 1, reach: 0, turn: 0 });
      const down = from + DJ_ARMS_BEATS * b;
      // dann die rechte Hand an den Regler (die Arme sinken zugleich)
      const at = djFinaleAt(c, down + 0.5 * b, joins);
      expect(at.arms).toBeCloseTo(0);
      expect(at.reach).toBeCloseTo(1);
      expect(at.turn).toBeCloseTo(0);
      const mid = djFinaleAt(c, (down + 0.5 * b + to) / 2, joins);
      expect(mid.turn).toBeCloseTo(0.5);
      expect(mid.reach).toBe(1);
      expect(djFinaleAt(c, to, joins).turn).toBe(1);
      // Hand wieder weg, Regler bleibt zu – bis zum nächsten Song
      expect(djFinaleAt(c, to + 0.5 * b, joins)).toMatchObject({ reach: 0, turn: 1 });
      expect(djFinaleAt(c, c.durationMs - 1, joins).turn).toBe(1);
      expect(djFinaleAt(c, c.durationMs, joins).turn).toBe(0);
    }
    // der Regler liegt vor dem DJ auf dem Mischpult (Pult 0,5 m vor ihm, Oberkante 1,1 m)
    expect(DJ_KNOB[1]).toBeGreaterThan(1.08);
    expect(Math.abs(DJ_KNOB[2] - 0.5)).toBeLessThan(0.2);
  });
  it("DJ setzt vor dem Abschiedsgruß die Kopfhörer ab und legt sie um den Hals", async () => {
    const { djPhonesAt, phonesPath } = await import("@/lib/stage/musiker/tasten");
    const { bandSaluteWindow } = await import("@/lib/dance/gestures");
    const c = planChoreography(fixtures.instrumental!, 132);
    const b = c.beatMs;
    for (const joins of [false, true]) {
      const [from] = bandSaluteWindow(c, joins)!;
      const start = from - 2 * b;
      expect(djPhonesAt(c, start, joins)).toEqual({ hands: 0, lift: 0 });
      // Hände an die Ohrmuscheln, dann ein Schlag vom Kopf zum Hals
      expect(djPhonesAt(c, start + 0.5 * b, joins).hands).toBeCloseTo(1);
      expect(djPhonesAt(c, start + 0.5 * b, joins).lift).toBeCloseTo(0);
      expect(djPhonesAt(c, start + b, joins).lift).toBeCloseTo(0.5);
      expect(djPhonesAt(c, from - 0.5 * b, joins).hands).toBeCloseTo(1);
      expect(djPhonesAt(c, from - 0.5 * b, joins).lift).toBeCloseTo(1);
      // zum Gruß sind die Hände wieder frei, die Kopfhörer bleiben bis zum Songende um den Hals
      expect(djPhonesAt(c, from, joins).hands).toBeCloseTo(0);
      expect(djPhonesAt(c, c.durationMs - 1, joins)).toEqual({ hands: 0, lift: 1 });
      expect(djPhonesAt(c, c.durationMs, joins)).toEqual({ hands: 0, lift: 0 });
    }
    // Weg: auf dem Kopf in Ruhe, erst hoch (abheben), am Ende einen Kopfradius tiefer (unter dem Kinn, um den Hals), Bügel nach hinten gekippt
    expect(phonesPath(0)).toEqual({ up: 0, forward: 0, tilt: 0 });
    expect(phonesPath(0.3).up).toBeGreaterThan(0.2);
    expect(phonesPath(1).up).toBeCloseTo(-1);
    expect(phonesPath(1).tilt).toBeCloseTo(Math.PI / 2);
  });
  it("Bass zupfen: Zeige- und Mittelfinger im Wechsel, einer je Achtel", async () => {
    const { pluckFingersAt, PLUCK_WAIT } = await import("@/lib/stage/musiker/saiten");
    // Mitte des ersten Achtels: der Zeigefinger zieht durch, der Mittelfinger wartet – im nächsten umgekehrt
    expect(pluckFingersAt(0.25).Index).toBeGreaterThan(0.7);
    expect(pluckFingersAt(0.25).Middle).toBe(PLUCK_WAIT);
    expect(pluckFingersAt(0.75).Middle).toBeGreaterThan(0.7);
    expect(pluckFingersAt(0.75).Index).toBe(PLUCK_WAIT);
    // am Anfang des Achtels setzt der Finger gestreckt an
    expect(pluckFingersAt(1).Index).toBeLessThan(0.2);
    expect(pluckFingersAt(-0.25).Middle).toBeGreaterThan(0.7);
    expect(pluckFingersAt(0.25).Ring).toBeGreaterThan(0.5);
  });
  it("Gitarrengriffe: jeder Finger einzeln gebeugt, Wechsel alle acht Schläge, kurz gleitend", async () => {
    const { CHORD_BEATS, CHORD_CHANGE_MS, chordFingersAt, chordIndexAt, GUITAR_CHORDS } =
      await import("@/lib/stage/musiker/saiten");
    // in jedem Griff sind die Finger unterschiedlich tief gebeugt (kein Einheitsgriff)
    for (const g of GUITAR_CHORDS) expect(new Set([g.Index, g.Middle, g.Ring, g.Little]).size).toBeGreaterThan(1);
    expect(new Set(GUITAR_CHORDS.map((g) => JSON.stringify(g))).size).toBe(GUITAR_CHORDS.length);
    expect([0, 8, 16, 24, 32, -1].map((b) => chordIndexAt(b))).toEqual([0, 1, 2, 3, 0, 3]);
    const beatMs = 500;
    expect(chordFingersAt(CHORD_BEATS + 4, beatMs)).toEqual(GUITAR_CHORDS[1]);
    // direkt nach dem Wechsel noch der alte Griff, nach CHORD_CHANGE_MS der neue
    expect(chordFingersAt(CHORD_BEATS, beatMs)).toEqual(GUITAR_CHORDS[0]);
    const mid = chordFingersAt(CHORD_BEATS + CHORD_CHANGE_MS / 2 / beatMs, beatMs);
    expect(mid.Index).toBeCloseTo((GUITAR_CHORDS[0]!.Index + GUITAR_CHORDS[1]!.Index) / 2);
  });
  it("beim Hälse-Stoß blitzt das Licht über dem Bandpodest kurz auf, am hellsten, wenn die Hälse sich berühren", async () => {
    const { neckBumpAt, neckFlashAt, NECK_FLASH_HALO } = await import("@/lib/stage/musiker/zusammenspiel");
    const c = planChoreography(fixtures.funkenflug!, 132);
    let lit = 0;
    for (let t = 0; t < c.durationMs; t += 5) {
      const bump = neckBumpAt(c, t);
      const flash = neckFlashAt(c, t);
      expect(flash).toBeGreaterThanOrEqual(0);
      expect(flash).toBeLessThanOrEqual(bump + 1e-9);
      if (bump === 0) expect(flash).toBe(0);
      if (bump > 0.999) expect(flash).toBeGreaterThan(0.99);
      if (flash > 0.5) lit += 5;
    }
    // kurz: kürzer als der Stoß selbst
    expect(lit).toBeGreaterThan(0);
    expect(lit).toBeLessThan(c.beatMs);
    // farbiger Lichthof, nicht deckend (kein Überstrahlen im Nachglühen)
    expect(NECK_FLASH_HALO).toBeLessThan(0.8);
  });
  it("unter dem Klaps hüpfen die liegenden Stöcke einmal kurz auf dem Fell", async () => {
    const { finalChokeAt, sticksRestAt, STICKS_HOP_HEIGHT } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        let hops = 0;
        let up = false;
        let tapPeak = 0;
        let hopPeak = 0;
        for (let t = c.durationMs - 40 * c.beatMs; t < c.durationMs; t += 1) {
          const r = sticksRestAt(c, t, joins);
          if (!r) continue;
          if (r.tap > 0.999 && !tapPeak) tapPeak = t;
          expect(r.hop).toBeGreaterThanOrEqual(0);
          expect(r.hop).toBeLessThanOrEqual(1);
          if (r.hop > 0) expect(finalChokeAt(c, t, joins)?.held).toBe(true);
          const now = r.hop > 0.99;
          if (now && !up) {
            hops += 1;
            hopPeak = t;
          }
          up = now;
        }
        expect(hops).toBe(1);
        // erst, wenn die Hand aufliegt
        expect(hopPeak).toBeGreaterThan(tapPeak);
      }
    }
    // ein kleiner Hüpfer, die Stöcke bleiben liegen
    expect(STICKS_HOP_HEIGHT).toBeGreaterThan(0.01);
    expect(STICKS_HOP_HEIGHT).toBeLessThan(0.06);
  });
  it("berühren sich die Hälse, jubelt das Publikum kurz auf", async () => {
    const { neckBumpAt, neckCheerAt, NECK_CHEER_BEATS } = await import("@/lib/stage/musiker/zusammenspiel");
    const c = planChoreography(fixtures.funkenflug!, 132);
    let touch = 0;
    let cheerFrom = 0;
    let cheerTop = 0;
    let cheerTo = 0;
    for (let t = 0; t < c.durationMs; t += 5) {
      if (neckBumpAt(c, t) > 0.999 && !touch) touch = t;
      const v = neckCheerAt(c, t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > 0 && !cheerFrom) cheerFrom = t;
      if (v > 0.999 && !cheerTop) cheerTop = t;
      if (v > 0) cheerTo = t;
    }
    expect(touch).toBeGreaterThan(0);
    // erst mit der Berührung, rasch laut, nach NECK_CHEER_BEATS vorbei
    expect(cheerFrom).toBeGreaterThanOrEqual(touch - 5);
    expect(cheerTop - cheerFrom).toBeLessThan(c.beatMs);
    expect(cheerTo - touch).toBeLessThanOrEqual(NECK_CHEER_BEATS * c.beatMs + 5);
    // Neonlicht hat keine Gitarre (Crowd.tsx fragt nur mit Gitarre und Bass), die Rechnung selbst bleibt aber stumm
    // außerhalb von Refrains
    expect(neckCheerAt(c, 1000)).toBe(0);
  });
  it("unter dem Klaps zittert das Snare-Fell kurz, die Teppiche rasseln", async () => {
    const { finalChokeAt, snareRattleAt, sticksRestAt, SNARE_RATTLE_DEPTH } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        let first = 0;
        let flips = 0;
        let prev = 0;
        for (let t = c.durationMs - 40 * c.beatMs; t < c.durationMs; t += 1) {
          const v = snareRattleAt(c, t, joins);
          expect(Math.abs(v)).toBeLessThanOrEqual(1);
          if (v !== 0) {
            expect(finalChokeAt(c, t, joins)?.held).toBe(true);
            if (!first) first = t;
            if (prev !== 0 && Math.sign(v) !== Math.sign(prev)) flips += 1;
          }
          prev = v;
        }
        // ab dem Klaps (Hand liegt auf), mehrmals hin und her
        expect(first).toBeGreaterThan(0);
        expect(sticksRestAt(c, first, joins)!.tap).toBeGreaterThan(0.99);
        expect(flips).toBeGreaterThanOrEqual(2);
      }
    }
    // ein Zittern, kein Hüpfen
    expect(SNARE_RATTLE_DEPTH).toBeLessThan(0.01);
  });
  it("das gehaltene Schlussbecken zittert beim Klaps auf die Stöcke leise nach", async () => {
    const { finalChokeAt, crashShiverAt, snareRattleAt, CRASH_SHIVER_ANGLE } = await import("@/lib/stage/musiker/schlussakkord");
    for (const fixture of [fixtures.funkenflug!, fixtures.neonlicht!]) {
      const c = planChoreography(fixture, 120);
      for (const joins of [false, true]) {
        let top = 0;
        let flips = 0;
        let prev = 0;
        for (let t = c.durationMs - 40 * c.beatMs; t < c.durationMs; t += 1) {
          const v = crashShiverAt(c, t, joins);
          expect(Math.abs(v)).toBeLessThanOrEqual(1);
          if (v !== 0) {
            expect(finalChokeAt(c, t, joins)?.held).toBe(true);
            // zum selben Klaps wie die Teppiche
            expect(snareRattleAt(c, t, joins)).not.toBe(0);
            if (prev !== 0 && Math.sign(v) !== Math.sign(prev)) flips += 1;
          }
          top = Math.max(top, Math.abs(v));
          prev = v;
        }
        expect(top).toBeGreaterThan(0.3);
        expect(flips).toBeGreaterThanOrEqual(1);
      }
    }
    // leise: ein Zittern, kein Schwingen wie beim Schlag (0,22 rad)
    expect(CRASH_SHIVER_ANGLE).toBeLessThan(0.08);
  });
  it("nach dem Hälse-Stoß grinsen sich Gitarrist und Bassist kurz an, solange sie am Mikrofon stehen", async () => {
    const { neckBumpAt, neckGrinAt, sharedMicAt, NECK_GRIN_BEATS } = await import("@/lib/stage/musiker/zusammenspiel");
    const c = planChoreography(fixtures.funkenflug!, 132);
    let bumpEnd = 0;
    let first = 0;
    let last = 0;
    let top = 0;
    for (let t = 0; t < c.durationMs; t += 5) {
      const bump = neckBumpAt(c, t);
      const g = neckGrinAt(c, t);
      if (bump > 0) bumpEnd = t;
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      if (g > 0) {
        // nicht mehr beim Stoß selbst, und nur am gemeinsamen Mikrofon
        expect(bump).toBe(0);
        expect(sharedMicAt(c, t)).toBeGreaterThan(0.999);
        if (!first) first = t;
        last = t;
      }
      top = Math.max(top, g);
    }
    expect(top).toBeGreaterThan(0.99);
    expect(first).toBeGreaterThanOrEqual(bumpEnd);
    expect(last - first).toBeLessThanOrEqual(NECK_GRIN_BEATS * c.beatMs);
  });
  it("nach dem Grinsen schlagen Gitarrist und Bassist einen Takt im Gleichschlag an", async () => {
    const { neckGrinAt, sharedMicAt, syncStrumAt, syncStrokeAt, SYNC_STRUM_BARS } =
      await import("@/lib/stage/musiker/zusammenspiel");
    const c = planChoreography(fixtures.funkenflug!, 132);
    let grinEnd = 0;
    let first = 0;
    let last = 0;
    let top = 0;
    for (let t = 0; t < c.durationMs; t += 5) {
      const g = neckGrinAt(c, t);
      const s = syncStrumAt(c, t);
      if (g > 0) grinEnd = t;
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
      if (s > 0) {
        expect(g).toBe(0);
        expect(sharedMicAt(c, t)).toBeGreaterThan(0.999);
        if (!first) first = t;
        last = t;
      }
      top = Math.max(top, s);
    }
    expect(top).toBe(1);
    expect(first).toBeGreaterThanOrEqual(grinEnd);
    expect(first - grinEnd).toBeLessThan(50);
    expect(last - first).toBeLessThanOrEqual(SYNC_STRUM_BARS * c.barMs);
    expect(last - first).toBeGreaterThan(0.9 * SYNC_STRUM_BARS * c.barMs);
    // Abschlag: auf dem Schlag oben, rasch unten durch, dann ausgeholt zurück
    expect(syncStrokeAt(4).x).toBeCloseTo(1);
    expect(syncStrokeAt(4.2).x).toBeCloseTo(-1);
    expect(syncStrokeAt(4.6).lift).toBeCloseTo(1);
    expect(syncStrokeAt(4.1).lift).toBe(0);
    // in den Knien: am tiefsten, wenn der Abschlag unten durch ist, oben beim Ausholen – kleine Bewegung
    const { syncKneeAt, SYNC_KNEE_DIP } = await import("@/lib/stage/musiker/zusammenspiel");
    expect(syncKneeAt(4.2)).toBeCloseTo(1);
    expect(syncKneeAt(4.7)).toBeCloseTo(0);
    for (let b = 0; b < 2; b += 0.01) expect(syncKneeAt(b)).toBeGreaterThanOrEqual(0);
    expect(SYNC_KNEE_DIP).toBeGreaterThan(0.01);
    expect(SYNC_KNEE_DIP).toBeLessThan(0.08);
    // zum letzten Abschlag springen beide hoch und landen, wenn der Gleichschlag vorbei ist
    const { syncJumpAt, SYNC_JUMP_HEIGHT } = await import("@/lib/stage/musiker/zusammenspiel");
    let up = 0;
    let land = 0;
    let high = 0;
    for (let t = first - c.barMs; t < last + c.barMs; t += 2) {
      const h = syncJumpAt(c, t);
      expect(h).toBeGreaterThanOrEqual(0);
      if (h > 0) {
        if (!up) up = t;
        land = t;
      }
      high = Math.max(high, h);
    }
    expect(high).toBeGreaterThan(0.99 * SYNC_JUMP_HEIGHT);
    expect(Math.abs(up - (first + c.barMs - c.beatMs))).toBeLessThan(10);
    expect(land).toBeLessThanOrEqual(last + 10);
    for (let t = 0; t < c.durationMs; t += 50) if (syncJumpAt(c, t) > 0) expect(sharedMicAt(c, t)).toBeGreaterThan(0.999);
    // bei der Landung stampfen beide auf, das Podest bebt kurz – erst nach dem Sprung, dann klingt es ab
    const { syncStompAt, syncQuakeAt, SYNC_STOMP_MS, SYNC_QUAKE } = await import("@/lib/stage/musiker/zusammenspiel");
    let stompFrom = 0;
    let quakeTop = 0;
    let sign = 0;
    let swaps = 0;
    for (let t = first; t < last + 2 * c.barMs; t += 2) {
      const st = syncStompAt(c, t);
      const q = syncQuakeAt(c, t);
      if (st > 0) {
        if (!stompFrom) stompFrom = t;
        expect(syncJumpAt(c, t)).toBe(0);
      } else expect(q).toBe(0);
      expect(Math.abs(q)).toBeLessThanOrEqual(SYNC_QUAKE);
      quakeTop = Math.max(quakeTop, Math.abs(q));
      if (Math.sign(q) && Math.sign(q) !== sign) [sign, swaps] = [Math.sign(q), swaps + 1];
    }
    expect(stompFrom).toBeGreaterThanOrEqual(land);
    expect(stompFrom - land).toBeLessThan(10);
    expect(syncStompAt(c, stompFrom + 1)).toBeGreaterThan(0.95);
    expect(syncStompAt(c, stompFrom + SYNC_STOMP_MS + 5)).toBe(0);
    expect(quakeTop).toBeGreaterThan(0.5 * SYNC_QUAKE);
    // es zittert (mehrmals hin und her), nicht nur ein Stoß
    expect(swaps).toBeGreaterThanOrEqual(4);
    // die Becken hüpfen beim Aufstampfen mit: nur nach oben, mehrmals, jedes etwas später, danach ruhig
    const { cymbalHopAt, CYMBAL_HOP } = await import("@/lib/stage/musiker/zusammenspiel");
    for (const i of [0, 1, 2]) {
      let up = 0;
      let top = 0;
      let lands = 0;
      let prev = 0;
      for (let t = first; t < last + 2 * c.barMs; t += 2) {
        const hop = cymbalHopAt(c, t, i);
        expect(hop).toBeGreaterThanOrEqual(0);
        expect(hop).toBeLessThanOrEqual(CYMBAL_HOP);
        if (hop > 0 && !up) up = t;
        if (prev > 0.001 && hop <= 0.001) lands++;
        prev = hop;
        top = Math.max(top, hop);
      }
      expect(top).toBeGreaterThan(0.3 * CYMBAL_HOP);
      expect(lands).toBeGreaterThanOrEqual(2);
      expect(up).toBeGreaterThanOrEqual(stompFrom + 20 * i);
    }
    for (let t = 0; t < first; t += 50) expect(cymbalHopAt(c, t, 0)).toBe(0);
    // danach hält der Schlagzeuger das Crash-Becken einen Schlag lang fest – linke Hand am Rand, nicht während es hüpft
    const { crashGrabAt, CRASH_GRAB_BEATS } = await import("@/lib/stage/musiker/becken-probe");
    const { drumSticks } = await import("@/lib/stage/musiker/schlagzeug");
    const { KIT } = await import("@/lib/stage/musiker/schlagzeug-teile");
    let grabFrom = 0;
    let grabTo = 0;
    for (let t = first; t < last + 2 * c.barMs; t += 2)
      if (crashGrabAt(c, t)) {
        if (!grabFrom) grabFrom = t;
        grabTo = t;
        expect(cymbalHopAt(c, t, 0)).toBe(0);
        const hand = drumSticks(c, t).links;
        expect(hand.lift).toBe(0);
        expect(Math.abs(hand.at[0] - KIT.crash.x)).toBeLessThan(0.3);
      }
    expect(grabFrom - stompFrom).toBeGreaterThanOrEqual(SYNC_STOMP_MS - 5);
    expect(grabTo - grabFrom).toBeGreaterThan(0.9 * CRASH_GRAB_BEATS * c.beatMs);
    for (let t = 0; t < first; t += 50) expect(crashGrabAt(c, t)).toBe(false);
    // … und schüttelt die Hand danach aus: gleich nach dem Festhalten, schnell hin und her, klingt ab
    const { crashShakeAt, HAND_SHAKE_BEATS, HAND_SHAKE_AMP } = await import("@/lib/stage/musiker/becken-probe");
    let shakeFrom = 0;
    let shakeTo = 0;
    let turns = 0;
    let dir = 0;
    let prevX = 0;
    for (let t = first; t < last + 2 * c.barMs; t += 2) {
      const sh = crashShakeAt(c, t);
      if (sh === null) continue;
      expect(crashGrabAt(c, t)).toBe(false);
      if (!shakeFrom) shakeFrom = t;
      shakeTo = t;
      expect(Math.abs(sh)).toBeLessThanOrEqual(1);
      const x = drumSticks(c, t).links.at[0];
      if (prevX && Math.sign(x - prevX) && Math.sign(x - prevX) !== dir) [dir, turns] = [Math.sign(x - prevX), turns + 1];
      prevX = x;
    }
    expect(shakeFrom - grabTo).toBeLessThan(10);
    expect(shakeTo - shakeFrom).toBeGreaterThan(0.9 * HAND_SHAKE_BEATS * c.beatMs);
    expect(turns).toBeGreaterThanOrEqual(4);
    expect(HAND_SHAKE_AMP).toBeLessThan(0.1);
    for (let t = 0; t < first; t += 50) expect(crashShakeAt(c, t)).toBeNull();
    // … und verzieht dabei kurz das Gesicht: nur solange er schüttelt, schnell da, klingt ab
    const { crashGrimaceAt, HAND_SHAKE_GRIMACE } = await import("@/lib/stage/musiker/becken-probe");
    let peak = 0;
    for (let t = first; t < last + 2 * c.barMs; t += 2) {
      const g = crashGrimaceAt(c, t);
      if (crashShakeAt(c, t) === null) expect(g).toBe(0);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      peak = Math.max(peak, g);
    }
    expect(peak).toBeGreaterThan(0.8);
    expect(crashGrimaceAt(c, shakeTo)).toBeLessThan(0.1);
    expect(HAND_SHAKE_GRIMACE).toBeLessThan(1);
    for (let t = 0; t < first; t += 50) expect(crashGrimaceAt(c, t)).toBe(0);
    // … und pustet sich danach auf die Finger: direkt nach dem Ausschütteln, mehrmals, die Hand ruht dabei am Becken
    const { crashBlowAt, HAND_BLOW_BEATS, HAND_BLOW_MOUTH } = await import("@/lib/stage/musiker/becken-probe");
    let blowFrom = 0;
    let blowTo = 0;
    let puffs = 0;
    let prevPuff = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const b = crashBlowAt(c, t);
      if (!b) continue;
      expect(crashShakeAt(c, t)).toBeNull();
      expect(crashGrabAt(c, t)).toBe(false);
      if (!blowFrom) blowFrom = t;
      blowTo = t;
      if (b.puff > 0) expect(b.amount).toBe(1);
      if (prevPuff < 0.9 && b.puff >= 0.9) puffs++;
      prevPuff = b.puff;
      expect(drumSticks(c, t).links.lift).toBe(0);
    }
    expect(blowFrom - shakeTo).toBeLessThan(10);
    expect(blowTo - blowFrom).toBeGreaterThan(0.9 * HAND_BLOW_BEATS * c.beatMs);
    expect(puffs).toBeGreaterThanOrEqual(2);
    // die Hand vor dem Mund: über und vor der Schulter, zur Mitte hin
    expect(HAND_BLOW_MOUTH[0]).toBeLessThan(0.5);
    expect(HAND_BLOW_MOUTH[1]).toBeGreaterThan(0);
    expect(HAND_BLOW_MOUTH[2]).toBeGreaterThan(0);
    for (let t = 0; t < first; t += 50) expect(crashBlowAt(c, t)).toBeNull();
    // … und nimmt danach den Stock wieder richtig in die Hand: direkt nach dem Pusten, von der Ruhe zurück ins Spiel
    const { crashRegripAt, HAND_REGRIP_BEATS } = await import("@/lib/stage/musiker/becken-probe");
    let gripFrom = 0;
    let gripTo = 0;
    let maxLift = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const u = crashRegripAt(c, t);
      if (u === null) continue;
      expect(crashBlowAt(c, t)).toBeNull();
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
      if (!gripFrom) gripFrom = t;
      gripTo = t;
      const st = drumSticks(c, t).links;
      expect(st.lift).toBeLessThanOrEqual(1);
      maxLift = Math.max(maxLift, st.lift);
    }
    expect(gripFrom - blowTo).toBeLessThan(10);
    expect(gripTo - gripFrom).toBeGreaterThan(0.9 * HAND_REGRIP_BEATS * c.beatMs);
    // der Stock kippt dabei sichtbar hoch …
    expect(maxLift).toBeGreaterThan(0.4);
    // … und die Hand kommt ohne Sprung aus der Ruhe am Becken und kommt ohne Sprung im Spiel an
    const near = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    expect(near(drumSticks(c, gripFrom).links.at, drumSticks(c, blowTo).links.at)).toBeLessThan(0.02);
    expect(near(drumSticks(c, gripTo).links.at, drumSticks(c, gripTo + 4).links.at)).toBeLessThan(0.05);
    for (let t = 0; t < first; t += 50) expect(crashRegripAt(c, t)).toBeNull();
    // … und wirbelt den Stock danach einmal zur Probe: direkt nach dem Nachgreifen, eine ganze Umdrehung
    const { crashTwirlAt, PROBE_TWIRL_BEATS, PROBE_TWIRL_TURNS } = await import("@/lib/stage/musiker/becken-probe");
    let twFrom = 0;
    let twTo = 0;
    let maxAngle = 0;
    let maxAmount = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const tw = crashTwirlAt(c, t);
      if (!tw) continue;
      expect(crashRegripAt(c, t)).toBeNull();
      if (!twFrom) twFrom = t;
      twTo = t;
      maxAngle = Math.max(maxAngle, tw.angle);
      maxAmount = Math.max(maxAmount, tw.amount);
      expect(tw.amount).toBeGreaterThanOrEqual(0);
    }
    expect(twFrom - gripTo).toBeLessThan(10);
    expect(twTo - twFrom).toBeGreaterThan(0.9 * PROBE_TWIRL_BEATS * c.beatMs);
    expect(maxAngle).toBeGreaterThan(0.95 * PROBE_TWIRL_TURNS * 2 * Math.PI);
    expect(maxAmount).toBe(1);
    // zum Ende ist die Hand wieder unten (geht ins Spiel über)
    expect(crashTwirlAt(c, twTo)!.amount).toBeLessThan(0.05);
    for (let t = 0; t < first; t += 50) expect(crashTwirlAt(c, t)).toBeNull();
    // … und nickt sich danach selbst zufrieden zu: direkt nach dem Wirbel, zwei kleine Nicker, der Kopf leicht schief
    const { crashNodAt, PROBE_NOD_BEATS, PROBE_NOD_TIMES } = await import("@/lib/stage/musiker/becken-probe");
    let nodFrom = 0;
    let nodTo = 0;
    let dips = 0;
    let wasDown = false;
    let maxTilt = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const n = crashNodAt(c, t);
      if (!n) continue;
      expect(crashTwirlAt(c, t)).toBeNull();
      if (!nodFrom) nodFrom = t;
      nodTo = t;
      expect(n.nod).toBeGreaterThanOrEqual(0);
      expect(n.nod).toBeLessThanOrEqual(1);
      const down = n.nod > 0.5;
      if (down && !wasDown) dips++;
      wasDown = down;
      maxTilt = Math.max(maxTilt, n.tilt);
    }
    expect(nodFrom - twTo).toBeLessThan(10);
    expect(nodTo - nodFrom).toBeGreaterThan(0.9 * PROBE_NOD_BEATS * c.beatMs);
    expect(dips).toBe(PROBE_NOD_TIMES);
    expect(maxTilt).toBeGreaterThan(0.99);
    // ohne Sprung: am Anfang und Ende ist der Kopf gerade
    expect(crashNodAt(c, nodFrom)!.nod).toBeLessThan(0.05);
    expect(crashNodAt(c, nodTo)!.nod).toBeLessThan(0.05);
    expect(crashNodAt(c, nodTo)!.tilt).toBeLessThan(0.05);
    for (let t = 0; t < first; t += 50) expect(crashNodAt(c, t)).toBeNull();
    // … und schaut danach kurz zum Crash-Becken: direkt nach dem Nicken, hin, halten, zurück – zur Seite des Beckens
    const { crashCheckAt, CRASH_CHECK_BEATS, CRASH_CHECK_TURN } = await import("@/lib/stage/musiker/becken-probe");
    let chFrom = 0;
    let chTo = 0;
    let held = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const k = crashCheckAt(c, t);
      if (k === null) continue;
      expect(crashNodAt(c, t)).toBeNull();
      if (!chFrom) chFrom = t;
      chTo = t;
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      if (k === 1) held += 2;
    }
    expect(chFrom - nodTo).toBeLessThan(10);
    expect(chTo - chFrom).toBeGreaterThan(0.9 * CRASH_CHECK_BEATS * c.beatMs);
    expect(held).toBeGreaterThan(0.2 * CRASH_CHECK_BEATS * c.beatMs);
    expect(crashCheckAt(c, chFrom)!).toBeLessThan(0.05);
    expect(crashCheckAt(c, chTo)!).toBeLessThan(0.05);
    // das Becken hängt links vorn (−x, +z): der Kopf dreht dorthin (rotation.y negativ), ungefähr in seine Richtung
    expect(KIT.crash.x).toBeLessThan(0);
    expect(Math.abs(CRASH_CHECK_TURN - Math.atan2(-KIT.crash.x, KIT.crash.z))).toBeLessThan(0.2);
    for (let t = 0; t < first; t += 50) expect(crashCheckAt(c, t)).toBeNull();
    // … und tippt das Becken danach noch einmal sacht an: direkt nach dem Blick, der linke Stock berührt das Crash
    // einmal, ohne Sprung hin und zurück; das Becken zittert danach leise
    const { crashTapAt, crashTapRingAt, CRASH_TAP_BEATS, CRASH_TAP_RING } = await import("@/lib/stage/musiker/becken-probe");
    const crashAt = strikePoint("crash");
    let tapFrom = 0;
    let tapTo = 0;
    let closest = Infinity;
    let touchAt = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const u = crashTapAt(c, t);
      if (u === null) continue;
      expect(crashCheckAt(c, t)).toBeNull();
      if (!tapFrom) tapFrom = t;
      tapTo = t;
      const st = drumSticks(c, t).links;
      const dist = Math.hypot(st.at[0] - crashAt[0], st.at[1] - crashAt[1], st.at[2] - crashAt[2]) + st.lift;
      if (dist < closest) {
        closest = dist;
        touchAt = t;
      }
    }
    expect(tapFrom - chTo).toBeLessThan(10);
    expect(tapTo - tapFrom).toBeGreaterThan(0.9 * CRASH_TAP_BEATS * c.beatMs);
    expect(closest).toBeLessThan(0.01);
    expect(Math.abs(touchAt - (tapFrom + tapTo) / 2)).toBeLessThan(20);
    const near2 = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    expect(near2(drumSticks(c, tapFrom - 4).links.at, drumSticks(c, tapFrom).links.at)).toBeLessThan(0.05);
    expect(near2(drumSticks(c, tapTo).links.at, drumSticks(c, tapTo + 4).links.at)).toBeLessThan(0.05);
    // auch das Ausholen (lift) springt weder beim Einstieg noch beim Ausstieg
    expect(Math.abs(drumSticks(c, tapFrom - 2).links.lift - drumSticks(c, tapFrom).links.lift)).toBeLessThan(0.1);
    expect(Math.abs(drumSticks(c, tapTo).links.lift - drumSticks(c, tapTo + 2).links.lift)).toBeLessThan(0.1);
    // erst nach der Berührung zittert es, leiser als ein Schlag, und klingt ab
    let ringMax = 0;
    for (let t = tapFrom; t < touchAt - 5; t += 2) expect(crashTapRingAt(c, t)).toBe(0);
    for (let t = touchAt; t < tapTo + c.beatMs; t += 2) ringMax = Math.max(ringMax, Math.abs(crashTapRingAt(c, t)));
    expect(ringMax).toBeGreaterThan(0.3 * CRASH_TAP_RING);
    expect(ringMax).toBeLessThanOrEqual(CRASH_TAP_RING);
    expect(Math.abs(crashTapRingAt(c, tapTo + c.beatMs))).toBeLessThan(0.02);
    for (let t = 0; t < first; t += 50) {
      expect(crashTapAt(c, t)).toBeNull();
      expect(crashTapRingAt(c, t)).toBe(0);
    }
    // … und schaut danach auf den Stock: direkt nach dem Antippen, einen Schlag, der linke Stock kippt dabei hoch
    const { stickLookAt, STICK_LOOK_BEATS, STICK_LOOK_LIFT } = await import("@/lib/stage/musiker/becken-probe");
    let lookFrom = 0;
    let lookTo = 0;
    let maxStickLift = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const k = stickLookAt(c, t);
      if (k === null) continue;
      expect(crashTapAt(c, t)).toBeNull();
      if (!lookFrom) lookFrom = t;
      lookTo = t;
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      const st = drumSticks(c, t).links;
      expect(st.lift).toBeGreaterThanOrEqual(STICK_LOOK_LIFT * k - 1e-9);
      maxStickLift = Math.max(maxStickLift, st.lift);
    }
    expect(lookFrom - tapTo).toBeLessThan(10);
    expect(lookTo - lookFrom).toBeGreaterThan(0.9 * STICK_LOOK_BEATS * c.beatMs);
    expect(maxStickLift).toBeGreaterThanOrEqual(STICK_LOOK_LIFT - 1e-9);
    expect(stickLookAt(c, lookFrom)!).toBeLessThan(0.05);
    expect(stickLookAt(c, lookTo)!).toBeLessThan(0.05);
    for (let t = 0; t < first; t += 50) expect(stickLookAt(c, t)).toBeNull();
    // … und nickt danach dem Bassisten zu, der steht am gemeinsamen Mikrofon direkt vor ihm; der nickt zurück
    const { okNodAt, okNodBackAt, okWinkAt, okGrinBackAt, stickSaluteAt, okNeckLiftAt, OK_NOD_BEATS, OK_NOD_BACK_DELAY } =
      await import("@/lib/stage/musiker/becken-probe");
    const { sharedMicSpot } = await import("@/lib/stage/musiker/zusammenspiel");
    let okFrom = 0;
    let okTo = 0;
    let okMax = 0;
    let backFrom = 0;
    let backLook = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const n = okNodAt(c, t);
      if (n) {
        expect(stickLookAt(c, t)).toBeNull();
        expect(n.look).toBe(0);
        if (!okFrom) okFrom = t;
        okTo = t;
        okMax = Math.max(okMax, n.nod);
        // noch am gemeinsamen Mikrofon
        expect(sharedMicAt(c, t)).toBeGreaterThan(0.99);
      }
      const b = okNodBackAt(c, t);
      if (b) {
        if (!backFrom) backFrom = t;
        backLook = Math.min(backLook, b.look);
      }
    }
    expect(okFrom - lookTo).toBeLessThan(10);
    expect(okTo - okFrom).toBeGreaterThan(0.9 * OK_NOD_BEATS * c.beatMs);
    expect(okMax).toBeGreaterThan(0.99);
    expect(Math.abs(backFrom - okFrom - OK_NOD_BACK_DELAY * OK_NOD_BEATS * c.beatMs)).toBeLessThan(10);
    expect(backLook).toBeLessThan(-0.99);
    // der Bassist steht am Mikrofon vor dem Schlagzeug, zum Gitarristen gedreht (rotation.y negativ): über die rechte
    // Schulter (Drehung weiter ins Negative) schaut er nach hinten
    const bass = sharedMicSpot("bass");
    expect(bass.turn).toBeLessThan(0);
    for (let t = 0; t < first; t += 50) {
      expect(okNodAt(c, t)).toBeNull();
      expect(okNodBackAt(c, t)).toBeNull();
    }
    // … und zwinkert dem Bassisten zu, während der zurücknickt (nach seinem eigenen Nicken, Kopf wieder oben)
    let winkFrom = 0;
    let winkTo = 0;
    let winkMax = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const w = okWinkAt(c, t);
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(1);
      if (w <= 0) continue;
      if (!winkFrom) winkFrom = t;
      winkTo = t;
      winkMax = Math.max(winkMax, w);
      expect(okNodBackAt(c, t)).not.toBeNull();
      expect(okNodAt(c, t)?.nod ?? 0).toBeLessThan(0.2);
    }
    expect(winkMax).toBe(1);
    expect(winkTo - winkFrom).toBeGreaterThan(150);
    for (let t = 0; t < first; t += 50) expect(okWinkAt(c, t)).toBe(0);
    // … und der Bassist grinst zum Zwinkern zurück: nach dessen Beginn, noch nah am Mikrofon, lange genug
    let grinFrom = 0;
    let grinTo = 0;
    let grinMax = 0;
    for (let t = first; t < last + 3 * c.barMs; t += 2) {
      const g = okGrinBackAt(c, t);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      if (g <= 0) continue;
      if (!grinFrom) grinFrom = t;
      grinTo = t;
      grinMax = Math.max(grinMax, g);
      expect(sharedMicAt(c, t)).toBeGreaterThan(0.5);
    }
    expect(grinFrom).toBeGreaterThan(winkFrom);
    expect(grinFrom).toBeLessThan(winkTo);
    expect(grinMax).toBeGreaterThan(0.99);
    expect(grinTo - grinFrom).toBeGreaterThan(300);
    for (let t = 0; t < first; t += 50) expect(okGrinBackAt(c, t)).toBe(0);
    // … und grüßt danach mit dem linken Stock an die Stirn: erst nach dem Zwinkern, lange genug, zum Ende geschnippt
    let saluteFrom = 0;
    let saluteTo = 0;
    let saluteMax = 0;
    let flickMax = 0;
    for (let t = first; t < last + 4 * c.barMs; t += 2) {
      const sl = stickSaluteAt(c, t);
      if (!sl) continue;
      if (!saluteFrom) saluteFrom = t;
      saluteTo = t;
      saluteMax = Math.max(saluteMax, sl.amount);
      flickMax = Math.max(flickMax, sl.flick);
      expect(okWinkAt(c, t)).toBe(0);
      // geschnippt wird nur, solange die Hand an der Stirn ist
      if (sl.flick > 0.5) expect(sl.amount).toBeGreaterThan(0.5);
    }
    expect(saluteFrom).toBeGreaterThanOrEqual(winkTo);
    expect(saluteMax).toBeGreaterThan(0.99);
    expect(flickMax).toBeGreaterThan(0.99);
    expect(saluteTo - saluteFrom).toBeGreaterThan(400);
    for (let t = 0; t < first; t += 50) expect(stickSaluteAt(c, t)).toBeNull();
    // … und der Bassist antwortet auf dem Rückweg mit dem Hals seines Basses: wenn der Stock nach vorn schnippt
    let liftFrom = 0;
    let liftTo = 0;
    let liftMax = 0;
    for (let t = first; t < last + 4 * c.barMs; t += 2) {
      const l = okNeckLiftAt(c, t);
      expect(l).toBeGreaterThanOrEqual(0);
      expect(l).toBeLessThanOrEqual(1);
      if (l <= 0) continue;
      if (!liftFrom) liftFrom = t;
      liftTo = t;
      liftMax = Math.max(liftMax, l);
    }
    expect(stickSaluteAt(c, liftFrom)!.flick).toBeGreaterThan(0.3);
    expect(liftMax).toBeGreaterThan(0.99);
    expect(liftTo - liftFrom).toBeGreaterThan(0.9 * c.beatMs);
    for (let t = 0; t < first; t += 50) expect(okNeckLiftAt(c, t)).toBe(0);
  });
});
