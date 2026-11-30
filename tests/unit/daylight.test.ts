import { describe, expect, it } from "vitest";
import { dayPhaseAt, SKY_BY_PHASE, sunTimesUtc } from "@/lib/stage/daylight";

const at = (month: number, hour: number, minute = 0) => new Date(2026, month - 1, 15, hour, minute);

describe("Tageszeit der Freiluftbühnen", () => {
  it("Winter: um 16 Uhr Sonnenuntergang, um 17 Uhr blaue Stunde, ab 18 Uhr Nacht", () => {
    expect(dayPhaseAt(at(12, 13))).toBe("tag");
    expect(dayPhaseAt(at(12, 16))).toBe("abend");
    expect(dayPhaseAt(at(12, 17))).toBe("daemmerung");
    expect(dayPhaseAt(at(12, 18))).toBe("nacht");
    expect(dayPhaseAt(at(12, 23, 30))).toBe("nacht");
  });

  it("Sommer: um 20 Uhr goldene Stunde, um 21:30 Dämmerung, ab 22:15 Nacht; früh morgens Dämmerung", () => {
    expect(dayPhaseAt(at(6, 19))).toBe("tag");
    expect(dayPhaseAt(at(6, 20, 30))).toBe("abend");
    expect(dayPhaseAt(at(6, 21, 30))).toBe("daemmerung");
    expect(dayPhaseAt(at(6, 22, 15))).toBe("nacht");
    expect(dayPhaseAt(at(6, 4, 30))).toBe("daemmerung");
    expect(dayPhaseAt(at(6, 2))).toBe("nacht");
  });

  it("Himmel: Tag ohne Sterne, Nacht mit Mond und vielen Sternen", () => {
    expect(SKY_BY_PHASE.tag.stars).toBe(0);
    expect(SKY_BY_PHASE.nacht.sun).toBe("mond");
    expect(SKY_BY_PHASE.nacht.stars).toBeGreaterThan(SKY_BY_PHASE.abend.stars);
  });
});

describe("Sonnenzeiten am Heimatort", () => {
  const wien = { lat: 48.21, lon: 16.37 };
  const hm = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
  it("Wien: Sommer- und Wintersonnenwende auf wenige Minuten (UTC)", () => {
    const juni = sunTimesUtc({ y: 2026, m: 6, d: 21 }, wien);
    const dez = sunTimesUtc({ y: 2026, m: 12, d: 21 }, wien);
    if ("polar" in juni || "polar" in dez) throw new Error("unerwartet polar");
    // laut Almanach: 21. 6. Aufgang 4:53, Untergang 20:58 MESZ (= 2:53 / 18:58 UTC); 21. 12. 7:42 / 16:03 MEZ
    expect(Math.abs(juni.rise - (2 + 53 / 60))).toBeLessThan(0.1);
    expect(Math.abs(juni.set - (18 + 58 / 60))).toBeLessThan(0.1);
    expect(hm(dez.rise)).toMatch(/^6:4\d$/);
    expect(hm(dez.set)).toMatch(/^15:0\d$/);
  });
  it("Polarnacht und Mitternachtssonne", () => {
    expect(sunTimesUtc({ y: 2026, m: 12, d: 21 }, { lat: 78.2, lon: 15.6 })).toEqual({ polar: "nacht" });
    expect(sunTimesUtc({ y: 2026, m: 6, d: 21 }, { lat: 78.2, lon: 15.6 })).toEqual({ polar: "tag" });
  });
  it("Phase mit Ort: Mittag Tag, kurz nach Untergang Dämmerung – unabhängig von der Zeitzone des Geräts", () => {
    expect(dayPhaseAt(new Date("2026-06-21T10:00:00Z"), wien)).toBe("tag");
    expect(dayPhaseAt(new Date("2026-06-21T18:30:00Z"), wien)).toBe("abend");
    expect(dayPhaseAt(new Date("2026-06-21T19:20:00Z"), wien)).toBe("daemmerung");
    expect(dayPhaseAt(new Date("2026-06-21T23:00:00Z"), wien)).toBe("nacht");
    // Los Angeles: Untergang nach Mitternacht UTC
    const la = { lat: 34.05, lon: -118.24 };
    expect(dayPhaseAt(new Date("2026-06-21T20:00:00Z"), la)).toBe("tag"); // 13 Uhr Ortszeit
    expect(dayPhaseAt(new Date("2026-06-22T02:30:00Z"), la)).toBe("abend"); // 19:30 Ortszeit, Untergang ~20:08
    expect(dayPhaseAt(new Date("2026-06-22T03:30:00Z"), la)).toBe("daemmerung"); // 20:30, blaue Stunde
    expect(dayPhaseAt(new Date("2026-06-22T08:00:00Z"), la)).toBe("nacht"); // 1 Uhr nachts
  });
});
