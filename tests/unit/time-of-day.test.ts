import { describe, expect, it } from "vitest";
import { compactNumber, tickerKindsFrom } from "@/lib/info/ticker";
import { daytimeTint, kelvinToHex, LIGHT_KELVIN, mixHex, THEMES_BY_PHASE, themeForPhase } from "@/lib/stage/time-of-day";
import { withDaytime } from "@/lib/stage/licht-momente";

describe("Bühne nach Tageszeit", () => {
  it("Farbtemperatur: warm am Abend, neutral am Tag", () => {
    const warm = kelvinToHex(LIGHT_KELVIN.abend);
    const day = kelvinToHex(LIGHT_KELVIN.tag);
    const r = (h: string) => parseInt(h.slice(1, 3), 16);
    const b = (h: string) => parseInt(h.slice(5, 7), 16);
    expect(r(warm)).toBeGreaterThan(b(warm) + 60);
    expect(Math.abs(r(day) - b(day))).toBeLessThan(30);
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(daytimeTint("#0000ff", "abend", 0)).toBe("#0000ff");
    expect(daytimeTint("#0000ff", "abend")).not.toBe("#0000ff");
  });

  it("Bühnenstil: Genre-Bühne bleibt, wenn sie zur Tageszeit passt, sonst verwandte passende Bühne", () => {
    expect(themeForPhase("club", ["synthwave"], "nacht")).toBe("club");
    expect(themeForPhase("club", ["synthwave", "lagerhalle"], "tag")).toBe("club"); // nichts Passendes verwandt
    const pick = themeForPhase("club", ["lagerhalle", "festival"], "tag");
    expect(pick).toBe("festival");
    for (const list of Object.values(THEMES_BY_PHASE)) expect(list.length).toBeGreaterThan(0);
  });

  it("Lichtbild wird nur getönt, wenn eine Tageszeit gilt", () => {
    const f = {
      heads: [{ color: "#ff00ff" }],
      scene: "strophe",
      lasers: { color: "#00ff00" },
      wall: { colorA: "#112233", colorB: "#445566" },
      signal: { base: "#ff0000", accent: "#0000ff" },
    } as unknown as Parameters<typeof withDaytime>[0];
    expect(withDaytime(f, undefined)).toBe(f);
    expect(withDaytime(f, "abend").heads[0]!.color).not.toBe("#ff00ff");
  });
});

describe("Ticker-Kategorien", () => {
  it("Einstellung lesen: Unbekanntes fällt weg, kaputt → alle", () => {
    expect(tickerKindsFrom(["samples", "x"])).toEqual(["samples"]);
    expect(tickerKindsFrom([])).toEqual([]);
    expect(tickerKindsFrom("kaputt")).toEqual(["trivia", "songwriting", "samples", "charts"]);
  });
  it("Zahlen kompakt auf Deutsch", () => {
    expect(compactNumber(2_345_678)).toBe("2,3 Mio.");
    expect(compactNumber(950)).toBe("950");
  });
});
