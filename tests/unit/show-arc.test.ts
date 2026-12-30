import { describe, expect, it } from "vitest";
import { fixtures } from "@/lib/song-context/fixtures";
import { planChoreography } from "@/lib/dance/plan";
import { cameraAt, chorusEntryShotAt, shotAt } from "@/lib/dance/evaluate";
import { lightsAt } from "@/lib/stage/lights";
import { blocksOf, chorusLevel, finaleBlock, showArcAt } from "@/lib/stage/show-arc";
import {
  eisenAt,
  fensterAt,
  FLOAT_HEIGHT,
  PORTAL_BARS,
  SIGNATURES,
  TRUSS_DROP,
  WAVE_BARS,
  floatAt,
  planSignatures,
  signatureAt,
  signatureShotAt,
  trussOffsetAt,
  wallIgnitionAt,
} from "@/lib/stage/signature";
import { planInstrumentalRunway, planStaging, runwayPlanAt } from "@/lib/stage/staging";
import { THEMES } from "@/lib/stage/themes";
import { bandForwardAt, zoneAt } from "@/lib/stage/zones";
import { themeIds } from "@/lib/show/auswahl";
import type { Choreography, Phrase } from "@/lib/dance/typen";

const song = fixtures.neonlicht!;
const base = planChoreography(song, 124);
const staged = (theme: keyof typeof THEMES, phase: "steigerung" | "zugabe" = "steigerung"): Choreography => ({
  ...base,
  staging: planStaging(base, THEMES[theme], phase, undefined),
});
const blocks = blocksOf(base);
const first = (kind: string) => blocks.find((b) => b.section === kind)!;
const mid = (b: { startMs: number; endMs: number }) => (b.startMs + b.endMs) / 2;
const finale = finaleBlock(base)!;
const lightInput = (t: number) => ({ t, anchorMs: null, dropMs: null, energy: 0.5, micActive: false, strobeAllowed: true });

describe("Spannungsbogen", () => {
  it("Abschnitte fassen aufeinanderfolgende Phrasen zusammen; das Finale ist der letzte Refrain", () => {
    expect(blocks.map((b) => b.section)).toEqual(["intro", "verse", "chorus", "verse", "chorus", "bridge", "chorus", "outro"]);
    expect(finale).toBe(blocks[6]);
  });

  it("Intro beginnt dunkel und wird heller, Strophe ruhig, Bridge fast Blackout", () => {
    const intro = first("intro");
    expect(showArcAt(base, 0).step).toBe("auftritt");
    expect(showArcAt(base, 0).level).toBeLessThan(0.35);
    expect(showArcAt(base, intro.endMs - 1).level).toBeGreaterThan(showArcAt(base, 0).level + 0.3);
    expect(showArcAt(base, mid(first("verse")))).toMatchObject({ step: "strophe" });
    expect(showArcAt(base, mid(first("bridge"))).step).toBe("kontrast");
    expect(showArcAt(base, mid(first("bridge"))).level).toBeLessThan(showArcAt(base, mid(first("verse"))).level);
  });

  it("jeder Refrain etwas größer, das Finale am größten", () => {
    const [c1, c2] = blocks.filter((b) => b.section === "chorus");
    const a1 = showArcAt(base, mid(c1!));
    const a2 = showArcAt(base, mid(c2!));
    const af = showArcAt(base, mid(finale));
    expect(a1).toMatchObject({ step: "refrain", chorus: 0, level: chorusLevel(0) });
    expect(a2.level).toBeGreaterThan(a1.level);
    expect(af).toMatchObject({ step: "finale", level: 1 });
  });

  it("Outro klingt vom Finale aus sichtbar ab (stetig fallend), statt abrupt", () => {
    const outro = first("outro");
    const start = showArcAt(base, outro.startMs).level;
    expect(start).toBeCloseTo(1, 1);
    const samples = [0, 0.1, 0.2, 0.4, 0.8].map((k) => showArcAt(base, outro.startMs + k * (outro.endMs - outro.startMs)).level);
    for (let i = 1; i < samples.length; i++) expect(samples[i]!).toBeLessThanOrEqual(samples[i - 1]!);
    // nach acht Takten deutlich gedämpft
    expect(showArcAt(base, outro.startMs + 8 * base.barMs).level).toBeLessThan(0.3);
  });

  it("Licht folgt dem Bogen: Bridge dunkler als Strophe, Finale heller als der erste Refrain", () => {
    const sum = (t: number) => lightsAt(song, base, 8, lightInput(t)).heads.reduce((s, h) => s + h.intensity, 0);
    expect(sum(mid(first("bridge")))).toBeLessThan(sum(mid(first("verse"))));
    expect(sum(mid(finale))).toBeGreaterThan(sum(mid(first("chorus"))));
    expect(lightsAt(song, base, 8, lightInput(mid(finale))).arc.step).toBe("finale");
  });
});

