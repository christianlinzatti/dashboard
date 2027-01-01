import { describe, expect, it } from "vitest";
import { fixtures } from "@/lib/song-context/fixtures";
import { planChoreography } from "@/lib/dance/plan";
import { lightsAt } from "@/lib/stage/lights";
import {
  beatSicherheit,
  RUHE_TANZ,
  ruheAus,
  ruheNach,
  ruhigerTanz,
  RUHE_TAU_S,
  SICHERHEIT_GESCHAETZT,
} from "@/lib/stage/zurueckhaltung";
import { BEKANNT_LABEL, BEKANNT_PLAYS, bekanntFor, forcedBekannt } from "@/lib/show/bekannt";

const song = fixtures.neonlicht!;
const c = planChoreography(song, 124);
const input = (t: number, ruhe?: number) => ({
  t,
  anchorMs: 0,
  dropMs: null,
  energy: 0.8,
  micActive: true,
  strobeAllowed: true,
  ...(ruhe !== undefined && { ruhe }),
});

describe("Zurückhaltung bei unsicherem Schlag", () => {
  it("Sicherheit: bekanntes Tempo ohne Mikrofon sicher, geschätztes unsicher; mit Mikrofon nach Einrasten und Tracker", () => {
    expect(
      beatSicherheit({
        horcht: false,
        micActive: false,
        tempoLocked: false,
        gridAnchorMs: null,
        bpmConfidence: 0,
        tempoKnown: true,
      }),
    ).toBe(1);
    expect(
      beatSicherheit({
        horcht: false,
        micActive: false,
        tempoLocked: false,
        gridAnchorMs: null,
        bpmConfidence: 0,
        tempoKnown: false,
      }),
    ).toBe(SICHERHEIT_GESCHAETZT);
    const sicher = beatSicherheit({
      horcht: false,
      micActive: true,
      tempoLocked: true,
      gridAnchorMs: null,
      bpmConfidence: 0.6,
      tempoKnown: true,
    });
    const wackelig = beatSicherheit({
      horcht: false,
      micActive: true,
      tempoLocked: true,
      gridAnchorMs: null,
      bpmConfidence: 0.1,
      tempoKnown: true,
    });
    const suchend = beatSicherheit({
      horcht: false,
      micActive: true,
      tempoLocked: false,
      gridAnchorMs: null,
      bpmConfidence: 0.1,
      tempoKnown: false,
    });
    // neuer Song: solange das Mikrofon noch horcht, gilt, was ohne Mikrofon gälte
    for (const tempoKnown of [true, false]) {
      const w = { tempoLocked: false, gridAnchorMs: null, bpmConfidence: 0, tempoKnown };
      expect(beatSicherheit({ ...w, micActive: true, horcht: true })).toBe(
        beatSicherheit({ ...w, micActive: false, horcht: false }),
      );
    }
    // der Schlag ist schon zu hören, das Tempo noch nicht selbst gemessen: gilt wie eingerastet
    const gehoert = { horcht: false, micActive: true, tempoLocked: false, gridAnchorMs: 4000, tempoKnown: true };
    expect(beatSicherheit({ ...gehoert, bpmConfidence: 0.6 })).toBe(1);
    expect(sicher).toBe(1);
    expect(wackelig).toBeLessThan(sicher);
    expect(suchend).toBeLessThan(wackelig);
  });

  it("Ruhe: volle Show bei sicherem Schlag, wächst mit der Unsicherheit, geglättet", () => {
    expect(ruheAus(1)).toBe(0);
    expect(ruheAus(0.9)).toBe(0);
    expect(ruheAus(SICHERHEIT_GESCHAETZT)).toBeGreaterThan(0.4);
    expect(ruheAus(0.1)).toBe(1);
    // kein Sprung: nach einem Bild nur ein kleiner Schritt, nach der Zeitkonstante ganz dort
    expect(ruheNach(0, 1, 1 / 60)).toBeLessThan(0.05);
    expect(ruheNach(0, 1, RUHE_TAU_S)).toBe(1);
  });

  it("Licht: kein Stroboskop, flacherer Puls, ruhigere Köpfe – ohne Ruhe alles wie bisher", () => {
    const drop = c.climaxes.find((k) => k.finale)!.atMs;
    // ein Strobe-Blitz direkt nach dem Einsatz
    const hit = drop + 5;
    const voll = lightsAt(song, c, 8, input(hit));
    expect(lightsAt(song, c, 8, input(hit, 0))).toEqual(voll);
    expect(voll.strobe).toBeGreaterThan(0);
    expect(lightsAt(song, c, 8, input(hit, 0.6)).strobe).toBe(0);
    // im Refrain: Helligkeit schwankt über einen Schlag weniger
    const chorus = c.phrases.find((p) => p.section === "chorus")!;
    const swing = (ruhe: number) => {
      const xs = Array.from({ length: 8 }, (_, i) =>
        lightsAt(song, c, 8, input(chorus.startMs + 4 * c.barMs + (i * c.beatMs) / 8, ruhe)).heads.reduce(
          (s, h) => s + h.intensity,
          0,
        ),
      );
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(swing(1)).toBeLessThan(swing(0) * 0.5);
  });

  it("Tanz: anteilig in die Ruhehaltung, Gewichte bleiben bei 1", () => {
    const idle = { clip: "Idle", time: 1, weight: 1 };
    const layers = [
      { clip: "A", time: 0, weight: 0.4 },
      { clip: "B", time: 0, weight: 0.6 },
    ];
    expect(ruhigerTanz(layers, 0, idle)).toBe(layers);
    const out = ruhigerTanz(layers, 1, idle);
    expect(out.reduce((s, l) => s + l.weight, 0)).toBeCloseTo(1);
    expect(out.find((l) => l.clip === "Idle")!.weight).toBeCloseTo(RUHE_TANZ);
    // ruht die Figur schon: keine zweite Ebene mit demselben Clip
    const resting = ruhigerTanz([{ clip: "Idle", time: 0, weight: 1 }], 1, idle);
    expect(resting).toHaveLength(1);
    expect(resting[0]!.weight).toBeCloseTo(1);
  });
});

describe("Mitsing-Ansicht für bekannte Songs", () => {
  it("Fan-Liebling laut Live-Wissen oder sehr oft gehört; Demos bleiben unverändert", () => {
    for (const f of Object.values(fixtures)) expect(bekanntFor(f!)).toBeNull();
    expect(bekanntFor({ ...song, user: { ...song.user!, trackPlays: BEKANNT_PLAYS } })).toBe("oft");
    const lead = song.artists[0]!.spotifyId;
    const songs = Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [`song ${i}`, { n: 2, last: 0, position: 1 }]),
    ) as Record<string, { n: number; last: number; position: number }>;
    const stats = { shows: 10, songs: { ...songs, neonlicht: { n: 10, last: 0, position: 3 } } };
    const withStats = { ...song, setlists: { [lead]: { stats } } } as unknown as typeof song;
    expect(bekanntFor(withStats)).toBe("liebling");
  });

  it("zum Ansehen erzwingen; Hinweise außerhalb des Refrains", () => {
    expect(forcedBekannt("?bekannt=oft")).toBe("oft");
    expect(forcedBekannt("?live=liebling")).toBe("liebling");
    expect(forcedBekannt("?live=raritaet")).toBeNull();
    expect(forcedBekannt("")).toBeNull();
    expect(BEKANNT_LABEL.liebling).toMatch(/singen mit/);
  });
});
