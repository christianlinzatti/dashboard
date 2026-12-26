import { describe, expect, it } from "vitest";
import { BREAK_MAX_S, BreakDetector } from "@/lib/audio/dynamics";
import { layersAt } from "@/lib/dance/evaluate";
import { countdownAt, countdownStarts, frozenTime, LIVE_DETECT_MS, pauseAt } from "@/lib/dance/pauses";
import { planChoreography } from "@/lib/dance/plan";
import { encoreCalls, nameCalls, singersOf } from "@/lib/stage/name-calls";
import { fixtures } from "@/lib/song-context/fixtures";
import { mergeObservation, trustedPauses } from "@/lib/song-memory/memory";
import { COUNTDOWN_HANDS, COUNTDOWN_JUMP, crowdAt } from "@/lib/stage/crowd";
import { lightsAt, spotInPause } from "@/lib/stage/lights";
import { EXIT_BARS } from "@/lib/dance/zeit";
import {
  BREAK_BURST_BEATS,
  breakSweepAt,
  countdownFlash,
  PAUSE_REST,
  withBreakSweep,
  withCountdownFlash,
  withPause,
} from "@/lib/stage/licht-momente";
import {
  BOLT_END_BEATS,
  BOLT_HOLD_BEATS,
  HEART_STROKES,
  BANG_FADE_BEATS,
  besideWriting,
  LASER_BANG,
  laserBangAt,
  LASER_BOLT,
  strokesOf,
  LASER_DIGITS,
  LASER_HEART,
  LASER_STAR,
  laserBoltAt,
  laserCountdownAt,
  laserHeartAt,
  laserStarAt,
  laserStrokes,
  laserTitleAt,
  STAR_HOLD_BEATS,
  STAR_MAX_X,
  STAR_POINTS,
  STAR_SWITCH_MS,
  withLaserCountdown,
} from "@/lib/stage/laser-figuren";
import {
  leadFrameSegs,
  FRAME_DRAW_BEATS,
  FRAME_FROM_BEATS,
  FRAME_FLASH_MS,
  FRAME_PAD_X,
  FRAME_PAD_Y,
  laserLeadAt,
  leadFlashMs,
  COLLAPSE_BEATS,
  COLLAPSE_DRAW_BEATS,
  SPOT_HAND_RADIUS,
  withLaserTitle,
} from "@/lib/stage/laser-name";
import {
  HEART_CRUMBLE_TO,
  LASER_POINT,
  SPARK_COUNT,
  SPARK_LIFE_MS,
  spotSpark,
  sparkHeartPoint,
  SPARK_HEART_CENTER,
  SPARK_HEART_SHUT,
  SPARK_FADE_FROM,
  SPARK_PULSE_AT,
  SPARK_PULSE_GROW,
  SPARK_PULSE_WIDTH,
  sparkPulseAt,
  heartCrumble,
  heartRainAt,
  HEART_RAIN_RADIUS,
  HEART_CRUMBLE_DOT,
  heartOutline,
  heartOutlineAt,
} from "@/lib/stage/laser-funken";
import {
  cupSparkAt,
  STAR_BURST_LEN,
  STAR_BURST_RAYS,
  starBurstRays,
  starRayTint,
  starRayAbove,
  starGlitter,
  starGlitterHeadsAt,
  starGlitterLookAt,
  starGlitterCatchAt,
  starGlitterShowAt,
  starGlitterLeanAt,
  starGlitterSnapAt,
  glitterSnapFlash,
  glitterSnapLook,
  STAR_GLITTER_LEAN,
  STAR_GLITTER_LEAN_LAG,
  STAR_GLITTER_SHOW_FROM,
  STAR_GLITTER_CATCH_FROM,
  STAR_GLITTER_LOOK,
  STAR_GLITTER_REACH,
  STAR_GLITTER_HEAD_RADIUS,
  STAR_GLITTER_FROM,
  STAR_GLITTER_DROP,
  STAR_GLITTER_PER_RAY,
  STAR_TINT_BANDS,
  CUP_SPARK_FROM_Y,
} from "@/lib/stage/laser-glitzer";

/** Energie-Verlauf in 10-ms-Schritten durch den Detektor schicken; gemeldete Ereignisse mit Zeit */
function run(parts: { s: number; energy: number }[], longEnergy = 0.7) {
  const d = new BreakDetector();
  const out: { t: number; ev: ReturnType<BreakDetector["push"]> }[] = [];
  let t = 0;
  for (const p of parts)
    for (let i = 0; i < p.s * 100; i++) {
      t += 0.01;
      const ev = d.push(p.energy, longEnergy, t, 0.01);
      if (Object.keys(ev).length) out.push({ t, ev });
    }
  return out;
}

describe("Breaks aus der Audioanalyse", () => {
  it("Detektor: Einbruch mitten im lauten Teil meldet Beginn und Ende mit Länge", () => {
    const ev = run([
      { s: 4, energy: 0.8 },
      { s: 1.5, energy: 0.02 },
      { s: 2, energy: 0.8 },
    ]);
    expect(ev.map((e) => Object.keys(e.ev)[0])).toEqual(["start", "end"]);
    expect(ev[0]!.t).toBeCloseTo(4.01, 1);
    expect(ev[1]!.ev.end!.len).toBeCloseTo(1.5, 1);
  });

  it("Detektor: kein Break am Songanfang, bei einem Atemzug oder bei Stillstand", () => {
    // leise gestartet: nichts war laut
    expect(run([{ s: 3, energy: 0.02 }])).toEqual([]);
    // zu kurz: verworfen
    expect(
      run([
        { s: 4, energy: 0.8 },
        { s: 0.2, energy: 0.02 },
        { s: 1, energy: 0.8 },
      ]).map((e) => Object.keys(e.ev)[0]),
    ).toEqual(["start", "cancel"]);
    // zu lang: Stillstand (Pause gedrückt, Songende) – kein Break
    const still = run([
      { s: 4, energy: 0.8 },
      { s: BREAK_MAX_S + 1, energy: 0.02 },
    ]);
    expect(still.map((e) => Object.keys(e.ev)[0])).toEqual(["start", "cancel"]);
  });

  it("Song-Gedächtnis: nahe Breaks zusammengefasst, ab zwei Abspielungen nur bestätigte", () => {
    const a = mergeObservation(null, { drops: [], pauses: [{ ms: 60_000, len: 1800 }] });
    expect(trustedPauses(a)).toEqual([{ startMs: 60_000, endMs: 61_800 }]);
    const b = mergeObservation(a, {
      drops: [],
      pauses: [
        { ms: 60_400, len: 2000 },
        { ms: 90_000, len: 900 },
      ],
    });
    expect(b.pauses).toEqual([
      { ms: 60_200, len: 1900, seen: 2 },
      { ms: 90_000, len: 900, seen: 1 },
    ]);
    // einmal gemessen bei zwei Abspielungen: Fehlalarm möglich, fällt heraus
    expect(trustedPauses(b)).toEqual([{ startMs: 60_200, endMs: 62_100 }]);
    // ohne Breaks bleibt das Gedächtnis wie bisher
    expect(mergeObservation(null, { drops: [1000] }).pauses).toBeUndefined();
  });

  it("Bühne: bekannter Break friert punktgenau ein, ein gehörter mit der Erkennung – nicht doppelt", () => {
    const known = [{ startMs: 10_000, endMs: 12_000 }];
    const beat = 500;
    expect(pauseAt(known, null, 9_999, beat)).toBeNull();
    expect(pauseAt(known, null, 10_000 + beat, beat)).toMatchObject({ freezeMs: 10_000, hold: 1, known: true });
    expect(pauseAt(known, null, 12_000, beat)).toBeNull();
    // live gehört (nicht im Gedächtnis): die Pose steht ab der Erkennung, springt also nicht zurück
    const live = pauseAt([], 20_000, 20_000 + LIVE_DETECT_MS + beat, beat)!;
    expect(live).toMatchObject({ fromMs: 20_000, freezeMs: 20_000 + LIVE_DETECT_MS, hold: 1, known: false });
    expect(pauseAt([], 20_000, 20_000 + LIVE_DETECT_MS, beat)!.hold).toBe(0);
    expect(frozenTime(25_000, live)).toBe(20_000 + LIVE_DETECT_MS);
    // derselbe Break bekannt und gehört: nach dem Ende im Gedächtnis kein zweites Einfrieren
    expect(pauseAt(known, 10_300, 12_100, beat)).toBeNull();
  });

  it("Tanz und Publikum: Clipzeit steht im Break, das Publikum erstarrt und jubelt bei der Rückkehr", () => {
    const base = planChoreography(fixtures.neonlicht!, 124);
    const p = base.phrases.find((x) => x.section === "chorus" && x.moment !== "solo")!;
    const start = p.startMs + 4 * base.barMs;
    const c = { ...base, knownPauses: [{ startMs: start, endMs: start + base.barMs }] };
    const id = c.order[1]!;
    const at = (t: number) => {
      const pause = pauseAt(c.knownPauses, null, t, c.beatMs);
      return { layers: layersAt(c, id, t, { pause }), crowd: crowdAt(c, t, { pause }) };
    };
    // vor dem Countdown (die letzten drei Schläge des Breaks): alle stehen still
    const a = at(start + 0.5 * c.beatMs);
    const b = at(start + 0.9 * c.beatMs);
    expect(b.layers[0]!.time).toBeCloseTo(a.layers[0]!.time, 6);
    expect(b.crowd.jump).toBe(0);
    expect(b.crowd.clap).toBe(0);
    expect(b.crowd.hands).toBeGreaterThanOrEqual(0.8);
    // nach dem Break: weiter im Tanz, das Publikum reißt die Arme hoch
    const after = at(start + c.barMs + c.beatMs);
    expect(after.layers[0]!.time).not.toBeCloseTo(a.layers[0]!.time, 3);
    const plain = crowdAt(base, start + c.barMs + c.beatMs);
    expect(after.crowd.hands).toBeGreaterThan(plain.hands);
  });
});

