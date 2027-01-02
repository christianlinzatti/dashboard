import { afterEach, describe, expect, it, vi } from "vitest";
import { KickStille, STILLE_AB, STILLE_MAX } from "@/lib/audio/kick-stille";
import { FFT, MicAnalyse, type MicKontext } from "@/lib/audio/mic";
import { layersAt, shotAt } from "@/lib/dance/evaluate";
import { countdownAt, countdownStarts, pauseAt } from "@/lib/dance/pauses";
import { planChoreography } from "@/lib/dance/plan";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import type { Choreography } from "@/lib/dance/typen";
import { demoAnders } from "@/lib/song-context/demo-song";
import { fixtures } from "@/lib/song-context/fixtures";
import { boxenRuckAt } from "@/lib/stage/boxenwand";
import { crowdAt } from "@/lib/stage/crowd";
import { hoereDynamik, volleDynamik } from "@/lib/stage/dynamik";
import { planEffects } from "@/lib/stage/effects";
import { lightsAt } from "@/lib/stage/lights";
import { raveAt } from "@/lib/stage/rave";
import {
  effekteInStille,
  forcedStille,
  hatStille,
  pausenOf,
  pultHell,
  pultInStille,
  STAMPF_BEATS,
  STAMPF_CLIP,
  stampfAt,
  STILLE_REST,
  stilleText,
  withStille,
} from "@/lib/stage/stille";

/** Bilder wie im Browser: alle 10 ms, oder 30 je Sekunde, jedes hält die Abfrage 18–26 ms auf */
const ART = {
  glatt: () => 0.01,
  buehne: (t: number, i: number) => ((t + 0.01) % (1 / 30) < 0.02 ? 0.018 + 0.008 * ((i * 0.618) % 1) : 0.01),
};
/** Bass einer Bassdrum: schneller Anstieg, klingt ab */
const bass = (t: number, schlaege: readonly number[], boden = 0.05) =>
  boden + schlaege.reduce((s, k) => s + (t >= k && t < k + 0.3 ? Math.min(1, (t - k) / 0.02) * Math.exp(-(t - k) / 0.09) : 0), 0);

function hoere(schlaege: readonly number[], bis: number, beatS: number, art: keyof typeof ART = "glatt", laut = 1, boden = 0.05) {
  const ohr = new KickStille();
  const out: { t: number; was: "start" | "end" | "cancel"; start?: number }[] = [];
  for (let t = 0, i = 0; t < bis; t += ART[art](t, i++)) {
    const e = ohr.push(laut * bass(t, schlaege, boden), t, beatS);
    if (e.start !== undefined) out.push({ t, was: "start", start: e.start });
    if (e.end) out.push({ t, was: "end", start: e.end.start });
    if (e.cancel) out.push({ t, was: "cancel" });
  }
  return out;
}
/** gerade Bassdrum, in der von Schlag `ab` an `n` Schläge fehlen */
const mitLuecke = (beatS: number, ab: number, n: number, gesamt = 80) =>
  Array.from({ length: gesamt }, (_, i) => i).flatMap((i) => (i >= ab && i < ab + n ? [] : [1 + i * beatS]));