describe("Signature-Momente", () => {
  it("die sieben großen Bühnen haben je ihren Moment, die übrigen keinen", () => {
    expect(Object.keys(SIGNATURES).sort()).toEqual([
      "hinterhof",
      "kathedrale",
      "lagerhalle",
      "stadion",
      "strand",
      "weltraum",
      "zeche",
    ]);
    for (const id of themeIds.filter((x) => !SIGNATURES[x])) expect(planSignatures(base, id)).toEqual([]);
  });

  it("selten: höchstens zwei Momente je Song, zusammen höchstens ein Viertel des Songs", () => {
    for (const id of themeIds) {
      const list = planSignatures(base, id);
      expect(list.length).toBeLessThanOrEqual(2);
      const total = list.reduce((s, x) => s + x.endMs - x.startMs, 0);
      expect(total).toBeLessThan(base.durationMs / 4);
    }
  });

  it("Stadion: Lichtwelle im letzten Refrain nach Kameraflug und Mitsingen, mit Blick in die Ränge", () => {
    const [w] = planSignatures(base, "stadion");
    expect(w).toMatchObject({ kind: "lichtwelle", shot: { preset: "tribuene" } });
    expect(w!.endMs - w!.startMs).toBeCloseTo(WAVE_BARS * base.barMs);
    expect(w!.startMs).toBeGreaterThanOrEqual(base.singAlong!.endMs);
    expect(w!.endMs).toBeLessThanOrEqual(finale.endMs);
    const c = staged("stadion");
    expect(shotAt(c, w!.startMs + base.barMs)).toBe("tribuene");
    expect(zoneAt(c, w!.startMs + base.barMs)).toBe("publikum");
  });

  it("Lagerhalle: Traverse senkt sich, fährt bis zum Blackout hoch, beim Einsatz zündet die LED-Wand", () => {
    const [s] = planSignatures(base, "lagerhalle");
    const f = base.climaxes.find((k) => k.finale)!;
    expect(s).toMatchObject({ kind: "traverse", peakMs: f.atMs, topMs: f.atMs - base.barMs });
    const list = [s!];
    expect(trussOffsetAt(list, s!.startMs - 1, base.barMs)).toBe(0);
    expect(trussOffsetAt(list, s!.startMs + base.barMs, base.barMs)).toBeCloseTo(-TRUSS_DROP);
    expect(trussOffsetAt(list, s!.topMs! - 50, base.barMs)).toBeGreaterThan(-0.1);
    // Wand vor dem Einsatz aus, danach von der Mitte aufgewischt
    const before = signatureAt(list, f.atMs - 10, base.barMs);
    expect(wallIgnitionAt(before, base.beatMs).level).toBe(0);
    const after = signatureAt(list, f.atMs + base.beatMs * 2, base.barMs);
    expect(wallIgnitionAt(after, base.beatMs)).toMatchObject({ wipe: 1 });
    expect(wallIgnitionAt(after, base.beatMs).level).toBeGreaterThan(0.5);
    // Licht: das Rig fährt mit, die Kegel schneiden durch dichten Nebel
    const c = staged("lagerhalle");
    const lf = lightsAt(song, c, 8, lightInput(s!.startMs + base.barMs * 1.5));
    expect(lf.rig).toBeLessThan(0);
    expect(lf.fog).toBe(1);
    expect(shotAt(c, s!.startMs + base.barMs * 1.5)).toBe("aufblick");
  });

  it("Hinterhof: vor dem Einsatz gehen die Fenster aus, danach sind sie der Equalizer – die Kamera kommt nach dem Mitsingen", () => {
    const [s] = planSignatures(base, "hinterhof");
    const at = base.climaxes.find((k) => k.finale)!.atMs;
    expect(s).toMatchObject({ kind: "fensterlicht", peakMs: at, shot: { preset: "aufblick" } });
    expect(s!.shot.startMs).toBeGreaterThanOrEqual(base.singAlong!.endMs);
    const f = (t: number) => fensterAt(signatureAt([s!], t, base.barMs), base.beatMs);
    expect(fensterAt(null, base.beatMs)).toEqual({ dunkel: 0, equalizer: 0 });
    expect(f(s!.startMs + 10).dunkel).toBeLessThan(0.05);
    expect(f(at - base.barMs).dunkel).toBeGreaterThan(0.4);
    expect(f(at - 10)).toEqual({ dunkel: 1, equalizer: 0 });
    expect(f(at + base.beatMs)).toEqual({ dunkel: 0, equalizer: 1 });
    // am Ende gehen die normalen Lichter wieder an
    expect(f(s!.endMs - 20).equalizer).toBeLessThan(0.1);
    expect(shotAt(staged("hinterhof"), s!.shot.startMs + 100)).toBe("aufblick");
  });

  it("Zeche: alles heizt sich auf, die Pfannen kippen im letzten Schlag, das Eisen fließt genau ab dem Einsatz", () => {
    const [s] = planSignatures(base, "zeche");
    const at = base.climaxes.find((k) => k.finale)!.atMs;
    expect(s).toMatchObject({ kind: "abstich", peakMs: at, shot: { preset: "aufblick" } });
    const e = (t: number) => eisenAt(signatureAt([s!], t, base.barMs), base.beatMs);
    expect(eisenAt(null, base.beatMs)).toEqual({ glut: 0, kipp: 0, guss: 0 });
    expect(e(at - base.barMs)).toMatchObject({ kipp: 0, guss: 0 });
    expect(e(at - base.barMs).glut).toBeGreaterThan(0.4);
    expect(e(at - base.beatMs / 2).kipp).toBeCloseTo(0.5, 1);
    expect(e(at - 5).guss).toBe(0);
    expect(e(at + base.beatMs)).toEqual({ glut: 1, kipp: 1, guss: 1 });
    expect(e(s!.endMs - 20).guss).toBeLessThan(0.1);
  });

  it("Strand: Brise über den ganzen letzten Refrain, Panorama erst nach Kameraflug und Mitsingen", () => {
    const [s] = planSignatures(base, "strand");
    expect(s).toMatchObject({ kind: "brise", startMs: finale.startMs, shot: { preset: "panorama" } });
    expect(s!.shot.startMs).toBeGreaterThanOrEqual(base.singAlong!.endMs);
  });

  it("Kathedrale: Buntglas wandert in der Bridge, Lichtstrahlen öffnen sich im letzten Refrain", () => {
    const list = planSignatures(base, "kathedrale");
    expect(list.map((s) => s.kind)).toEqual(["buntglas", "lichtstrahlen"]);
    expect(list[0]!.startMs).toBe(first("bridge").startMs);
    expect(list[1]!.startMs).toBe(finale.startMs);
    // die Buntglas-Kamera endet, bevor der Aufbau zum Finale beginnt
    const c = staged("kathedrale");
    const build = c.staging!.builds.find((b) => b.startMs >= first("bridge").startMs)!;
    expect(c.staging!.signatures![0]!.shot.endMs).toBeLessThanOrEqual(build.startMs);
    expect(shotAt(c, build.startMs + 10)).toBe("aufbau");
  });

  it("Weltraum: Portal beim Einsatz, alle schweben kurz und landen wieder", () => {
    const [s] = planSignatures(base, "weltraum");
    expect(s).toMatchObject({ kind: "portal", peakMs: finale.startMs });
    expect(s!.endMs - s!.peakMs).toBeCloseTo(PORTAL_BARS * base.barMs);
    const at = (t: number) => signatureAt([s!], t, base.barMs);
    expect(floatAt(at(s!.peakMs - 10), 0)).toBe(0);
    const top = floatAt(at((s!.peakMs + s!.endMs) / 2), 0);
    expect(top).toBeGreaterThan(FLOAT_HEIGHT * 0.6);
    expect(floatAt(at(s!.endMs - 5), 0)).toBeLessThan(0.05);
    // mit Song-Gedächtnis: der bekannte Drop zündet das Portal
    const drop = first("verse").startMs + 4 * base.barMs;
    expect(planSignatures({ ...base, knownDrops: [drop] }, "weltraum")[0]!.peakMs).toBe(drop);
  });

  it("Hüllkurve blendet ein und aus; außerhalb nichts", () => {
    const [s] = planSignatures(base, "stadion");
    expect(signatureAt([s!], s!.startMs - 1, base.barMs)).toBeNull();
    expect(signatureAt([s!], s!.startMs + 1, base.barMs)!.level).toBeLessThan(0.05);
    expect(signatureAt([s!], (s!.startMs + s!.endMs) / 2, base.barMs)!.level).toBe(1);
    expect(signatureAt([s!], s!.endMs, base.barMs)).toBeNull();
    expect(signatureShotAt([s!], s!.endMs)).toBeNull();
  });

  it("überschneidet sich nie mit einem anderen großen Moment oder einem zweiten Signature-Moment", () => {
    const busy = (w: { startMs: number; endMs: number }, s: { startMs: number; endMs: number }) =>
      w.startMs < s.endMs && w.endMs > s.startMs;
    for (const id of themeIds) {
      const list = planSignatures(base, id);
      for (let i = 1; i < list.length; i++) expect(list[i]!.startMs).toBeGreaterThanOrEqual(list[i - 1]!.endMs);
    }
    // Gast im letzten Refrain: Lichtstrahlen und Brise entfallen, die Lichtwelle weicht in einen früheren Refrain aus
    const gast = { startMs: finale.startMs, endMs: finale.endMs };
    expect(planSignatures(base, "kathedrale", [gast]).map((s) => s.kind)).toEqual(["buntglas"]);
    expect(planSignatures(base, "strand", [gast])).toEqual([]);
    const [w] = planSignatures(base, "stadion", [gast]);
    expect(w!.kind).toBe("lichtwelle");
    expect(busy(gast, w!)).toBe(false);
    expect(w!.endMs).toBeLessThanOrEqual(finale.startMs);
    // im Plan: ein seltener Moment (hier der Gastauftritt) schließt den Moment aus
    const g = { inMs: finale.startMs - base.barMs, onMs: finale.startMs, offMs: finale.endMs, outMs: finale.endMs + base.barMs };
    const withGast = { ...base, gast: g } as Choreography;
    for (const id of themeIds) {
      const sigs = planStaging(withGast, THEMES[id], "steigerung", undefined).signatures ?? [];
      for (const s of sigs) expect(busy({ startMs: g.inMs, endMs: g.outMs }, s)).toBe(false);
    }
    // ohne andere Momente bleibt alles wie bisher
    expect(planStaging(base, THEMES.kathedrale, "steigerung", undefined).signatures!.length).toBe(2);
  });

  it("ruhige Kamera während eines Moments (kein Wackeln, auch bei voller Energie)", () => {
    const c = staged("stadion");
    const s = c.staging!.signatures![0]!;
    const t = s.startMs + base.barMs;
    const a = cameraAt(c, t);
    const b = cameraAt(c, t + 30);
    expect(Math.abs(a.pos[1] - b.pos[1])).toBeLessThan(0.001);
  });
});