describe("Countdown vor dem Wiedereinsatz", () => {
  it("in langen bekannten Breaks: „3, 2, 1“ auf den letzten drei Schlägen – zu jeder Zahl mehr Arme oben", () => {
    const base = planChoreography(fixtures.neonlicht!, 124);
    const p = base.phrases.find((x) => x.section === "chorus" && x.moment !== "solo")!;
    const start = p.startMs + 4 * base.barMs;
    const end = start + 2 * base.barMs;
    const beat = base.beatMs;
    const c = { ...base, knownPauses: [{ startMs: start, endMs: end }] };
    expect(countdownStarts(c.knownPauses, beat)).toEqual([end - 3 * beat]);
    // zu kurz für einen Countdown
    expect(countdownStarts([{ startMs: start, endMs: start + 3 * beat }], beat)).toEqual([]);
    expect(countdownAt(c.knownPauses, end - 3.5 * beat, beat)).toBeNull();
    expect(countdownAt(c.knownPauses, end - 2.9 * beat, beat)).toMatchObject({ count: 3 });
    const two = countdownAt(c.knownPauses, end - 1.5 * beat, beat)!;
    expect(two.count).toBe(2);
    expect(two.phase).toBeCloseTo(0.5, 6);
    expect(countdownAt(c.knownPauses, end - 0.1 * beat, beat)).toMatchObject({ count: 1 });
    expect(countdownAt(c.knownPauses, end, beat)).toBeNull();
    const crowd = (t: number) => crowdAt(c, t, { pause: pauseAt(c.knownPauses, null, t, beat) });
    const hands = [3, 2, 1].map((n) => crowd(end - n * beat + 0.5 * beat).hands);
    expect(hands).toEqual([...COUNTDOWN_HANDS]);
    // die Menge federt auf jede Zahl, davor steht sie still
    expect(crowd(end - 2 * beat + 10).jump).toBeGreaterThan(0.8 * COUNTDOWN_JUMP);
    expect(crowd(end - 2 * beat - 10).jump).toBeLessThan(0.1);
    expect(crowd(end - 4 * beat).jump).toBe(0);
  });
});

describe("Countdown auf der Anzeige", () => {
  it("vor dem Einsatz eines bekannten Breaks zählt die Anzeige 3, 2, 1 mit – sonst nichts", () => {
    const base = planChoreography(fixtures.neonlicht!, 124);
    const p = base.phrases.find((x) => x.section === "verse")!;
    const start = p.startMs + base.barMs;
    const end = start + 2 * base.barMs;
    const c = { ...base, knownPauses: [{ startMs: start, endMs: end }] };
    const input = { anchorMs: null, dropMs: null, energy: 0.5, micActive: false, strobeAllowed: true };
    const cd = (t: number) => lightsAt(fixtures.neonlicht!, c, 8, { ...input, t }).countdown;
    expect(cd(end - 2.5 * c.beatMs)).toBe(3);
    expect(cd(end - 1.5 * c.beatMs)).toBe(2);
    expect(cd(end - 0.5 * c.beatMs)).toBe(1);
    expect(cd(end - 4 * c.beatMs)).toBeNull();
    expect(cd(end + 10)).toBeNull();
  });
});

describe("LED-Wand blitzt zur Eins", () => {
  it("nur zur „Eins“ des Countdowns weiß, klingt im Schlag ab; nach withPause noch voll", () => {
    const base = planChoreography(fixtures.neonlicht!, 124);
    const start = 20_000;
    const end = start + 2 * base.barMs;
    const c = { ...base, knownPauses: [{ startMs: start, endMs: end }] };
    const beat = c.beatMs;
    expect(countdownFlash(c, end - beat)).toBeCloseTo(1);
    expect(countdownFlash(c, end - 0.5 * beat)).toBeLessThan(0.1);
    expect(countdownFlash(c, end - 1.5 * beat)).toBe(0); // „Zwei“
    expect(countdownFlash(base, end - beat)).toBe(0); // ohne Break
    const lf = withPause(
      lightsAt(fixtures.neonlicht!, c, 8, {
        t: end - beat,
        anchorMs: null,
        dropMs: null,
        energy: 0.5,
        micActive: false,
        strobeAllowed: true,
      }),
      1,
    );
    const on = withCountdownFlash(lf, 1);
    expect(on.wall.colorA).toBe("#ffffff");
    expect(on.wall.colorB).toBe("#ffffff");
    expect(on.wall.level).toBe(1);
    expect(withCountdownFlash(lf, 0)).toBe(lf);
  });
});

describe("Licht im Break", () => {
  const base = planChoreography(fixtures.neonlicht!, 124);
  const p = base.phrases.find((x) => x.section === "chorus")!;
  const lf = lightsAt(fixtures.neonlicht!, base, 8, {
    t: p.startMs + 4 * base.barMs,
    anchorMs: null,
    dropMs: null,
    energy: 0.8,
    micActive: false,
    strobeAllowed: true,
  });

  it("die Bühne wird dunkel – Köpfe, Wand, Lampen fast aus, kein Laser und Strobe", () => {
    const dark = withPause(lf, 1);
    dark.heads.forEach((h, i) => expect(h.intensity).toBeCloseTo(lf.heads[i]!.intensity * PAUSE_REST, 9));
    expect(dark.wall.level).toBeCloseTo(lf.wall.level * PAUSE_REST, 9);
    expect(dark.signal.brightness).toBeCloseTo(lf.signal.brightness * PAUSE_REST, 9);
    expect(dark.lasers.on).toBe(false);
    expect(dark.strobe).toBe(0);
    // ohne Break unverändert, halb gehalten dazwischen
    expect(withPause(lf, 0)).toBe(lf);
    const lit = lf.heads.findIndex((h) => h.intensity > 0.1);
    expect(lit).toBeGreaterThanOrEqual(0);
    const half = withPause(lf, 0.5).heads[lit]!.intensity;
    expect(half).toBeLessThan(lf.heads[lit]!.intensity);
    expect(half).toBeGreaterThan(dark.heads[lit]!.intensity);
  });

  it("der Spot bleibt: heller und warmweiß", () => {
    expect(spotInPause(50, "#ff00ff", 0)).toEqual({ intensity: 50, color: "#ff00ff" });
    const lit = spotInPause(50, "#ff00ff", 1);
    expect(lit.intensity).toBe(75);
    expect(lit.color).not.toBe("#ff00ff");
  });
});

