import { describe, expect, it } from "vitest";
import { deviceSettingsSchema, mergeDeviceSettings, sharedDiffers, sharedOf, type SharedSettings } from "@/lib/settings-sync";

const base: SharedSettings = {
  strobe: true,
  lamps: true,
  secondLine: "auto",
  stage: "auto",
  canvas: "aus",
  crowdSound: false,
  djSound: false,
  ai: true,
  daytime: true,
  echtesWetter: true,
  ticker: ["trivia", "songwriting", "samples", "charts"],
  discover: true,
  profil: "standard",
  bildmodus: "standard",
  lernen: true,
  listenbrainz: "",
};

describe("Geräte-Einstellungen im Konto", () => {
  it("der jüngere Stand gewinnt; Zeitstempel aus der Zukunft werden auf jetzt begrenzt", () => {
    const stored = { settings: base, at: 1000 };
    expect(mergeDeviceSettings(stored, { settings: { ...base, lamps: false }, at: 900 }, 5000)).toBeNull();
    expect(mergeDeviceSettings(stored, { settings: base, at: 1000 }, 5000)).toBeNull();
    expect(mergeDeviceSettings(stored, { settings: { ...base, lamps: false }, at: 2000 }, 5000)).toEqual({
      settings: { ...base, lamps: false },
      at: 2000,
    });
    expect(mergeDeviceSettings(undefined, { settings: base, at: 99_999 }, 5000)?.at).toBe(5000);
  });

  it("nur die geteilten Einstellungen – die Qualität bleibt beim Gerät", () => {
    const withQuality = { ...base, quality: "hoch" } as SharedSettings & { quality: string };
    expect(sharedOf(withQuality)).toEqual(base);
    expect(sharedDiffers(base, { ...base, canvas: "buehne" })).toBe(true);
    expect(sharedDiffers(base, { ...base })).toBe(false);
  });

  it("prüft, was vom Gerät kommt", () => {
    expect(deviceSettingsSchema.safeParse({ settings: base, at: 1 }).success).toBe(true);
    expect(deviceSettingsSchema.safeParse({ settings: { ...base, stage: "mond" }, at: 1 }).success).toBe(false);
    expect(deviceSettingsSchema.safeParse({ settings: base, at: -1 }).success).toBe(false);
    expect(deviceSettingsSchema.safeParse({ settings: { ...base, profil: "disco" }, at: 1 }).success).toBe(false);
    for (const listenbrainz of ["..", "a/b", "x?y", "a".repeat(65)])
      expect(deviceSettingsSchema.safeParse({ settings: { ...base, listenbrainz }, at: 1 }).success, listenbrainz).toBe(false);
    expect(deviceSettingsSchema.safeParse({ settings: { ...base, listenbrainz: "Jörg M." }, at: 1 }).success).toBe(true);
    // ältere Stände im Konto ohne Show-Profil: Standard
    const old: Partial<SharedSettings> = { ...base };
    delete old.profil;
    delete old.bildmodus;
    expect(deviceSettingsSchema.parse({ settings: old, at: 1 }).settings).toMatchObject({
      profil: "standard",
      bildmodus: "standard",
    });
  });
});

describe("KI verwenden (später dazugekommen)", () => {
  it("ältere Stände im Konto ohne „ai“ gelten als an; aus wird übernommen", () => {
    const old: Partial<SharedSettings> = { ...base };
    delete old.ai;
    expect(deviceSettingsSchema.parse({ settings: old, at: 1 }).settings.ai).toBe(true);
    expect(deviceSettingsSchema.parse({ settings: { ...base, ai: false }, at: 1 }).settings.ai).toBe(false);
    expect(sharedDiffers(base, { ...base, ai: false })).toBe(true);
  });
});
