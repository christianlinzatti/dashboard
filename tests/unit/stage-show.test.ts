import { CUT_BARS, cutBarsFor } from "@/lib/dance/schnitt";
import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import {
  ENTRANCE_BARS,
  FAREWELL_CLIP,
  STAGE_CLIPS,
  WALK_CLIP,
  bowAngleAt,
  cameraAt,
  entranceAt,
  headingAt,
  layersAt,
  positionsAt,
  shotAt,
  WALK_CLIP_METERS,
  WALK_CLIP_SECONDS,
} from "@/lib/dance/evaluate";
import { mixamoIdsIn } from "@/lib/dance/mixamo-loader";
import { mixamoFileById } from "@/lib/dance/mixamo";
import { crowdAt, crowdProfile } from "@/lib/stage/crowd";
import { abendrot } from "@/lib/song-context/fixtures/abendrot";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { fixtures } from "@/lib/song-context/fixtures";
import { sanitizeBrief } from "@/lib/show/brief";
import { EXIT_BARS, exitAt } from "@/lib/dance/zeit";

const c = planChoreography(neonlicht, 124);
const noFocus = { timeline: [], avatarOf: () => undefined };

describe("Auftritt und Abgang", () => {
  // der Auftritt beginnt mit dem Einsatz nach dem Vorspann (Opener, lib/stage/vorspann.ts)
  const E = c.vorspann?.einsatzMs ?? 0;
  it("Gehen ohne Rutschen: der Geh-Clip läuft genau so weit, wie die Figur tatsächlich geht", () => {
    const crew = c.order[1]!;
    const clipAt = (t: number) => layersAt(c, crew, t).find((l) => l.clip === WALK_CLIP)?.time ?? null;
    let checked = 0;
    for (let t = E + 100; t < E + ENTRANCE_BARS * c.barMs - 100; t += 50) {
      const [a, b] = [clipAt(t), clipAt(t + 50)];
      if (a === null || b === null) continue;
      const moved = Math.abs(positionsAt(c, t + 50, noFocus)[crew]![0] - positionsAt(c, t, noFocus)[crew]![0]);
      // Clip-Sekunden → Meter des Clips; muss zum tatsächlich gegangenen Weg passen
      expect(((b - a) / WALK_CLIP_SECONDS) * WALK_CLIP_METERS).toBeCloseTo(moved, 3);
      if (moved > 0.01) checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it("die Crew kommt nacheinander von der Seite, der Lead zuletzt – dann stehen alle am Platz", () => {
    const lead = c.order[0]!;
    const crew = c.order[1]!;
    expect(entranceAt(c, crew, 0)).toBe(0);
    expect(entranceAt(c, crew, E)).toBe(0);
    expect(entranceAt(c, crew, E + c.barMs)).toBeGreaterThan(entranceAt(c, lead, E + c.barMs));
    expect(entranceAt(c, lead, E + ENTRANCE_BARS * c.barMs)).toBe(1);
    const start = positionsAt(c, E + 1, noFocus);
    for (const id of c.order) expect(Math.abs(start[id]![0])).toBeGreaterThan(5); // hinter der Bühne
    const after = positionsAt(c, E + ENTRANCE_BARS * c.barMs + 1, noFocus);
    const planned = c.phrases[0]!.positions;
    for (const id of c.order) expect(after[id]![0]).toBeCloseTo(planned[id]![0], 1);
  });

  it("beim Gehen Gehen-Clip und Blick in Gehrichtung, am Ziel zum Publikum", () => {
    const crew = c.order[1]!;
    expect(layersAt(c, crew, E + c.barMs * 0.5).map((l) => l.clip)).toEqual([WALK_CLIP]);
    const x = c.phrases[0]!.positions[crew]![0];
    expect(Math.abs(headingAt(c, crew, E + c.barMs * 0.5, x))).toBeCloseTo(Math.PI / 2);
    expect(headingAt(c, crew, E + ENTRANCE_BARS * c.barMs + 1, x)).toBe(0);
  });

  it("am Ende: erst gemeinsam winken, dann verbeugen", () => {
    const end = c.durationMs;
    expect(exitAt(c, end - EXIT_BARS * c.barMs - 10)).toBeNull();
    expect(exitAt(c, end - 1.5 * c.barMs)?.phase).toBe("winken");
    expect(layersAt(c, c.order[0]!, end - 1.2 * c.barMs).map((l) => l.clip)).toEqual([FAREWELL_CLIP]);
    expect(exitAt(c, end - 0.5 * c.barMs)?.phase).toBe("verbeugen");
    expect(bowAngleAt(c, end - 0.55 * c.barMs)).toBeGreaterThan(0.6);
    expect(bowAngleAt(c, end - 1.5 * c.barMs)).toBe(0);
  });

  it("Gehen und Winken werden mitgeladen, obwohl sie nicht getanzt werden", () => {
    for (const id of STAGE_CLIPS) {
      expect(mixamoFileById.has(id)).toBe(true);
      expect(mixamoIdsIn(c)).toContain(id);
    }
  });
});

describe("Kamera wie ein Konzertmitschnitt", () => {
  const all = Object.values(fixtures).map((s) => planChoreography(s, s.music.bpmHint ?? 120));
  it("bei hoher Energie Schnitte im 4-Takt-Raster zwischen zwei stehenden Einstellungen", () => {
    // (Mitsing-Moment, Nahaufnahme beim großen Einsatz, Techno-Drop, Zuschauergruppen und DJ-Modus ausgenommen – eigene Tests)
    const withCut = all.flatMap((k) =>
      k.phrases
        .filter((p) => p.cut && p.energy >= 2 && p.cut !== "fan")
        .map((p) => ({
          k: {
            ...k,
            singAlong: null,
            climaxes: [],
            rave: undefined,
            staging: undefined,
            gruppen: undefined,
            karussell: undefined,
          },
          p,
        })),
    );
    expect(withCut.length).toBeGreaterThan(0);
    for (const { k, p } of withCut) {
      expect(p.energy).toBeGreaterThanOrEqual(2);
      expect(p.turn).toBe(false);
      expect(shotAt(k, p.startMs + 10)).toBe(p.camera);
      const bars = cutBarsFor(p, k);
      expect(bars).toBe(!p.solo && ["chorus", "instrumental"].includes(p.section) && p.energy >= 3 ? 2 : CUT_BARS);
      expect(shotAt(k, p.startMs + bars * k.barMs + 10)).toBe(p.cut);
      // harter Schnitt: direkt nach dem Wechsel schon die neue Einstellung
      const t = p.startMs + bars * k.barMs + 5;
      const before = cameraAt(k, t - 10);
      const after = cameraAt(k, t);
      expect(Math.hypot(...after.pos.map((v, i) => v - before.pos[i]!))).toBeGreaterThan(0.3);
    }
  });

  it("aus dem Publikum über die Köpfe (ueberkopf) nur im Refrain/Instrumental", () => {
    const k = planChoreography(instrumental, 132);
    for (const p of k.phrases.filter((p) => p.camera === "ueberkopf")) expect(["chorus", "instrumental"]).toContain(p.section);
  });
});

describe("Publikum nach Stil", () => {
  it("Rock: Moshpit im Refrain; Ballade: Feuerzeuge statt Handys", () => {
    const rock = planChoreography({ ...neonlicht, music: { ...neonlicht.music, genres: ["punk rock"] } }, 124);
    expect(rock.crowdStyle).toBe("rock");
    const chorus = rock.phrases.find((p) => p.section === "chorus")!;
    expect(crowdAt(rock, chorus.startMs + 3 * rock.barMs).mosh).toBe(1);
    expect(crowdAt(rock, 1000).mosh).toBe(0);

    const ballad = planChoreography(abendrot, 84);
    expect(ballad.crowdStyle).toBe("ballade");
    const calm = crowdAt(ballad, 5000);
    expect(calm.phones).toBeGreaterThan(0.5);
    expect(calm.lighter).toBe(1);
    expect(c.crowdStyle).toBeNull(); // Pop: Handys bleiben Handys
  });

  it("die Regie (KI) kann Moshpit und Feuerzeuge anweisen", () => {
    expect(crowdProfile({ section: "verse", energy: 1, crowd: "moshpit" }).mosh).toBe(1);
    expect(crowdProfile({ section: "verse", energy: 1, crowd: "feuerzeuge" }).lighter).toBe(1);
    const brief = {
      stage: "club",
      mood: "mittel",
      genres: [],
      motto: "x",
      sections: [{ kind: "chorus", energy: "hoch", lyrics: "neon", crowd: "moshpit", effects: [] }],
    };
    expect(sanitizeBrief(brief)?.sections[0]?.crowd).toBe("moshpit");
  });
});

describe("Konzertfilm: Eröffnung und Einsätze", () => {
  const all = Object.values(fixtures).map((s) => planChoreography(s, s.music.bpmHint ?? 120));
  it("Songstart: Drohnenflug von hoch hinter dem Publikum auf die erste Einstellung", async () => {
    const { OPENING_BARS } = await import("@/lib/dance/eroeffnungsflug");
    const k = all[0]!;
    const len = Math.min(OPENING_BARS * k.barMs, 8000);
    // beim Opener beginnt der Flug mit dem Einsatz nach dem Vorspann
    const E = k.vorspann?.einsatzMs ?? 0;
    const start = cameraAt(k, E);
    expect(start.pos[1]).toBeGreaterThan(6); // hoch
    expect(start.pos[2]).toBeGreaterThan(18); // hinter der Menge
    const mid = cameraAt(k, E + len / 2);
    expect(mid.pos[2]).toBeLessThan(start.pos[2]);
    // danach ohne Sprung in der normalen Einstellung
    const end = cameraAt(k, E + len + 1);
    const before = cameraAt(k, E + len - 30);
    expect(Math.hypot(...end.pos.map((v, i) => v - before.pos[i]!))).toBeLessThan(0.3);
  });

  it("großer Einsatz mit Countdown: einen Takt nah auf den Sänger, das Finale behält seinen Kameraflug", () => {
    const withBig = all.find((k) => k.climaxes.some((c) => c.countdown && !c.finale));
    expect(withBig).toBeDefined();
    const hit = withBig!.climaxes.find((c) => c.countdown && !c.finale)!;
    expect(shotAt({ ...withBig!, singAlong: null }, hit.atMs + 10)).toBe("nah");
    expect(shotAt({ ...withBig!, singAlong: null }, hit.atMs + withBig!.barMs + 10)).not.toBe("nah");
    const finale = withBig!.climaxes.find((c) => c.finale);
    if (finale) expect(shotAt({ ...withBig!, singAlong: null }, finale.atMs + 10)).not.toBe("nah");
  });
});

describe("Band-Solo im Instrumentalteil", () => {
  it("Rock: erst Gitarre, dann Schlagzeug; Solo-Kamera über die Köpfe; Solist tritt nach vorn und wieder zurück", async () => {
    const { soloAt, SOLO_STEP } = await import("@/lib/stage/musiker/schlagzeug");
    const plans = Object.values(fixtures).map((s) =>
      planChoreography({ ...s, music: { ...s.music, genres: ["rock"] } }, s.music.bpmHint ?? 120),
    );
    const solos = plans.flatMap((k) => k.phrases.filter((p) => p.solo).map((p) => ({ k, p })));
    expect(solos.length).toBeGreaterThan(0);
    for (const { p } of solos) {
      expect(p.section).toBe("instrumental");
      expect(p.energy).toBeGreaterThanOrEqual(2);
      expect(p.camera).toBe("solo");
      expect(p.turn).toBe(false);
    }
    const first = plans.find((k) => k.phrases.some((p) => p.solo))!;
    expect(first.phrases.find((p) => p.solo)!.solo).toBe("gitarre");
    const { k, p } = solos[0]!;
    expect(soloAt(k, p.startMs)!.w).toBe(0);
    expect(soloAt(k, p.startMs + k.beatMs * 2)).toMatchObject({ role: p.solo, w: 1 });
    expect(soloAt(k, p.endMs - 1)!.w).toBeLessThan(0.01);
    expect(SOLO_STEP).toBeGreaterThan(0);
  });

  it("Schlagzeug-Solo: Tele-Nahaufnahme aufs Kit, die über das Solo enger wird", async () => {
    const { DRUM_FOV } = await import("@/lib/dance/evaluate");
    const { drumCymbals } = await import("@/lib/stage/musiker/schlagzeug-teile");
    const plans = Object.values(fixtures).map((s) =>
      planChoreography({ ...s, music: { ...s.music, genres: ["rock"] } }, s.music.bpmHint ?? 120),
    );
    const solos = plans.flatMap((k) => k.phrases.filter((p) => p.solo === "schlagzeug").map((p) => ({ k, p })));
    expect(solos.length).toBeGreaterThan(0);
    const { k, p } = solos[0]!;
    const kit: [number, number] = [0.75, -2.35];
    const drums = drumCymbals(kit);
    const t = p.startMs + 2 * k.beatMs;
    const close = cameraAt(k, t, kit, { drums });
    const wide = cameraAt(k, t, kit);
    expect(close.fov).toBeLessThanOrEqual(DRUM_FOV);
    expect(close.fov).toBeLessThan(wide.fov - 5);
    // Blick auf die Kesselhöhe (Podest + Felle), vor dem Schlagzeuger – nicht auf seinen Kopf
    expect(close.target[1]).toBeLessThan(wide.target[1]);
    expect(close.target[2]).toBeGreaterThan(kit[1]);
    // bleibt weit genug vorn über den Tänzern, zieht zum Ende hin enger
    expect(close.pos[1]).toBeGreaterThan(2);
    expect(close.pos[2]).toBeGreaterThan(kit[1] + 3);
    const lastKitBar = Math.floor((p.endMs - p.startMs) / k.barMs / 2) * 2 - 2;
    expect(cameraAt(k, p.startMs + (lastKitBar + 0.5) * k.barMs, kit, { drums }).fov).toBeLessThan(close.fov);
  });

  it("Schlagzeug-Solo: im Takt geschnitten – Kit, Crash, Kit, Ride", async () => {
    const { CYMBAL_FOV } = await import("@/lib/dance/evaluate");
    const { drumCymbals, KIT, RISER } = await import("@/lib/stage/musiker/schlagzeug-teile");
    const k = Object.values(fixtures)
      .map((s) => planChoreography({ ...s, music: { ...s.music, genres: ["rock"] } }, s.music.bpmHint ?? 120))
      .find((x) => x.phrases.some((q) => q.solo === "schlagzeug"))!;
    const p = k.phrases.find((q) => q.solo === "schlagzeug")!;
    expect(p.endMs - p.startMs).toBeGreaterThanOrEqual(4 * k.barMs);
    const kit: [number, number] = [0.75, -2.35];
    const drums = drumCymbals(kit);
    expect(drums.crash).toEqual([kit[0] + KIT.crash.x, RISER + KIT.crash.y, kit[1] + KIT.crash.z]);
    const at = (bar: number) => cameraAt(k, p.startMs + (bar + 0.5) * k.barMs, kit, { drums });
    expect(at(0).fov).toBeGreaterThan(CYMBAL_FOV + 5);
    expect(at(1)).toMatchObject({ fov: CYMBAL_FOV });
    expect(at(1).target[0]).toBeCloseTo(drums.crash[0], 1);
    expect(at(2).fov).toBeGreaterThan(CYMBAL_FOV + 5);
    expect(at(3).target[0]).toBeCloseTo(drums.ride[0], 1);
    // harter Schnitt: gleich nach dem Taktstrich schon ganz auf dem Becken
    expect(cameraAt(k, p.startMs + k.barMs + 1, kit, { drums }).fov).toBe(CYMBAL_FOV);
    // mit Mikrofon: ein gehörter Crash schneidet sofort aufs Crash (einen Takt lang) und ersetzt den Raster-Crash
    const hit = p.startMs + 2.3 * k.barMs;
    const heard = { ...drums, crashHeardMs: hit };
    const crashOf = (tt: number) => cameraAt(k, tt, kit, { drums: heard });
    expect(crashOf(hit - 10).fov).toBeGreaterThan(CYMBAL_FOV + 5); // Takt 3: Kit
    expect(crashOf(hit + 10)).toMatchObject({ fov: CYMBAL_FOV });
    expect(crashOf(hit + 10).target[0]).toBeCloseTo(drums.crash[0], 1);
    expect(crashOf(hit + k.barMs + 10).target[0]).toBeCloseTo(drums.ride[0], 1); // Ride bleibt im Raster
    // Raster-Crash im nächsten Durchgang (Takt 6) entfällt, solange kürzlich ein Crash zu hören war
    if (p.endMs - p.startMs > 6 * k.barMs) expect(crashOf(p.startMs + 5.5 * k.barMs).fov).toBeGreaterThan(CYMBAL_FOV + 5);
    // Snare-Wirbel (Mikrofon): solange er läuft, ganz nah aufs Snare-Fell – vor allem anderen, auch vor dem Ride
    const roll = { ...drums, snareRollMs: p.startMs + 3.1 * k.barMs, snareHeardMs: p.startMs + 3.4 * k.barMs };
    const rollCam = cameraAt(k, p.startMs + 3.45 * k.barMs, kit, { drums: roll });
    expect(rollCam).toMatchObject({ fov: CYMBAL_FOV });
    expect(rollCam.target[0]).toBeCloseTo(drums.snare[0], 1);
    expect(rollCam.target[1]).toBeCloseTo(drums.snare[1], 1);
    // verklungen: wieder Raster (Takt 4 = Ride)
    const after = roll.snareHeardMs + 500;
    expect(cameraAt(k, after, kit, { drums: roll }).target[0]).toBeCloseTo(drums.ride[0], 1);
    // Wirbel endet auf dem Becken: sofort von der Snare aufs Crash (obwohl der Wirbel noch nachhallt) und zwei Takte dort
    if (p.endMs - p.startMs >= 6 * k.barMs) {
      const { ROLL_CRASH_HOLD_BARS } = await import("@/lib/dance/evaluate");
      const crashAt = roll.snareHeardMs + 100;
      const ended = { ...roll, crashHeardMs: crashAt };
      const endCam = (tt: number) => cameraAt(k, tt, kit, { drums: ended });
      expect(endCam(crashAt - 10).target[0]).toBeCloseTo(drums.snare[0], 1);
      expect(endCam(crashAt + 10)).toMatchObject({ fov: CYMBAL_FOV });
      expect(endCam(crashAt + 10).target[0]).toBeCloseTo(drums.crash[0], 1);
      // länger als ein einzelner gehörter Crash (ein Takt) – das Raster käme dann aufs Kit
      expect(endCam(crashAt + 1.5 * k.barMs).target[0]).toBeCloseTo(drums.crash[0], 1);
      expect(endCam(crashAt + ROLL_CRASH_HOLD_BARS * k.barMs + 10).fov).toBeGreaterThan(CYMBAL_FOV + 5);
    }
  });

  it("ohne Band (kein passendes Genre) kein Solo; Jazz: Keyboard", () => {
    const none = Object.values(fixtures).map((s) =>
      planChoreography(
        { ...s, music: { ...s.music, genres: ["schlager"] }, artists: s.artists.map((a) => ({ ...a, genres: [] })) },
        120,
      ),
    );
    expect(none.every((k) => k.phrases.every((p) => !p.solo))).toBe(true);
    const jazz = Object.values(fixtures).map((s) => planChoreography({ ...s, music: { ...s.music, genres: ["jazz"] } }, 120));
    const roles = new Set(jazz.flatMap((k) => k.phrases.flatMap((p) => (p.solo ? [p.solo] : []))));
    expect([...roles].every((r) => r === "keyboard")).toBe(true);
  });
});