describe("Strahler im Break", () => {
  it("fahren über den Break langsam zur Mitte zusammen und reißen zum Einsatz auseinander", () => {
    const base = planChoreography(fixtures.neonlicht!, 124);
    const start = 20_000;
    const end = start + 2 * base.barMs;
    const c = { ...base, knownPauses: [{ startMs: start, endMs: end }] };
    const beat = c.beatMs;
    expect(breakSweepAt(c, start - 1)).toEqual({ gather: 0, burst: 0 });
    // langsam: am Anfang kaum, zur Mitte halb, kurz vor dem Einsatz fast ganz
    expect(breakSweepAt(c, start + 100).gather).toBeLessThan(0.01);
    expect(breakSweepAt(c, (start + end) / 2).gather).toBeCloseTo(0.5);
    expect(breakSweepAt(c, end - 1).gather).toBeGreaterThan(0.99);
    expect(breakSweepAt(c, end - 1).burst).toBe(0);
    // zum Einsatz: schnell aus der Mitte heraus, über die Plätze hinaus, federt über einen Schlag zurück
    expect(breakSweepAt(c, end)).toEqual({ gather: 1, burst: 1 });
    expect(breakSweepAt(c, end + beat / 4).gather).toBeCloseTo(0);
    expect(breakSweepAt(c, end + beat / 2).burst).toBeCloseTo(0.25);
    expect(breakSweepAt(c, end + BREAK_BURST_BEATS * beat)).toEqual({ gather: 0, burst: 0 });
    expect(breakSweepAt(base, end)).toEqual({ gather: 0, burst: 0 }); // ohne bekannten Break
    // zu kurz (unter zwei Schlägen): nichts
    const short = { ...base, knownPauses: [{ startMs: start, endMs: start + beat }] };
    expect(breakSweepAt(short, start + beat / 2)).toEqual({ gather: 0, burst: 0 });

    const lf = lightsAt(fixtures.neonlicht!, c, 8, {
      t: start - 10,
      anchorMs: null,
      dropMs: null,
      energy: 0.5,
      micActive: false,
      strobeAllowed: true,
    });
    expect(withBreakSweep(lf, { gather: 0, burst: 0 })).toBe(lf);
    const gathered = withBreakSweep(lf, { gather: 1, burst: 0 });
    expect(gathered.heads.every((h) => h.pan === 0 && Math.abs(h.tilt - 0.3) < 1e-9)).toBe(true);
    const burst = withBreakSweep(lf, { gather: 0, burst: 1 });
    burst.heads.forEach((h, i) => {
      expect(Math.abs(h.pan)).toBeGreaterThanOrEqual(Math.abs(lf.heads[i]!.pan));
      expect(h.tilt).toBeGreaterThan(lf.heads[i]!.tilt);
      expect(h.intensity).toBe(lf.heads[i]!.intensity);
    });
  });
});

describe("Laser zeichnen den Countdown", () => {
  it("die Ziffer des Countdowns, in einem halben Schlag gezeichnet – Strich für Strich", () => {
    const base = planChoreography(fixtures.neonlicht!, 124);
    const start = 20_000;
    const end = start + 2 * base.barMs;
    const c = { ...base, knownPauses: [{ startMs: start, endMs: end }] };
    const beat = c.beatMs;
    expect(laserCountdownAt(c, end - 3 * beat - 1)).toBeNull();
    expect(laserCountdownAt(c, end - 3 * beat + 1)).toMatchObject({ digit: 3 });
    expect(laserCountdownAt(c, end - 2.75 * beat)!.draw).toBeCloseTo(0.5);
    expect(laserCountdownAt(c, end - 2.25 * beat)).toEqual({ digit: 3, draw: 1 });
    expect(laserCountdownAt(c, end - 1.5 * beat)!.digit).toBe(2);
    expect(laserCountdownAt(c, end - 0.5 * beat)!.digit).toBe(1);
    expect(laserCountdownAt(c, end)).toBeNull();
    expect(laserCountdownAt(base, end - beat / 2)).toBeNull();

    for (const d of [1, 2, 3] as const) {
      expect(laserStrokes(d, 0)).toEqual([]);
      const drawn = laserStrokes(d, 1);
      expect(drawn).toHaveLength(LASER_DIGITS[d].length);
      drawn.flat().forEach((v, i) => expect(v).toBeCloseTo(LASER_DIGITS[d].flat()[i]!));
      // alle Striche in der Ziffer (Breite 1, Höhe 2)
      expect(LASER_DIGITS[d].flat().every((v) => v >= 0 && v <= 2)).toBe(true);
    }
    // halb gezeichnet: weniger Striche, der letzte nur zum Teil
    const half = laserStrokes(3, 0.5);
    expect(half.length).toBeGreaterThan(1);
    expect(half.length).toBeLessThan(LASER_DIGITS[3].length);
    const last = half.at(-1)!;
    const full = LASER_DIGITS[3][half.length - 1]!;
    expect(last.slice(0, 2)).toEqual(full.slice(0, 2));
    expect(Math.hypot(last[2] - last[0], last[3] - last[1])).toBeLessThanOrEqual(
      Math.hypot(full[2] - full[0], full[3] - full[1]) + 1e-9,
    );

    // im Break: Laser an (withPause schaltet sie sonst aus), voll hell, ohne Drehung
    const lf = withPause(
      lightsAt(fixtures.neonlicht!, c, 8, {
        t: end - beat,
        anchorMs: null,
        dropMs: null,
        energy: 0.5,
        micActive: false,
        strobeAllowed: true,
      }),
      1,
    );
    expect(lf.lasers.on).toBe(false);
    const on = withLaserCountdown(lf, { digit: 2, draw: 1 });
    expect(on.lasers).toMatchObject({ on: true, intensity: 1, rotation: 0, figure: { digit: 2, draw: 1 } });
    expect(withLaserCountdown(lf, null)).toBe(lf);
  });
});

describe("Laser schreiben den Songtitel zum Einsatz", () => {
  it("ab dem Einsatz einen Takt schreiben, einen Takt stehen, über zwei Schläge ausblenden", () => {
    const base = planChoreography(fixtures.neonlicht!, 124);
    const start = 20_000;
    const end = start + 2 * base.barMs;
    const c = { ...base, knownPauses: [{ startMs: start, endMs: end }] };
    const { barMs, beatMs } = c;
    expect(laserTitleAt(c, end - 1)).toBeNull();
    expect(laserTitleAt(c, end)).toEqual({ text: "titel", draw: 0, level: 1 });
    expect(laserTitleAt(c, end + barMs / 2)!.draw).toBeCloseTo(0.5);
    expect(laserTitleAt(c, end + 1.5 * barMs)).toEqual({ text: "titel", draw: 1, level: 1 });
    expect(laserTitleAt(c, end + 2 * barMs + beatMs)!.level).toBeCloseTo(0.5);
    expect(laserTitleAt(c, end + 2 * barMs + 2 * beatMs)).toBeNull();
    // ohne bekannten Break oder bei zu kurzer Pause (kein Countdown) nichts
    expect(laserTitleAt(base, end + barMs / 2)).toBeNull();
    const short = { ...base, knownPauses: [{ startMs: start, endMs: start + 2 * beatMs }] };
    expect(laserTitleAt(short, start + 2 * beatMs + 10)).toBeNull();

    const lf = lightsAt(fixtures.neonlicht!, c, 8, {
      t: end + 10,
      anchorMs: null,
      dropMs: null,
      energy: 0.2,
      micActive: false,
      strobeAllowed: true,
    });
    const on = withLaserTitle(
      { ...lf, lasers: { ...lf.lasers, on: false, intensity: 0.2 } },
      { text: "titel", draw: 0.5, level: 0.8 },
    );
    expect(on.lasers).toMatchObject({
      on: true,
      rotation: 0,
      intensity: 0.8,
      figure: null,
      title: { text: "titel", draw: 0.5, level: 0.8 },
    });
    expect(withLaserTitle(lf, null)).toBe(lf);
  });
});

describe("Laser schreiben zum Schlussakkord den Namen des Leads", () => {
  it("ab dem Winken einen Takt schreiben, stehen lassen, in den letzten zwei Schlägen ausblenden", () => {
    const c = { durationMs: 200_000, beatMs: 500, barMs: 2000 };
    const start = c.durationMs - EXIT_BARS * c.barMs;
    expect(laserLeadAt(c, start - 1)).toBeNull();
    expect(laserLeadAt(c, start)).toEqual({
      text: "lead",
      draw: 0,
      level: 1,
      frame: 0,
      flash: 0,
      fan: 0,
      sweep: -1,
      collapse: 0,
      out: 0,
      spot: 0,
      collapseMs: null,
      windowMs: COLLAPSE_BEATS * c.beatMs,
      pulse: 0,
    });
    // in zwei Schlägen geschrieben (danach Rahmen, Fächer und das Finale)
    expect(laserLeadAt(c, start + c.beatMs)!.draw).toBeCloseTo(0.5);
    expect(laserLeadAt(c, start + 1.5 * c.barMs)).toMatchObject({ text: "lead", draw: 1, level: 1 });
    expect(laserLeadAt(c, c.durationMs - c.beatMs)!.level).toBeCloseTo(0.5);
    expect(laserLeadAt(c, c.durationMs)).toBeNull();
    expect(laserLeadAt({ ...c, durationMs: 0 }, 1000)).toBeNull();
  });
});

