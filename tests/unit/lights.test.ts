import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { PRESETS, stepQuality } from "@/lib/stage/quality";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { SURGE_FLASH_BEATS, withSurgeFlash } from "@/lib/stage/licht-momente";

const plan = planChoreography(neonlicht, 124);
const base: LightInput = { t: 0, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };
const at = (t: number, extra: Partial<LightInput> = {}) => lightsAt(neonlicht, plan, 6, { ...base, t, ...extra });

describe("LightDirector", () => {
  it("Szene folgt dem Abschnitt", () => {
    expect(at(3000).scene).toBe("intro");
    expect(at(20_000).scene).toBe("strophe");
    expect(at(46_000).scene).toBe("refrain");
    expect(at(112_000).scene).toBe("bridge");
    expect(at(180_000).scene).toBe("outro");
  });

  it("Refrain: Köpfe und Laser an (das ganze Rig erst im Finale); Intro: nur die Mitte, keine Laser", () => {
    const chorus = at(46_000);
    const lit = (f: ReturnType<typeof at>) => f.heads.filter((h) => h.intensity > 0).length;
    expect(lit(chorus)).toBeGreaterThanOrEqual(chorus.heads.length * 0.6);
    expect(lit(chorus)).toBeLessThan(chorus.heads.length);
    expect(chorus.lasers.on).toBe(true);
    const finale = at(136_000);
    expect(finale.arc.step).toBe("finale");
    expect(finale.heads.every((h) => h.intensity > 0)).toBe(true);
    const intro = at(3000);
    expect(intro.heads.filter((h) => h.intensity > 0).length).toBeLessThanOrEqual(2);
    expect(intro.lasers.on).toBe(false);
  });

  it("deterministisch und bewegt sich mit der Zeit", () => {
    expect(at(46_000)).toEqual(at(46_000));
    expect(at(46_500).heads[0]!.pan).not.toBeCloseTo(at(46_000).heads[0]!.pan, 3);
  });

  it("Farbwechsel auf Taktanfang", () => {
    const bar = plan.barMs;
    const start = Math.ceil(44_000 / bar) * bar; // Taktanfang im Raster (ohne Mikro ab Songbeginn)
    expect(at(start + 0.1 * bar).heads[0]!.color).toBe(at(start + 0.9 * bar).heads[0]!.color);
    expect(at(start + 1.1 * bar).heads[0]!.color).not.toBe(at(start + 0.9 * bar).heads[0]!.color);
  });

  it("Drop: Strobe nur kurz nach dem Schlag und nur wenn erlaubt", () => {
    const drop = 60_000;
    const onBeat = at(drop + plan.beatMs * 4 + 10, { dropMs: drop, anchorMs: drop, micActive: true, energy: 0.9 });
    expect(onBeat.scene).toBe("drop");
    expect(onBeat.strobe).toBeGreaterThan(0.8);
    expect(at(drop + plan.beatMs * 4.5, { dropMs: drop, anchorMs: drop, micActive: true, energy: 0.9 }).strobe).toBe(0);
    expect(
      at(drop + plan.beatMs * 4 + 10, { dropMs: drop, anchorMs: drop, micActive: true, energy: 0.9, strobeAllowed: false })
        .strobe,
    ).toBe(0);
    // nach zwei Takten vorbei
    expect(at(drop + plan.barMs * 2 + 50, { dropMs: drop, anchorMs: drop }).scene).not.toBe("drop");
    // … und das Lichtbild weiß, wie lange der Drop noch läuft (Schlussakzent im Staub)
    expect(at(drop + plan.barMs, { dropMs: drop, anchorMs: drop }).dropLeftMs).toBeCloseTo(plan.barMs);
    expect(at(drop + plan.barMs * 2 + 50, { dropMs: drop, anchorMs: drop }).dropLeftMs).toBeUndefined();
    expect(at(20_000).dropLeftMs).toBeUndefined();
  });

  it("Bridge in Sängerfarbe; Lichtsignal für externe Lampen gültig", () => {
    const f = at(112_000, { singerColor: "#3ee6ff" });
    expect(f.heads.find((h) => h.intensity > 0)!.color).toBe("#3ee6ff");
    expect(f.signal.brightness).toBeGreaterThan(0);
    expect(f.signal.pulse).toBeGreaterThanOrEqual(0);
    expect(f.signal.pulse).toBeLessThanOrEqual(1);
  });
});

