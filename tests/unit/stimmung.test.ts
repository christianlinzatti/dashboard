import { describe, expect, it } from "vitest";
import type { EveningEntry } from "@/lib/show/evening";
import { summarize, type LogEntry } from "@/lib/show/recap";
import {
  BIG_NIGHT_MIN,
  STIMMUNG_START,
  bigNightEarned,
  cheerGain,
  crowdShare,
  jumpScale,
  stimmungNach,
  stimmungParam,
  stimmungsKurve,
} from "@/lib/show/stimmung";
import { stimmungFor, type PlayedSong } from "@/lib/stage/setlist";

const party: EveningEntry = { mood: "energetisch", finished: true, liked: true };
const skipped: EveningEntry = { mood: "mittel", finished: false };

describe("Stimmungspegel des Publikums", () => {
  it("beginnt beim Startpegel; dort sehen Bühne und Ton aus wie immer", () => {
    expect(stimmungNach([])).toBe(STIMMUNG_START);
    expect(crowdShare(STIMMUNG_START)).toBe(1);
    expect(jumpScale(STIMMUNG_START)).toBe(1);
    expect(cheerGain(STIMMUNG_START)).toBe(1);
    // Demo: nur der aktuelle Song im Gedächtnis – Pegel bleibt beim Start (Referenzbilder unverändert)
    const played = [{ trackKey: "demo-neonlicht", mood: "energetisch" }] as PlayedSong[];
    expect(stimmungFor(played, "demo-neonlicht")).toBe(STIMMUNG_START);
  });

  it("steigt mit Party-Songs und Likes, fällt bei übersprungenen Songs, bleibt in 0..1", () => {
    const up = stimmungsKurve([party, party, party]);
    expect(up).toHaveLength(4);
    expect(up[1]!).toBeGreaterThan(up[0]!);
    expect(up[3]!).toBeGreaterThan(up[1]!);
    const down = stimmungsKurve(Array(8).fill(skipped));
    expect(down.at(-1)!).toBeLessThan(BIG_NIGHT_MIN);
    for (const v of [...stimmungsKurve(Array(30).fill(party)), ...stimmungsKurve(Array(30).fill(skipped))]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("kehrt nach einem Tief mit guten Songs zurück (Rückkehr zur Mitte)", () => {
    const tief = Array<EveningEntry>(6).fill(skipped);
    const erholt = stimmungNach([...tief, party, party]);
    expect(erholt).toBeGreaterThan(stimmungNach(tief) + 0.2);
  });

  it("schlechte Stimmung: weniger Leute, weniger Springen, leiser; gute: mehr", () => {
    expect(crowdShare(0)).toBeCloseTo(0.55);
    expect(crowdShare(0.2)).toBeLessThan(1);
    expect(jumpScale(0)).toBeCloseTo(0.6);
    expect(jumpScale(1)).toBeCloseTo(1.35);
    expect(cheerGain(0.2)).toBeLessThan(1);
    expect(cheerGain(1)).toBeCloseTo(1.3);
  });

  it("großes Programm nur auf Höhepunkt/Zugabe und nur mit genug Stimmung", () => {
    expect(bigNightEarned("hoehepunkt", STIMMUNG_START)).toBe(true);
    expect(bigNightEarned("zugabe", BIG_NIGHT_MIN)).toBe(true);
    expect(bigNightEarned("hoehepunkt", 0.3)).toBe(false);
    expect(bigNightEarned("steigerung", 1)).toBe(false);
  });

  it("Demo-Adresse ?stimmung= begrenzt auf 0..1", () => {
    expect(stimmungParam("0.2")).toBe(0.2);
    expect(stimmungParam("3")).toBe(1);
    expect(stimmungParam("-1")).toBe(0);
    expect(stimmungParam("")).toBeUndefined();
    expect(stimmungParam("abc")).toBeUndefined();
    expect(stimmungParam(undefined)).toBeUndefined();
  });

  it("Rückblick: Kurve aus den Einträgen des Abends, ältere Einträge ohne Pegel fallen heraus", () => {
    const at = Date.UTC(2026, 10, 20, 20, 0);
    const log: LogEntry[] = [0, 1, 2, 3].map((i) => ({
      trackKey: `s${i}`,
      title: `S${i}`,
      artist: "A",
      durationMs: 240_000,
      at: at + i * 240_000,
      ...(i > 0 ? { stimmung: 0.5 + i / 10 } : {}),
    }));
    expect(summarize(log, at + 1_000_000)!.stimmung).toEqual([0.6, 0.7, 0.8]);
  });
});