describe("Laser zeichnen zum Finale-Refrain ein Herz", () => {
  it("geschlossener Linienzug, symmetrisch, auf der Wandfläche der Ziffern", () => {
    expect(LASER_HEART).toHaveLength(HEART_STROKES);
    // jeder Strich beginnt, wo der vorige endet, der letzte schließt das Herz
    LASER_HEART.forEach((s, i) => {
      const next = LASER_HEART[(i + 1) % HEART_STROKES]!;
      expect(next[0]).toBeCloseTo(s[2]);
      expect(next[1]).toBeCloseTo(s[3]);
    });
    const xs = LASER_HEART.flatMap((s) => [s[0], s[2]]);
    const ys = LASER_HEART.flatMap((s) => [s[1], s[3]]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-0.5 - 1e-9);
    expect(Math.max(...xs)).toBeLessThanOrEqual(1.5 + 1e-9);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(2);
    // Spitze unten in der Mitte
    const bottom = LASER_HEART.find((s) => s[1] === Math.min(...ys))!;
    expect(bottom[0]).toBeCloseTo(0.5);
    expect(laserStrokes("herz", 1)).toHaveLength(HEART_STROKES);
    expect(laserStrokes("herz", 0.5).length).toBeLessThan(HEART_STROKES);
  });
  it("ab dem Einsatz des letzten Refrains einen Takt zeichnen, zwei stehen, über zwei Schläge ausblenden", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const fin = c.climaxes.find((x) => x.finale)!;
    expect(fin).toBeTruthy();
    const { barMs, beatMs } = c;
    expect(laserHeartAt(c, fin.atMs - 1)).toBeNull();
    expect(laserHeartAt(c, fin.atMs)).toEqual({ digit: "herz", draw: 0, level: 1 });
    expect(laserHeartAt(c, fin.atMs + barMs / 2)!.draw).toBeCloseTo(0.5);
    expect(laserHeartAt(c, fin.atMs + 2 * barMs)).toEqual({ digit: "herz", draw: 1, level: 1 });
    expect(laserHeartAt(c, fin.atMs + 3 * barMs + beatMs)!.level).toBeCloseTo(0.5);
    expect(laserHeartAt(c, fin.atMs + 3 * barMs + 2 * beatMs + 1)).toBeNull();
    // nicht bei früheren Refrains
    for (const x of c.climaxes.filter((y) => !y.finale)) expect(laserHeartAt(c, x.atMs + barMs / 2)).toBeNull();
    expect(laserHeartAt({ ...c, climaxes: [] }, fin.atMs)).toBeNull();
    // ausblenden: die Laser werden dunkler
    const lf = lightsAt(fixtures.neonlicht!, c, 8, {
      t: fin.atMs,
      anchorMs: null,
      dropMs: null,
      energy: 0.8,
      micActive: false,
      strobeAllowed: true,
    });
    expect(withLaserCountdown(lf, { digit: "herz", draw: 1, level: 0.4 }).lasers.intensity).toBeCloseTo(0.4);
  });
});

describe("Laser zucken zum Drop einen Blitz", () => {
  it("Zickzack von oben nach unten in der Fläche einer Ziffer, zusammenhängend", () => {
    LASER_BOLT.slice(1).forEach((s, i) => {
      expect(s[0]).toBeCloseTo(LASER_BOLT[i]![2]);
      expect(s[1]).toBeCloseTo(LASER_BOLT[i]![3]);
    });
    expect(LASER_BOLT[0]![1]).toBe(2);
    expect(LASER_BOLT.at(-1)![3]).toBe(0);
    expect(LASER_BOLT.flat().every((v) => v >= 0 && v <= 2)).toBe(true);
    expect(laserStrokes("blitz", 1)).toHaveLength(LASER_BOLT.length);
  });
  it("schnell gezeichnet, zwei Schläge hell, im dritten aus – nur mit Drop", () => {
    const c = { beatMs: 500 };
    expect(laserBoltAt(c, null, 10_000)).toBeNull();
    expect(laserBoltAt(c, 10_000, 9_999)).toBeNull();
    expect(laserBoltAt(c, 10_000, 10_000)).toEqual({ digit: "blitz", draw: 0, level: 1 });
    expect(laserBoltAt(c, 10_000, 10_125)!.draw).toBeCloseTo(1);
    expect(laserBoltAt(c, 10_000, 10_000 + (BOLT_HOLD_BEATS + 0.5) * 500)!.level).toBeCloseTo(0.5);
    expect(laserBoltAt(c, 10_000, 10_000 + BOLT_END_BEATS * 500)).toBeNull();
  });
});

describe("Laser zeichnen beim Namensruf einen Stern über den Gerufenen", () => {
  it("geschlossener Fünfzack über Kopfhöhe, oben an der Spitze begonnen", () => {
    expect(LASER_STAR).toHaveLength(2 * STAR_POINTS);
    LASER_STAR.forEach((s, i) => {
      const next = LASER_STAR[(i + 1) % LASER_STAR.length]!;
      expect(next[0]).toBeCloseTo(s[2]);
      expect(next[1]).toBeCloseTo(s[3]);
    });
    expect(LASER_STAR[0]![0]).toBeCloseTo(0.5);
    const ys = LASER_STAR.flatMap((s) => [s[1], s[3]]);
    expect(LASER_STAR[0]![1]).toBeCloseTo(Math.max(...ys));
    expect(Math.min(...ys)).toBeGreaterThan(0.9);
    expect(Math.max(...ys)).toBeLessThanOrEqual(2);
    expect(laserStrokes("stern", 1)).toHaveLength(2 * STAR_POINTS);
  });
  it("in einem Zug während des Rufs, über dem Gerufenen, wechselt zum Nächsten, der letzte blendet aus", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const calls = nameCalls(c, singersOf(fixtures.neonlicht!));
    expect(calls.length).toBeGreaterThanOrEqual(2);
    const xs: Record<string, number> = { [calls[0]!.id]: -1.5, [calls[1]!.id]: 9 };
    const xOf = (id: string) => xs[id];
    const [a, b] = calls as [(typeof calls)[0], (typeof calls)[0]];
    expect(laserStarAt(calls, xOf, c.beatMs, a.atMs - 1)).toBeNull();
    expect(laserStarAt(calls, xOf, c.beatMs, a.atMs)).toMatchObject({ digit: "stern", draw: 0, level: 1, x: -1.5 });
    expect(laserStarAt(calls, xOf, c.beatMs, (a.atMs + a.endMs) / 2)!.draw).toBeCloseTo(0.5);
    expect(laserStarAt(calls, xOf, c.beatMs, a.endMs)!.draw).toBe(1);
    // kurz vor dem nächsten Ruf ausgeblendet, dann neu über dem Nächsten (am Rand der Wand gehalten)
    expect(laserStarAt(calls, xOf, c.beatMs, b.atMs - STAR_SWITCH_MS / 2)!.level).toBeCloseTo(0.5);
    expect(laserStarAt(calls, xOf, c.beatMs, b.atMs)).toMatchObject({ draw: 0, x: STAR_MAX_X });
    const last = calls.at(-1)!;
    const end = last.endMs + (STAR_HOLD_BEATS + 1) * c.beatMs;
    expect(laserStarAt(calls, xOf, c.beatMs, end - c.beatMs - 1)!.level).toBe(1);
    expect(laserStarAt(calls, xOf, c.beatMs, end - c.beatMs / 2)!.level).toBeCloseTo(0.5);
    expect(laserStarAt(calls, xOf, c.beatMs, end)).toBeNull();
    expect(laserStarAt(calls, () => undefined, c.beatMs, a.atMs)).toBeNull();
    expect(laserStarAt([], xOf, c.beatMs, a.atMs)).toBeNull();
  });
  it("bleibt neben dem Namen des Leads stehen, andere Figuren nicht", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const lf = lightsAt(fixtures.neonlicht!, c, 8, {
      t: c.durationMs - c.barMs,
      anchorMs: null,
      dropMs: null,
      energy: 0.5,
      micActive: false,
      strobeAllowed: true,
    });
    const title = { text: "lead" as const, draw: 0.5, level: 1 };
    const star = withLaserTitle(withLaserCountdown(lf, { digit: "stern", draw: 1, x: 1 }), title);
    expect(star.lasers.figure?.digit).toBe("stern");
    expect(star.lasers.title).toEqual(title);
    expect(withLaserTitle(withLaserCountdown(lf, { digit: "herz", draw: 1 }), title).lasers.figure).toBeNull();
  });
});