describe("Qualitätsstufen", () => {
  it("mehr Qualität = mehr Effekte; Stufen begrenzt", () => {
    expect(PRESETS.niedrig.heads).toBeLessThan(PRESETS.hoch.heads);
    expect(PRESETS.niedrig.bloom).toBe(false);
    expect(stepQuality("niedrig", -1)).toBe("niedrig");
    expect(stepQuality("mittel", 1)).toBe("hoch");
  });

  it("Live-Bildschirme erst ab mittlerer Qualität (zweite Kamera kostet einen zweiten Render)", () => {
    expect(PRESETS.niedrig.liveScreens).toBeNull();
    expect(PRESETS.mittel.liveScreens!.every).toBeGreaterThan(1);
    expect(PRESETS.hoch.liveScreens!.width).toBeGreaterThan(PRESETS.mittel.liveScreens!.width);
  });
});

describe("Applaus am Songende und Raumlicht (Govee) nach Show-Moment", () => {
  it("während Winken und Verbeugung: Danke-Licht, warm, Lampen im Raum warm-orange und ruhig", async () => {
    const { APPLAUSE_WARM, APPLAUSE_BASE } = await import("@/lib/stage/lights");
    const end = neonlicht.track.durationMs;
    const l = at(end - plan.barMs * 0.5);
    expect(l.scene).toBe("applaus");
    expect(l.heads.every((h) => h.color === APPLAUSE_WARM && h.intensity > 0)).toBe(true);
    expect(l.lasers.on).toBe(false);
    expect(l.signal).toMatchObject({ base: APPLAUSE_BASE, accent: APPLAUSE_WARM, pulse: 0, chase: -1 });
    expect(at(end - 3 * plan.barMs).scene).not.toBe("applaus"); // davor noch das normale Outro
  });

  it("Publikum jubelt beim Abgang, nicht vorher", async () => {
    const { crowdAt, APPLAUSE } = await import("@/lib/stage/crowd");
    const end = neonlicht.track.durationMs;
    expect(crowdAt(plan, end - plan.barMs * 0.3)).toMatchObject({ hands: APPLAUSE.hands, clap: APPLAUSE.clap });
    expect(crowdAt(plan, end - 3 * plan.barMs).clap).toBeLessThan(APPLAUSE.clap);
  });

  it("Ballade mit Feuerzeugen: Lampen glimmen warm und flimmern unregelmäßig", async () => {
    const ballad = { ...plan, crowdStyle: "ballade" as const };
    const t0 = 8000; // Intro nach dem Vorspann: Handy-/Feuerzeug-Meer
    const sig = (t: number) => lightsAt(neonlicht, ballad, 6, { ...base, t }).signal;
    expect(sig(t0).accent).toBe("#ffa040");
    const levels = [0, 400, 900, 1700, 2600].map((d) => sig(t0 + d).pulse);
    expect(new Set(levels.map((v) => v.toFixed(2))).size).toBeGreaterThan(3);
    expect(Math.max(...levels)).toBeLessThanOrEqual(0.5);
  });
});

describe("Wiedereinsatz nach einer leisen Stelle", () => {
  it("Blinder und Moving Heads blitzen einmal voll auf und klingen über anderthalb Schläge ab", () => {
    const lf = at(20_000);
    const beat = plan.beatMs;
    const on = withSurgeFlash(lf, 0, beat);
    expect(on.blinders).toBe(1);
    expect(on.heads.every((h) => h.intensity === 1)).toBe(true);
    expect(on.signal.brightness).toBe(1);
    // Signal für den Jubel der Menge (useCrowdSound)
    expect(on.surge).toBe(1);
    expect(lf.surge).toBeUndefined();
    const mid = withSurgeFlash(lf, 0.5 * beat, beat);
    expect(mid.blinders).toBeGreaterThan(0.3);
    expect(mid.blinders).toBeLessThan(1);
    // abgeklungen bzw. kein Einsatz: unverändert
    expect(withSurgeFlash(lf, SURGE_FLASH_BEATS * beat, beat)).toBe(lf);
    expect(withSurgeFlash(lf, null, beat)).toBe(lf);
    // was schon heller ist, bleibt hell
    expect(withSurgeFlash({ ...lf, blinders: 1 }, beat, beat).blinders).toBe(1);
  });
});