describe("Kamera und Bühne gemeinsam", () => {
  it("Refrain ohne Countdown: erst Totale, beim Einsatz der Sänger, dann das Publikum", () => {
    const [, c2] = blocks.filter((b) => b.section === "chorus");
    const s = c2!.startMs;
    expect(chorusEntryShotAt(base, s - base.barMs)).toBe("totale");
    expect(chorusEntryShotAt(base, s + 10)).toBe("nah");
    expect(chorusEntryShotAt(base, s + 1.5 * base.barMs)).toBe("publikum");
    expect(chorusEntryShotAt(base, s + 3.5 * base.barMs)).toBeNull();
  });

  it("nach einem Countdown (Aufbau, Blackout, Sänger) folgt das Publikum; das Finale behält seinen Kameraflug", () => {
    const c1 = first("chorus");
    expect(shotAt(base, c1.startMs + 10)).toBe("nah");
    expect(shotAt(base, c1.startMs + 1.5 * base.barMs)).toBe("publikum");
    expect(chorusEntryShotAt(base, finale.startMs + 10)).toBeNull();
    expect(chorusEntryShotAt(base, finale.startMs + 1.5 * base.barMs)).toBeNull();
  });

  it("Bridge: ruhige Nahaufnahme statt Kreisfahrt", () => {
    const bridge = first("bridge");
    const fake: Choreography = {
      ...base,
      phrases: base.phrases.map((p): Phrase => (p.section === "bridge" ? { ...p, camera: "kreisfahrt", cut: undefined } : p)),
    };
    expect(shotAt(fake, bridge.startMs + base.barMs)).toBe("nah");
  });
});