describe("Die Bassdrum reißt ab (lib/audio/kick-stille.ts)", () => {
  const faelle = (["glatt", "buehne"] as const).flatMap((art) =>
    [145, 160, 185].flatMap((bpm) => [4, 8].map((n) => ({ art, bpm, n }))),
  );
  it.each(faelle)("$n Schläge Pause bei $bpm BPM, Bilder $art", ({ art, bpm, n }) => {
    const b = 60 / bpm;
    const [start, ende, ...rest] = hoere(mitLuecke(b, 40, n), 1 + 70 * b, b, art);
    expect(rest).toEqual([]);
    // gemeldet, sobald zwei Schläge fehlen, datiert auf den ersten fehlenden
    expect(start!.was).toBe("start");
    expect(Math.abs(start!.start! - (1 + 40 * b))).toBeLessThan(0.05);
    expect(start!.t - (1 + 39 * b)).toBeLessThan(STILLE_AB * b + 0.06);
    // zu Ende mit dem ersten Kick
    expect(ende!.was).toBe("end");
    expect(ende!.start).toBe(start!.start);
    expect(ende!.t - (1 + (40 + n) * b)).toBeGreaterThanOrEqual(0);
    expect(ende!.t - (1 + (40 + n) * b)).toBeLessThan(0.07);
  });

  it("leise Anlage und lauter Bassteppich ändern nichts", () => {
    for (const [laut, boden] of [
      [0.001, 0.05],
      [1, 0.6],
    ] as const)
      expect(hoere(mitLuecke(0.375, 40, 8), 26, 0.375, "buehne", laut, boden).map((e) => e.was)).toEqual(["start", "end"]);
  });

  it("nicht bei einem ausgelassenen Schlag, nicht ohne gerade Bassdrum davor, nicht bei einer durchgehenden", () => {
    const b = 0.375;
    expect(hoere(mitLuecke(b, 40, 1), 28, b)).toEqual([]);
    expect(hoere(mitLuecke(b, 10, 8, 20), 9, b)).toEqual([]);
    expect(hoere(mitLuecke(b, 99, 0), 28, b, "buehne")).toEqual([]);
    // Hip-Hop: Bassdrum auf 1, 2+ und 4
    const beat = Array.from({ length: 24 }, (_, i) => [0, 1.5, 3].map((x) => 1 + (4 * i + x) * b)).flat();
    expect(
      hoere(
        beat.filter((k) => k < 20 || k > 23),
        30,
        b,
      ),
    ).toEqual([]);
  });

  it("länger als zwei Takte ist es ein Breakdown: aufgehoben, ohne Ende", () => {
    const b = 0.375;
    const [start, schluss, ...rest] = hoere(mitLuecke(b, 30, 32), 1 + 70 * b, b);
    expect([start!.was, schluss!.was, rest.length]).toEqual(["start", "cancel", 0]);
    expect(schluss!.t - (1 + 29 * b)).toBeCloseTo(STILLE_MAX * b, 1);
  });
});

describe("Das Mikrofon hört sie nur im harten Techno (lib/audio/mic.ts)", () => {
  const RATE = 48_000;
  const B = 0.375;
  /** Spektrum: Bassdrum in den Tiefen, darüber Musik oder Stimme mit diesem Pegel */
  const spektrum = (t: number, schlaege: readonly number[], stimme: number) =>
    Float32Array.from({ length: FFT / 2 }, (_, i) => {
      const hz = (i * RATE) / FFT;
      if (hz < 150) return -20 + 20 * Math.log10(bass(t, schlaege, 0.01));
      return hz > 250 && hz < 4000 ? stimme : -90;
    });
  /** `darin`: Pegel über dem Bass, solange die Bassdrum fehlt */
  const melde = (kontext: Partial<MicKontext>, darin: number) => {
    const a = new MicAnalyse(RATE);
    const out: string[] = [];
    const schlaege = mitLuecke(B, 24, 8, 40);
    for (let t = 0; t < 14.5; t += 0.02) {
      const { pause } = a.push(spektrum(t, schlaege, t > 1 + 24 * B - 0.05 && t < 1 + 32 * B ? darin : -45), t, 0.02, {
        gesang: null,
        beatS: B,
        bpm: 160,
        ...kontext,
      });
      if (pause.start !== undefined) out.push(pause.kick ? "kick fehlt" : "leise");
      if (pause.end) out.push("zurück");
      if (pause.cancel) out.push("doch nicht");
    }
    return out;
  };

  it("auch wenn dabei eine Stimme allein weiterläuft", () => {
    expect(melde({ hart: true }, -45)).toEqual(["kick fehlt", "zurück"]);
    expect(melde({ hart: false }, -45)).toEqual([]);
  });

  it("ohne bekanntes Tempo gilt wie bei jeder anderen Musik die Lautstärke", () => {
    expect(melde({ hart: true, bpm: null }, -90)).toEqual(melde({ hart: false }, -90));
    expect(melde({ hart: false }, -90)[0]).toBe("leise");
  });
});

const song = (bpm: number) => demoAnders(fixtures.neonlicht!, { remix: "Hardtekk", bpm });
const mitSuche = (search: string, f: () => Choreography) => {
  vi.stubGlobal("location", { search });
  try {
    return f();
  } finally {
    vi.unstubAllGlobals();
  }
};
afterEach(() => vi.unstubAllGlobals());
const c = mitSuche("?stille=1", () => planChoreography(song(160), 160));
const ohne = planChoreography(song(160), 160);
const pause = c.knownPauses![0]!;
const mitte = (pause.startMs + pause.endMs) / 2;
const licht = (t: number) =>
  lightsAt(song(160), c, 8, { t, anchorMs: null, dropMs: null, energy: 1, micActive: false, strobeAllowed: true });