describe("Laser zeichnen zum letzten „Zugabe!“ ein Ausrufezeichen", () => {
  it("Keil und Punkt, so hoch wie die Schrift, darf neben dem Namen stehen", () => {
    const ys = LASER_BANG.flatMap((s) => [s[1], s[3]]);
    expect(Math.min(...ys)).toBeCloseTo(0.55);
    expect(Math.max(...ys)).toBeCloseTo(1.45);
    expect(laserStrokes("ausruf", 1)).toHaveLength(LASER_BANG.length);
    expect(besideWriting("ausruf")).toBe(true);
    expect(besideWriting("stern")).toBe(true);
    expect(besideWriting("herz")).toBe(false);
    expect(besideWriting(undefined)).toBe(false);
  });
  it("vom „Zu“ bis zum „be!“ gezeichnet, steht bis zum Songende, blendet im letzten halben Schlag aus", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const enc = encoreCalls(nameCalls(c, singersOf(fixtures.neonlicht!)), c);
    const zu = enc.at(-3)!;
    const be = enc.at(-1)!;
    expect(zu.text).toBe("Zu");
    expect(laserBangAt(enc, c, zu.atMs - 1)).toBeNull();
    expect(laserBangAt(enc, c, zu.atMs)).toEqual({ digit: "ausruf", draw: 0, level: 1 });
    expect(laserBangAt(enc, c, (zu.atMs + be.atMs) / 2)!.draw).toBeCloseTo(0.5);
    expect(laserBangAt(enc, c, be.atMs)!.draw).toBe(1);
    expect(laserBangAt(enc, c, c.durationMs - (BANG_FADE_BEATS * c.beatMs) / 2)!.level).toBeCloseTo(0.5);
    expect(laserBangAt(enc, c, c.durationMs)).toBeNull();
    expect(laserBangAt([], c, zu.atMs)).toBeNull();
    // neben dem Namen des Leads
    const lf = lightsAt(fixtures.neonlicht!, c, 8, {
      t: be.atMs,
      anchorMs: null,
      dropMs: null,
      energy: 0.5,
      micActive: false,
      strobeAllowed: true,
    });
    const title = { text: "lead" as const, draw: 1, level: 1 };
    expect(withLaserTitle(withLaserCountdown(lf, laserBangAt(enc, c, be.atMs)), title).lasers.figure?.digit).toBe("ausruf");
  });
});