describe("Bühnenbereiche", () => {
  it("Auftritt vor der Rückwand, sonst Vorderbühne; Finale: die ganze Bühne", () => {
    // Vorspann beim Opener: das wartende Publikum; danach der Auftritt vor der Rückwand
    const E = base.vorspann?.einsatzMs ?? 0;
    if (E) expect(zoneAt(base, 100)).toBe("publikum");
    expect(zoneAt(base, E + 100)).toBe("rueckwand");
    expect(zoneAt(base, mid(first("verse")))).toBe("vorderbuehne");
    expect(zoneAt(base, finale.startMs + 10)).toBe("alle");
    expect(zoneAt(base, base.singAlong!.startMs + 10)).toBe("publikum");
  });

  it("Laufsteg im Finale (Höhepunkt/Zugabe) ist der Bereich, solange der Lead draußen ist", () => {
    const c = staged("stadion", "zugabe");
    const r = c.staging!.runway!;
    expect(zoneAt(c, (r.outEndMs + r.backStartMs) / 2)).toBe("laufsteg");
  });

  it("im Finale kommen Gitarre und Bass nach vorn, Schlagzeug und Keys bleiben am Instrument", () => {
    const t = finale.startMs + 2 * base.barMs;
    expect(bandForwardAt(base, t, "gitarre")).toBe(1);
    expect(bandForwardAt(base, t, "bass")).toBe(1);
    expect(bandForwardAt(base, t, "schlagzeug")).toBe(0);
    expect(bandForwardAt(base, mid(first("verse")), "gitarre")).toBe(0);
    // weich hinein
    expect(bandForwardAt(base, finale.startMs + base.barMs / 2, "gitarre")).toBeCloseTo(0.5, 1);
  });

  it("Instrumental ohne Band-Solo: der Laufsteg übernimmt (nur auf Bühnen mit Steg)", () => {
    const inst = planChoreography(fixtures.instrumental!, 124);
    // ohne Solo (z. B. ohne Band)
    const noSolo: Choreography = { ...inst, phrases: inst.phrases.map((p) => ({ ...p, solo: undefined })) };
    const r = planInstrumentalRunway(noSolo, "stadion")!;
    const b = blocksOf(noSolo).find((x) => x.section === "instrumental")!;
    expect(r.outStartMs).toBe(b.startMs);
    expect(r.backEndMs).toBeLessThanOrEqual(b.endMs);
    expect(planInstrumentalRunway(noSolo, "jazz")).toBeNull();
    // mit Solo gehört das Instrumental dem Bandpodest
    expect(planInstrumentalRunway(inst, "stadion")).toBeNull();
    const c: Choreography = { ...noSolo, staging: { ...planStaging(noSolo, THEMES.stadion, "steigerung", undefined) } };
    expect(runwayPlanAt(c.staging, (r.outEndMs + r.backStartMs) / 2)).toEqual(r);
    expect(zoneAt(c, (r.outEndMs + r.backStartMs) / 2)).toBe("laufsteg");
    expect(shotAt(c, r.outEndMs + 10)).toBe("bbuehne");
    // beim Durchatmen bleibt der Lead auf der Bühne
    expect(planStaging(noSolo, THEMES.stadion, "durchatmen", undefined).instrumentalRunway).toBeNull();
  });
});