describe("Stille vor dem Kick (lib/stage/stille.ts)", () => {
  it("nur bei hartem Techno; bekannte Breaks heißen dort „still“", () => {
    const memory = { v: 1, plays: 1, drops: [], pauses: [{ ms: 50_000, len: 3000, seen: 1 }] } as never;
    expect(hatStille(song(160))).toBe(true);
    expect(hatStille(fixtures.instrumental!)).toBe(false);
    expect(pausenOf({ ...song(160), memory })).toEqual([{ startMs: 50_000, endMs: 53_000, still: true }]);
    expect(pausenOf({ ...fixtures.neonlicht!, memory })).toEqual([{ startMs: 50_000, endMs: 53_000 }]);
    expect(planChoreography({ ...song(160), memory }, 160)).toMatchObject({ stille: true, knownPauses: [{ still: true }] });
    expect(planChoreography(fixtures.neonlicht!, 128).stille).toBeUndefined();
    expect([forcedStille("?stille=1"), forcedStille("?demo=neonlicht")]).toEqual([true, false]);
    // die Demo selbst bleibt, wie sie ist
    expect(ohne.knownPauses).toEqual([]);
    expect({ ...c, knownPauses: [] }).toEqual(ohne);
  });

  it("niemand zählt herunter", () => {
    const b = c.beatMs;
    expect(pause.endMs - pause.startMs).toBeGreaterThanOrEqual(4 * b);
    expect(countdownAt(c.knownPauses, pause.endMs - b, b)).toBeNull();
    expect(countdownStarts(c.knownPauses, b)).toEqual([]);
    expect(countdownAt([{ startMs: pause.startMs, endMs: pause.endMs }], pause.endMs - b, b)).not.toBeNull();
  });

  it("alles dunkel außer dem Pult: Strahler, Wand, Lampen, Laser und Lichttunnel aus, der Verfolger dort und heller", () => {
    const vorher = licht(mitte);
    const lf = withStille(vorher, c, mitte, 1);
    expect(Math.max(...lf.heads.map((h) => h.intensity))).toBeLessThanOrEqual(STILLE_REST * 1.5);
    expect(lf.wall.level).toBeCloseTo(STILLE_REST * vorher.wall.level, 5);
    expect([lf.strobe, lf.lasers.on, lf.signal.pulse, lf.backlight]).toEqual([0, false, 0, 1]);
    expect(lf.blackout).toBeGreaterThan(0.9);
    // … das Pult selbst verschwindet nicht unter der Abdunklung
    expect(lf.schleier).toBeLessThan(0.4);
    expect(raveAt(ohne, mitte)).not.toBeNull();
    expect(raveAt(c, mitte)).toBeNull();
    const band = { members: [{ role: "dj", position: [0, -2.25] as [number, number] }] };
    expect(pultInStille(c, 1, band)).toEqual([0, -2.25]);
    expect(pultInStille(c, 0, band)).toBeUndefined();
    expect(pultHell(c, 1)).toBeGreaterThan(2);
    // andere Musik: nichts davon
    const rock = { ...c, stille: undefined };
    expect(withStille(vorher, rock, mitte, 1)).toBe(vorher);
    expect([pultInStille(rock, 1, band), pultHell(rock, 1)]).toEqual([undefined, 1]);
  });

  it("die Menge steht ohne Armbänder und Handys da, zum ersten Kick springen alle", () => {
    const menge = (t: number) =>
      crowdAt(c, t, { energy: 1, micActive: false, dropMs: null, pause: pauseAt(c.knownPauses, null, t, c.beatMs) } as never);
    expect(menge(mitte)).toMatchObject({ jump: 0, bands: 0, phones: 0 });
    for (const beats of [0.5, 3, 6]) {
      const f = menge(pause.endMs + beats * c.beatMs);
      expect(f.jump, `${beats}`).toBeGreaterThan(0.95);
      expect(f.hands, `${beats}`).toBeGreaterThan(0.75);
    }
  });

  it("die Crew stampft zwei Takte lang dasselbe, auf den ersten Kick genau ab Schlag null", () => {
    expect(mixamoIdsIn(c)).toContain(STAMPF_CLIP);
    expect(mixamoIdsIn(planChoreography(fixtures.neonlicht!, 128))).not.toContain(STAMPF_CLIP);
    const bei = (beats: number) =>
      c.order.map((id) => layersAt(c, id, pause.endMs + beats * c.beatMs).find((l) => l.clip === STAMPF_CLIP));
    for (const l of bei(2)) {
      expect(l!.weight).toBe(1);
      // zwei Schläge im Clip (120 BPM)
      expect(l!.time).toBeCloseTo(1, 1);
    }
    expect(stampfAt(c, pause.endMs)).toBe(0.5);
    expect(stampfAt(c, pause.endMs + STAMPF_BEATS * c.beatMs)).toBe(0);
    expect(stampfAt(c, mitte)).toBe(0);
  });

  it("Kamera: aufs Pult, dann in die Menge, die bebt; danach wie geplant", () => {
    expect(shotAt(c, mitte)).toBe("pult");
    expect(shotAt(c, pause.endMs + 10)).toBe("tunnel");
    const nach = pause.endMs + STAMPF_BEATS * c.beatMs + 10;
    expect(shotAt(c, nach)).toBe(shotAt(ohne, nach));
    const phrase = c.phrases.find((p) => pause.startMs >= p.startMs && pause.startMs < p.endMs)!.startMs;
    const cam = { pos: [0, 2, 10], target: [0, 1, 0] } as Parameters<typeof boxenRuckAt>[3];
    expect([1, 2, 3].map((i) => boxenRuckAt(c, pause.endMs + i * c.beatMs + 1, phrase, cam) < 0)).toEqual([true, true, true]);
    expect(boxenRuckAt(ohne, pause.endMs + c.beatMs + 1, phrase, cam)).toBe(0);
  });

  it("ein einziger Blitz auf den ersten Kick, eine Sekunde lang sonst keiner", () => {
    const hell = (t: number) => {
      // … auch wenn das Licht des Songs gerade im Stroboskop steckt
      const lf = withStille(
        { ...licht(t), strobe: t % 200 < 100 ? 1 : 0 },
        c,
        t,
        pauseAt(c.knownPauses, null, t, c.beatMs)?.hold ?? 0,
      );
      return Math.max(lf.strobe, lf.blinders);
    };
    let blitze = 0;
    let vorher = hell(pause.endMs - 10);
    expect(vorher).toBeLessThan(0.05);
    for (let t = pause.endMs; t < pause.endMs + 1000; t += 10) {
      if (hell(t) - vorher > 0.1) blitze++;
      vorher = hell(t);
    }
    expect(blitze).toBe(1);
  });

  it("nichts zündet in die Stille hinein, mit dem Kick kommt CO2 statt Konfetti", () => {
    const cues = [pause.startMs - 500, mitte - 100, pause.endMs].map((startMs) => ({ startMs }));
    expect(effekteInStille(c, cues, mitte)).toEqual([{ startMs: pause.startMs - 500 }]);
    expect(effekteInStille(c, cues, pause.endMs + 1)).toBe(cues);
    const am = planEffects(c, { effects: ["konfetti", "co2"] } as never, {}).filter(
      (q) => Math.abs(q.startMs - pause.endMs) < 50,
    );
    expect(am.map((q) => q.kind)).toEqual(["co2"]);
  });

  it("gerade erst gehört: dasselbe Bild, das Stampfen ab dem gehörten Kick; ein Breakdown stampft nicht los", () => {
    const live = { ...planChoreography(song(160), 160) };
    const t = 60_000;
    const hoer = (pauseStartMs: number | null, pauseEndMs: number | null, bei: number, d = volleDynamik("solo")) => {
      hoereDynamik(live, d, ["dj", "gitarre"], false, bei, { pauseStartMs, pauseEndMs });
      return [stilleText(live, bei), live.gehoert?.solo?.role ?? ""];
    };
    expect(hoer(t, null, t + 500)).toEqual(["still", ""]);
    expect(hoer(null, t + 1500, t + 1600, null)).toEqual(["alle stampfen", ""]);
    expect(stampfAt(live, t + 1500 + 2 * live.beatMs)).toBe(1);
    expect(hoer(null, null, t + 1600, null)).toEqual(["", ""]);
    const rock = planChoreography(fixtures.neonlicht!, 128);
    hoereDynamik(rock, null, ["dj"], false, t + 500, { pauseStartMs: t, pauseEndMs: null });
    expect([stilleText(rock, t + 500), rock.gehoert]).toEqual(["", undefined]);
  });
});