describe("Laser umrahmen zum Songende den Namen des Leads", () => {
  it("ab FRAME_FROM_BEATS vor Schluss in FRAME_DRAW_BEATS Schlägen gezeichnet, vorher nicht", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const last = c.durationMs - FRAME_FROM_BEATS * c.beatMs;
    expect(laserLeadAt(c, last - 1)!.frame).toBe(0);
    expect(laserLeadAt(c, last + c.beatMs)!.frame).toBeCloseTo(1 / FRAME_DRAW_BEATS);
    expect(laserLeadAt(c, last + FRAME_DRAW_BEATS * c.beatMs)!.frame).toBe(1);
    expect(laserLeadAt(c, c.durationMs - 1)!.frame).toBe(1);
    // der Songtitel bekommt keinen Rahmen
    const p = c.knownPauses?.[0];
    if (p) expect(laserTitleAt(c, p.endMs + 1)?.frame).toBeUndefined();
  });
  it("sobald der Rahmen sich schließt, blitzt er auf und klingt ab", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const beat = leadFlashMs(c);
    // so früh, dass danach Fächer, Schwenk und das lange Finale (Herz, Stern) Platz haben
    expect(beat).toBeCloseTo(c.durationMs - (FRAME_FROM_BEATS - FRAME_DRAW_BEATS) * c.beatMs);
    expect(c.durationMs - beat).toBeGreaterThanOrEqual(COLLAPSE_BEATS * c.beatMs + 400);
    expect(laserLeadAt(c, beat - 1)!.flash).toBe(0);
    expect(laserLeadAt(c, beat)!.flash).toBe(1);
    expect(laserLeadAt(c, beat + FRAME_FLASH_MS)!.flash).toBeCloseTo(Math.exp(-1));
    expect(laserLeadAt(c, c.durationMs - 1)!.flash).toBeLessThan(0.05);
    // der Rahmen steht dann ganz
    expect(laserLeadAt(c, beat - 1)!.frame).toBeLessThan(1);
    expect(laserLeadAt(c, beat)!.frame).toBe(1);
  });
  it("nach dem Aufblitzen fächern die Strahlen weit übers Publikum und schwenken von links nach rechts", async () => {
    const { FAN_AFTER_MS, FAN_OPEN_MS, LASER_FAN, leadFanAt } = await import("@/lib/stage/laser-name");
    const c = planChoreography(fixtures.neonlicht!, 124);
    const beat = leadFlashMs(c);
    expect(laserLeadAt(c, beat - 1)!.fan).toBe(0);
    // erst nach dem Blitz (der ist dann schon zur Hälfte verklungen)
    expect(laserLeadAt(c, beat + FAN_AFTER_MS)!.fan).toBe(0);
    expect(laserLeadAt(c, beat + FAN_AFTER_MS + FAN_OPEN_MS / 2)!.fan).toBeCloseTo(0.5);
    const open = beat + FAN_AFTER_MS + FAN_OPEN_MS;
    expect(laserLeadAt(c, open)!.fan).toBe(1);
    expect(leadFanAt(1000, 999)).toBe(0);
    // geöffnet links, dann langsam (über gut anderthalb Schläge) nach rechts
    expect(laserLeadAt(c, open)!.sweep).toBe(-1);
    // … bis die Strahlen zum letzten Ton zusammenfallen
    const stop = c.durationMs - COLLAPSE_BEATS * c.beatMs;
    expect(laserLeadAt(c, (open + stop) / 2)!.sweep).toBeCloseTo(0);
    expect(laserLeadAt(c, stop)!.sweep).toBe(1);
    expect(stop - open).toBeGreaterThan(0.5 * c.beatMs);
    // übers Publikum: deutlich nach vorn geneigt, weit zur Seite (weiter als die normale Streuung)
    expect(LASER_FAN.tilt).toBeGreaterThan(0.9);
    expect(LASER_FAN.spread).toBeGreaterThan(0.8);
    expect(LASER_FAN.sweep).toBeGreaterThan(0.2);
  });
  it("zum letzten Ton fallen alle Strahlen auf einen Punkt im Publikum zusammen und erlöschen", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const from = c.durationMs - COLLAPSE_BEATS * c.beatMs;
    const draw = COLLAPSE_DRAW_BEATS * c.beatMs;
    expect(laserLeadAt(c, from - 1)).toMatchObject({ collapse: 0, out: 0 });
    expect(laserLeadAt(c, from + draw / 2)!.collapse).toBeCloseTo(0.5);
    expect(laserLeadAt(c, from + draw)).toMatchObject({ collapse: 1, out: 0 });
    expect(laserLeadAt(c, c.durationMs - 1)!.out).toBeGreaterThan(0.95);
    // Lichtfleck am Treffpunkt: erst wenn die Strahlen beisammen sind, dann verglimmt er
    expect(laserLeadAt(c, from - 1)!.spot).toBe(0);
    // Funken ab dem Zusammenfallen
    expect(laserLeadAt(c, from - 1)!.collapseMs).toBeNull();
    expect(laserLeadAt(c, from + 100)!.collapseMs).toBeCloseTo(100);
    expect(laserLeadAt(c, from + draw)!.spot).toBe(1);
    expect(laserLeadAt(c, from + draw + 0.1 * c.beatMs)!.spot).toBeLessThan(1);
    expect(laserLeadAt(c, c.durationMs - 1)!.spot).toBeLessThan(0.02);
    // mitten im Publikum (vor der Bühne, auf der Mittelachse), in Höhe der Hände
    expect(LASER_POINT[0]).toBe(0);
    expect(LASER_POINT[2]).toBeGreaterThan(5.5);
    expect(LASER_POINT[1]).toBeGreaterThan(1);
    // die Hände der Menge (gereckt ~2 m, gesenkt ~1,2 m) liegen im Umkreis, in dem sie im Lichtfleck mitleuchten
    expect(SPOT_HAND_RADIUS).toBeGreaterThan(LASER_POINT[1] - 1.2);
    expect(SPOT_HAND_RADIUS).toBeLessThan(6);
  });
  it("aus den Händen unter dem Lichtfleck steigen Funken auf und verglühen", () => {
    expect(SPARK_COUNT).toBeLessThanOrEqual(32);
    for (let i = 0; i < SPARK_COUNT; i++) {
      const a = spotSpark(i, 200);
      const b = spotSpark(i, 600);
      // an einer Hand rund um den Fleck, in Handhöhe; steigt auf
      expect(Math.hypot(spotSpark(i, 0).x - LASER_POINT[0], spotSpark(i, 0).z - LASER_POINT[2])).toBeLessThan(1.8);
      expect(spotSpark(i, 0).y).toBeCloseTo(1.95);
      expect(b.y).toBeGreaterThan(a.y);
      expect(spotSpark(i, 500).glow).toBeGreaterThan(0);
      expect(spotSpark(i, 500).glow).toBeLessThanOrEqual(1);
      expect(spotSpark(i, -1).glow).toBe(0);
      expect(spotSpark(i, SPARK_LIFE_MS + 200).glow).toBe(0);
    }
    // verteilt: nicht alle an derselben Stelle
    const xs = Array.from({ length: SPARK_COUNT }, (_, i) => spotSpark(i, 0).x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1);
  });
  it("die Funken sammeln sich über der Menge kurz zu einem Herz, bevor sie verglühen", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const lead = laserLeadAt(c, c.durationMs - 0.4 * c.beatMs)!;
    const win = lead.windowMs!;
    expect(win).toBeCloseTo(COLLAPSE_BEATS * c.beatMs);
    // lang genug, dass man Herz und Stern sieht
    expect(win).toBeGreaterThan(1500);
    for (let i = 0; i < SPARK_COUNT; i++) {
      const h = sparkHeartPoint(i);
      // im Herz: genau auf dem Herzpunkt, hell
      const at = spotSpark(i, (SPARK_HEART_SHUT + 0.01) * win, win);
      expect(at.heart).toBe(1);
      expect(at.x).toBeCloseTo(h.x);
      expect(at.y).toBeCloseTo(h.y);
      expect(at.glow).toBeGreaterThan(0.9);
      // vorher aus der Hand aufgestiegen, zum Songende verglüht
      expect(spotSpark(i, 0.05 * win, win).heart).toBe(0);
      expect(spotSpark(i, win * 0.99, win).glow).toBeLessThan(0.05);
      expect(spotSpark(i, win, win).glow).toBe(0);
      expect(spotSpark(i, (SPARK_FADE_FROM + 0.05) * win, win).glow).toBeLessThan(at.glow);
    }
    // klein, über den Köpfen und mitten im Publikum; die Kurve hat eine Kerbe oben und eine Spitze unten
    const pts = Array.from({ length: SPARK_COUNT }, (_, i) => sparkHeartPoint(i));
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.8);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(2);
    expect(Math.min(...ys)).toBeGreaterThan(2.3);
    expect(SPARK_HEART_CENTER[2]).toBeGreaterThan(4.9);
    expect(SPARK_HEART_CENTER[2]).toBeLessThanOrEqual(LASER_POINT[2]);
    const bottom = pts[SPARK_COUNT / 2]!;
    expect(bottom.y).toBe(Math.min(...ys));
    expect(bottom.x).toBeCloseTo(SPARK_HEART_CENTER[0]);
    expect(pts[0]!.y).toBeLessThan(Math.max(...ys));
  });
  it("das Funken-Herz schlägt einmal, bevor es verglüht", () => {
    // ein Puls zwischen Schließen und Verglühen
    expect(SPARK_PULSE_AT - SPARK_PULSE_WIDTH).toBeGreaterThanOrEqual(SPARK_HEART_SHUT);
    expect(SPARK_PULSE_AT + SPARK_PULSE_WIDTH).toBeLessThanOrEqual(SPARK_FADE_FROM);
    expect(sparkPulseAt(SPARK_PULSE_AT)).toBe(1);
    expect(sparkPulseAt(SPARK_PULSE_AT - SPARK_PULSE_WIDTH)).toBe(0);
    expect(sparkPulseAt(SPARK_HEART_SHUT)).toBe(0);
    expect(sparkPulseAt(SPARK_FADE_FROM)).toBe(0);
    const win = 250;
    for (let i = 0; i < SPARK_COUNT; i++) {
      const before = spotSpark(i, (SPARK_PULSE_AT - SPARK_PULSE_WIDTH) * win, win);
      const beat = spotSpark(i, SPARK_PULSE_AT * win, win);
      // größer um die Mitte und heller
      const r0 = Math.hypot(before.x - SPARK_HEART_CENTER[0], before.y - SPARK_HEART_CENTER[1]);
      const r1 = Math.hypot(beat.x - SPARK_HEART_CENTER[0], beat.y - SPARK_HEART_CENTER[1]);
      expect(r1).toBeCloseTo(r0 * (1 + SPARK_PULSE_GROW));
      expect(beat.pulse).toBe(1);
      expect(beat.glow).toBeGreaterThan(before.glow);
    }
  });
  it("zum Herzschlag der Funken blitzt der Lichtfleck darunter weiß mit", () => {
    const c = planChoreography(fixtures.neonlicht!, 124);
    const end = c.durationMs!;
    const from = end - COLLAPSE_BEATS * c.beatMs;
    const at = (w: number) => laserLeadAt(c, from + w * (end - from))!;
    // genau mit dem Herzschlag, solange der Fleck noch leuchtet
    expect(at(SPARK_PULSE_AT).pulse).toBeCloseTo(1);
    expect(at(SPARK_PULSE_AT).spot).toBeGreaterThan(0.3);
    expect(at(SPARK_HEART_SHUT).pulse).toBeCloseTo(0);
    expect(at(SPARK_FADE_FROM).pulse).toBeCloseTo(0);
    expect(laserLeadAt(c, from - 1)!.pulse).toBe(0);
  });
  it("zum Herzschlag zeichnen die Laser den Umriss des Herzens nach", () => {
    // erst wenn das Herz geschlossen ist; bis zum Herzschlag ganz gezogen, dann verglüht er mit den Funken
    expect(heartOutlineAt(SPARK_HEART_SHUT - 0.01)).toEqual({ draw: 0, glow: 0, crumble: 0 });
    expect(heartOutlineAt((SPARK_HEART_SHUT + SPARK_PULSE_AT) / 2).draw).toBeCloseTo(0.5);
    const beat = heartOutlineAt(SPARK_PULSE_AT);
    expect(beat).toEqual({ draw: 1, glow: 1, crumble: 0 });
    expect(heartOutlineAt(SPARK_HEART_SHUT + 0.01).glow).toBeLessThan(beat.glow);
    // danach zerfällt er und verglüht bis zum Songende
    const late = heartOutlineAt(0.99);
    expect(late.crumble).toBeGreaterThan(0.9);
    expect(late.glow).toBeLessThan(0.1);
    expect(heartOutlineAt(1)).toEqual({ draw: 0, glow: 0, crumble: 0 });
    // derselbe Umriss wie die Funken: jeder Funke liegt im Herz genau auf ihm
    const pts = heartOutline(SPARK_COUNT);
    for (let i = 0; i < SPARK_COUNT; i++) {
      expect(pts[i]![0]).toBeCloseTo(sparkHeartPoint(i).x);
      expect(pts[i]![1]).toBeCloseTo(sparkHeartPoint(i).y);
    }
    // im Herzschlag größer um die Mitte
    const big = heartOutline(SPARK_COUNT, 1 + SPARK_PULSE_GROW);
    expect(big[SPARK_COUNT / 2]![1]).toBeLessThan(pts[SPARK_COUNT / 2]![1]);
  });
  it("nach dem Herzschlag zerfällt der Umriss in Funken, die nach unten in die Menge rieseln", () => {
    expect(heartCrumble(3, 0)).toEqual({ dx: 0, dy: 0, len: 1 });
    const ys = Array.from({ length: 40 }, (_, i) => heartCrumble(i, 1).dy);
    // alle fallen, unterschiedlich weit, bis in die Köpfe der vorderen Reihen (Herz bei 3,3 m)
    for (const y of ys) expect(y).toBeLessThan(-0.6);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.2);
    expect(Math.min(...ys)).toBeGreaterThan(-1.6);
    // erst langsam, dann schneller
    const half = heartCrumble(5, 0.5).dy;
    expect(half).toBeGreaterThan(heartCrumble(5, 1).dy / 2);
    // die Striche schrumpfen zu Funken
    expect(heartCrumble(5, 0.5).len).toBeCloseTo(HEART_CRUMBLE_DOT);
  });
  it("wo die Funken des Herzens ankommen, leuchten die Hände kurz auf", () => {
    // erst, wenn die Funken unten sind – nicht schon beim Zerfall
    expect(heartRainAt(SPARK_PULSE_AT)).toBe(0);
    let firstLow = 1;
    for (let w = SPARK_PULSE_AT; w < 1; w += 0.002) {
      if (heartRainAt(w) > 0 && firstLow === 1) firstLow = w;
    }
    const crumbleAt = (w: number) => heartOutlineAt(w).crumble;
    expect(crumbleAt(firstLow)).toBeGreaterThan(0.4);
    // ganz da, sobald alle Funken unten sind, und bis zum Songende wieder schwächer
    expect(heartRainAt(SPARK_PULSE_AT + 0.85 * (HEART_CRUMBLE_TO - SPARK_PULSE_AT))).toBeCloseTo(1);
    expect(heartRainAt(0.999)).toBeLessThan(0.5);
    expect(heartRainAt(1)).toBe(0);
    // unter dem Herz steht die vorderste Reihe (gut 5,4 bis 6,2 m vor der Bühne): dort legen sie die Hände zur Schale
    const r = Math.hypot(SPARK_HEART_CENTER[0], SPARK_HEART_CENTER[2]);
    expect(r - HEART_RAIN_RADIUS).toBeLessThan(5.4);
    expect(r + HEART_RAIN_RADIUS).toBeGreaterThan(6.2);
  });
  it("zum letzten Ton steigt aus den Händen-Schalen ein einzelner Funke senkrecht auf", () => {
    expect(cupSparkAt(SPARK_PULSE_AT)).toBeNull();
    let first = -1;
    let prev = -Infinity;
    for (let w = SPARK_PULSE_AT; w < 1; w += 0.001) {
      const p = cupSparkAt(w);
      if (!p) continue;
      if (first < 0) first = w;
      // senkrecht über der Herzmitte, stetig nach oben
      expect(p.x).toBeCloseTo(SPARK_HEART_CENTER[0]);
      expect(p.z).toBeCloseTo(SPARK_HEART_CENTER[2]);
      expect(p.y).toBeGreaterThanOrEqual(prev);
      prev = p.y;
    }
    // erst, wenn die Hände die Funken halten
    expect(heartRainAt(first)).toBeGreaterThan(0.5);
    expect(cupSparkAt(first)!.y).toBeCloseTo(CUP_SPARK_FROM_Y, 1);
    expect(prev).toBeGreaterThan(SPARK_HEART_CENTER[1] - 0.1);
    expect(cupSparkAt(1)).toBeNull();
  });
  it("oben angekommen zerplatzt der Funke in einen kleinen Stern aus acht Strahlen", () => {
    let topAt = -1;
    let burstMax = 0;
    for (let w = SPARK_PULSE_AT; w < 1; w += 0.0005) {
      const p = cupSparkAt(w);
      if (!p) continue;
      if (p.burst > 0 && topAt < 0) {
        topAt = w;
        // erst oben, wo das Herz war
        expect(p.y).toBeCloseTo(SPARK_HEART_CENTER[1], 2);
      }
      burstMax = Math.max(burstMax, p.burst);
    }
    expect(topAt).toBeGreaterThan(0);
    expect(burstMax).toBeGreaterThan(0.95);
    expect(starBurstRays(0)).toEqual([]);
    const rays = starBurstRays(1);
    expect(rays).toHaveLength(STAR_BURST_RAYS);
    expect(STAR_BURST_RAYS).toBe(8);
    // gleichmäßig rundum, alle gleich lang, ganz gewachsen
    rays.forEach((r, i) => {
      expect(r.angle).toBeCloseTo((i * Math.PI) / 4);
      expect(r.length).toBeCloseTo(STAR_BURST_LEN);
    });
    expect(starBurstRays(0.3)[0]!.length).toBeLessThan(STAR_BURST_LEN);
  });
  it("Sternstrahlen färben sich reihum in den Farben der Armbänder", () => {
    // zu Beginn alle weiß, am Ende alle eingefärbt
    expect(starBurstRays(0.01).every((r) => r.tint === 0 || r.tint < 0.01)).toBe(true);
    expect(starBurstRays(1).every((r) => r.tint === 1)).toBe(true);
    // nacheinander: ein Strahl ist nie weiter als der vor ihm
    for (let b = 0; b <= 1; b += 0.02) {
      const rays = starBurstRays(b);
      for (let i = 1; i < rays.length; i++) expect(rays[i]!.tint).toBeLessThanOrEqual(rays[i - 1]!.tint);
    }
    // mittendrin: der erste schon farbig, der letzte noch weiß
    const mid = starBurstRays(0.3);
    expect(mid[0]!.tint).toBeGreaterThan(0.9);
    expect(mid.at(-1)!.tint).toBe(0);
    // alle drei Armband-Farben kommen vor, reihum
    expect(new Set(starBurstRays(1).map((r) => r.band))).toEqual(new Set([0, 1, 2]));
    expect(STAR_TINT_BANDS).toBe(3);
    expect(starRayTint(4, 1).band).toBe(1);
  });
  it("Flitter aus dem Stern: lösen sich von den Spitzen, rieseln bis auf die Köpfe, in den Farben der Strahlen", () => {
    expect(starGlitter(0)).toEqual([]);
    expect(starGlitter(STAR_GLITTER_FROM)).toEqual([]);
    const early = starGlitter(STAR_GLITTER_FROM + 0.05);
    const late = starGlitter(1);
    expect(late).toHaveLength(STAR_BURST_RAYS * STAR_GLITTER_PER_RAY);
    expect(early.length).toBeGreaterThan(0);
    expect(early.length).toBeLessThan(late.length);
    // zuerst nah an den Strahlen, zum Schluss tief unten bei den Köpfen (Stern auf Herzhöhe, Köpfe knapp über 0 m)
    for (const g of early) expect(Math.hypot(g.dx, g.dy)).toBeLessThan(STAR_BURST_LEN + 0.2);
    const lowest = Math.min(...late.map((g) => g.dy));
    expect(lowest).toBeLessThan(-STAR_GLITTER_DROP * 0.7);
    expect(SPARK_HEART_CENTER[1] + lowest).toBeLessThan(1.2);
    // alle Armband-Farben dabei, funkeln je Flitter verschieden, ganz am Ende noch sichtbar
    expect(new Set(late.map((g) => g.band))).toEqual(new Set([0, 1, 2]));
    expect(new Set(late.map((g) => g.sparkle.toFixed(2))).size).toBeGreaterThan(10);
    for (const g of late) {
      expect(g.fade).toBeGreaterThan(0.3);
      expect(g.tint).toBeCloseTo(1);
    }
    // gleiche Zeit → gleiches Bild (eingefrorene Demos)
    expect(starGlitter(0.8)).toEqual(starGlitter(0.8));
  });
  it("Glitzer auf den Köpfen: erst, wenn die Flitter unten ankommen, dann bis zum Songende", () => {
    expect(starGlitterHeadsAt(0)).toBe(0);
    expect(starGlitterHeadsAt(STAR_GLITTER_FROM)).toBe(0);
    expect(starGlitterHeadsAt(1)).toBeCloseTo(1);
    // die Flitter sind dann wirklich tief unten (Köpfe ≈ 0,5 m über dem Boden des Grabens, Stern auf Herzhöhe)
    const lowest = (b: number) => Math.min(...starGlitter(b).map((g) => g.dy));
    let first = 0;
    for (let b = 0; b <= 1; b += 0.001) if (!first && starGlitterHeadsAt(b) > 0) first = b;
    expect(SPARK_HEART_CENTER[1] + lowest(first)).toBeLessThan(1.2);
    // landen um die Sternmitte, innerhalb des Umkreises
    for (const g of starGlitter(1)) expect(Math.abs(g.dx)).toBeLessThan(STAR_GLITTER_HEAD_RADIUS);
  });
  it("wer Glitzer abbekommt, schaut kurz zum Stern hoch – ab den ersten Flocken, danach wieder geradeaus", () => {
    let first = 0;
    let top = 0;
    for (let b = 0; b <= 1; b += 0.001) {
      const look = starGlitterLookAt(b);
      expect(look).toBeGreaterThanOrEqual(0);
      expect(look).toBeLessThanOrEqual(1);
      // nicht vor dem Glitzer
      if (look > 0) expect(starGlitterHeadsAt(b)).toBeGreaterThan(0);
      if (look > 0 && !first) first = b;
      if (look > 0.99 && !top) top = b;
    }
    expect(first).toBeGreaterThan(0);
    // rasch oben (man schaut beim ersten Flitter auf), noch während der Stern zerplatzt (Demo endet bei etwa 0,89)
    expect(top).toBeLessThan(0.89);
    expect(starGlitterLookAt(1)).toBe(0);
    // ein deutliches, aber kein übertriebenes Kopf-in-den-Nacken
    expect(STAR_GLITTER_LOOK).toBeGreaterThan(0.25);
    expect(STAR_GLITTER_LOOK).toBeLessThan(0.8);
    // … und eine Hand greift dabei nach oben (Armwinkel fast senkrecht, nicht nach hinten über den Kopf)
    expect(STAR_GLITTER_REACH).toBeGreaterThan(2.4);
    expect(STAR_GLITTER_REACH).toBeLessThan(Math.PI);
  });
  it("wer eine Flocke fängt, zieht die Hand zur Brust – nach dem Hochgreifen, noch bevor der Stern verglüht", () => {
    for (let b = 0; b <= 1; b += 0.001) {
      const c = starGlitterCatchAt(b);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
      // erst, wenn man hochschaut (die Hand oben war)
      if (c > 0) expect(starGlitterLookAt(b)).toBeGreaterThan(0);
    }
    expect(starGlitterCatchAt(STAR_GLITTER_CATCH_FROM)).toBe(0);
    expect(starGlitterCatchAt(STAR_GLITTER_CATCH_FROM + 0.07)).toBeGreaterThan(0.99);
    expect(starGlitterCatchAt(1)).toBe(0);
  });
  it("Stern, Glitzer und die Gesten dazu sind im Demo lange genug zu sehen (nicht nur ein paar ms vor Songende)", () => {
    for (const [fixture, bpm] of [
      [fixtures.neonlicht!, 124],
      [fixtures.funkenflug!, 132],
    ] as const) {
      const c = planChoreography(fixture, bpm);
      let star = 0;
      let look = 0;
      let caught = 0;
      let shown = 0;
      let leaned = 0;
      let snapped = 0;
      for (let t = c.durationMs - 4000; t < c.durationMs; t += 1) {
        const l = laserLeadAt(c, t);
        const burst = l?.collapseMs != null && l.windowMs ? (cupSparkAt(l.collapseMs / l.windowMs)?.burst ?? 0) : 0;
        if (burst > 0) star += 1;
        if (starGlitterLookAt(burst) > 0.5) look += 1;
        if (starGlitterCatchAt(burst) > 0.5) caught += 1;
        if (starGlitterShowAt(burst) > 0.5) shown += 1;
        if (starGlitterLeanAt(burst) > 0.5) leaned += 1;
        if (glitterSnapFlash(starGlitterSnapAt(burst), 0.5) > 0.2) snapped += 1;
      }
      expect(star).toBeGreaterThan(700);
      expect(look).toBeGreaterThan(250);
      expect(caught).toBeGreaterThan(150);
      expect(shown).toBeGreaterThan(80);
      expect(leaned).toBeGreaterThan(80);
      // ein Fotoblitz ist kurz, aber mehr als ein Bild (60 Hz) lang
      expect(snapped).toBeGreaterThan(25);
    }
  });
  it("wer eine Flocke gefangen hat, zeigt sie danach dem Nachbarn (Hand zur Seite)", () => {
    for (let b = 0; b <= 1; b += 0.001) {
      const v = starGlitterShowAt(b);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      // erst, wenn die Hand gefangen hat und noch hochgeschaut wird (gGlit)
      if (v > 0) {
        expect(starGlitterCatchAt(b)).toBeGreaterThan(0.99 * v);
        expect(starGlitterLookAt(b)).toBeGreaterThan(0);
      }
    }
    expect(starGlitterShowAt(STAR_GLITTER_SHOW_FROM)).toBe(0);
    expect(starGlitterShowAt(STAR_GLITTER_SHOW_FROM + 0.07)).toBeGreaterThan(0.99);
    expect(starGlitterShowAt(1)).toBe(0);
  });
  it("wer keine Flocke zeigt, beugt sich kurz danach zur gezeigten Flocke und mit den Händen wieder zurück", () => {
    let first = -1;
    for (let b = 0; b <= 1; b += 0.001) {
      const v = starGlitterLeanAt(b);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      // erst, wenn schon gezeigt wird – nie vorher
      if (v > 0) {
        expect(starGlitterShowAt(b)).toBeGreaterThan(0);
        if (first < 0) first = b;
      }
    }
    expect(first).toBeGreaterThanOrEqual(STAR_GLITTER_SHOW_FROM + STAR_GLITTER_LEAN_LAG - 0.002);
    expect(starGlitterLeanAt(STAR_GLITTER_SHOW_FROM + STAR_GLITTER_LEAN_LAG + 0.07)).toBeGreaterThan(0.99);
    expect(starGlitterLeanAt(1)).toBe(0);
    // sichtbar, aber ohne umzufallen: der Kopf (≈ 0,9 m über der Hüfte) wandert höchstens ≈ 30 cm
    expect(STAR_GLITTER_LEAN * 0.9).toBeGreaterThan(0.15);
    expect(STAR_GLITTER_LEAN * 0.9).toBeLessThan(0.3);
  });
  it("die Vorgebeugten fotografieren die Flocke: jedes Display blitzt einmal, alle zu verschiedenen Zeiten", () => {
    // nur, solange vorgebeugt wird
    for (let b = 0; b <= 1; b += 0.001)
      for (const own of [0, 0.5, 1])
        if (glitterSnapFlash(starGlitterSnapAt(b), own) > 0) expect(starGlitterLeanAt(b)).toBeGreaterThan(0.3);
    for (const own of [0, 0.3, 0.7, 1]) {
      let flashes = 0;
      let on = false;
      let max = 0;
      for (let b = 0; b <= 1; b += 0.0005) {
        const f = glitterSnapFlash(starGlitterSnapAt(b), own);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1);
        if (f > 0.2 && !on) flashes++;
        on = f > 0.2;
        max = Math.max(max, f);
      }
      expect(flashes).toBe(1);
      expect(max).toBeGreaterThan(0.95);
    }
    // verschiedene Personen blitzen zu verschiedenen Zeiten
    const peak = (own: number) => {
      for (let b = 0; b <= 1; b += 0.0005) if (glitterSnapFlash(starGlitterSnapAt(b), own) > 0.95) return b;
      return -1;
    };
    expect(peak(1) - peak(0)).toBeGreaterThan(0.05);
  });
  it("nach dem eigenen Blitz schaut jeder aufs Display, bis das Vorbeugen weich endet", () => {
    for (const own of [0, 0.5, 1]) {
      let prev = 0;
      let max = 0;
      let flashEnd = -1;
      for (let b = 0; b <= 1; b += 0.0005) {
        const snap = starGlitterSnapAt(b);
        const look = glitterSnapLook(snap, own, starGlitterLeanAt(b));
        const flash = glitterSnapFlash(snap, own);
        if (flash > 0) {
          expect(look).toBe(0);
          flashEnd = b;
        }
        if (look > 0) expect(flashEnd).toBeGreaterThan(0);
        // ohne Sprung, auch am Ende des Zerplatzens
        expect(Math.abs(look - prev)).toBeLessThan(0.05);
        prev = look;
        max = Math.max(max, look);
      }
      expect(max).toBeGreaterThan(own < 1 ? 0.3 : 0.05);
      expect(glitterSnapLook(starGlitterSnapAt(0.9999), own, starGlitterLeanAt(0.9999))).toBeLessThan(0.01);
    }
  });
  it("über jeder Person steht ein Strahl: mittig der senkrechte, rechts die folgenden, links die letzten", () => {
    expect(starRayAbove(0)).toBe(0);
    expect(starRayAbove(0.2)).toBe(0);
    expect(starRayAbove(0.6)).toBe(1);
    expect(starRayAbove(-0.6)).toBe(STAR_BURST_RAYS - 1);
    expect(starRayAbove(5)).toBe(2);
    expect(starRayAbove(-5)).toBe(STAR_BURST_RAYS - 2);
  });
  it("geschlossenes Rechteck um die Schrift, mit „!“ nach rechts verlängert", () => {
    const segs = leadFrameSegs(4, 0.8, null);
    expect(segs).toHaveLength(4);
    segs.forEach((s, i) => {
      const next = segs[(i + 1) % segs.length]!;
      expect(next[0]).toBeCloseTo(s[2]);
      expect(next[1]).toBeCloseTo(s[3]);
    });
    const xs = segs.flatMap((s) => [s[0], s[2]]);
    const ys = segs.flatMap((s) => [s[1], s[3]]);
    expect(Math.min(...xs)).toBeCloseTo(-2 - FRAME_PAD_X);
    expect(Math.max(...xs)).toBeCloseTo(2 + FRAME_PAD_X);
    expect(Math.max(...ys)).toBeCloseTo(0.4 + FRAME_PAD_Y);
    expect(Math.min(...ys)).toBeCloseTo(-0.4 - FRAME_PAD_Y);
    // oben links begonnen
    expect(segs[0]!.slice(0, 2)).toEqual([-2 - FRAME_PAD_X, 0.4 + FRAME_PAD_Y]);
    const withBang = leadFrameSegs(4, 0.8, 2.5).flatMap((s) => [s[0], s[2]]);
    expect(Math.max(...withBang)).toBeCloseTo(2.5 + FRAME_PAD_X);
    // halb gezeichnet: die obere Kante ist länger als die Seite, daher noch nicht über die rechte Ecke hinaus
    const half = strokesOf(segs, 0.5);
    expect(half).toHaveLength(2);
    expect(half[1]![3]).toBeCloseTo(-0.4 - FRAME_PAD_Y);
  });
});
